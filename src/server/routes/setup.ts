import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { parseJson } from '../http';
import { setSessionCookie } from '../middleware/auth';
import { createSession } from '../services/sessions';
import { completeSetup, ensureSetupToken } from '../services/setup';
import { newUserSchema } from '../services/users';

const setupSchema = newUserSchema.extend({ token: z.string().min(1).max(200) });

export const setupRoutes = new Hono<AppEnv>()
  .get('/status', async (c) => {
    // Also makes sure a token exists and has been logged for the operator.
    const token = await ensureSetupToken(c.get('platform'));
    return c.json({ needsSetup: token !== null });
  })
  .post('/', async (c) => {
    const platform = c.get('platform');
    const input = await parseJson(c, setupSchema);
    const ip = platform.clientIp(c);
    const { userId } = await completeSetup(platform, input, ip);
    const { token, expiresAt } = await createSession(platform.db, userId, {
      ip,
      userAgent: c.req.header('user-agent'),
    });
    setSessionCookie(c, token, expiresAt);
    return c.json({ ok: true }, 201);
  });
