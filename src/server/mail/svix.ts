import { fromBase64Url, timingSafeEqual } from '../crypto/tokens';

/**
 * Verifies a Svix-signed webhook (the scheme Resend uses):
 *   signed content = `${svix-id}.${svix-timestamp}.${raw body}`
 *   key            = base64 part of the `whsec_...` secret
 *   svix-signature = space-separated `v1,<base64 HMAC-SHA256>` entries (one per active secret)
 * The timestamp must be within the tolerance window to stop replays of captured requests.
 */
export const SVIX_TOLERANCE_SEC = 5 * 60;

export type SvixResult = { ok: true } | { ok: false; reason: string };

const b64ToBytes = (s: string) => fromBase64Url(s.replace(/\+/g, '-').replace(/\//g, '_'));

export async function verifySvix(
  secret: string,
  headers: { id?: string; timestamp?: string; signature?: string },
  body: string,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<SvixResult> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return { ok: false, reason: 'missing headers' };
  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSec - ts) > SVIX_TOLERANCE_SEC) {
    return { ok: false, reason: 'timestamp outside tolerance' };
  }

  let keyBytes: Uint8Array;
  try {
    keyBytes = b64ToBytes(secret.startsWith('whsec_') ? secret.slice(6) : secret);
  } catch {
    return { ok: false, reason: 'bad secret' };
  }
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const expected = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)),
  );

  for (const part of signature.split(' ')) {
    const [version, sig] = part.split(',');
    if (version !== 'v1' || !sig) continue;
    try {
      if (timingSafeEqual(b64ToBytes(sig), expected)) return { ok: true };
    } catch {
      // malformed entry; try the next one
    }
  }
  return { ok: false, reason: 'signature mismatch' };
}
