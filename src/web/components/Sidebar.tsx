import type { MailboxSummary } from '@shared/types';
import { type FormEvent, type ReactNode, useState } from 'react';
import { NavLink } from 'react-router';
import { errorMessage } from '../lib/api';
import { defaultFromMailbox } from '../lib/compose';
import { folderTint } from '../lib/folderColor';
import { SYSTEM_FOLDERS } from '../lib/folders';
import { cn } from '../lib/format';
import { useAuthMutations, useCreateFolder, useFolders, useSignedIn } from '../lib/queries';
import { useCompose } from '../lib/store';
import { Lockup } from './brand';
import { SCALLOP_PATH } from './brand-geometry';
import { Icon } from './icons';
import { Avatar, CountBadge, IconButton } from './ui';

// Material 3 navigation drawer item: a full pill, secondary-container when active.
const item =
  'state-layer flex h-10 items-center gap-3 rounded-full pr-4 pl-4 text-title-sm text-on-surface-variant';
const itemActive = 'bg-secondary-container font-semibold text-on-secondary-container';
// The current mailbox is a different choice from the current folder, so it gets an outline
// rather than a second filled pill.
const mailboxActive = 'font-semibold text-on-surface ring-1 ring-inset ring-outline';

function SectionHeader({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-10 items-center justify-between pr-1 pl-4 text-title-sm font-medium text-on-surface-variant">
      {children}
      {action}
    </div>
  );
}

const Divider = () => <hr className="mx-4 my-2 border-outline-variant" />;

/** Compose: an extended FAB whose icon sits on the Wren scallop. */
export function ComposeButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="state-layer group inline-flex h-14 items-center gap-3 rounded-2xl bg-primary-container pr-5 pl-3 text-title-sm font-medium text-on-primary-container shadow-e1 transition-shadow hover:shadow-e2"
    >
      <span className="relative inline-flex size-8 items-center justify-center">
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 size-full transition-transform duration-500 ease-[var(--ease-emphasized)] group-hover:rotate-[40deg]"
          aria-hidden="true"
        >
          <path d={SCALLOP_PATH} fill="var(--md-on-primary-container)" />
        </svg>
        <Icon name="edit" filled size={18} className="relative text-primary-container" />
      </span>
      Compose
    </button>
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
  const { user, mailboxes: all } = useSignedIn();
  const { openCompose } = useCompose();
  const { logout } = useAuthMutations();
  const [foldersOpen, setFoldersOpen] = useState(true);
  const [adding, setAdding] = useState(false);

  // Send-only memberships appear in the From list, not here.
  const mailboxes = all.filter((m) => m.permissions.read);
  const personal = mailboxes.find((m) => m.kind === 'personal');
  const shared = mailboxes.filter((m) => m.kind === 'shared');
  const active: MailboxSummary | undefined = mailboxes.find((m) => m.id === mailboxId) ?? personal;
  const activeId = active?.id ?? '';
  const { data: mailboxFolders = [] } = useFolders(activeId);
  const createFolder = useCreateFolder(activeId);

  const addFolder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    if (!name) return setAdding(false);
    createFolder.mutate({ name }, { onSuccess: () => setAdding(false) });
  };

  const mailboxLink = (mb: MailboxSummary) => {
    const isActive = Boolean(mailboxId) && mb.id === activeId;
    return (
      <NavLink
        key={mb.id}
        to={`/${mb.id}/inbox`}
        onClick={onNavigate}
        className={cn(item, 'pl-2', isActive && mailboxActive)}
        aria-current={isActive ? 'true' : undefined}
      >
        <Avatar
          name={mb.kind === 'personal' ? mb.displayName : mb.address}
          src={mb.avatarUrl}
          icon={mb.kind === 'shared' ? 'group' : undefined}
          size={28}
        />
        <span className="truncate text-on-surface">
          {mb.kind === 'personal' ? 'My mailbox' : mb.displayName}
        </span>
        <CountBadge count={mb.counts.inbox ?? 0} />
      </NavLink>
    );
  };

  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col">
      <div className="flex h-16 items-center px-5">
        <Lockup size={32} />
      </div>

      <div className="px-3 pt-1 pb-4">
        <ComposeButton
          onClick={() => {
            openCompose({ fromMailboxId: defaultFromMailbox(all, active?.id)?.id ?? '' });
            onNavigate?.();
          }}
        />
      </div>

      <nav aria-label="Mailboxes and folders" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <div className="space-y-0.5">{personal && mailboxLink(personal)}</div>

        {shared.length > 0 && (
          <>
            <SectionHeader>Team mailboxes</SectionHeader>
            <div className="space-y-0.5">{shared.map(mailboxLink)}</div>
          </>
        )}

        <Divider />

        <div className="space-y-0.5">
          {SYSTEM_FOLDERS.map((f) => {
            const isActive = folderKey === f.key;
            const count =
              f.key === 'inbox'
                ? (active?.counts.inbox ?? 0)
                : f.key === 'drafts'
                  ? (active?.counts.drafts ?? 0)
                  : 0;
            return (
              <NavLink
                key={f.key}
                to={`/${activeId}/${f.key}`}
                onClick={onNavigate}
                className={cn(item, isActive && itemActive)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon name={f.icon} filled={isActive} size={22} />
                <span className="text-on-surface">{f.label}</span>
                <CountBadge count={count} />
              </NavLink>
            );
          })}
        </div>

        <Divider />

        <SectionHeader
          action={
            active?.permissions.manage && (
              <IconButton
                label="New folder"
                onClick={() => {
                  setFoldersOpen(true);
                  setAdding(true);
                }}
              >
                <Icon name="add" size={22} />
              </IconButton>
            )
          }
        >
          <button
            type="button"
            onClick={() => setFoldersOpen((o) => !o)}
            aria-expanded={foldersOpen}
            className="-ml-2 inline-flex h-8 items-center gap-1 rounded-full px-2 hover:text-on-surface"
          >
            Folders
            <Icon
              name="expand"
              size={20}
              className={cn('transition-transform duration-200', !foldersOpen && '-rotate-90')}
            />
          </button>
        </SectionHeader>
        {foldersOpen && (
          <div className="space-y-0.5">
            {adding && (
              <form onSubmit={addFolder} className="px-1 pb-1">
                <input
                  name="name"
                  aria-label="Folder name"
                  placeholder="Folder name"
                  maxLength={40}
                  // biome-ignore lint/a11y/noAutofocus: the input appears in response to the + click
                  autoFocus
                  onBlur={(e) => !e.currentTarget.value && setAdding(false)}
                  onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
                  className="h-10 w-full rounded-full border border-outline bg-transparent px-4 text-body text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                {createFolder.error && (
                  <p className="px-4 pt-1 text-label text-error">
                    {errorMessage(createFolder.error)}
                  </p>
                )}
              </form>
            )}
            {mailboxFolders.length === 0 && !adding && (
              <p className="px-4 py-2 text-body-sm text-on-surface-variant">No folders yet</p>
            )}
            {mailboxFolders.map((f) => {
              const isActive = folderKey === f.id;
              return (
                <NavLink
                  key={f.id}
                  to={`/${activeId}/${f.id}`}
                  onClick={onNavigate}
                  className={cn(item, isActive && itemActive)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon
                    name="label"
                    filled
                    size={22}
                    className={f.color ? 'folder-tint' : 'text-on-surface-variant'}
                    style={folderTint(f.color)}
                  />
                  <span className="truncate text-on-surface">{f.name}</span>
                  <CountBadge count={f.count} />
                </NavLink>
              );
            })}
          </div>
        )}
      </nav>

      {/* Pinned below the scrolling nav, so Settings is never cut off on short screens. */}
      <div className="border-t border-outline-variant px-3 pt-2">
        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) => cn(item, isActive && itemActive)}
        >
          {({ isActive }) => (
            <>
              <Icon name="settings" filled={isActive} size={22} />
              <span className="text-on-surface">Settings</span>
            </>
          )}
        </NavLink>
      </div>

      <div className="flex items-center gap-3 px-4 py-3">
        <Avatar name={user.name} src={user.avatarUrl} size={36} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-title-sm font-medium">{user.name}</div>
          <div className="truncate text-body-sm text-on-surface-variant">@{user.handle}</div>
        </div>
        <IconButton label="Sign out" onClick={() => logout.mutate()} disabled={logout.isPending}>
          <Icon name="logout" size={22} />
        </IconButton>
      </div>
    </aside>
  );
}
