import { eq, sql } from 'drizzle-orm';
import { loginAttempts } from '../db/schema';
import type { Db } from '../platform';

/**
 * Fixed-window counter stored in the DB (Workers have no shared memory between isolates).
 * One upsert per hit; returns whether the caller is still under the limit.
 */
export async function hitRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const cutoff = now - windowMs;
  const [row] = await db
    .insert(loginAttempts)
    .values({ key, windowStart: new Date(now), count: 1 })
    .onConflictDoUpdate({
      target: loginAttempts.key,
      set: {
        count: sql`CASE WHEN ${loginAttempts.windowStart} < ${cutoff} THEN 1 ELSE ${loginAttempts.count} + 1 END`,
        windowStart: sql`CASE WHEN ${loginAttempts.windowStart} < ${cutoff} THEN ${now} ELSE ${loginAttempts.windowStart} END`,
      },
    })
    .returning({ count: loginAttempts.count, windowStart: loginAttempts.windowStart });

  const count = row?.count ?? 1;
  const start = row?.windowStart.getTime() ?? now;
  return {
    allowed: count <= limit,
    retryAfterSec: Math.max(1, Math.ceil((start + windowMs - now) / 1000)),
  };
}

export async function resetRateLimit(db: Db, key: string): Promise<void> {
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
}
