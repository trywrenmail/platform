import { toBase64Url } from '../crypto/tokens';
import type { MailAddress } from './types';

/**
 * Header-injection guard. Any CR or LF in a header value would let a user add arbitrary
 * headers (Bcc:, extra From:, ...). We reject rather than strip, so nothing is silently changed.
 */
export function assertHeaderSafe(value: string, field: string): string {
  if (/[\r\n\0]/.test(value)) throw new HeaderError(`${field} contains a line break`);
  return value;
}

export class HeaderError extends Error {}

/** RFC 5322-ish display formatting; quotes names with specials. */
export function formatMailbox(a: MailAddress): string {
  assertHeaderSafe(a.address, 'address');
  if (!a.name) return a.address;
  const name = assertHeaderSafe(a.name, 'name').replace(/["\\]/g, '\\$&');
  return /[()<>[\]:;@\\,."]/.test(a.name) ? `"${name}" <${a.address}>` : `${name} <${a.address}>`;
}

export function domainOf(address: string): string {
  return address.slice(address.lastIndexOf('@') + 1).toLowerCase();
}

/** New Message-ID under the sending domain, so it looks native to receivers. */
export function newMessageId(fromAddress: string): string {
  const rand = toBase64Url(crypto.getRandomValues(new Uint8Array(18)));
  return `<${Date.now().toString(36)}.${rand}@${domainOf(fromAddress)}>`;
}

/** "Re: Fwd: RE: hello" → "hello", for thread grouping. */
export function normalizeSubject(subject: string): string {
  let s = subject.trim();
  for (;;) {
    const next = s.replace(/^(re|fw|fwd|aw|sv|antw)\s*(\[\d+\])?\s*:\s*/i, '');
    if (next === s) break;
    s = next;
  }
  return s.toLowerCase();
}

/** Keep References bounded: the first id plus the most recent ones (RFC 5322 §3.6.4). */
export function buildReferences(parentRefs: string | null, parentMessageId: string): string[] {
  const ids = [...(parentRefs?.split(/\s+/).filter(Boolean) ?? []), parentMessageId];
  const unique = [...new Set(ids)];
  return unique.length <= 20 ? unique : [unique[0] as string, ...unique.slice(-19)];
}

export function snippetOf(text: string, max = 200): string {
  // Preview what the person wrote: stop at the signature ("-- " line) and skip quoted lines.
  const sig = text.search(/(^|\n)-- ?\n/);
  return (sig === -1 ? text : text.slice(0, sig))
    .split('\n')
    .filter((l) => !l.startsWith('>'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}
