import { and, eq, gt, lt } from 'drizzle-orm';
import { newToken, sha256 } from '../crypto/tokens';
import { sessions, users } from '../db/schema';
import type { Db } from '../platform';

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Extend a session at most once a day, so reads don't turn into writes on every request. */
const REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

export type SessionUser = typeof users.$inferSelect;

export async function createSession(
  db: Db,
  userId: string,
  meta: { ip?: string; userAgent?: string },
): Promise<{ token: string; expiresAt: Date }> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({
    id: await sha256(token),
    userId,
    expiresAt,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
  });
  return { token, expiresAt };
}

/** Resolves a cookie token to an active, non-disabled user. Only the token hash is stored. */
export async function validateSession(
  db: Db,
  token: string,
): Promise<{ user: SessionUser; sessionId: string; refreshedUntil?: Date } | null> {
  if (!token || token.length > 100) return null;
  const id = await sha256(token);
  const now = Date.now();
  const [row] = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date(now))))
    .limit(1);
  if (!row || row.user.disabledAt) return null;

  let refreshedUntil: Date | undefined;
  if (row.expiresAt.getTime() - now < SESSION_TTL_MS - REFRESH_AFTER_MS) {
    refreshedUntil = new Date(now + SESSION_TTL_MS);
    await db.update(sessions).set({ expiresAt: refreshedUntil }).where(eq(sessions.id, id));
  }
  return { user: row.user, sessionId: id, refreshedUntil };
}

export async function revokeSession(db: Db, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/** Used when a password changes or a user is disabled. */
export async function revokeUserSessions(db: Db, userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function purgeExpiredSessions(db: Db): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
