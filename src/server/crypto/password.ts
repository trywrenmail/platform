import { fromBase64Url, randomBytes, timingSafeEqual, toBase64Url } from './tokens';

/**
 * PBKDF2-HMAC-SHA256 via WebCrypto.
 *
 * Cloudflare Workers reject PBKDF2 above 100,000 iterations, so that is the ceiling we
 * can use on both runtimes. OWASP currently suggests 600k for PBKDF2-SHA256; we make up
 * part of the gap with per-account and per-IP login rate limiting. The parameters are
 * stored in the hash, so they can be raised (or the scheme swapped) later: verify()
 * reports `needsRehash` and the login route upgrades the stored hash transparently.
 *
 * Format: pbkdf2-sha256$<iterations>$<salt b64url>$<hash b64url>
 */
const SCHEME = 'pbkdf2-sha256';
export const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 256;

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    KEY_BITS,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `${SCHEME}$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<{ ok: boolean; needsRehash: boolean }> {
  const [scheme, iter, salt, hash] = stored.split('$');
  const iterations = Number(iter);
  if (scheme !== SCHEME || !salt || !hash || !Number.isInteger(iterations) || iterations < 1) {
    return { ok: false, needsRehash: false };
  }
  const actual = await derive(password, fromBase64Url(salt), iterations);
  const ok = timingSafeEqual(actual, fromBase64Url(hash));
  return { ok, needsRehash: ok && iterations < PBKDF2_ITERATIONS };
}

/**
 * A fixed hash used to spend the same time verifying when the account does not exist,
 * so login timing does not reveal which emails are registered.
 */
let dummyHash: Promise<string> | undefined;
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword('wren-timing-equalizer');
  return dummyHash;
}
