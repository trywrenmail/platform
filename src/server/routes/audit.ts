import { and, desc, eq, inArray, lt, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { auditLog, mailboxes, users } from '../db/schema';
import { badRequest, forbidden } from '../http';
import { currentUser, requireUser } from '../middleware/auth';
import { listAccessibleMailboxes, requireAccess } from '../services/permissions';

const query = z.object({
  mailboxId: z.string().max(64).optional(),
  actorId: z.string().max(64).optional(),
  action: z.string().max(64).optional(),
  /** ISO timestamp: entries strictly older than this (for "load more") */
  before: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/**
 * Read-only audit log. Admins see everything. Managers see entries for the mailboxes they
 * manage. Nothing can edit or delete entries: there is no write route.
 */
export const auditRoutes = new Hono<AppEnv>().use('*', requireUser).get('/', async (c) => {
  const { db } = c.get('platform');
  const actor = currentUser(c);
  const parsed = query.safeParse(c.req.query());
  if (!parsed.success) throw badRequest('invalid_query');
  const q = parsed.data;

  const where: SQL[] = [];
  if (actor.role !== 'admin') {
    if (actor.role !== 'manager') throw forbidden();
    if (q.mailboxId) {
      await requireAccess(db, actor, q.mailboxId, 'manage');
      where.push(eq(auditLog.mailboxId, q.mailboxId));
    } else {
      const managed = (await listAccessibleMailboxes(db, actor))
        .filter((m) => m.access.manage)
        .map((m) => m.mailbox.id);
      if (!managed.length) return c.json([]);
      where.push(inArray(auditLog.mailboxId, managed));
    }
  } else if (q.mailboxId) {
    where.push(eq(auditLog.mailboxId, q.mailboxId));
  }
  if (q.actorId) where.push(eq(auditLog.actorUserId, q.actorId));
  if (q.action) where.push(eq(auditLog.action, q.action));
  if (q.before) where.push(lt(auditLog.createdAt, new Date(q.before)));

  const actorUser = alias(users, 'actor');
  const rows = await db
    .select({ a: auditLog, actorName: actorUser.name, address: mailboxes.address })
    .from(auditLog)
    .leftJoin(actorUser, eq(actorUser.id, auditLog.actorUserId))
    .leftJoin(mailboxes, eq(mailboxes.id, auditLog.mailboxId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(q.limit);

  return c.json(
    rows.map(({ a, actorName, address }) => ({
      id: a.id,
      action: a.action,
      actor: a.actorUserId ? { id: a.actorUserId, name: actorName ?? '(deleted user)' } : null,
      mailbox: a.mailboxId && address ? { id: a.mailboxId, address } : null,
      targetType: a.targetType,
      targetId: a.targetId,
      metadata: a.metadata,
      ip: a.ip,
      createdAt: a.createdAt.toISOString(),
    })),
  );
});
