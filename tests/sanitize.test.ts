// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildEmailDocument, sanitizeEmailHtml } from '../src/web/lib/sanitize';

const opts = { allowRemoteImages: false, cidUrls: { logo1: '/api/att/1?inline=1' } };
const clean = (html: string, o = opts) => sanitizeEmailHtml(html, o);

describe('email html sanitizer', () => {
  it('removes scripts, handlers and active content', () => {
    const { html } = clean(`
      <p onclick="steal()">hi</p>
      <script>alert(1)</script>
      <img src="x" onerror="alert(1)">
      <iframe src="https://evil.example"></iframe>
      <form action="https://evil.example"><input name="pw"><button>Go</button></form>
      <a href="javascript:alert(1)">click</a>
      <svg><script>alert(1)</script></svg>
      <object data="x.swf"></object><embed src="x">
      <meta http-equiv="refresh" content="0;url=https://evil.example">
      <base href="https://evil.example/">
      <link rel="stylesheet" href="https://evil.example/x.css">`);
    for (const bad of [
      '<script',
      'onclick',
      'onerror',
      '<iframe',
      '<form',
      '<input',
      'javascript:',
      '<svg',
      '<object',
      '<embed',
      '<meta',
      '<base',
      '<link',
    ]) {
      expect(html.toLowerCase()).not.toContain(bad);
    }
    expect(html).toContain('hi');
  });

  it('blocks remote images by default and counts them', () => {
    const r = clean(`
      <img src="https://tracker.example/pixel.gif">
      <img src="//cdn.example/a.png">
      <div style="background-image:url('https://t.example/bg.png')">x</div>
      <table><tr><td background="http://t.example/bg.gif"></td></tr></table>
      <style>@import url(https://t.example/a.css); .x{background:url(https://t.example/c.png)}</style>`);
    expect(r.remoteImages).toBe(5);
    expect(r.html).not.toMatch(/tracker\.example|cdn\.example|t\.example/);
    expect(r.html).toContain('data-wren-blocked');
  });

  it('keeps remote images when the user allows them', () => {
    const r = clean('<img src="//cdn.example/a.png">', { ...opts, allowRemoteImages: true });
    expect(r.html).toContain('src="https://cdn.example/a.png"');
    expect(r.remoteImages).toBe(1);
  });

  it('rewrites cid: images to the inline attachment and drops unknown ones', () => {
    const r = clean('<img src="cid:logo1"><img src="cid:missing">');
    expect(r.html).toContain('src="/api/att/1?inline=1"');
    expect(r.html).not.toContain('cid:missing');
  });

  it('opens links in a new tab without referrer or opener', () => {
    const r = clean('<a href="https://example.com">x</a>');
    expect(r.html).toContain('target="_blank"');
    expect(r.html).toContain('rel="noopener noreferrer nofollow"');
  });

  it('wraps output in a document with a strict CSP', () => {
    const doc = buildEmailDocument('<p>x</p>', { allowRemoteImages: false });
    expect(doc).toContain("script-src 'none'");
    expect(doc).toContain("img-src 'self' data:;");
    expect(buildEmailDocument('', { allowRemoteImages: true })).toContain(
      "img-src 'self' data: https: http:",
    );
  });
});
