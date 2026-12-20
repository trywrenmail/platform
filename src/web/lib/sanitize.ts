import DOMPurify from 'dompurify';

/**
 * Email HTML is hostile input. Rendering it safely takes three independent layers:
 *
 * 1. DOMPurify (here): removes scripts, event handlers, forms, frames, <base>, <meta>,
 *    <link>, SVG/MathML, and anything else that isn't presentational HTML.
 * 2. A Content-Security-Policy inside the document (buildEmailDocument): no scripts, no
 *    remote fonts or stylesheets, and images only from Wren itself or data: URLs unless
 *    the user has chosen to load remote images for this message.
 * 3. A sandboxed iframe (HtmlFrame): no script execution even if 1 and 2 both failed.
 *
 * Remote images are blocked by default because loading them tells the sender when, where
 * (IP) and whether the message was opened.
 */

export interface SanitizeOptions {
  allowRemoteImages: boolean;
  /** Content-ID (without <>) → same-origin URL of the inline attachment */
  cidUrls: Record<string, string>;
}

export interface SanitizedEmail {
  html: string;
  /** remote image/background references found (blocked unless allowed) */
  remoteImages: number;
}

const REMOTE = /^\s*(https?:)?\/\//i;
const CSS_URL = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;

const FORBID_TAGS = [
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'option',
  'base',
  'meta',
  'link',
  'svg',
  'math',
  'video',
  'audio',
  'source',
  'track',
  'portal',
  'template',
];
const FORBID_ATTR = ['srcset', 'ping', 'formaction', 'action', 'xlink:href', 'srcdoc'];

function rewriteCssUrls(css: string, opts: SanitizeOptions, count: () => void): string {
  return css.replace(CSS_URL, (whole, _q, url: string) => {
    if (url.toLowerCase().startsWith('cid:')) {
      const target = opts.cidUrls[url.slice(4)];
      return target ? `url("${target}")` : 'none';
    }
    if (REMOTE.test(url)) {
      count();
      return opts.allowRemoteImages ? whole : 'none';
    }
    // data: is allowed by CSP; anything else (javascript:, relative paths) is dropped
    return url.toLowerCase().startsWith('data:image/') ? whole : 'none';
  });
}

export function sanitizeEmailHtml(html: string, opts: SanitizeOptions): SanitizedEmail {
  let remoteImages = 0;
  const count = () => {
    remoteImages++;
  };
  const purify = DOMPurify();

  purify.addHook('afterSanitizeAttributes', (node) => {
    const el = node as Element;
    // images: cid: → inline attachment, remote → blocked unless allowed
    for (const attr of ['src', 'background', 'poster']) {
      const value = el.getAttribute?.(attr);
      if (!value) continue;
      if (value.toLowerCase().startsWith('cid:')) {
        const target = opts.cidUrls[value.slice(4).replace(/^<|>$/g, '')];
        if (target) el.setAttribute(attr, target);
        else el.removeAttribute(attr);
      } else if (REMOTE.test(value)) {
        count();
        if (!opts.allowRemoteImages) {
          el.removeAttribute(attr);
          el.setAttribute('data-wren-blocked', '');
        } else if (value.startsWith('//')) {
          el.setAttribute(attr, `https:${value}`);
        }
      }
    }
    const style = el.getAttribute?.('style');
    if (style) el.setAttribute('style', rewriteCssUrls(style, opts, count));

    // every link opens outside the app, with no referrer and no window.opener
    if (el.tagName === 'A' && el.hasAttribute('href')) {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer nofollow');
    }
  });

  purify.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'style' && node.textContent) {
      // no @import of remote stylesheets; url() handled like inline styles
      node.textContent = rewriteCssUrls(
        node.textContent.replace(/@import[^;]+;?/gi, ''),
        opts,
        count,
      );
    }
  });

  const clean = purify.sanitize(html, {
    WHOLE_DOCUMENT: false,
    FORBID_TAGS,
    FORBID_ATTR,
    ADD_TAGS: ['style'],
    ADD_ATTR: ['target'],
    ALLOW_DATA_ATTR: false,
    USE_PROFILES: { html: true },
    ALLOWED_URI_REGEXP:
      /^(?:https?:|\/\/|mailto:|tel:|cid:|data:image\/(?:png|jpe?g|gif|webp);|#)/i,
  });

  return { html: clean, remoteImages };
}

/** Wraps sanitized HTML in a standalone document with a strict CSP. */
export function buildEmailDocument(body: string, opts: { allowRemoteImages: boolean }) {
  const img = opts.allowRemoteImages ? `'self' data: https: http:` : `'self' data:`;
  const csp = [
    "default-src 'none'",
    "script-src 'none'",
    `img-src ${img}`,
    "style-src 'unsafe-inline'",
    'font-src data:',
    "form-action 'none'",
    `base-uri 'none'`,
  ].join('; ');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<base target="_blank">
<style>
  html { color-scheme: light; overflow-y: hidden; }
  body { margin: 0; padding: 24px; background: #fff; color: #1a1a1a;
         font: 14px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
         overflow-wrap: anywhere; }
  img { max-width: 100%; height: auto; }
  img[data-wren-blocked] { display: none; }
  table { max-width: 100%; }
  pre { white-space: pre-wrap; }
</style></head><body>${body}</body></html>`;
}
