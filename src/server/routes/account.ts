import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { hashPassword, verifyPassword } from '../crypto/password';
import { mailboxes, sessions, users } from '../db/schema';
import { HttpError, parseJson } from '../http';
import { currentUser, requireRole, requireUser } from '../middleware/auth';
import { auditQuery } from '../services/audit';
import { hitRateLimit } from '../services/rate-limit';
import { passwordSchema } from '../services/users';

export const accountRoutes = new Hono<AppEnv>()
  .use('*', requireUser)

  .patch('/', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const { name } = await parseJson(c, z.object({ name: z.string().trim().min(1).max(100) }));
    await platform.db.batch([
      platform.db.update(users).set({ name }).where(eq(users.id, user.id)),
      platform.db
        .update(mailboxes)
        .set({ displayName: name })
        .where(and(eq(mailboxes.ownerUserId, user.id), eq(mailboxes.kind, 'personal'))),
      auditQuery(platform.db, {
        actorUserId: user.id,
        action: 'account.update',
        targetType: 'user',
        targetId: user.id,
        metadata: { name },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  })

  /** Requires the current password; signs out every other session afterwards. */
  .post('/password', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const input = await parseJson(
      c,
      z.object({ current: z.string().min(1).max(256), next: passwordSchema }),
    );
    const limit = await hitRateLimit(platform.db, `password:${user.id}`, 10, 15 * 60 * 1000);
    if (!limit.allowed) throw new HttpError(429, 'too_many_attempts');
    if (!user.passwordHash || !(await verifyPassword(input.current, user.passwordHash)).ok) {
      throw new HttpError(400, 'wrong_password');
    }
    const keep = c.get('sessionId') ?? '';
    await platform.db.batch([
      platform.db
        .update(users)
        .set({ passwordHash: await hashPassword(input.next) })
        .where(eq(users.id, user.id)),
      platform.db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.id, keep))),
      auditQuery(platform.db, {
        actorUserId: user.id,
        action: 'account.password_change',
        targetType: 'user',
        targetId: user.id,
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  });

/** People a manager can add to a mailbox. Names and addresses only, no roles beyond display. */
export const userDirectoryRoutes = new Hono<AppEnv>()
  .use('*', requireRole('admin', 'manager'))
  .get('/', async (c) => {
    const rows = await c
      .get('platform')
      .db.select({
        id: users.id,
        name: users.name,
        email: users.email,
        handle: users.handle,
        role: users.role,
      })
      .from(users)
      .where(isNull(users.disabledAt))
      .orderBy(asc(users.name));
    return c.json(rows);
  });
