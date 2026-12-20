import type { MessageSummary, SystemFolderKey } from '@shared/types';
import { Inbox, type LucideIcon, Pencil, Send, ShieldAlert, Star, Trash2 } from 'lucide-react';

export interface SystemFolderDef {
  key: SystemFolderKey;
  label: string;
  icon: LucideIcon;
  /** icon tint, matches the reference design */
  tint: string;
  /** which count badge to show in the sidebar */
  badge?: boolean;
}

export const SYSTEM_FOLDERS: SystemFolderDef[] = [
  { key: 'inbox', label: 'Inbox', icon: Inbox, tint: 'text-emerald-400' },
  { key: 'starred', label: 'Starred', icon: Star, tint: 'text-amber-400' },
  { key: 'sent', label: 'Sent', icon: Send, tint: 'text-sky-400' },
  { key: 'drafts', label: 'Drafts', icon: Pencil, tint: 'text-lime-400', badge: true },
  { key: 'spam', label: 'Spam', icon: ShieldAlert, tint: 'text-red-400' },
  { key: 'trash', label: 'Trash', icon: Trash2, tint: 'text-neutral-400' },
];

export const isSystemFolder = (key: string): key is SystemFolderKey =>
  SYSTEM_FOLDERS.some((f) => f.key === key);

/** Does a message belong in the folder addressed by a URL segment? */
export function inFolder(m: MessageSummary, folderKey: string): boolean {
  if (folderKey === 'starred') return m.isStarred && m.folder !== 'trash';
  if (isSystemFolder(folderKey)) return m.folder === folderKey;
  return m.folder === `f:${folderKey}`;
}
