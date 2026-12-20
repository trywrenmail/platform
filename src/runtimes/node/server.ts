import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { createApp } from '../../server/app';
import * as schema from '../../server/db/schema';
import type { Platform } from '../../server/platform';
import { loadNodeConfig } from './config';
import { FsBlobStore } from './fs-store';
import { migrate } from './migrate';

const config = await loadNodeConfig();

const client = createClient({ url: config.databaseUrl });
await client.execute('PRAGMA foreign_keys = ON');
await client.execute('PRAGMA journal_mode = WAL');

const ran = await migrate(client, config.migrationsDir);
if (ran.length) console.log(`[wren] applied migrations: ${ran.join(', ')}`);

const platform: Platform = {
  runtime: 'node',
  db: drizzle(client, { schema }),
  storage: new FsBlobStore(config.blobDir),
  config: { appUrl: config.appUrl, secretKey: config.secretKey, setupToken: config.setupToken },
  waitUntil: (p) => {
    p.catch((err) => console.error('[wren] background task failed', err));
  },
};

const app = createApp(platform);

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

const shutdown = () => {
  server.close(() => {
    client.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
