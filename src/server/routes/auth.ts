import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { dummyPasswordHash, hashPassword, verifyPassword } from '../crypto/password';
import { users } from '../db/schema';
import { HttpError, parseJson } from '../http';
import { clearSessionCookie, currentUser, requireUser, setSessionCookie } from '../middleware/auth';
import { audit } from '../services/audit';
import { getDemoState } from '../services/demo';
import { toCurrentUser } from '../services/dto';
import { loadMailboxSummaries } from '../services/mailboxes';
import { hitRateLimit, resetRateLimit } from '../services/rate-limit';
import { createSession, revokeSession } from '../services/sessions';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254),
  password: z.string().min(1).max(256),
});

const WINDOW_MS = 15 * 60 * 1000;
const PER_ACCOUNT = 10;
const PER_IP = 50;

export const authRoutes = new Hono<AppEnv>()
  .post('/login', async (c) => {
    const platform = c.get('platform');
    const { db } = platform;
    const { email, password } = await parseJson(c, loginSchema);
    const ip = platform.clientIp(c);

    // Both limits are counted before checking the password, so guesses cost the same either way.
    // Demo accounts skip the per-account limit: their password is public, and a visitor
    // could otherwise lock everyone out of the demo with ten wrong guesses.
    const demo = await getDemoState(db);
    const isDemoAccount = demo?.accounts.some((a) => a.email === email) ?? false;
    const [byAccount, byIp] = await Promise.all([
      isDemoAccount
        ? { allowed: true, retryAfterSec: 0 }
        : hitRateLimit(db, `login:acct:${email}`, PER_ACCOUNT, WINDOW_MS),
      ip
        ? hitRateLimit(db, `login:ip:${ip}`, PER_IP, WINDOW_MS)
        : { allowed: true, retryAfterSec: 0 },
    ]);
    if (!byAccount.allowed || !byIp.allowed) {
      c.header('Retry-After', String(Math.max(byAccount.retryAfterSec, byIp.retryAfterSec)));
      throw new HttpError(429, 'too_many_attempts');
    }

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const result = await verifyPassword(
      password,
      user?.passwordHash ?? (await dummyPasswordHash()),
    );
    if (!user?.passwordHash || user.disabledAt || !result.ok) {
      if (user) {
        await audit(db, { actorUserId: user.id, action: 'auth.login_failed', ip });
      }
      throw new HttpError(401, 'invalid_credentials');
    }

    await resetRateLimit(db, `login:acct:${email}`);
    await db
      .update(users)
      .set({
        lastLoginAt: new Date(),
        ...(result.needsRehash ? { passwordHash: await hashPassword(password) } : {}),
      })
      .where(eq(users.id, user.id));
    const { token, expiresAt } = await createSession(db, user.id, {
      ip,
      userAgent: c.req.header('user-agent'),
    });
    await audit(db, { actorUserId: user.id, action: 'auth.login', ip });
    setSessionCookie(c, token, expiresAt);
    return c.json({ ok: true });
  })
  .post('/logout', async (c) => {
    const sessionId = c.get('sessionId');
    if (sessionId) await revokeSession(c.get('platform').db, sessionId);
    clearSessionCookie(c);
    return c.json({ ok: true });
  })
  .get('/me', requireUser, async (c) => {
    const user = currentUser(c);
    return c.json({
      user: toCurrentUser(user),
      mailboxes: await loadMailboxSummaries(c.get('platform').db, user),
    });
  });
