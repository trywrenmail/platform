import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/server/crypto/password';

describe('password hashing', () => {
  it('verifies the right password and rejects the wrong one', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash).toMatch(/^pbkdf2-sha256\$100000\$/);
    expect(await verifyPassword('correct horse battery', hash)).toEqual({
      ok: true,
      needsRehash: false,
    });
    expect((await verifyPassword('wrong password!!', hash)).ok).toBe(false);
  });

  it('uses a fresh salt each time', async () => {
    expect(await hashPassword('same password')).not.toBe(await hashPassword('same password'));
  });

  it('flags hashes made with fewer iterations for upgrade', async () => {
    const hash = (await hashPassword('correct horse battery')).replace('$100000$', '$1000$');
    // Different iteration count means a different derived key, so craft a real low-iteration hash:
    const [, , salt] = hash.split('$');
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('correct horse battery'),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const { fromBase64Url, toBase64Url } = await import('../src/server/crypto/tokens');
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: fromBase64Url(salt ?? '') as BufferSource,
        iterations: 1000,
      },
      key,
      256,
    );
    const legacy = `pbkdf2-sha256$1000$${salt}$${toBase64Url(new Uint8Array(bits))}`;
    expect(await verifyPassword('correct horse battery', legacy)).toEqual({
      ok: true,
      needsRehash: true,
    });
  });

  it('rejects malformed hashes', async () => {
    expect((await verifyPassword('x', 'garbage')).ok).toBe(false);
    expect((await verifyPassword('x', 'pbkdf2-sha256$abc$$')).ok).toBe(false);
  });
});
