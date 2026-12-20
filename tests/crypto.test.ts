import { describe, expect, it } from 'vitest';
import { DecryptError, open, seal } from '../src/server/crypto/secretbox';
import {
  assertHeaderSafe,
  buildReferences,
  formatMailbox,
  normalizeSubject,
  snippetOf,
} from '../src/server/mail/headers';

const KEY = 'k'.repeat(43);

describe('secretbox', () => {
  it('round-trips and uses a fresh IV each time', async () => {
    const a = await seal(KEY, 'hunter2', 'provider:1');
    const b = await seal(KEY, 'hunter2', 'provider:1');
    expect(a).not.toBe(b);
    expect(a).not.toContain('hunter2');
    expect(await open(KEY, a, 'provider:1')).toBe('hunter2');
  });

  it('refuses the wrong key, the wrong context, or tampered data', async () => {
    const sealed = await seal(KEY, 'hunter2', 'provider:1');
    await expect(open('z'.repeat(43), sealed, 'provider:1')).rejects.toBeInstanceOf(DecryptError);
    await expect(open(KEY, sealed, 'provider:2')).rejects.toBeInstanceOf(DecryptError);
    const flipped = `${sealed.slice(0, -2)}${sealed.at(-2) === 'A' ? 'B' : 'A'}${sealed.at(-1)}`;
    await expect(open(KEY, flipped, 'provider:1')).rejects.toBeInstanceOf(DecryptError);
  });
});

describe('mail headers', () => {
  it('rejects line breaks', () => {
    expect(() => assertHeaderSafe('hi\r\nBcc: evil@example.com', 'subject')).toThrow();
    expect(assertHeaderSafe('fine', 'subject')).toBe('fine');
  });

  it('quotes display names with specials', () => {
    expect(formatMailbox({ name: 'Support', address: 's@x.io' })).toBe('Support <s@x.io>');
    expect(formatMailbox({ name: 'Acme, Inc.', address: 's@x.io' })).toBe('"Acme, Inc." <s@x.io>');
  });

  it('builds previews without signatures or quoted text', () => {
    expect(
      snippetOf('Hi Pat,\nhere you go.\n\n-- \nThe Support team\n\nOn Mon wrote:\n> old'),
    ).toBe('Hi Pat, here you go.');
    expect(snippetOf('-- \nonly a signature')).toBe('');
  });

  it('normalizes reply prefixes', () => {
    expect(normalizeSubject('Re: FWD: re[2]: Hello')).toBe('hello');
  });

  it('keeps References bounded and ordered', () => {
    expect(buildReferences('<a@x> <b@x>', '<c@x>')).toEqual(['<a@x>', '<b@x>', '<c@x>']);
    const long = Array.from({ length: 30 }, (_, i) => `<${i}@x>`).join(' ');
    const refs = buildReferences(long, '<last@x>');
    expect(refs).toHaveLength(20);
    expect(refs[0]).toBe('<0@x>');
    expect(refs.at(-1)).toBe('<last@x>');
  });
});
