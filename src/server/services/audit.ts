import { newId } from '../crypto/tokens';
import { auditLog } from '../db/schema';
import type { Db } from '../platform';

export type AuditAction =
  | 'setup.complete'
  | 'demo.enable'
  | 'demo.reset'
  | 'auth.login'
  | 'auth.login_failed'
  | 'auth.logout'
  | 'user.create'
  | 'user.update'
  | 'user.disable'
  | 'member.add'
  | 'member.update'
  | 'member.remove'
  | 'folder.create'
  | 'folder.delete'
  | 'message.send'
  | 'message.send_failed'
  | 'provider.create'
  | 'provider.delete'
  | 'settings.update'
  | 'inbound.create'
  | 'mailbox.update'
  | 'mailbox.create'
  | 'mailbox.delete'
  | 'domain.create'
  | 'domain.update'
  | 'domain.delete'
  | 'user.enable'
  | 'user.password_reset'
  | 'account.update'
  | 'account.password_change'
  | 'inbound.delete'
  | 'message.move';

export interface AuditEntry {
  actorUserId: string | null;
  action: AuditAction;
  mailboxId?: string | null;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

/** Returns the insert as a batchable query, so it commits atomically with the change it records. */
export function auditQuery(db: Db, entry: AuditEntry) {
  return db.insert(auditLog).values({
    id: newId('aud'),
    actorUserId: entry.actorUserId,
    action: entry.action,
    mailboxId: entry.mailboxId ?? null,
    targetType: entry.targetType ?? null,
    targetId: entry.targetId ?? null,
    metadata: entry.metadata ?? null,
    ip: entry.ip ?? null,
  });
}

export async function audit(db: Db, entry: AuditEntry): Promise<void> {
  await auditQuery(db, entry);
}
