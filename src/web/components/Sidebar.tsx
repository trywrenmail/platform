import type { MailboxSummary } from '@shared/types';
import { ChevronDown, LogOut, Plus, Settings, Users } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router';
import { SYSTEM_FOLDERS } from '../lib/folders';
import { cn } from '../lib/format';
import { useMail } from '../lib/store';
import { Avatar, CountBadge, IconButton, Logo } from './ui';

const navItem =
  'flex h-10 items-center gap-3 rounded-lg px-2.5 text-[14px] text-fg/90 transition-colors hover:bg-hover';
const navActive = 'bg-raised text-fg font-medium';

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-3 pt-4 pb-1.5 text-[12px] text-fg-subtle">{children}</div>;
}

function IconChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-raised">
      {children}
    </span>
  );
}

function SharedMailboxIcon() {
  return (
    <IconChip>
      <Users className="size-3.5 text-fg-muted" />
    </IconChip>
  );
}

export function Sidebar({
  mailboxId,
  folderKey,
  onNavigate,
}: {
  mailboxId?: string;
  folderKey?: string;
  onNavigate?: () => void;
}) {
  const { user, mailboxes, folders, messages, openCompose } = useMail();
  const [foldersOpen, setFoldersOpen] = useState(true);

  const personal = mailboxes.find((m) => m.kind === 'personal');
  const shared = mailboxes.filter((m) => m.kind === 'shared');
  const active: MailboxSummary | undefined = mailboxes.find((m) => m.id === mailboxId) ?? personal;
  const activeId = active?.id ?? '';
  const mailboxFolders = folders.filter((f) => f.mailboxId === activeId);
  const draftCount = messages.filter(
    (m) => m.mailboxId === activeId && m.folder === 'drafts',
  ).length;

  const mailboxLink = (mb: MailboxSummary) => (
    <NavLink
      key={mb.id}
      to={`/${mb.id}/inbox`}
      onClick={onNavigate}
      className={cn(navItem, mb.id === activeId && navActive)}
    >
      {mb.kind === 'personal' ? (
        <Avatar name={mb.displayName} src={mb.avatarUrl} size={28} />
      ) : (
        <SharedMailboxIcon />
      )}
      <span className="truncate">{mb.kind === 'personal' ? 'My mailbox' : mb.displayName}</span>
    </NavLink>
  );

  return (
    <aside className="flex h-full w-[270px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="px-6 pt-7 pb-5">
        <Logo />
      </div>

      <div className="px-5 pb-3">
        <button
          type="button"
          onClick={() => {
            openCompose(active?.permissions.send ? { fromMailboxId: active.id } : undefined);
            onNavigate?.();
          }}
          className="h-12 w-full rounded-xl border border-accent-line bg-accent-soft text-[15px] font-medium text-accent transition-colors hover:bg-accent/15"
        >
          New message
        </button>
      </div>

      <nav aria-label="Mailboxes and folders" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {personal && mailboxLink(personal)}

        {shared.length > 0 && (
          <>
            <SectionLabel>Team mailboxes</SectionLabel>
            <div className="space-y-0.5">{shared.map(mailboxLink)}</div>
          </>
        )}

        <div className="my-3 border-t border-line" />

        <div className="space-y-0.5">
          {SYSTEM_FOLDERS.map((f) => {
            const Icon = f.icon;
            return (
              <NavLink
                key={f.key}
                to={`/${activeId}/${f.key}`}
                onClick={onNavigate}
                className={cn(navItem, folderKey === f.key && navActive)}
              >
                <IconChip>
                  <Icon className={cn('size-4', f.tint)} />
                </IconChip>
                <span>{f.label}</span>
                {f.badge && <CountBadge count={draftCount} />}
              </NavLink>
            );
          })}
        </div>

        <div className="mx-2 my-3 border-t border-line" />

        <div className="flex items-center justify-between pr-1 pl-3">
          <button
            type="button"
            onClick={() => setFoldersOpen((o) => !o)}
            aria-expanded={foldersOpen}
            className="flex items-center gap-1 py-1.5 text-[12px] text-fg-subtle hover:text-fg-muted"
          >
            Folders
            <ChevronDown
              className={cn('size-3.5 transition-transform', !foldersOpen && '-rotate-90')}
            />
          </button>
          {active?.permissions.manage && (
            <IconButton label="New folder" className="size-7">
              <Plus className="size-4" />
            </IconButton>
          )}
        </div>
        {foldersOpen && (
          <div className="mt-1 space-y-0.5">
            {mailboxFolders.length === 0 && (
              <p className="px-3 py-1 text-[12px] text-fg-subtle">No folders yet</p>
            )}
            {mailboxFolders.map((f) => (
              <NavLink
                key={f.id}
                to={`/${activeId}/${f.id}`}
                onClick={onNavigate}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-lg px-3 text-[14px] text-fg/90 hover:bg-hover',
                  folderKey === f.id && navActive,
                )}
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: f.color }} />
                <span className="truncate">{f.name}</span>
                <CountBadge count={messages.filter((m) => m.folder === `f:${f.id}`).length} />
              </NavLink>
            ))}
          </div>
        )}

        <div className="mx-2 my-3 border-t border-line" />

        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) => cn(navItem, isActive && navActive)}
        >
          <IconChip>
            <Settings className="size-4 text-fg-muted" />
          </IconChip>
          Settings
        </NavLink>
      </nav>

      <div className="flex items-center gap-3 border-t border-line px-4 py-3">
        <Avatar name={user.name} src={user.avatarUrl} size={32} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[13px]">{user.name}</div>
          <div className="truncate text-[12px] text-fg-subtle">@{user.handle}</div>
        </div>
        <IconButton label="Sign out">
          <LogOut className="size-4" />
        </IconButton>
      </div>
    </aside>
  );
}
