import { and, eq, sql } from 'drizzle-orm';
import type { MessageSummary } from '../../shared/types';
import { newId } from '../crypto/tokens';
import { type Address, type FromNameMode, folders, messages, threads } from '../db/schema';
import { HttpError } from '../http';
import {
  assertHeaderSafe,
  buildReferences,
  HeaderError,
  newMessageId,
  normalizeSubject,
  snippetOf,
} from '../mail/headers';
import { type MailTransport, TransportError } from '../mail/types';
import type { Platform } from '../platform';
import { auditQuery } from './audit';
import { deliverDemoCopies, getDemoState } from './demo';
import { toMessageSummary } from './dto';
import { type Actor, requireAccess } from './permissions';
import { loadProviderTransport, resolveProviderId } from './providers';

export const MAX_RECIPIENTS = 100;

/**
 * The display name on outgoing mail. Shared mailboxes can show who on the team wrote the
 * message ("Taylor Brooks (Support)"); the address is always the mailbox's own.
 */
export function fromDisplayName(
  mailbox: { kind: 'personal' | 'shared'; displayName: string; fromNameMode: FromNameMode },
  userName: string,
): string {
  if (mailbox.kind === 'shared' && mailbox.fromNameMode === 'user_and_mailbox') {
    return `${userName} (${mailbox.displayName})`;
  }
  return mailbox.displayName;
}

export interface SendInput {
  fromMailboxId: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  /** id of the Wren message being replied to */
  inReplyTo?: string;
}

const addr = (address: string): Address => ({ address: address.trim().toLowerCase() });

/**
 * Sends as a mailbox the actor may send from. Order matters:
 *   1. permission and input checks (nothing stored yet)
 *   2. message stored as `queued` in Sent, thread updated, send audited: one atomic batch
 *   3. provider call, then status set to `sent` or `failed`
 * so every attempt is visible in Sent and the audit log, including failures.
 */
export async function sendMessage(
  platform: Platform,
  actor: Actor & { name: string },
  input: SendInput,
  ip?: string,
): Promise<MessageSummary> {
  const { db } = platform;
  const { mailbox } = await requireAccess(db, actor, input.fromMailboxId, 'send');

  const to = input.to.map(addr);
  const cc = input.cc.map(addr);
  const bcc = input.bcc.map(addr);
  if (to.length + cc.length + bcc.length > MAX_RECIPIENTS) {
    throw new HttpError(400, 'too_many_recipients');
  }
  const fromName = fromDisplayName(mailbox, actor.name);
  try {
    assertHeaderSafe(input.subject, 'subject');
    assertHeaderSafe(fromName, 'sender name');
  } catch (err) {
    if (err instanceof HeaderError) throw new HttpError(400, 'invalid_header', err.message);
    throw err;
  }

  // Replying: the parent must be readable by the actor (any mailbox they can read).
  let parent: typeof messages.$inferSelect | undefined;
  if (input.inReplyTo) {
    [parent] = await db.select().from(messages).where(eq(messages.id, input.inReplyTo)).limit(1);
    if (!parent) throw new HttpError(404, 'not_found');
    await requireAccess(db, actor, parent.mailboxId, 'read');
  }

  // Demo visitors' mail never reaches a provider (see services/demo.ts).
  const demo = await getDemoState(db);
  const simulated = demo !== null && !demo.preserved.mailboxes.includes(mailbox.id);
  let providerId: string | null = null;
  let transport: MailTransport | null = null;
  if (!simulated) {
    providerId = await resolveProviderId(platform, mailbox);
    if (!providerId) throw new HttpError(409, 'no_provider');
    ({ transport } = await loadProviderTransport(platform, providerId));
  }

  const [sent] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.mailboxId, mailbox.id), eq(folders.systemKind, 'sent')));
  if (!sent) throw new Error(`mailbox ${mailbox.id} has no Sent folder`);

  const id = newId('msg');
  const now = new Date();
  const messageId = newMessageId(mailbox.address);
  const references = parent ? buildReferences(parent.references, parent.messageIdHdr) : [];
  const snippet = snippetOf(input.text);
  const sameThread = parent !== undefined && parent.mailboxId === mailbox.id;
  const threadId = sameThread && parent ? parent.threadId : newId('thr');
  const from: Address = { name: fromName, address: mailbox.address };

  await db.batch([
    sameThread
      ? db
          .update(threads)
          .set({
            lastMessageAt: now,
            messageCount: sql`${threads.messageCount} + 1`,
            snippet,
          })
          .where(eq(threads.id, threadId))
      : db.insert(threads).values({
          id: threadId,
          mailboxId: mailbox.id,
          subjectNorm: normalizeSubject(input.subject),
          lastMessageAt: now,
          messageCount: 1,
          snippet,
        }),
    db.insert(messages).values({
      id,
      mailboxId: mailbox.id,
      threadId,
      folderId: sent.id,
      direction: 'out',
      status: 'queued',
      messageIdHdr: messageId,
      inReplyTo: parent?.messageIdHdr ?? null,
      references: references.join(' ') || null,
      fromAddr: from.address,
      fromName: from.name ?? null,
      to,
      cc,
      bcc,
      subject: input.subject,
      snippet,
      textBody: input.text,
      size: input.text.length,
      isRead: true,
      sentByUserId: actor.id,
      date: now,
    }),
    auditQuery(db, {
      actorUserId: actor.id,
      action: 'message.send',
      mailboxId: mailbox.id,
      targetType: 'message',
      targetId: id,
      metadata: {
        from: mailbox.address,
        to: to.map((a) => a.address),
        cc: cc.map((a) => a.address),
        bccCount: bcc.length,
        subject: input.subject.slice(0, 200),
        providerId: providerId ?? 'demo',
      },
      ip,
    }),
  ]);

  let status: 'sent' | 'failed' = 'sent';
  let error: string | null = null;
  let providerMessageId: string | null = null;
  if (transport) {
    try {
      const result = await transport.send({
        from,
        to,
        cc,
        bcc,
        subject: input.subject,
        text: input.text,
        messageId,
        inReplyTo: parent?.messageIdHdr,
        references,
        idempotencyKey: id,
      });
      providerMessageId = result.providerMessageId ?? null;
    } catch (err) {
      status = 'failed';
      error = err instanceof TransportError ? err.message : 'Unexpected error while sending';
      if (!(err instanceof TransportError)) console.error('[wren] send failed', err);
    }
  }

  const queries = [
    db.update(messages).set({ status, error, providerMessageId }).where(eq(messages.id, id)),
  ] as const;
  if (status === 'failed') {
    await db.batch([
      ...queries,
      auditQuery(db, {
        actorUserId: actor.id,
        action: 'message.send_failed',
        mailboxId: mailbox.id,
        targetType: 'message',
        targetId: id,
        metadata: { error },
        ip,
      }),
    ]);
    throw new HttpError(502, 'send_failed', error ?? undefined);
  }
  await db.batch(queries);

  const [row] = await db.select().from(messages).where(eq(messages.id, id));
  if (!row) throw new Error('sent message vanished');
  if (simulated && demo) await deliverDemoCopies(platform, demo, row);
  return toMessageSummary(row, sent, { id: actor.id, name: actor.name });
}
