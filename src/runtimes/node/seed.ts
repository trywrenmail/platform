/**
 * Development seed: the sample team from services/demo-data.ts (users, shared mailboxes,
 * folders and messages).
 *
 *   pnpm db:seed
 *
 * Only runs against an empty database and refuses NODE_ENV=production.
 * Demo accounts (all share SEED_PASSWORD, default below):
 *   alex@acme.test   admin    owns a personal mailbox, member of Organisation and Support
 *   taylor@acme.test manager  manages Support
 *   sam@acme.test    user     read-only member of Support
 */
import { sql } from 'drizzle-orm';
import { hashPassword } from '../../server/crypto/password';
import { users } from '../../server/db/schema';
import type { Db } from '../../server/platform';
import { seedDemoData } from '../../server/services/demo-data';
import { loadNodeConfig } from './config';
import { createNodePlatform } from './platform';

const DEV_PASSWORD = process.env.SEED_PASSWORD ?? 'wren-dev-password';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data with NODE_ENV=production.');
  process.exit(1);
}

const config = await loadNodeConfig();
const { platform, client } = await createNodePlatform({
  databaseUrl: config.databaseUrl,
  blobDir: config.blobDir,
  migrationsDir: config.migrationsDir,
  config: { secretKey: config.secretKey },
});
const db: Db = platform.db;

const [existing] = await db.select({ n: sql<number>`count(*)` }).from(users);
if ((existing?.n ?? 0) > 0) {
  console.error('Database already has users; seed only runs on an empty database.');
  process.exit(1);
}

const passwordHash = await hashPassword(DEV_PASSWORD);
const seeded = await seedDemoData(db, { domain: 'acme.test', passwordHash });

console.log(
  `Seeded ${seeded.accounts.length} users, ${seeded.mailboxIds.length} mailboxes and ${seeded.messageCount} messages. Sign in as ${seeded.accounts.map((a) => a.email).join(', ')} (password: SEED_PASSWORD or the default in src/runtimes/node/seed.ts).`,
);
client.close();
