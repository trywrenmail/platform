import { and, asc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { mailboxMembers, users } from '../db/schema';
import { badRequest, forbidden, HttpError, notFound, parseJson } from '../http';
import { currentUser, requireUser } from '../middleware/auth';
import { auditQuery } from '../services/audit';
import { canEditMembership, requireAccess, resolveAccess } from '../services/permissions';

const perms = z.object({ read: z.boolean(), send: z.boolean(), manage: z.boolean() });

/**
 * Membership of shared mailboxes. Admins and the mailbox's managers can see members;
 * every change goes through canEditMembership and is audited with before/after values.
 */
export const memberRoutes = new Hono<AppEnv>()
  .use('*', requireUser)

  .get('/:id/members', async (c) => {
    const { db } = c.get('platform');
    const actor = currentUser(c);
    const { mailbox, access } = await requireAccess(db, actor, c.req.param('id'), 'manage');
    if (mailbox.kind !== 'shared') throw badRequest('personal_mailbox');
    const rows = await db
      .select({ m: mailboxMembers, u: users })
      .from(mailboxMembers)
      .innerJoin(users, eq(users.id, mailboxMembers.userId))
      .where(and(eq(mailboxMembers.mailboxId, mailbox.id), isNull(users.disabledAt)))
      .orderBy(asc(users.name));
    return c.json(
      rows.map(({ m, u }) => {
        const effective = resolveAccess(u, mailbox, m);
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          handle: u.handle,
          role: u.role,
          permissions: effective,
          editable: canEditMembership(actor, access, {
            targetUserId: u.id,
            grantsManage: false,
            targetManages: effective.manage,
          }),
          addedAt: m.createdAt.toISOString(),
        };
      }),
    );
  })

  /** Add or change a member (upsert). */
  .put('/:id/members/:userId', async (c) => {
    const platform = c.get('platform');
    const { db } = platform;
    const actor = currentUser(c);
    const { mailbox, access } = await requireAccess(db, actor, c.req.param('id'), 'manage');
    if (mailbox.kind !== 'shared') throw badRequest('personal_mailbox');
    const next = await parseJson(c, perms);
    if (!next.read && !next.send && !next.manage) {
      throw badRequest('invalid_input', 'grant at least one permission, or remove the member');
    }

    const [target] = await db
      .select()
      .from(users)
      .where(eq(users.id, c.req.param('userId')));
    if (!target || target.disabledAt) throw notFound();
    if (next.manage && target.role === 'user') {
      throw new HttpError(400, 'not_a_manager', 'Only managers and admins can manage mailboxes.');
    }

    const [existing] = await db
      .select()
      .from(mailboxMembers)
      .where(and(eq(mailboxMembers.mailboxId, mailbox.id), eq(mailboxMembers.userId, target.id)));
    const before = existing
      ? { read: existing.canRead, send: existing.canSend, manage: existing.canManage }
      : null;
    const allowed = canEditMembership(actor, access, {
      targetUserId: target.id,
      grantsManage: next.manage && !before?.manage,
      targetManages: resolveAccess(target, mailbox, existing).manage,
    });
    if (!allowed) throw forbidden('membership_change_not_allowed');

    const values = { canRead: next.read, canSend: next.send, canManage: next.manage };
    await db.batch([
      db
        .insert(mailboxMembers)
        .values({ mailboxId: mailbox.id, userId: target.id, addedBy: actor.id, ...values })
        .onConflictDoUpdate({
          target: [mailboxMembers.mailboxId, mailboxMembers.userId],
          set: values,
        }),
      auditQuery(db, {
        actorUserId: actor.id,
        action: before ? 'member.update' : 'member.add',
        mailboxId: mailbox.id,
        targetType: 'user',
        targetId: target.id,
        metadata: { user: target.email, before, after: next },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true }, before ? 200 : 201);
  })

  .delete('/:id/members/:userId', async (c) => {
    const platform = c.get('platform');
    const { db } = platform;
    const actor = currentUser(c);
    const { mailbox, access } = await requireAccess(db, actor, c.req.param('id'), 'manage');
    if (mailbox.kind !== 'shared') throw badRequest('personal_mailbox');
    const [row] = await db
      .select({ m: mailboxMembers, u: users })
      .from(mailboxMembers)
      .innerJoin(users, eq(users.id, mailboxMembers.userId))
      .where(
        and(
          eq(mailboxMembers.mailboxId, mailbox.id),
          eq(mailboxMembers.userId, c.req.param('userId')),
        ),
      );
    if (!row) throw notFound();
    const allowed = canEditMembership(actor, access, {
      targetUserId: row.u.id,
      grantsManage: false,
      targetManages: resolveAccess(row.u, mailbox, row.m).manage,
    });
    if (!allowed) throw forbidden('membership_change_not_allowed');

    await db.batch([
      db
        .delete(mailboxMembers)
        .where(and(eq(mailboxMembers.mailboxId, mailbox.id), eq(mailboxMembers.userId, row.u.id))),
      auditQuery(db, {
        actorUserId: actor.id,
        action: 'member.remove',
        mailboxId: mailbox.id,
        targetType: 'user',
        targetId: row.u.id,
        metadata: {
          user: row.u.email,
          before: { read: row.m.canRead, send: row.m.canSend, manage: row.m.canManage },
        },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  });
