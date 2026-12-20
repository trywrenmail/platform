import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { HttpError, parseJson } from '../http';
import { currentUser, requireUser } from '../middleware/auth';
import { requireAccess } from '../services/permissions';

const sendInput = z.object({
  fromMailboxId: z.string().min(1).max(64),
  to: z.array(z.email()).min(1).max(100),
  cc: z.array(z.email()).max(100).default([]),
  subject: z.string().max(998).default(''),
  text: z.string().max(1_000_000).default(''),
  inReplyTo: z.string().max(64).optional(),
});

export const sendRoutes = new Hono<AppEnv>().use('*', requireUser).post('/', async (c) => {
  const { db } = c.get('platform');
  const input = await parseJson(c, sendInput);
  // Send-as is enforced here, on the server, before anything else happens.
  await requireAccess(db, currentUser(c), input.fromMailboxId, 'send');
  throw new HttpError(501, 'sending_not_configured', 'Outbound providers arrive in the next step.');
});
