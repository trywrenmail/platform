import { Hono } from 'hono';
import type { AppEnv } from '../app';
import { verifySvix } from '../mail/svix';
import { TransportError } from '../mail/types';
import { getResendInbound, handleResendEvent } from '../services/inbound';
import { IngestError } from '../services/ingest';

const MAX_BODY = 256 * 1024;

/**
 * Unauthenticated by session: these are called by mail providers and authenticated by
 * signature instead. Mounted before the CSRF and session middleware.
 */
export const webhookRoutes = new Hono<AppEnv>().post('/resend', async (c) => {
  const platform = c.get('platform');
  const config = await getResendInbound(platform);
  if (!config) return c.json({ error: 'not_configured' }, 404);

  if (Number(c.req.header('content-length') ?? 0) > MAX_BODY) {
    return c.json({ error: 'payload_too_large' }, 413);
  }
  // Verify against the exact bytes received, before parsing anything.
  const body = await c.req.text();
  if (body.length > MAX_BODY) return c.json({ error: 'payload_too_large' }, 413);
  const check = await verifySvix(
    config.secret,
    {
      id: c.req.header('svix-id'),
      timestamp: c.req.header('svix-timestamp'),
      signature: c.req.header('svix-signature'),
    },
    body,
  );
  if (!check.ok) return c.json({ error: 'invalid_signature' }, 401);

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return c.json({ error: 'invalid_json' }, 400);
  }

  try {
    const result = await handleResendEvent(platform, config, payload);
    return c.json({ ok: true, ...result });
  } catch (err) {
    // 4xx stops Resend retrying (the message can never be ingested); 5xx asks for a retry.
    if (err instanceof IngestError) return c.json({ error: err.code }, 422);
    if (err instanceof TransportError) {
      platform.log(`[wren] resend inbound: ${err.message}`);
      return c.json({ error: 'upstream_error' }, 502);
    }
    throw err;
  }
});
