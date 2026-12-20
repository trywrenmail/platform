import type { MessageDetail } from '@shared/types';
import {
  ArrowLeft,
  Download,
  Forward,
  ImageOff,
  MailOpen,
  Paperclip,
  Reply,
  ReplyAll,
  Star,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { buildReply } from '../lib/compose';
import { cn, fullDate } from '../lib/format';
import { useSignedIn, useUpdateMessages } from '../lib/queries';
import { buildEmailDocument, sanitizeEmailHtml } from '../lib/sanitize';
import { useCompose } from '../lib/store';
import { HtmlFrame } from './HtmlFrame';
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
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line px-3 md:px-5">
        <Link
          to={backHref}
          aria-label="Back to list"
          className="inline-flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-raised hover:text-fg"
        >
          <ArrowLeft className="size-[18px]" />
        </Link>
        <div className="ml-auto flex items-center gap-1">
          <IconButton
            label={message.isStarred ? 'Unstar' : 'Star'}
            onClick={() => update.mutate({ ids: [message.id], isStarred: !message.isStarred })}
          >
            <Star
              className={cn('size-[18px]', message.isStarred && 'text-amber-400')}
              fill={message.isStarred ? 'currentColor' : 'none'}
            />
          </IconButton>
          <IconButton
            label="Mark unread"
            onClick={() => {
              setRead([message.id], false);
              navigate(backHref);
            }}
          >
            <MailOpen className="size-[18px]" />
          </IconButton>
          {canMove && message.folder !== 'trash' && (
            <IconButton
              label="Delete"
              onClick={() => {
                update.mutate({ ids: [message.id], folder: 'trash' });
                navigate(backHref);
              }}
            >
              <Trash2 className="size-[18px]" />
            </IconButton>
          )}
        </div>
      </div>

      <article className="min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-10">
        <h1 className="text-[20px] font-semibold leading-snug">
          {message.subject || '(no subject)'}
        </h1>

        <div className="mt-5 flex items-start gap-3">
          <Avatar name={message.from.name || message.from.address} size={36} />
          <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
            <div>
              <span className="font-medium text-fg">
                {message.from.name || message.from.address}
              </span>{' '}
              <span className="text-fg-subtle">&lt;{message.from.address}&gt;</span>
            </div>
            <div className="truncate text-fg-muted">
              to {message.to.map((a) => a.name || a.address).join(', ') || '—'}
              {message.cc.length > 0 && <>, cc {message.cc.map((a) => a.address).join(', ')}</>}
            </div>
            {message.sentBy && mailbox?.kind === 'shared' && (
              <div className="text-fg-subtle">Sent by {message.sentBy.name}</div>
            )}
          </div>
          <time className="shrink-0 text-[12px] text-fg-subtle" dateTime={message.date}>
            {fullDate(message.date)}
          </time>
        </div>

        <Body message={message} />

        <Attachments message={message} />

        {canReply && (
          <div className="mt-10 flex gap-2">
            <button
              type="button"
              onClick={() => respond('reply')}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3.5 text-[13px] hover:bg-raised"
            >
              <Reply className="size-4" /> Reply
            </button>
            {hasOthers && (
              <button
                type="button"
                onClick={() => respond('all')}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3.5 text-[13px] hover:bg-raised"
              >
                <ReplyAll className="size-4" /> Reply all
              </button>
            )}
            <button
              type="button"
              onClick={() => respond('forward')}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3.5 text-[13px] hover:bg-raised"
            >
              <Forward className="size-4" /> Forward
            </button>
          </div>
        )}
      </article>
    </div>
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
      <div className="mt-8 max-w-3xl whitespace-pre-wrap text-[14px] leading-relaxed text-fg/90">
        {message.textBody || <span className="text-fg-subtle">(empty message)</span>}
      </div>
    );
  }

  return (
    <div className="mt-6 max-w-4xl space-y-3">
      {prepared.remoteImages > 0 && !allowRemote && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-raised px-3 py-2 text-[12px] text-fg-muted">
          <ImageOff className="size-4 shrink-0" />
          <span className="flex-1">
            Remote images are hidden. Loading them can tell the sender you opened this message.
          </span>
          <button
            type="button"
            onClick={() => setAllowRemote(true)}
            className="rounded-md border border-line-strong px-2.5 py-1 text-fg hover:bg-hover"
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
    <div className="mt-6 max-w-4xl">
      <div className="mb-2 flex items-center gap-1.5 text-[12px] text-fg-subtle">
        <Paperclip className="size-3.5" /> {files.length} attachment{files.length === 1 ? '' : 's'}
      </div>
      <ul className="flex flex-wrap gap-2">
        {files.map((a) => (
          <li key={a.id}>
            <a
              href={fileUrl(message, a.id)}
              download={a.filename}
              className="flex max-w-72 items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-[13px] hover:bg-raised"
            >
              <Download className="size-4 shrink-0 text-fg-muted" />
              <span className="truncate">{a.filename}</span>
              <span className="shrink-0 text-[11px] text-fg-subtle">{formatSize(a.size)}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
