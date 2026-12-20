import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from '../../server/app';
import { runScheduled } from '../../server/jobs';
import { APP_SECURITY_HEADERS } from '../../server/security';
import { ensureSetupToken } from '../../server/services/setup';
import { loadNodeConfig } from './config';
import { createNodePlatform } from './platform';

const config = await loadNodeConfig();

const { platform, client, migrated } = await createNodePlatform({
  databaseUrl: config.databaseUrl,
  blobDir: config.blobDir,
  migrationsDir: config.migrationsDir,
  trustProxy: config.trustProxy,
  config: { appUrl: config.appUrl, secretKey: config.secretKey, setupToken: config.setupToken },
});
if (migrated.length) console.log(`[wren] applied migrations: ${migrated.join(', ')}`);

// Prints the one-time setup token if no admin exists yet.
await ensureSetupToken(platform);

const app = createApp(platform);

// Security headers for the web app (the API sets its own). Cloudflare uses public/_headers.
app.use('*', async (c, next) => {
  await next();
  if (!c.req.path.startsWith('/api/')) {
    for (const [k, v] of Object.entries(APP_SECURITY_HEADERS)) c.header(k, v);
  }
});

// Static SPA (built by `vite build`). Unknown non-API paths fall back to index.html.
app.use('/*', serveStatic({ root: config.webDir }));
app.get('*', async (c) => {
  if (c.req.path.startsWith('/api/')) return c.notFound();
  try {
    return c.html(await readFile(join(config.webDir, 'index.html'), 'utf8'));
  } catch {
    return c.text('Web UI not built. Run `pnpm build:web` or use `pnpm dev`.', 503);
  }
});

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(`[wren] listening on http://${info.address}:${info.port}`);
});

// Docker has no cron: run scheduled jobs on an interval, never overlapping.
let running = false;
const tick = async () => {
  if (running) return;
  running = true;
  try {
    await runScheduled(platform);
  } finally {
    running = false;
  }
};
const scheduler = setInterval(tick, config.schedulerIntervalMs);
setTimeout(tick, 5_000);

const shutdown = () => {
  clearInterval(scheduler);
  server.close(() => {
    client.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
