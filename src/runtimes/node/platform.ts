import { getConnInfo } from '@hono/node-server/conninfo';
import { type Client, createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from '../../server/db/schema';
import type { AppConfig, Platform } from '../../server/platform';
import { FsBlobStore } from './fs-store';
import { nodeImapClient } from './imap';
import { migrate } from './migrate';
import { nodeSmtpTransport } from './smtp';

export interface NodePlatformOptions {
  databaseUrl: string;
  blobDir: string;
  migrationsDir: string;
  config: AppConfig;
  /** Honour X-Forwarded-For (only when running behind a reverse proxy you control). */
  trustProxy?: boolean;
}

export async function createNodePlatform(
  opts: NodePlatformOptions,
): Promise<{ platform: Platform; client: Client; migrated: string[] }> {
  const client = createClient({ url: opts.databaseUrl });
  await client.execute('PRAGMA foreign_keys = ON');
  if (!opts.databaseUrl.includes(':memory:')) await client.execute('PRAGMA journal_mode = WAL');
  const migrated = await migrate(client, opts.migrationsDir);

  const platform: Platform = {
    runtime: 'node',
    db: drizzle(client, { schema }),
    storage: new FsBlobStore(opts.blobDir),
    config: opts.config,
    waitUntil: (p) => {
      p.catch((err) => console.error('[wren] background task failed', err));
    },
    clientIp: (c) => {
      if (opts.trustProxy) {
        const fwd = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
        if (fwd) return fwd;
      }
      try {
        return getConnInfo(c).remote.address;
      } catch {
        return undefined;
      }
    },
    log: (message) => console.log(message),
    smtp: nodeSmtpTransport,
    imap: nodeImapClient,
  };
  return { platform, client, migrated };
}
