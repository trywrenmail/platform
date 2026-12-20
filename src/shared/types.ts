// Shapes returned by the API and consumed by the web UI.

export type SystemFolderKey = 'inbox' | 'starred' | 'sent' | 'drafts' | 'spam' | 'trash';

export interface MailboxPermissions {
  read: boolean;
  send: boolean;
  manage: boolean;
}

export interface MailboxSummary {
  id: string;
  kind: 'personal' | 'shared';
  address: string;
  displayName: string;
  avatarUrl?: string | null;
  permissions: MailboxPermissions;
  counts: Partial<Record<SystemFolderKey, number>>;
  signature: string | null;
  /** how the From name is shown on mail sent from a shared mailbox */
  fromNameMode: 'mailbox' | 'user_and_mailbox';
}

export interface FolderSummary {
  id: string;
  mailboxId: string;
  name: string;
  color: string;
  count: number;
}

export interface AddressDto {
  name?: string;
  address: string;
}

export interface MessageSummary {
  id: string;
  mailboxId: string;
  threadId: string;
  /** system folder key, or `f:<customFolderId>` */
  folder: string;
  from: AddressDto;
  to: AddressDto[];
  subject: string;
  snippet: string;
  date: string;
  isRead: boolean;
  isStarred: boolean;
  status: 'draft' | 'queued' | 'sent' | 'failed' | 'received';
  hasAttachments: boolean;
  /** the Wren user who sent it (outgoing mail only) */
  sentBy: { id: string; name: string } | null;
}

export interface AttachmentDto {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  contentId: string | null;
  inline: boolean;
}

export interface MessageDetail extends MessageSummary {
  cc: AddressDto[];
  replyTo: AddressDto[];
  textBody: string | null;
  /** raw, UNSANITIZED html from the sender. Only ever render it through sanitizeEmailHtml. */
  html: string | null;
  attachments: AttachmentDto[];
  error: string | null;
}

export interface CurrentUser {
  id: string;
  name: string;
  handle: string;
  email: string;
  role: 'admin' | 'manager' | 'user';
  avatarUrl?: string | null;
}

export interface ProviderSummary {
  id: string;
  name: string;
  type: 'resend' | 'smtp';
  /** non-secret description, e.g. "re_…a1b2" or "user@smtp.example.com:587 (starttls)" */
  hint: string;
  isDefault: boolean;
  createdAt: string;
}

export interface InboundSourceSummary {
  id: string;
  mailboxId: string;
  type: 'imap' | 'resend' | 'cf_email';
  hint: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastError: string | null;
}

export interface AdminMailbox {
  id: string;
  kind: 'personal' | 'shared';
  address: string;
  displayName: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  handle: string;
  role: 'admin' | 'manager' | 'user';
  disabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminSharedMailbox {
  id: string;
  address: string;
  displayName: string;
  providerId: string | null;
  memberCount: number;
  createdAt: string;
}

export interface DomainSummary {
  id: string;
  name: string;
  providerId: string | null;
  mailboxCount: number;
}

export interface DirectoryUser {
  id: string;
  name: string;
  email: string;
  handle: string;
  role: 'admin' | 'manager' | 'user';
}

export interface MemberSummary extends DirectoryUser {
  permissions: MailboxPermissions;
  /** whether the current viewer may change this membership */
  editable: boolean;
  addedAt: string;
}

export interface AuditEntryDto {
  id: string;
  action: string;
  actor: { id: string; name: string } | null;
  mailbox: { id: string; address: string } | null;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

export interface DemoAccountDto {
  name: string;
  email: string;
  role: 'admin' | 'manager' | 'user';
}

/** Public, for the sign-in screen. */
export type DemoInfo =
  | { enabled: false }
  | {
      enabled: true;
      /** shared by every demo account; public by design */
      password: string;
      accounts: (DemoAccountDto & { blurb: string })[];
      nextResetAt: string;
    };

export type DemoAdminStatus =
  | { enabled: false; canManage: boolean }
  | {
      enabled: true;
      enabledAt: string;
      lastResetAt: string;
      nextResetAt: string;
      accounts: DemoAccountDto[];
      /** false for demo visitors: only the instance's own admins can reset */
      canManage: boolean;
    };
