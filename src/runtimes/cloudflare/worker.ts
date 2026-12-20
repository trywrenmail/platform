import { drizzle } from 'drizzle-orm/d1';
import { createApp } from '../../server/app';
import * as schema from '../../server/db/schema';
import { runScheduled } from '../../server/jobs';
import type { Platform } from '../../server/platform';
import { IngestError, ingestRaw, MAX_RAW_BYTES } from '../../server/services/ingest';
import { R2BlobStore } from './r2-store';
import { workerSmtpTransport } from './smtp';

export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  /** secret: root key for encrypting stored credentials (32+ chars) */
  WREN_SECRET_KEY?: string;
  APP_URL?: string;
  WREN_SETUP_TOKEN?: string;
}

class ConfigError extends Error {}

function platformFor(env: Env, ctx: ExecutionContext): Platform {
  const secretKey = env.WREN_SECRET_KEY?.trim();
  if (!secretKey || secretKey.length < 32) {
    throw new ConfigError(
      'WREN_SECRET_KEY is missing or shorter than 32 characters. Set it with: wrangler secret put WREN_SECRET_KEY',
    );
  }
  return {
    runtime: 'cloudflare',
    db: drizzle(env.DB, { schema }),
    storage: new R2BlobStore(env.BUCKET),
    config: {
      appUrl: env.APP_URL?.trim() || undefined,
      secretKey,
      setupToken: env.WREN_SETUP_TOKEN?.trim() || undefined,
    },
    waitUntil: (p) => ctx.waitUntil(p),
    // Cloudflare sets this header itself; clients cannot spoof it.
    clientIp: (c) => c.req.header('cf-connecting-ip'),
    log: (message) => console.log(message),
    smtp: workerSmtpTransport,
    // IMAP needs long-lived connections; not supported on Workers.
    imap: undefined,
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Static assets are served before the Worker runs (see wrangler.toml run_worker_first);
    // anything else that reaches us outside /api is handed back to the assets binding.
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    let platform: Platform;
    try {
      platform = platformFor(env, ctx);
    } catch (err) {
      if (err instanceof ConfigError) {
        console.error(`[wren] ${err.message}`);
        return Response.json({ error: 'misconfigured', message: err.message }, { status: 500 });
      }
      throw err;
    }
    return createApp(platform).fetch(request, env, ctx);
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runScheduled(platformFor(env, ctx)));
  },

  /**
   * Cloudflare Email Routing → this Worker. Unknown recipients are rejected (5xx) so the
   * sender gets a bounce instead of mail silently disappearing. Other errors are thrown,
   * which makes Cloudflare report a temporary failure so the sender retries.
   */
  async email(message, env, ctx) {
    if (message.rawSize > MAX_RAW_BYTES) {
      message.setReject('Message too large');
      return;
    }
    const raw = new Uint8Array(await new Response(message.raw).arrayBuffer());
    try {
      const result = await ingestRaw(platformFor(env, ctx), {
        raw,
        recipients: [message.to],
        source: 'cf_email',
      });
      if (result.delivered.length === 0) message.setReject('Unknown recipient');
    } catch (err) {
      if (err instanceof IngestError) {
        message.setReject(err.code === 'too_large' ? 'Message too large' : 'Unparseable message');
        return;
      }
      throw err;
    }
  },
} satisfies ExportedHandler<Env>;
