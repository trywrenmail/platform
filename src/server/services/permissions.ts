import { and, eq, or } from 'drizzle-orm';
import { mailboxes, mailboxMembers, type Role } from '../db/schema';
import { forbidden, notFound } from '../http';
import type { Db } from '../platform';

export type Permission = 'read' | 'send' | 'manage';
export interface Access {
  read: boolean;
  send: boolean;
  manage: boolean;
}

export interface Actor {
  id: string;
  role: Role;
}

type MailboxRow = typeof mailboxes.$inferSelect;
type MemberRow = typeof mailboxMembers.$inferSelect;

const NONE: Access = { read: false, send: false, manage: false };

/**
 * The single source of truth for mailbox permissions. Every route that touches a mailbox
 * goes through requireAccess(), so the UI never decides what a user may do.
 *
 * - Owner of a personal mailbox: everything.
 * - Member of a mailbox: the read/send/manage flags on their membership. `manage` only
 *   counts for admins and managers, so demoting a manager revokes it everywhere at once.
 * - Admin on a shared mailbox: manage (members, folders, signature) even without a
 *   membership. Reading or sending still needs a membership, which an admin can grant
 *   themselves; that grant is audited. Admins get nothing on other users' personal mailboxes.
 */
export function resolveAccess(
  actor: Actor,
  mailbox: MailboxRow,
  member?: MemberRow | null,
): Access {
  if (mailbox.kind === 'personal') {
    return mailbox.ownerUserId === actor.id ? { read: true, send: true, manage: true } : NONE;
  }
  const canHoldManage = actor.role === 'admin' || actor.role === 'manager';
  return {
    read: member?.canRead ?? false,
    send: member?.canSend ?? false,
    manage: actor.role === 'admin' || (canHoldManage && (member?.canManage ?? false)),
  };
}

export const hasAny = (a: Access) => a.read || a.send || a.manage;

export async function getAccess(
  db: Db,
  actor: Actor,
  mailboxId: string,
): Promise<{ mailbox: MailboxRow; access: Access } | null> {
  const [row] = await db
    .select({ mailbox: mailboxes, member: mailboxMembers })
    .from(mailboxes)
    .leftJoin(
      mailboxMembers,
      and(eq(mailboxMembers.mailboxId, mailboxes.id), eq(mailboxMembers.userId, actor.id)),
    )
    .where(eq(mailboxes.id, mailboxId))
    .limit(1);
  if (!row) return null;
  return { mailbox: row.mailbox, access: resolveAccess(actor, row.mailbox, row.member) };
}

/**
 * Throws 404 when the actor has no access at all (so mailbox ids can't be probed),
 * 403 when they can see the mailbox but lack this permission.
 */
export async function requireAccess(
  db: Db,
  actor: Actor,
  mailboxId: string,
  permission: Permission,
): Promise<{ mailbox: MailboxRow; access: Access }> {
  const result = await getAccess(db, actor, mailboxId);
  if (!result || !hasAny(result.access)) throw notFound();
  if (!result.access[permission]) throw forbidden(`missing_${permission}_permission`);
  return result;
}

/** Mailboxes shown in the sidebar: owned, or with any membership flag. */
export async function listAccessibleMailboxes(db: Db, actor: Actor) {
  const rows = await db
    .select({ mailbox: mailboxes, member: mailboxMembers })
    .from(mailboxes)
    .leftJoin(
      mailboxMembers,
      and(eq(mailboxMembers.mailboxId, mailboxes.id), eq(mailboxMembers.userId, actor.id)),
    )
    .where(or(eq(mailboxes.ownerUserId, actor.id), eq(mailboxMembers.userId, actor.id)));
  return rows
    .map((r) => ({ mailbox: r.mailbox, access: resolveAccess(actor, r.mailbox, r.member) }))
    .filter((r) => hasAny(r.access))
    .sort((a, b) =>
      a.mailbox.kind === b.mailbox.kind
        ? a.mailbox.displayName.localeCompare(b.mailbox.displayName)
        : a.mailbox.kind === 'personal'
          ? -1
          : 1,
    );
}

/**
 * Who may change a membership. Admins: anything. Managers, only on mailboxes they manage:
 * - never their own membership (no self-escalation or accidental lock-out)
 * - never grant `manage` (only admins create managers)
 * - never touch a member who currently manages the mailbox (no removing or demoting peers)
 */
export function canEditMembership(
  actor: Actor,
  actorAccess: Access,
  change: { targetUserId: string; grantsManage: boolean; targetManages: boolean },
): boolean {
  if (actor.role === 'admin') return true;
  if (!actorAccess.manage) return false;
  if (change.targetUserId === actor.id) return false;
  if (change.targetManages) return false;
  return !change.grantsManage;
}
