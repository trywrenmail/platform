import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';

const env = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  HOST: z.string().default('0.0.0.0'),
  DATA_DIR: z.string().default('./data'),
  DATABASE_URL: z.string().optional(),
  APP_URL: z.url().optional(),
  WREN_SECRET_KEY: z.string().min(32).optional(),
  WREN_SETUP_TOKEN: z.string().min(16).optional(),
  WEB_DIR: z.string().default('./dist/web'),
  MIGRATIONS_DIR: z.string().default('./migrations'),
  SCHEDULER_INTERVAL_SECONDS: z.coerce.number().int().min(15).max(3600).default(60),
  TRUST_PROXY: z
    .enum(['true', 'false', '1', '0'])
    .default('false')
    .transform((v) => v === 'true' || v === '1'),
});

export type NodeConfig = Awaited<ReturnType<typeof loadNodeConfig>>;

export async function loadNodeConfig(source: NodeJS.ProcessEnv = process.env) {
  // `KEY=` in an env file arrives as an empty string; treat it as unset.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v.trim() !== ''),
  );
  const parsed = env.safeParse(cleaned);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${issues}`);
  }
  const e = parsed.data;
  const dataDir = resolve(e.DATA_DIR);
  await mkdir(dataDir, { recursive: true });

  return {
    port: e.PORT,
    host: e.HOST,
    dataDir,
    databaseUrl: e.DATABASE_URL ?? `file:${join(dataDir, 'wren.db')}`,
    blobDir: join(dataDir, 'blobs'),
    webDir: resolve(e.WEB_DIR),
    migrationsDir: resolve(e.MIGRATIONS_DIR),
    appUrl: e.APP_URL,
    setupToken: e.WREN_SETUP_TOKEN,
    trustProxy: e.TRUST_PROXY,
    schedulerIntervalMs: e.SCHEDULER_INTERVAL_SECONDS * 1000,
    secretKey: e.WREN_SECRET_KEY ?? (await loadOrCreateSecret(dataDir)),
  };
}

/**
 * Keeps WREN_SECRET_KEY optional in Docker: generate one on first boot and persist it
 * on the data volume. Losing this file makes stored provider credentials unreadable.
 */
async function loadOrCreateSecret(dataDir: string): Promise<string> {
  const file = join(dataDir, 'secret.key');
  try {
    return (await readFile(file, 'utf8')).trim();
  } catch {
    const key = randomBytes(32).toString('base64url');
    await writeFile(file, `${key}\n`, { mode: 0o600, flag: 'wx' });
    console.warn(
      `[wren] WREN_SECRET_KEY not set; generated one at ${file}. Back it up: without it, stored mail credentials cannot be decrypted.`,
    );
    return key;
  }
}
