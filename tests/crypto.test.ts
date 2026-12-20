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

describe('node config', () => {
  it('treats empty env values as unset and explains bad ones', async () => {
    const { loadNodeConfig } = await import('../src/runtimes/node/config');
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const dir = mkdtempSync(`${tmpdir()}/wren-cfg-`);
    const cfg = await loadNodeConfig({
      DATA_DIR: dir,
      APP_URL: '',
      WREN_SECRET_KEY: '',
      TRUST_PROXY: '',
    });
    expect(cfg.appUrl).toBeUndefined();
    expect(cfg.secretKey.length).toBeGreaterThanOrEqual(32);
    await expect(loadNodeConfig({ DATA_DIR: dir, APP_URL: 'not a url' })).rejects.toThrow(
      /APP_URL/,
    );
  });
});

describe('security headers', () => {
  it('keeps public/_headers (Cloudflare) identical to the Node server headers', async () => {
    const { readFileSync } = await import('node:fs');
    const { APP_SECURITY_HEADERS } = await import('../src/server/security');
    const file = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
    const parsed = Object.fromEntries(
      file
        .split('\n')
        .filter((l) => /^\s+\S+: /.test(l))
        .map((l) => {
          const [k, ...v] = l.trim().split(': ');
          return [k, v.join(': ')];
        }),
    );
    expect(parsed).toEqual(APP_SECURITY_HEADERS);
  });
});

describe('html to text', () => {
  it('keeps punctuation attached and trims tag spacing', async () => {
    const { htmlToText } = await import('../src/server/mail/parse');
    expect(
      htmlToText(
        '<p>Hi team, the numbers are in. <a href="#">View online</a>.</p><p>Thanks,<br>Morgan</p>',
      ),
    ).toBe('Hi team, the numbers are in. View online.\n\nThanks,\nMorgan');
  });
});
