import type { MailboxSummary } from '@shared/types';
import { useEffect, useState } from 'react';
import { Icon } from './icons';
import { Avatar, IconButton } from './ui';

export function MailboxHeader({
  mailbox,
  onOpenSidebar,
}: {
  mailbox: MailboxSummary;
  onOpenSidebar: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 px-3 md:px-5">
      <IconButton label="Open menu" onClick={onOpenSidebar} className="md:hidden">
        <Icon name="menu" size={24} />
      </IconButton>
      <Avatar
        name={mailbox.kind === 'personal' ? mailbox.displayName : mailbox.address}
        src={mailbox.avatarUrl}
        icon={mailbox.kind === 'shared' ? 'group' : undefined}
        size={40}
      />
      <div className="min-w-0 leading-tight">
        <h1 className="truncate text-title font-medium text-on-surface">{mailbox.displayName}</h1>
        <div className="truncate text-body-sm text-on-surface-variant">{mailbox.address}</div>
      </div>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(mailbox.address);
          setCopied(true);
        }}
        className="state-layer ml-auto inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border border-outline-variant pr-3 pl-2 text-title-sm font-medium text-on-surface-variant"
      >
        <Icon name={copied ? 'check' : 'copy'} size={18} className={copied ? 'text-primary' : ''} />
        {copied ? 'Copied' : 'Copy'}
      </button>
    </header>
  );
}
