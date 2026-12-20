import type { AddressDto, MailboxSummary, MessageDetail } from '@shared/types';
import { formatAddress, fullDate } from './format';

// Pure helpers behind the composer, kept free of React so they can be unit-tested.

/** RFC 3676 signature separator: "-- " on its own line. */
const block = (signature: string | null | undefined) =>
  signature?.trim() ? `\n\n-- \n${signature.trim()}` : '';

/** Matches the quote header produced by quoteMessage(). */
const QUOTE_HEADER = /\n\nOn [^\n]+ wrote:\n/;

/**
 * Swaps the signature when the From mailbox changes: replaces the previous mailbox's
 * signature block if it is still there, otherwise inserts the new one above any quoted
 * text (or at the end). Never touches text the user typed.
 */
export function applySignature(
  body: string,
  previous: string | null | undefined,
  next: string | null | undefined,
): string {
  const oldBlock = block(previous);
  const newBlock = block(next);
  if (oldBlock && body.includes(oldBlock)) return body.replace(oldBlock, newBlock);
  if (!newBlock || body.includes(newBlock)) return body;
  const quote = body.search(QUOTE_HEADER);
  return quote === -1 ? body + newBlock : body.slice(0, quote) + newBlock + body.slice(quote);
}

export function quoteMessage(m: MessageDetail): string {
  const lines = (m.textBody ?? '').split('\n').map((l) => `> ${l}`);
  return `\n\nOn ${fullDate(m.date)}, ${formatAddress(m.from)} wrote:\n${lines.join('\n')}`;
}

const prefixed = (subject: string, prefix: 'Re' | 'Fwd') =>
  new RegExp(`^${prefix}:`, 'i').test(subject.trim()) ? subject : `${prefix}: ${subject}`;

/**
 * Recipients for a reply. Incoming mail goes back to Reply-To (or From); replying to our
 * own sent mail goes to its original recipients. Reply-all adds the other recipients and
 * drops every address the user sends from, so the team doesn't email itself.
 */
export function replyRecipients(
  m: MessageDetail,
  mode: 'reply' | 'all',
  ownAddresses: Iterable<string>,
): { to: string[]; cc: string[] } {
  const own = new Set([...ownAddresses].map((a) => a.toLowerCase()));
  const addr = (list: AddressDto[]) => list.map((a) => a.address.toLowerCase());
  const outgoing = m.status !== 'received';

  const primary = outgoing ? addr(m.to) : addr(m.replyTo.length ? m.replyTo : [m.from]);
  const to = new Set(primary);
  const cc = new Set<string>();
  if (mode === 'all') {
    if (!outgoing) for (const a of addr(m.to)) to.add(a);
    for (const a of addr(m.cc)) cc.add(a);
  }
  const keep = (a: string) => !own.has(a);
  const toList = [...to].filter(keep);
  return {
    // replying to mail we sent to ourselves: keep the original recipient rather than nobody
    to: toList.length ? toList : primary,
    cc: [...cc].filter((a) => keep(a) && !to.has(a)),
  };
}

/** Prefer the mailbox the message lives in; otherwise the user's personal mailbox. */
export function defaultFromMailbox(
  mailboxes: MailboxSummary[],
  preferredId?: string,
): MailboxSummary | undefined {
  const sendable = mailboxes.filter((m) => m.permissions.send);
  return (
    sendable.find((m) => m.id === preferredId) ??
    sendable.find((m) => m.kind === 'personal') ??
    sendable[0]
  );
}

export interface ReplyDraft {
  fromMailboxId: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
  inReplyTo?: string;
}

export function buildReply(
  m: MessageDetail,
  mode: 'reply' | 'all' | 'forward',
  mailboxes: MailboxSummary[],
): ReplyDraft | null {
  const from = defaultFromMailbox(mailboxes, m.mailboxId);
  if (!from) return null;
  if (mode === 'forward') {
    return {
      fromMailboxId: from.id,
      to: '',
      cc: '',
      subject: prefixed(m.subject, 'Fwd'),
      body: quoteMessage(m),
    };
  }
  const { to, cc } = replyRecipients(
    m,
    mode,
    mailboxes.map((mb) => mb.address),
  );
  return {
    fromMailboxId: from.id,
    to: to.join(', '),
    cc: cc.join(', '),
    subject: prefixed(m.subject, 'Re'),
    body: quoteMessage(m),
    inReplyTo: m.id,
  };
}
