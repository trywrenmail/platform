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
}

export interface MessageDetail extends MessageSummary {
  cc: AddressDto[];
  textBody: string | null;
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
