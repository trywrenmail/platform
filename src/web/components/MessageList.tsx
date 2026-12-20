import type { MessageSummary } from '@shared/types';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { isSystemFolder, SYSTEM_FOLDERS } from '../lib/folders';
import { cn, relativeTime } from '../lib/format';
import { useMessages, useUpdateMessages } from '../lib/queries';
import { ScallopBadge } from './brand';
import { Icon } from './icons';
import { Avatar, Checkbox, IconButton, Menu } from './ui';

function DeliveryIcon({ status }: { status: MessageSummary['status'] }) {
  if (status === 'sent')
    return <Icon name="doneAll" size={18} className="text-primary" aria-label="Delivered" />;
  if (status === 'queued') return <Icon name="schedule" size={16} aria-label="Sending" />;
  if (status === 'failed')
    return <Icon name="error" size={18} className="text-error" aria-label="Not sent" />;
  return null;
}

function MessageRow({
  message,
  href,
  selected,
  onSelect,
  onToggleStar,
  showSender,
}: {
  showSender: boolean;
  message: MessageSummary;
  href: string;
  selected: boolean;
  onSelect: (v: boolean) => void;
  onToggleStar: () => void;
}) {
  const outgoing = message.status !== 'received';
  const who = outgoing
    ? message.to.map((a) => a.name || a.address).join(', ') || '(no recipients)'
    : message.from.name || message.from.address;
  const avatarName = outgoing ? (message.to[0]?.name ?? message.to[0]?.address ?? who) : who;
  const unread = !message.isRead;

  return (
    <li
      className={cn(
        'group state-layer relative mx-2 flex gap-4 rounded-2xl py-3 pr-3 pl-3 text-on-surface',
        selected && 'bg-secondary-container',
      )}
    >
      {/* stretched link keeps the row clickable without nesting buttons in an <a> */}
      <Link
        to={href}
        className="absolute inset-0 rounded-2xl"
        aria-label={`Open: ${message.subject || '(no subject)'}`}
      />
      {/* the avatar is the selection control: it turns into a scalloped check */}
      <label className="relative z-10 self-start rounded-full">
        <input
          type="checkbox"
          checked={selected}
          onChange={(e) => onSelect(e.target.checked)}
          aria-label={`Select ${message.subject || 'message'}`}
          className="peer sr-only"
        />
        <span className="block cursor-pointer rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
          <Avatar name={avatarName} size={40} selected={selected} />
        </span>
      </label>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              'truncate text-title-sm',
              unread ? 'font-bold text-on-surface' : 'font-medium text-on-surface-variant',
            )}
          >
            {outgoing && message.status !== 'draft' ? `To: ${who}` : who}
          </span>
          {unread && <span className="sr-only">Unread</span>}
          {message.status === 'draft' && (
            <span className="shrink-0 text-label font-medium text-error">Draft</span>
          )}
          {showSender && message.sentBy && (
            <span className="shrink-0 rounded-md bg-surface-container-high px-1.5 text-label text-on-surface-variant">
              by {message.sentBy.name.split(' ')[0]}
            </span>
          )}
          <span
            className={cn(
              'ml-auto flex shrink-0 items-center gap-1.5 pl-2 text-label tabular-nums',
              unread ? 'font-bold text-on-surface' : 'text-on-surface-variant',
            )}
          >
            {message.hasAttachments && (
              <Icon name="attach" size={16} className="rotate-45" aria-label="Has attachments" />
            )}
            <DeliveryIcon status={message.status} />
            {relativeTime(message.date)}
          </span>
        </div>
        <div
          className={cn(
            'mt-0.5 truncate text-body',
            unread ? 'font-semibold text-on-surface' : 'text-on-surface',
          )}
        >
          {message.subject || '(no subject)'}
        </div>
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-body text-on-surface-variant">
            {message.snippet || '\u00a0'}
          </p>
          <button
            type="button"
            aria-label={message.isStarred ? 'Unstar' : 'Star'}
            aria-pressed={message.isStarred}
            onClick={onToggleStar}
            className={cn(
              'state-layer relative z-10 -my-2 -mr-1 inline-flex size-9 items-center justify-center rounded-full transition-colors',
              message.isStarred
                ? 'text-star'
                : 'text-on-surface-variant/60 group-hover:text-on-surface-variant',
            )}
          >
            <Icon name="star" filled={message.isStarred} size={20} />
          </button>
        </div>
      </div>
    </li>
  );
}

function EmptyState({
  folderKey,
  folderName,
  query,
}: {
  folderKey: string;
  folderName: string;
  query: string;
}) {
  const icon = query
    ? 'search'
    : isSystemFolder(folderKey)
      ? (SYSTEM_FOLDERS.find((f) => f.key === folderKey)?.icon ?? 'inbox')
      : 'label';
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-16 text-center">
      <ScallopBadge size={104}>
        <Icon name={icon} size={44} />
      </ScallopBadge>
      <div>
        <h2 className="text-title-lg text-on-surface">
          {query ? 'No matching messages' : `Nothing in ${folderName}`}
        </h2>
        <p className="mt-1 text-body text-on-surface-variant">
          {query
            ? `Nothing in ${folderName} matches “${query}”.`
            : folderKey === 'inbox'
              ? 'New mail for this mailbox shows up here.'
              : 'Messages you move here will show up in this list.'}
        </p>
      </div>
    </div>
  );
}

function LoadingRows() {
  return (
    <ul aria-busy="true" aria-label="Loading messages" className="space-y-1 px-2 pt-1">
      {Array.from({ length: 6 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
        <li key={i} className="flex animate-pulse gap-4 rounded-2xl p-3">
          <span className="scallop size-10 shrink-0 bg-surface-container-high" />
          <span className="flex-1 space-y-2 pt-1">
            <span className="block h-3 w-1/3 rounded-full bg-surface-container-high" />
            <span className="block h-3 w-2/3 rounded-full bg-surface-container-high" />
            <span className="block h-3 w-1/2 rounded-full bg-surface-container" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function MessageList({
  mailboxId,
  folderKey,
  folderName,
  canMove,
  shared,
}: {
  /** shared mailboxes show which teammate sent each outgoing message */
  shared: boolean;
  mailboxId: string;
  folderKey: string;
  folderName: string;
  /** server also enforces this: moving needs send or manage */
  canMove: boolean;
}) {
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const list = useMessages(mailboxId, folderKey, q);
  const update = useUpdateMessages(mailboxId);
  const visible = list.data ?? [];

  // debounce server-side search
  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const setRead = (ids: string[], isRead: boolean) => update.mutate({ ids, isRead });
  const moveToTrash = (ids: string[]) => update.mutate({ ids, folder: 'trash' });

  const selectedIds = visible.filter((m) => selected.has(m.id)).map((m) => m.id);
  const all = visible.length > 0 && selectedIds.length === visible.length;
  const some = selectedIds.length > 0 && !all;
  const clear = () => setSelected(new Set());

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 px-4 pt-1 pb-2 md:px-5">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-surface-container-high px-4 text-on-surface-variant focus-within:bg-surface-container-highest">
          <Icon name="search" size={22} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${folderName.toLowerCase()}`}
            aria-label={`Search ${folderName}`}
            className="h-full min-w-0 flex-1 bg-transparent text-body-lg text-on-surface placeholder:text-on-surface-variant focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="state-layer -mr-2 inline-flex size-8 items-center justify-center rounded-full"
            >
              <Icon name="close" size={20} />
            </button>
          )}
        </label>
        <IconButton label="Refresh" onClick={() => list.refetch()}>
          <Icon name="refresh" size={22} className={cn(list.isFetching && 'animate-spin')} />
        </IconButton>
        <Menu
          trigger={(toggleMenu) => (
            <IconButton label="More actions" onClick={toggleMenu}>
              <Icon name="more" size={22} />
            </IconButton>
          )}
          items={[
            {
              label: 'Mark all as read',
              icon: 'doneAll',
              onSelect: () =>
                setRead(
                  visible.map((m) => m.id),
                  true,
                ),
            },
            {
              label: 'Select all',
              icon: 'check',
              onSelect: () => setSelected(new Set(visible.map((m) => m.id))),
            },
          ]}
        />
      </div>

      <div className="flex h-12 shrink-0 items-center gap-1 px-3 md:px-4">
        <Checkbox
          checked={all}
          indeterminate={some}
          onChange={(on) => setSelected(on ? new Set(visible.map((m) => m.id)) : new Set())}
          label="Select all"
        />
        {selectedIds.length > 0 ? (
          <div className="flex flex-1 items-center gap-1">
            <span className="mr-2 text-title-sm font-medium text-on-surface">
              {selectedIds.length} selected
            </span>
            <IconButton label="Mark as read" onClick={() => setRead(selectedIds, true)}>
              <Icon name="markRead" size={22} />
            </IconButton>
            <IconButton label="Mark as unread" onClick={() => setRead(selectedIds, false)}>
              <Icon name="markUnread" size={22} />
            </IconButton>
            {canMove && folderKey !== 'trash' && (
              <IconButton
                label="Move to Trash"
                onClick={() => {
                  moveToTrash(selectedIds);
                  clear();
                }}
              >
                <Icon name="trash" size={22} />
              </IconButton>
            )}
            <IconButton label="Clear selection" onClick={clear} className="ml-auto">
              <Icon name="close" size={22} />
            </IconButton>
          </div>
        ) : (
          <h2 className="text-title-sm font-medium text-on-surface-variant">{folderName}</h2>
        )}
      </div>

      {list.isError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <Icon name="error" size={32} className="text-error" />
          <p className="text-body text-on-surface">Couldn't load messages.</p>
          <button
            type="button"
            onClick={() => list.refetch()}
            className="state-layer h-10 rounded-full px-6 text-title-sm font-medium text-primary"
          >
            Try again
          </button>
        </div>
      ) : list.isPending ? (
        <LoadingRows />
      ) : visible.length === 0 ? (
        <EmptyState folderKey={folderKey} folderName={folderName} query={q} />
      ) : (
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-24">
          {visible.map((m) => (
            <MessageRow
              key={m.id}
              message={m}
              href={`/${mailboxId}/${folderKey}/${m.id}`}
              selected={selected.has(m.id)}
              onSelect={(on) => toggle(m.id, on)}
              onToggleStar={() => update.mutate({ ids: [m.id], isStarred: !m.isStarred })}
              showSender={shared}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
