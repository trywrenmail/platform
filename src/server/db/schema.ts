import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// Conventions
// - ids are random text ids (see crypto/tokens.ts), never sequential
// - timestamps are unix epoch milliseconds
// - secrets are stored only as AES-GCM ciphertext in *_enc columns
// - D1 has no interactive transactions: multi-row writes go through db.batch()

const id = () => text('id').primaryKey();
const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' }).notNull().default(sql`(unixepoch() * 1000)`);
const bool = (name: string) => integer(name, { mode: 'boolean' }).notNull().default(false);

export const roles = ['admin', 'manager', 'user'] as const;
export type Role = (typeof roles)[number];

export const users = sqliteTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  handle: text('handle').notNull().unique(),
  // null for SSO-only accounts
  passwordHash: text('password_hash'),
  role: text('role', { enum: roles }).notNull().default('user'),
  avatarUrl: text('avatar_url'),
  disabledAt: integer('disabled_at', { mode: 'timestamp_ms' }),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    // SHA-256 of the cookie token; the raw token is never stored
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

export const oidcIdentities = sqliteTable(
  'oidc_identities',
  {
    issuer: text('issuer').notNull(),
    subject: text('subject').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.issuer, t.subject] }), index('oidc_user_idx').on(t.userId)],
);

export const providerTypes = ['resend', 'smtp'] as const;
export type ProviderType = (typeof providerTypes)[number];

export const providers = sqliteTable('providers', {
  id: id(),
  name: text('name').notNull(),
  type: text('type', { enum: providerTypes }).notNull(),
  // AES-GCM ciphertext of the provider config JSON (api key, smtp host/user/pass...)
  configEnc: text('config_enc').notNull(),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
});

export const inboundModes = ['none', 'resend', 'cf_email', 'imap'] as const;

export const domains = sqliteTable('domains', {
  id: id(),
  name: text('name').notNull().unique(),
  providerId: text('provider_id').references(() => providers.id, { onDelete: 'set null' }),
  inboundMode: text('inbound_mode', { enum: inboundModes }).notNull().default('none'),
  verifiedAt: integer('verified_at', { mode: 'timestamp_ms' }),
  createdAt: createdAt(),
});

export const mailboxKinds = ['personal', 'shared'] as const;
export const fromNameModes = ['mailbox', 'user_and_mailbox'] as const;
export type FromNameMode = (typeof fromNameModes)[number];

export const mailboxes = sqliteTable(
  'mailboxes',
  {
    id: id(),
    kind: text('kind', { enum: mailboxKinds }).notNull(),
    address: text('address').notNull().unique(),
    displayName: text('display_name').notNull(),
    domainId: text('domain_id').references(() => domains.id, { onDelete: 'set null' }),
    // overrides the domain's provider when set
    providerId: text('provider_id').references(() => providers.id, { onDelete: 'set null' }),
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'cascade' }),
    /** plain-text signature, inserted into compose when sending from this mailbox */
    signature: text('signature'),
    /** `mailbox`: "Support" · `user_and_mailbox`: "Taylor Brooks (Support)" (shared mailboxes) */
    fromNameMode: text('from_name_mode', { enum: fromNameModes }).notNull().default('mailbox'),
    createdAt: createdAt(),
  },
  (t) => [index('mailboxes_owner_idx').on(t.ownerUserId)],
);

export const mailboxMembers = sqliteTable(
  'mailbox_members',
  {
    mailboxId: text('mailbox_id')
      .notNull()
      .references(() => mailboxes.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    canRead: bool('can_read'),
    canSend: bool('can_send'),
    canManage: bool('can_manage'),
    addedBy: text('added_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.mailboxId, t.userId] }), index('members_user_idx').on(t.userId)],
);

export const inboundSourceTypes = ['imap', 'resend', 'cf_email'] as const;

export const inboundSources = sqliteTable('inbound_sources', {
  id: id(),
  mailboxId: text('mailbox_id')
    .notNull()
    .references(() => mailboxes.id, { onDelete: 'cascade' }),
  type: text('type', { enum: inboundSourceTypes }).notNull(),
  configEnc: text('config_enc'),
  imapUidValidity: integer('imap_uid_validity'),
  imapLastUid: integer('imap_last_uid'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  lastRunAt: integer('last_run_at', { mode: 'timestamp_ms' }),
  lastError: text('last_error'),
  createdAt: createdAt(),
});

export const systemFolders = ['inbox', 'sent', 'drafts', 'spam', 'trash'] as const;
export type SystemFolder = (typeof systemFolders)[number];

export const folders = sqliteTable(
  'folders',
  {
    id: id(),
    mailboxId: text('mailbox_id')
      .notNull()
      .references(() => mailboxes.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color'),
    systemKind: text('system_kind', { enum: systemFolders }),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('folders_mailbox_name_uq').on(t.mailboxId, t.name),
    uniqueIndex('folders_mailbox_system_uq').on(t.mailboxId, t.systemKind),
  ],
);

export const threads = sqliteTable(
  'threads',
  {
    id: id(),
    mailboxId: text('mailbox_id')
      .notNull()
      .references(() => mailboxes.id, { onDelete: 'cascade' }),
    subjectNorm: text('subject_norm').notNull(),
    lastMessageAt: integer('last_message_at', { mode: 'timestamp_ms' }).notNull(),
    messageCount: integer('message_count').notNull().default(0),
    snippet: text('snippet'),
    createdAt: createdAt(),
  },
  (t) => [index('threads_mailbox_last_idx').on(t.mailboxId, t.lastMessageAt)],
);

export const messageDirections = ['in', 'out'] as const;
export const messageStatuses = ['draft', 'queued', 'sent', 'failed', 'received'] as const;
export type MessageStatus = (typeof messageStatuses)[number];

export interface Address {
  name?: string;
  address: string;
}

export const messages = sqliteTable(
  'messages',
  {
    id: id(),
    mailboxId: text('mailbox_id')
      .notNull()
      .references(() => mailboxes.id, { onDelete: 'cascade' }),
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    folderId: text('folder_id')
      .notNull()
      .references(() => folders.id),
    direction: text('direction', { enum: messageDirections }).notNull(),
    status: text('status', { enum: messageStatuses }).notNull(),
    messageIdHdr: text('message_id_hdr').notNull(),
    inReplyTo: text('in_reply_to'),
    // space-separated Message-IDs, oldest first
    references: text('references'),
    fromAddr: text('from_addr').notNull(),
    fromName: text('from_name'),
    to: text('to', { mode: 'json' }).$type<Address[]>().notNull().default([]),
    cc: text('cc', { mode: 'json' }).$type<Address[]>().notNull().default([]),
    bcc: text('bcc', { mode: 'json' }).$type<Address[]>().notNull().default([]),
    replyTo: text('reply_to', { mode: 'json' }).$type<Address[]>().notNull().default([]),
    subject: text('subject').notNull().default(''),
    snippet: text('snippet').notNull().default(''),
    textBody: text('text_body'),
    // raw (unsanitized) html; sanitized on render. Large bodies live in storage (htmlKey).
    htmlBody: text('html_body'),
    htmlKey: text('html_key'),
    // full .eml in blob storage
    rawKey: text('raw_key'),
    size: integer('size').notNull().default(0),
    hasAttachments: bool('has_attachments'),
    isRead: bool('is_read'),
    isStarred: bool('is_starred'),
    sentByUserId: text('sent_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    providerMessageId: text('provider_message_id'),
    error: text('error'),
    date: integer('date', { mode: 'timestamp_ms' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('messages_mailbox_msgid_uq').on(t.mailboxId, t.messageIdHdr),
    index('messages_folder_date_idx').on(t.folderId, t.date),
    index('messages_thread_idx').on(t.threadId),
    index('messages_mailbox_starred_idx').on(t.mailboxId, t.isStarred),
  ],
);

export const attachments = sqliteTable(
  'attachments',
  {
    id: id(),
    messageId: text('message_id')
      .notNull()
      .references((): AnySQLiteColumn => messages.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    contentId: text('content_id'),
    isInline: bool('is_inline'),
    storageKey: text('storage_key').notNull(),
    sha256: text('sha256'),
    createdAt: createdAt(),
  },
  (t) => [index('attachments_message_idx').on(t.messageId)],
);

// Append-only. No route updates or deletes rows here.
export const auditLog = sqliteTable(
  'audit_log',
  {
    id: id(),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    mailboxId: text('mailbox_id').references(() => mailboxes.id, { onDelete: 'set null' }),
    targetType: text('target_type'),
    targetId: text('target_id'),
    metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>(),
    ip: text('ip'),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_created_idx').on(t.createdAt),
    index('audit_mailbox_idx').on(t.mailboxId, t.createdAt),
  ],
);

// Rate limiting needs shared state; Workers have no shared memory, so it lives in the DB.
export const loginAttempts = sqliteTable('login_attempts', {
  key: text('key').primaryKey(),
  windowStart: integer('window_start', { mode: 'timestamp_ms' }).notNull(),
  count: integer('count').notNull().default(0),
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});
