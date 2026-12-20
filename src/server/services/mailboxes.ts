import { and, eq, inArray, sql } from 'drizzle-orm';
import type { MailboxSummary, SystemFolderKey } from '../../shared/types';
import { folders, messages } from '../db/schema';
import type { Db } from '../platform';
import { toMailboxSummary } from './dto';
import { type Actor, listAccessibleMailboxes } from './permissions';

/** Sidebar data: accessible mailboxes with unread-inbox and draft counts. */
export async function loadMailboxSummaries(db: Db, actor: Actor): Promise<MailboxSummary[]> {
  const list = await listAccessibleMailboxes(db, actor);
  if (list.length === 0) return [];
  const ids = list.map((r) => r.mailbox.id);

  const rows = await db
    .select({
      mailboxId: messages.mailboxId,
      kind: folders.systemKind,
      unread: sql<number>`sum(case when ${messages.isRead} = 0 then 1 else 0 end)`,
      total: sql<number>`count(*)`,
    })
    .from(messages)
    .innerJoin(folders, eq(folders.id, messages.folderId))
    .where(and(inArray(messages.mailboxId, ids), inArray(folders.systemKind, ['inbox', 'drafts'])))
    .groupBy(messages.mailboxId, folders.systemKind);

  const counts = new Map<string, Partial<Record<SystemFolderKey, number>>>();
  for (const r of rows) {
    const c = counts.get(r.mailboxId) ?? {};
    if (r.kind === 'inbox') c.inbox = Number(r.unread);
    if (r.kind === 'drafts') c.drafts = Number(r.total);
    counts.set(r.mailboxId, c);
  }

  // Members with only `send` see the mailbox in the From list, not its counts.
  return list.map(({ mailbox, access }) =>
    toMailboxSummary(mailbox, access, access.read ? counts.get(mailbox.id) : {}),
  );
}
