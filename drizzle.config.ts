import { defineConfig } from 'drizzle-kit';

// One set of SQL migrations, applied by `wrangler d1 migrations apply` on Cloudflare
// and by src/server/db/migrate.ts on Node.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/server/db/schema.ts',
  out: './migrations',
});
