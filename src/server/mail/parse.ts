import PostalMime, { type Address as PmAddress } from 'postal-mime';
import type { Address } from '../db/schema';

export interface ParsedAttachment {
  filename: string;
  contentType: string;
  size: number;
  contentId: string | null;
  inline: boolean;
  content: Uint8Array;
}

export interface ParsedMessage {
  messageId: string;
  inReplyTo: string | null;
  references: string[];
  from: Address;
  to: Address[];
  cc: Address[];
  replyTo: Address[];
  subject: string;
  date: Date;
  text: string | null;
  html: string | null;
  /** plain text for snippets and search, derived from html when there is no text part */
  searchText: string;
  attachments: ParsedAttachment[];
  spam: boolean;
}

const MAX_ATTACHMENTS = 100;
const MSGID = /<[^<>\s]+>/g;

function flatten(list: PmAddress[] | undefined): Address[] {
  const out: Address[] = [];
  for (const a of list ?? []) {
    if ('group' in a && a.group) {
      for (const m of a.group) out.push(toAddress(m.name, m.address));
    } else if ('address' in a && a.address) {
      out.push(toAddress(a.name, a.address));
    }
  }
  return out;
}

const toAddress = (name: string | undefined, address: string): Address => ({
  address: address.trim().toLowerCase(),
  ...(name?.trim() && { name: name.trim().replace(/[\r\n]/g, ' ') }),
});

const firstId = (s?: string) => s?.match(MSGID)?.[0] ?? null;

/** Very small HTML → text for snippets/search. Rendering uses the sanitized HTML, not this. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|h\d)>/gi, '\n\n')
    .replace(/<br\s*\/?>|<\/(div|tr|li)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([.,;:!?)])/g, '$1')
    .replace(/^ +| +$/gm, '')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toBytes(c: ArrayBuffer | Uint8Array | string): Uint8Array {
  if (typeof c === 'string') return new TextEncoder().encode(c);
  return c instanceof Uint8Array ? c : new Uint8Array(c);
}

/** Parses raw RFC 5322 bytes. postal-mime is pure JS, so this runs on Workers and Node. */
export async function parseRaw(raw: Uint8Array, now = new Date()): Promise<ParsedMessage> {
  const email = await PostalMime.parse(raw);
  const header = (k: string) => email.headers.find((h) => h.key === k)?.value ?? '';

  // Without a Message-ID we still need a stable key, so retries and re-polls dedupe.
  const messageId = firstId(email.messageId) ?? `<${await sha256Hex(raw)}@wren.invalid>`;

  let date = email.date ? new Date(email.date) : now;
  if (Number.isNaN(date.getTime()) || date.getTime() > now.getTime() + 24 * 3600_000) date = now;

  const from = flatten(email.from ? [email.from] : [])[0] ?? { address: 'unknown@invalid' };
  const html = email.html?.trim() ? email.html : null;
  const text = email.text?.trim() ? email.text : null;

  const attachments = email.attachments.slice(0, MAX_ATTACHMENTS).map((a, i) => {
    const content = toBytes(a.content);
    return {
      filename: (a.filename ?? `attachment-${i + 1}`).replace(/[\r\n\0/\\]/g, '_').slice(0, 255),
      contentType: (a.mimeType || 'application/octet-stream').toLowerCase(),
      size: content.byteLength,
      contentId: a.contentId ? a.contentId.replace(/^<|>$/g, '') : null,
      inline: a.disposition === 'inline' || Boolean(a.related),
      content,
    };
  });

  const spamFlag = header('x-spam-flag').toLowerCase();
  const spamStatus = header('x-spam-status').toLowerCase();

  return {
    messageId,
    inReplyTo: firstId(email.inReplyTo),
    references: email.references?.match(MSGID) ?? [],
    from,
    to: flatten(email.to),
    cc: flatten(email.cc),
    replyTo: flatten(email.replyTo),
    subject: (email.subject ?? '').replace(/[\r\n]+/g, ' ').slice(0, 998),
    date,
    text,
    html,
    searchText: text ?? (html ? htmlToText(html) : ''),
    attachments,
    spam: spamFlag === 'yes' || spamStatus.startsWith('yes'),
  };
}
