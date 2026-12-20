import type { BatchItem, BatchResponse } from 'drizzle-orm/batch';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { Context } from 'hono';
import type * as schema from './db/schema';
import type { ImapClientFactory, SmtpTransportFactory } from './mail/types';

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
  /** Best-effort client IP, used for rate limiting and the audit log. */
  clientIp(c: Context): string | undefined;
  /** Where operator-facing messages (like the setup token) go: console on both runtimes. */
  log(message: string): void;
  /** SMTP client for this runtime; undefined where outbound SMTP is not available. */
  smtp?: SmtpTransportFactory;
  /** IMAP client for polling; undefined where it is not supported (Workers). */
  imap?: ImapClientFactory;
}

/**
 * D1 and libsql are both async drivers with the same batch() API. Never use interactive
 * transactions (D1 does not support them): use db.batch([...]) for atomic writes.
 */
export type Db = BaseSQLiteDatabase<'async', unknown, typeof schema> & {
  batch<U extends BatchItem<'sqlite'>, T extends Readonly<[U, ...U[]]>>(
    batch: T,
  ): Promise<BatchResponse<T>>;
};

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
  /** Fixed first-run setup token. When unset, one is generated and logged. */
  setupToken?: string;
}
