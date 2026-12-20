import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { newId } from '../crypto/tokens';
import { attachments, folders, mailboxes, messages, threads } from '../db/schema';
import { normalizeSubject, snippetOf } from '../mail/headers';
import { type ParsedMessage, parseRaw } from '../mail/parse';
import type { Platform } from '../platform';

/** Inbound size cap. Above this the message is refused rather than partially stored. */
export const MAX_RAW_BYTES = 25 * 1024 * 1024;
/** HTML bodies above this are kept in blob storage instead of the database row. */
const INLINE_HTML_MAX = 256 * 1024;
const SUBJECT_THREAD_WINDOW_MS = 30 * 24 * 3600_000;

export type InboundSource = 'resend' | 'cf_email' | 'imap' | 'test';

export interface IngestInput {
  raw: Uint8Array;
  source: InboundSource;
  /** envelope recipients; used to find mailboxes when mailboxId is not given */
  recipients?: string[];
  /** deliver straight to this mailbox (IMAP sources belong to one mailbox) */
  mailboxId?: string;
}

export interface IngestResult {
  delivered: { mailboxId: string; messageId: string; duplicate: boolean }[];
  /** recipients that matched no mailbox */
  unmatched: string[];
}

export class IngestError extends Error {
  constructor(readonly code: 'too_large' | 'unparseable') {
    super(code);
  }
}

/** `sales+newsletter@acme.com` → `sales@acme.com` */
export function canonicalAddress(address: string): string {
  const a = address.trim().toLowerCase().replace(/^<|>$/g, '');
  const at = a.lastIndexOf('@');
  if (at < 0) return a;
  const local = a.slice(0, at).split('+')[0];
  return `${local}${a.slice(at)}`;
}

async function findThread(
  platform: Platform,
  mailboxId: string,
  parsed: ParsedMessage,
): Promise<string | null> {
  const { db } = platform;
  // 1. In-Reply-To, then References from newest to oldest
  const ids = [parsed.inReplyTo, ...[...parsed.references].reverse()].filter((x): x is string =>
    Boolean(x),
  );
  if (ids.length) {
    const rows = await db
      .select({ threadId: messages.threadId, hdr: messages.messageIdHdr })
      .from(messages)
      .where(and(eq(messages.mailboxId, mailboxId), inArray(messages.messageIdHdr, ids)));
    for (const id of ids) {
      const hit = rows.find((r) => r.hdr === id);
      if (hit) return hit.threadId;
    }
  }
  // 2. Fallback for clients that drop headers: a "Re:" subject matching a recent thread
  const norm = normalizeSubject(parsed.subject);
  const isReply = norm !== parsed.subject.trim().toLowerCase();
  if (isReply && norm) {
    const [t] = await db
      .select({ id: threads.id })
      .from(threads)
      .where(
        and(
          eq(threads.mailboxId, mailboxId),
          eq(threads.subjectNorm, norm),
          gt(threads.lastMessageAt, new Date(Date.now() - SUBJECT_THREAD_WINDOW_MS)),
        ),
      )
      .orderBy(desc(threads.lastMessageAt))
      .limit(1);
    if (t) return t.id;
  }
  return null;
}

async function resolveTargets(platform: Platform, input: IngestInput) {
  const { db } = platform;
  if (input.mailboxId) {
    const rows = await db.select().from(mailboxes).where(eq(mailboxes.id, input.mailboxId));
    return { targets: rows, unmatched: [] as string[] };
  }
  const wanted = [...new Set((input.recipients ?? []).map(canonicalAddress))];
  if (!wanted.length) return { targets: [], unmatched: [] };
  const rows = await db.select().from(mailboxes).where(inArray(mailboxes.address, wanted));
  const found = new Set(rows.map((r) => r.address));
  return { targets: rows, unmatched: wanted.filter((w) => !found.has(w)) };
}

/**
 * The single inbound pipeline. Every source (Resend webhook, Cloudflare Email Routing,
 * IMAP) hands over raw MIME bytes plus recipients, and everything else happens here:
 * parse → find mailboxes → dedupe by Message-ID → thread → store blobs → insert rows.
 *
 * Idempotent: redelivery of the same message to the same mailbox is reported as a
 * duplicate, which makes webhook retries and IMAP re-polls safe.
 */
export async function ingestRaw(platform: Platform, input: IngestInput): Promise<IngestResult> {
  if (input.raw.byteLength > MAX_RAW_BYTES) throw new IngestError('too_large');
  const { db, storage } = platform;

  const { targets, unmatched } = await resolveTargets(platform, input);
  if (!targets.length) return { delivered: [], unmatched };

  let parsed: ParsedMessage;
  try {
    parsed = await parseRaw(input.raw);
  } catch {
    throw new IngestError('unparseable');
  }

  const delivered: IngestResult['delivered'] = [];
  for (const mailbox of targets) {
    const [existing] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.mailboxId, mailbox.id), eq(messages.messageIdHdr, parsed.messageId)))
      .limit(1);
    if (existing) {
      delivered.push({ mailboxId: mailbox.id, messageId: existing.id, duplicate: true });
      continue;
    }

    const folderKind = parsed.spam ? 'spam' : 'inbox';
    const [folder] = await db
      .select()
      .from(folders)
      .where(and(eq(folders.mailboxId, mailbox.id), eq(folders.systemKind, folderKind)));
    if (!folder) throw new Error(`mailbox ${mailbox.id} has no ${folderKind} folder`);

    const id = newId('msg');
    const prefix = `mbx/${mailbox.id}/${id}`;
    const existingThread = await findThread(platform, mailbox.id, parsed);
    const threadId = existingThread ?? newId('thr');
    const snippet = snippetOf(parsed.searchText);

    // Blobs first: if the DB write below fails, an orphaned blob is harmless; a row
    // pointing at a missing blob is not.
    await storage.put(`${prefix}/raw.eml`, input.raw, { contentType: 'message/rfc822' });
    let htmlKey: string | null = null;
    if (parsed.html && parsed.html.length > INLINE_HTML_MAX) {
      htmlKey = `${prefix}/body.html`;
      await storage.put(htmlKey, new TextEncoder().encode(parsed.html), {
        contentType: 'text/html; charset=utf-8',
      });
    }
    const attachmentRows = [];
    for (const a of parsed.attachments) {
      const attId = newId('att');
      const key = `${prefix}/att/${attId}`;
      await storage.put(key, a.content, { contentType: a.contentType });
      attachmentRows.push({
        id: attId,
        messageId: id,
        filename: a.filename,
        contentType: a.contentType,
        size: a.size,
        contentId: a.contentId,
        isInline: a.inline,
        storageKey: key,
      });
    }

    try {
      await db.batch([
        existingThread
          ? db
              .update(threads)
              .set({
                lastMessageAt: sql`max(${threads.lastMessageAt}, ${parsed.date.getTime()})`,
                messageCount: sql`${threads.messageCount} + 1`,
                snippet,
              })
              .where(eq(threads.id, threadId))
          : db.insert(threads).values({
              id: threadId,
              mailboxId: mailbox.id,
              subjectNorm: normalizeSubject(parsed.subject),
              lastMessageAt: parsed.date,
              messageCount: 1,
              snippet,
            }),
        db.insert(messages).values({
          id,
          mailboxId: mailbox.id,
          threadId,
          folderId: folder.id,
          direction: 'in',
          status: 'received',
          messageIdHdr: parsed.messageId,
          inReplyTo: parsed.inReplyTo,
          references: parsed.references.join(' ') || null,
          fromAddr: parsed.from.address,
          fromName: parsed.from.name ?? null,
          to: parsed.to,
          cc: parsed.cc,
          replyTo: parsed.replyTo,
          subject: parsed.subject,
          snippet,
          textBody: parsed.text ?? (parsed.html ? parsed.searchText : null),
          htmlBody: htmlKey ? null : parsed.html,
          htmlKey,
          rawKey: `${prefix}/raw.eml`,
          size: input.raw.byteLength,
          hasAttachments: parsed.attachments.some((a) => !a.inline),
          date: parsed.date,
        }),
        ...(attachmentRows.length ? [db.insert(attachments).values(attachmentRows)] : []),
      ]);
      delivered.push({ mailboxId: mailbox.id, messageId: id, duplicate: false });
    } catch (err) {
      // A concurrent delivery of the same message won the unique (mailbox, Message-ID) race.
      const [dup] = await db
        .select({ id: messages.id })
        .from(messages)
        .where(
          and(eq(messages.mailboxId, mailbox.id), eq(messages.messageIdHdr, parsed.messageId)),
        );
      if (!dup) throw err;
      delivered.push({ mailboxId: mailbox.id, messageId: dup.id, duplicate: true });
    }
  }
  return { delivered, unmatched };
}
