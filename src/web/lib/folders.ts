import type { SystemFolderKey } from '@shared/types';
import type { IconName } from '../components/icons';

export interface SystemFolderDef {
  key: SystemFolderKey;
  label: string;
  icon: IconName;
}

export const SYSTEM_FOLDERS: SystemFolderDef[] = [
  { key: 'inbox', label: 'Inbox', icon: 'inbox' },
  { key: 'starred', label: 'Starred', icon: 'star' },
  { key: 'sent', label: 'Sent', icon: 'send' },
  { key: 'drafts', label: 'Drafts', icon: 'drafts' },
  { key: 'spam', label: 'Spam', icon: 'spam' },
  { key: 'trash', label: 'Trash', icon: 'trash' },
];

export const isSystemFolder = (key: string): key is SystemFolderKey =>
  SYSTEM_FOLDERS.some((f) => f.key === key);
