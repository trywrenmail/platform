import { z } from 'zod';

export interface MailAddress {
  name?: string;
  address: string;
}

/** A fully resolved outgoing message. Header values are validated before this is built. */
export interface OutboundMessage {
  from: MailAddress;
  to: MailAddress[];
  cc: MailAddress[];
  bcc: MailAddress[];
  replyTo?: MailAddress[];
  subject: string;
  text: string;
  html?: string;
  /** our Message-ID, including angle brackets */
  messageId: string;
  inReplyTo?: string;
  references?: string[];
  /** stable per message, so a retried send is not delivered twice */
  idempotencyKey: string;
}

export interface SendResult {
  providerMessageId?: string;
}

export interface MailTransport {
  send(message: OutboundMessage): Promise<SendResult>;
  /** Cheap credential/connectivity check for the "Test" button. */
  verify(): Promise<void>;
}

/** Thrown by transports; `message` is safe to show to admins (no credentials in it). */
export class TransportError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message);
  }
}

export const resendConfigSchema = z.object({
  apiKey: z
    .string()
    .trim()
    .regex(/^re_[A-Za-z0-9_]{8,}$/, 'Resend API keys start with re_'),
});
export type ResendConfig = z.infer<typeof resendConfigSchema>;

export const smtpConfigSchema = z
  .object({
    host: z
      .string()
      .trim()
      .min(1)
      .max(253)
      .regex(/^[A-Za-z0-9.-]+$|^\[[0-9a-fA-F:.]+\]$/, 'hostname or [ip]'),
    port: z.number().int().min(1).max(65535),
    /** tls = implicit TLS (usually 465), starttls = upgrade (usually 587), none = plaintext */
    security: z.enum(['tls', 'starttls', 'none']),
    username: z.string().max(320).optional(),
    password: z.string().max(1024).optional(),
  })
  .refine((c) => !(c.security === 'none' && c.password), {
    message: 'refusing to send a password over an unencrypted connection; use tls or starttls',
    path: ['security'],
  });
export type SmtpConfig = z.infer<typeof smtpConfigSchema>;

export type ProviderConfig =
  { type: 'resend'; config: ResendConfig } | { type: 'smtp'; config: SmtpConfig };

/** Runtime-specific SMTP client (nodemailer on Node, cloudflare:sockets on Workers). */
export type SmtpTransportFactory = (config: SmtpConfig) => MailTransport;

export const imapConfigSchema = z.object({
  host: z
    .string()
    .trim()
    .min(1)
    .max(253)
    .regex(/^[A-Za-z0-9.-]+$/, 'hostname'),
  port: z.number().int().min(1).max(65535).default(993),
  security: z.enum(['tls', 'starttls']).default('tls'),
  username: z.string().min(1).max(320),
  password: z.string().min(1).max(1024),
  folder: z.string().trim().min(1).max(200).default('INBOX'),
});
export type ImapConfig = z.infer<typeof imapConfigSchema>;

export interface ImapState {
  uidValidity: number | null;
  lastUid: number | null;
}

export interface ImapFetchResult {
  uidValidity: number;
  /** highest UID seen, even if no message was returned */
  lastUid: number;
  /** ascending by uid */
  messages: { uid: number; raw: Uint8Array }[];
}

export interface ImapClient {
  /**
   * New messages since `state`. On first sync, or when UIDVALIDITY changed, returns the
   * newest `limit` messages instead of the whole mailbox history.
   */
  fetchNew(state: ImapState, limit: number): Promise<ImapFetchResult>;
  verify(): Promise<void>;
}

export type ImapClientFactory = (config: ImapConfig) => ImapClient;
