import { eq, sql } from 'drizzle-orm';
import { hashPassword } from '../crypto/password';
import { newToken, timingSafeEqualString } from '../crypto/tokens';
import { settings, users } from '../db/schema';
import { HttpError } from '../http';
import type { Platform } from '../platform';
import { auditQuery } from './audit';
import { createUserQueries } from './users';

const TOKEN_KEY = 'setup_token';
let loggedToken: string | undefined;

export async function needsSetup(platform: Platform): Promise<boolean> {
  const [row] = await platform.db.select({ n: sql<number>`count(*)` }).from(users);
  return (row?.n ?? 0) === 0;
}

/**
 * First-run protection: whoever reaches /setup first on a public URL would otherwise
 * become admin. The setup form therefore requires a one-time token that only the operator
 * can see: WREN_SETUP_TOKEN if set, otherwise a random token stored in the DB (so every
 * Worker isolate agrees on it) and printed to the server logs.
 */
export async function ensureSetupToken(platform: Platform): Promise<string | null> {
  if (!(await needsSetup(platform))) return null;
  const fixed = platform.config.setupToken;
  if (fixed) return fixed;

  await platform.db
    .insert(settings)
    .values({ key: TOKEN_KEY, value: newToken() })
    .onConflictDoNothing();
  const [row] = await platform.db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, TOKEN_KEY));
  const token = typeof row?.value === 'string' ? row.value : null;

  if (token && token !== loggedToken) {
    loggedToken = token;
    platform.log(
      `[wren] No users yet. Open the app and use this one-time setup token to create the first admin:\n\n    ${token}\n`,
    );
  }
  return token;
}

export async function completeSetup(
  platform: Platform,
  input: { token: string; name: string; email: string; handle: string; password: string },
  ip?: string,
): Promise<{ userId: string }> {
  const expected = await ensureSetupToken(platform);
  if (!expected) throw new HttpError(409, 'already_set_up');
  if (!timingSafeEqualString(input.token.trim(), expected)) {
    throw new HttpError(403, 'invalid_setup_token');
  }

  const { db } = platform;
  const { userId, mailboxId, queries } = createUserQueries(db, {
    name: input.name,
    email: input.email,
    handle: input.handle,
    passwordHash: await hashPassword(input.password),
    role: 'admin',
  });

  try {
    // The `setup_complete` row can only be inserted once (primary key). If two setups race,
    // the second batch fails on it and the database rolls the whole batch back, so exactly
    // one first admin is ever created. Works the same on D1 and libsql.
    await db.batch([
      db.insert(settings).values({ key: 'setup_complete', value: new Date().toISOString() }),
      ...queries,
      auditQuery(db, {
        actorUserId: userId,
        action: 'setup.complete',
        mailboxId,
        targetType: 'user',
        targetId: userId,
        ip,
      }),
      db.delete(settings).where(eq(settings.key, TOKEN_KEY)),
    ]);
  } catch (err) {
    // Lost a race with a concurrent setup: the whole batch was rolled back.
    if (!(await needsSetup(platform))) throw new HttpError(409, 'already_set_up');
    throw err;
  }
  loggedToken = undefined;
  return { userId };
}
