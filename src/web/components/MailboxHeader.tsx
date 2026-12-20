import type { MailboxSummary } from '@shared/types';
import { Check, Copy, Menu as MenuIcon, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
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
    <header className="flex h-[66px] shrink-0 items-center gap-3 border-b border-line px-4 md:px-6">
      <IconButton label="Open menu" onClick={onOpenSidebar} className="md:hidden">
        <MenuIcon className="size-5" />
      </IconButton>
      {mailbox.kind === 'personal' ? (
        <Avatar name={mailbox.displayName} src={mailbox.avatarUrl} size={32} />
      ) : (
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-raised">
          <Users className="size-4 text-fg-muted" />
        </span>
      )}
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[13px] font-medium">{mailbox.displayName}</div>
        <div className="truncate text-[12px] text-fg-muted">{mailbox.address}</div>
      </div>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(mailbox.address);
          setCopied(true);
        }}
        className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-fg-muted transition-colors hover:bg-raised hover:text-fg"
      >
        {copied ? <Check className="size-3.5 text-accent" /> : <Copy className="size-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </header>
  );
}
