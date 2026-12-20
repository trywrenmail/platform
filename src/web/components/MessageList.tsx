import type { MessageSummary } from '@shared/types';
import {
  AlertCircle,
  CheckCheck,
  Clock,
  EllipsisVertical,
  Paperclip,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { cn, relativeTime } from '../lib/format';
import { useMessages, useUpdateMessages } from '../lib/queries';
import { Checkbox, IconButton, Menu } from './ui';

function DeliveryIcon({ status }: { status: MessageSummary['status'] }) {
  if (status === 'sent')
    return <CheckCheck aria-label="Delivered" className="size-4 text-accent" />;
  if (status === 'queued')
    return <Clock aria-label="Sending" className="size-3.5 text-fg-subtle" />;
  if (status === 'failed')
    return <AlertCircle aria-label="Failed" className="size-4 text-red-400" />;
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
  const unread = !message.isRead;

  return (
    <li
      className={cn(
        'group relative flex gap-4 border-b border-line px-4 py-5 transition-colors hover:bg-hover md:px-5',
        selected && 'bg-accent-soft',
      )}
    >
      {/* stretched link keeps the row clickable without nesting buttons in an <a> */}
      <Link to={href} className="absolute inset-0" aria-label={`Open: ${message.subject}`} />
      <div className="relative z-10 pt-0.5">
        <Checkbox checked={selected} onChange={onSelect} label={`Select ${message.subject}`} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[13px] text-fg-muted">
          {unread && (
            <span className="size-1.5 shrink-0 rounded-full bg-accent">
              <span className="sr-only">Unread</span>
            </span>
          )}
          <span className={cn('truncate', unread && 'font-semibold text-fg')}>
            {outgoing && message.status !== 'draft' ? `To: ${who}` : who}
          </span>
          {message.status === 'draft' && <span className="text-red-400/90">Draft</span>}
          {showSender && message.sentBy && (
            <span className="shrink-0 rounded bg-raised px-1.5 py-px text-[11px] text-fg-subtle">
              by {message.sentBy.name.split(' ')[0]}
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-2 pl-3 text-[12px] text-fg-subtle tabular-nums">
            {message.hasAttachments && (
              <Paperclip className="size-3.5" aria-label="Has attachments" />
            )}
            <DeliveryIcon status={message.status} />
            {relativeTime(message.date)}
          </span>
        </div>
        <div
          className={cn(
            'mt-2 truncate text-[16px]',
            unread ? 'font-semibold text-fg' : 'text-fg/90',
          )}
        >
          {message.subject || '(no subject)'}
        </div>
        <div className="mt-2 flex items-center gap-4">
          <p className="min-w-0 flex-1 truncate text-[13px] text-fg-muted">{message.snippet}</p>
          <button
            type="button"
            aria-label={message.isStarred ? 'Unstar' : 'Star'}
            aria-pressed={message.isStarred}
            onClick={onToggleStar}
            className={cn(
              'relative z-10 -m-1 rounded p-1 transition-colors',
              message.isStarred
                ? 'text-amber-400'
                : 'text-fg-subtle/40 group-hover:text-fg-subtle hover:!text-amber-300',
            )}
          >
            <Star className="size-4" fill="currentColor" />
          </button>
        </div>
      </div>
    </li>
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

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 px-4 md:px-6">
        <Search className="size-5 shrink-0 text-fg-subtle" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${folderName.toLowerCase()}...`}
          aria-label={`Search ${folderName}`}
          className="h-10 min-w-0 flex-1 bg-transparent text-[16px] text-fg placeholder:text-fg-subtle focus:outline-none"
        />
        <IconButton label="Refresh" onClick={() => list.refetch()}>
          <RefreshCw className={cn('size-[18px]', list.isFetching && 'animate-spin')} />
        </IconButton>
        <Menu
          trigger={(toggleMenu) => (
            <IconButton label="More actions" onClick={toggleMenu}>
              <EllipsisVertical className="size-[18px]" />
            </IconButton>
          )}
          items={[
            {
              label: 'Mark all as read',
              onSelect: () =>
                setRead(
                  visible.map((m) => m.id),
                  true,
                ),
            },
            {
              label: 'Select all',
              onSelect: () => setSelected(new Set(visible.map((m) => m.id))),
            },
          ]}
        />
      </div>

      <div className="flex h-10 shrink-0 items-center gap-3 px-4 md:px-6">
        <Checkbox
          checked={all}
          indeterminate={some}
          onChange={(on) => setSelected(on ? new Set(visible.map((m) => m.id)) : new Set())}
          label="Select all"
        />
        {selectedIds.length > 0 ? (
          <div className="flex items-center gap-1 text-[13px]">
            <span className="mr-2 text-fg-muted">{selectedIds.length} selected</span>
            <button
              type="button"
              className="rounded px-2 py-1 text-fg-muted hover:bg-raised hover:text-fg"
              onClick={() => setRead(selectedIds, true)}
            >
              Mark read
            </button>
            <button
              type="button"
              className="rounded px-2 py-1 text-fg-muted hover:bg-raised hover:text-fg"
              onClick={() => setRead(selectedIds, false)}
            >
              Mark unread
            </button>
            {canMove && folderKey !== 'trash' && (
              <button
                type="button"
                className="rounded px-2 py-1 text-red-400 hover:bg-raised"
                onClick={() => {
                  moveToTrash(selectedIds);
                  setSelected(new Set());
                }}
              >
                Delete
              </button>
            )}
          </div>
        ) : (
          <span className="text-[13px] text-fg-muted">{folderName}</span>
        )}
      </div>

      {list.isError ? (
        <div className="flex flex-1 items-center justify-center text-[13px] text-red-400">
          Couldn't load messages.
        </div>
      ) : list.isPending ? (
        <div className="flex-1" aria-busy="true" />
      ) : visible.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-[13px] text-fg-subtle">
          {q ? `No messages match “${q}”` : `Nothing in ${folderName.toLowerCase()}`}
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto px-0 md:px-2">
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
