import type {
  CurrentUser,
  FolderSummary,
  MailboxSummary,
  MessageDetail,
  MessageSummary,
} from '../../shared/types';
import type { attachments, folders, mailboxes, messages, users } from '../db/schema';
import type { Access } from './permissions';

type Folder = typeof folders.$inferSelect;
type Message = typeof messages.$inferSelect;

export function toCurrentUser(u: typeof users.$inferSelect): CurrentUser {
  return {
    id: u.id,
    name: u.name,
    handle: u.handle,
    email: u.email,
    role: u.role,
    avatarUrl: u.avatarUrl,
  };
}

export function toMailboxSummary(
  m: typeof mailboxes.$inferSelect,
  access: Access,
  counts: MailboxSummary['counts'] = {},
): MailboxSummary {
  return {
    id: m.id,
    kind: m.kind,
    address: m.address,
    displayName: m.displayName,
    permissions: access,
    counts,
  };
}

export function toFolderSummary(f: Folder, count: number): FolderSummary {
  return { id: f.id, mailboxId: f.mailboxId, name: f.name, color: f.color ?? '#71717a', count };
}

/** Folder key as the UI addresses it: system kind, or `f:<id>` for custom folders. */
export const folderKey = (f: Pick<Folder, 'id' | 'systemKind'>) => f.systemKind ?? `f:${f.id}`;

export function toMessageSummary(m: Message, folder: Folder): MessageSummary {
  return {
    id: m.id,
    mailboxId: m.mailboxId,
    threadId: m.threadId,
    folder: folderKey(folder),
    from: { name: m.fromName ?? undefined, address: m.fromAddr },
    to: m.to,
    subject: m.subject,
    snippet: m.snippet,
    date: m.date.toISOString(),
    isRead: m.isRead,
    isStarred: m.isStarred,
    status: m.status,
    hasAttachments: m.hasAttachments,
  };
}

export function toMessageDetail(
  m: Message,
  folder: Folder,
  extra: { html: string | null; attachments: (typeof attachments.$inferSelect)[] },
): MessageDetail {
  return {
    ...toMessageSummary(m, folder),
    cc: m.cc,
    replyTo: m.replyTo,
    textBody: m.textBody,
    html: extra.html,
    error: m.error,
    attachments: extra.attachments.map((a) => ({
      id: a.id,
      filename: a.filename,
      contentType: a.contentType,
      size: a.size,
      contentId: a.contentId,
      inline: a.isInline,
    })),
  };
}
