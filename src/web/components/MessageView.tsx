import type { MessageDetail } from '@shared/types';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { buildReply } from '../lib/compose';
import { cn, fullDate } from '../lib/format';
import { useSignedIn, useUpdateMessages } from '../lib/queries';
import { buildEmailDocument, sanitizeEmailHtml } from '../lib/sanitize';
import { useCompose } from '../lib/store';
import { HtmlFrame } from './HtmlFrame';
import { Icon, type IconName } from './icons';
import { Avatar, IconButton } from './ui';

export function MessageView({ message, backHref }: { message: MessageDetail; backHref: string }) {
  const { mailboxes } = useSignedIn();
  const { openCompose } = useCompose();
  const update = useUpdateMessages(message.mailboxId);
  const navigate = useNavigate();
  const mailbox = mailboxes.find((mb) => mb.id === message.mailboxId);
  const canMove = (mailbox?.permissions.send || mailbox?.permissions.manage) ?? false;
  // Reply is offered if the user can send from any mailbox, not just this one: a read-only
  // member of Support can still answer from their personal mailbox.
  const canReply = mailboxes.some((mb) => mb.permissions.send);
  const setRead = (ids: string[], isRead: boolean) => update.mutate({ ids, isRead });

  // biome-ignore lint/correctness/useExhaustiveDependencies: mark read once per opened message
  useEffect(() => {
    if (!message.isRead) setRead([message.id], true);
  }, [message.id]);

  const respond = (mode: 'reply' | 'all' | 'forward') => {
    const draft = buildReply(message, mode, mailboxes);
    if (draft) openCompose(draft);
  };
  const hasOthers = message.to.length + message.cc.length > 1;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-1 px-2 md:px-3">
        <Link
          to={backHref}
          aria-label="Back to list"
          title="Back to list"
          className="state-layer inline-flex size-10 items-center justify-center rounded-full text-on-surface-variant"
        >
          <Icon name="back" size={24} />
        </Link>
        <div className="ml-auto flex items-center">
          <IconButton
            label={message.isStarred ? 'Unstar' : 'Star'}
            selected={message.isStarred}
            onClick={() => update.mutate({ ids: [message.id], isStarred: !message.isStarred })}
          >
            <Icon
              name="star"
              filled={message.isStarred}
              size={24}
              className={cn(message.isStarred && 'text-star')}
            />
          </IconButton>
          <IconButton
            label="Mark as unread"
            onClick={() => {
              setRead([message.id], false);
              navigate(backHref);
            }}
          >
            <Icon name="markUnread" size={24} />
          </IconButton>
          {canMove && message.folder !== 'trash' && (
            <IconButton
              label="Move to Trash"
              onClick={() => {
                update.mutate({ ids: [message.id], folder: 'trash' });
                navigate(backHref);
              }}
            >
              <Icon name="trash" size={24} />
            </IconButton>
          )}
        </div>
      </div>

      <article className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-10 md:px-8">
        <h1 className="max-w-4xl text-headline-sm text-balance text-on-surface">
          {message.subject || '(no subject)'}
        </h1>

        <div className="mt-6 flex items-start gap-3">
          <Avatar name={message.from.name || message.from.address} size={40} />
          <div className="min-w-0 flex-1 leading-snug">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-title-sm font-semibold text-on-surface">
                {message.from.name || message.from.address}
              </span>
              <span className="text-body-sm text-on-surface-variant">{message.from.address}</span>
            </div>
            <div className="truncate text-body-sm text-on-surface-variant">
              to {message.to.map((a) => a.name || a.address).join(', ') || 'nobody'}
              {message.cc.length > 0 && <>, cc {message.cc.map((a) => a.address).join(', ')}</>}
            </div>
            {message.sentBy && mailbox?.kind === 'shared' && (
              <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-surface-container-high px-1.5 text-label text-on-surface-variant">
                <Icon name="person" filled size={14} /> Sent by {message.sentBy.name}
              </div>
            )}
          </div>
          <time
            className="shrink-0 pt-0.5 text-label text-on-surface-variant tabular-nums"
            dateTime={message.date}
          >
            {fullDate(message.date)}
          </time>
        </div>

        {message.status === 'failed' && message.error && (
          <p className="mt-5 flex items-start gap-2 rounded-2xl bg-error-container px-4 py-3 text-body text-on-error-container">
            <Icon name="error" size={20} className="mt-px shrink-0" />
            Not sent. {message.error}
          </p>
        )}

        <Body message={message} />

        <Attachments message={message} />

        {canReply && (
          <div className="mt-8 flex flex-wrap gap-2">
            <ActionButton icon="reply" onClick={() => respond('reply')}>
              Reply
            </ActionButton>
            {hasOthers && (
              <ActionButton icon="replyAll" onClick={() => respond('all')}>
                Reply all
              </ActionButton>
            )}
            <ActionButton icon="forward" onClick={() => respond('forward')}>
              Forward
            </ActionButton>
          </div>
        )}
      </article>
    </div>
  );
}

/** M3 outlined button with a leading icon. */
function ActionButton({
  icon,
  onClick,
  children,
}: {
  icon: IconName;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="state-layer inline-flex h-10 items-center gap-2 rounded-full border border-outline pr-6 pl-4 text-title-sm font-medium text-on-surface-variant"
    >
      <Icon name={icon} size={20} />
      {children}
    </button>
  );
}

const fileUrl = (m: MessageDetail, attachmentId: string, inline = false) =>
  `/api/mailboxes/${m.mailboxId}/messages/${m.id}/attachments/${attachmentId}${inline ? '?inline=1' : ''}`;

function Body({ message }: { message: MessageDetail }) {
  const [allowRemote, setAllowRemote] = useState(false);
  const html = message.html;

  const prepared = useMemo(() => {
    if (!html) return null;
    const cidUrls: Record<string, string> = {};
    for (const a of message.attachments) {
      if (a.contentId) cidUrls[a.contentId] = fileUrl(message, a.id, true);
    }
    const { html: clean, remoteImages } = sanitizeEmailHtml(html, {
      allowRemoteImages: allowRemote,
      cidUrls,
    });
    return {
      doc: buildEmailDocument(clean, { allowRemoteImages: allowRemote }),
      remoteImages,
    };
  }, [html, allowRemote, message]);

  if (!prepared) {
    return (
      <div className="mt-8 max-w-[70ch] whitespace-pre-wrap text-body-lg text-on-surface">
        {message.textBody || <span className="text-on-surface-variant">(empty message)</span>}
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-3">
      {prepared.remoteImages > 0 && !allowRemote && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-card px-4 py-2 text-body-sm text-on-surface-variant">
          <Icon name="hideImage" size={20} className="shrink-0" />
          <span className="min-w-48 flex-1">
            Remote images are hidden. Loading them can tell the sender you opened this message.
          </span>
          <button
            type="button"
            onClick={() => setAllowRemote(true)}
            className="state-layer h-10 rounded-full px-3 text-title-sm font-medium text-primary"
          >
            Load images
          </button>
        </div>
      )}
      <HtmlFrame doc={prepared.doc} title={`Message: ${message.subject}`} />
    </div>
  );
}

const formatSize = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1024 ** 2
      ? `${(n / 1024).toFixed(0)} KB`
      : `${(n / 1024 ** 2).toFixed(1)} MB`;

function Attachments({ message }: { message: MessageDetail }) {
  const files = message.attachments.filter((a) => !a.inline);
  if (!files.length) return null;
  return (
    <div className="mt-6">
      <h2 className="mb-2 flex items-center gap-1.5 text-title-sm font-medium text-on-surface-variant">
        <Icon name="attach" size={18} className="rotate-45" /> {files.length} attachment
        {files.length === 1 ? '' : 's'}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {files.map((a) => (
          <li key={a.id}>
            <a
              href={fileUrl(message, a.id)}
              download={a.filename}
              className="state-layer flex max-w-72 items-center gap-3 rounded-xl border border-outline-variant py-2 pr-4 pl-3 text-on-surface"
            >
              <Icon name="download" size={20} className="shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block truncate text-title-sm font-medium">{a.filename}</span>
                <span className="block text-label text-on-surface-variant">
                  {formatSize(a.size)}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
