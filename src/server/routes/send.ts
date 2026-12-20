import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { parseJson } from '../http';
import { currentUser, requireUser } from '../middleware/auth';
import { MAX_RECIPIENTS, sendMessage } from '../services/send';

const recipients = z.array(z.email().max(254)).max(MAX_RECIPIENTS);

const sendInput = z.object({
  fromMailboxId: z.string().min(1).max(64),
  to: recipients.min(1),
  cc: recipients.default([]),
  bcc: recipients.default([]),
  subject: z.string().max(998).default(''),
  text: z.string().max(1_000_000).default(''),
  inReplyTo: z.string().max(64).optional(),
});

export const sendRoutes = new Hono<AppEnv>().use('*', requireUser).post('/', async (c) => {
  const platform = c.get('platform');
  const input = await parseJson(c, sendInput);
  // Send-as is checked inside sendMessage, on the server, before anything is stored.
  const message = await sendMessage(platform, currentUser(c), input, platform.clientIp(c));
  return c.json(message, 201);
});
