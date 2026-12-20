import { fromBase64Url, toBase64Url } from './tokens';

/**
 * Authenticated encryption for secrets at rest (provider API keys, SMTP/IMAP passwords).
 *
 * - AES-256-GCM via WebCrypto, so it runs on Workers and Node alike.
 * - The AES key is derived from WREN_SECRET_KEY with HKDF, so the root secret is never
 *   used directly and other purposes can derive independent keys from it.
 * - Every ciphertext is bound to a context string (e.g. `provider:<id>`) as associated
 *   data: a ciphertext copied into another row fails to decrypt instead of being reused.
 * - Format: `v1.<iv>.<ciphertext+tag>` (base64url). The version leaves room for key rotation.
 */
const VERSION = 'v1';
const enc = new TextEncoder();
const dec = new TextDecoder();

const keyCache = new Map<string, Promise<CryptoKey>>();

function deriveKey(secret: string): Promise<CryptoKey> {
  let key = keyCache.get(secret);
  if (!key) {
    key = (async () => {
      const root = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, [
        'deriveKey',
      ]);
      return crypto.subtle.deriveKey(
        {
          name: 'HKDF',
          hash: 'SHA-256',
          salt: enc.encode('wren-mail'),
          info: enc.encode('wren:secretbox:v1'),
        },
        root,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
      );
    })();
    keyCache.set(secret, key);
  }
  return key;
}

export async function seal(secret: string, plaintext: string, context: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(context) },
    await deriveKey(secret),
    enc.encode(plaintext),
  );
  return `${VERSION}.${toBase64Url(iv)}.${toBase64Url(new Uint8Array(ct))}`;
}

export class DecryptError extends Error {
  constructor() {
    super(
      'could not decrypt stored secret (wrong WREN_SECRET_KEY, or the value was tampered with)',
    );
  }
}

export async function open(secret: string, sealed: string, context: string): Promise<string> {
  const [version, iv, ct] = sealed.split('.');
  if (version !== VERSION || !iv || !ct) throw new DecryptError();
  try {
    const pt = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64Url(iv) as BufferSource,
        additionalData: enc.encode(context),
      },
      await deriveKey(secret),
      fromBase64Url(ct) as BufferSource,
    );
    return dec.decode(pt);
  } catch {
    throw new DecryptError();
  }
}

export const sealJson = (secret: string, value: unknown, context: string) =>
  seal(secret, JSON.stringify(value), context);

export async function openJson<T>(secret: string, sealed: string, context: string): Promise<T> {
  return JSON.parse(await open(secret, sealed, context)) as T;
}
