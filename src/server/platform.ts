import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type * as schema from './db/schema';

/**
 * Everything the app needs from its host. App code depends only on this interface;
 * src/runtimes/* provide the implementations (Cloudflare: D1/R2/sockets, Node: libsql/fs).
 */
export interface Platform {
  runtime: 'cloudflare' | 'node';
  db: Db;
  storage: BlobStore;
  config: AppConfig;
  /** Keep work alive after the response is sent (ctx.waitUntil on Workers). */
  waitUntil(promise: Promise<unknown>): void;
}

/**
 * D1 and libsql are both async drivers. Never use interactive transactions
 * (D1 does not support them): use db.batch([...]) for atomic multi-statement writes.
 */
export type Db = BaseSQLiteDatabase<'async', unknown, typeof schema>;

export interface BlobObject {
  body: ReadableStream<Uint8Array>;
  contentType: string;
  size: number;
}

export interface BlobStore {
  put(
    key: string,
    body: ReadableStream<Uint8Array> | Uint8Array,
    meta: { contentType: string },
  ): Promise<void>;
  get(key: string): Promise<BlobObject | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface AppConfig {
  /** Public base URL, e.g. https://mail.example.com. Inferred from the request when unset. */
  appUrl?: string;
  /** Root secret for encryption-at-rest and token derivation. */
  secretKey: string;
  /** Public sign-up is never allowed; this only controls the first-run setup screen. */
  setupToken?: string;
}
