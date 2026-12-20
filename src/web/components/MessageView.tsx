import type { MessageDetail } from '@shared/types';
import { ArrowLeft, Forward, MailOpen, Reply, Star, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { cn, formatAddress, fullDate } from '../lib/format';
import { useSignedIn, useUpdateMessages } from '../lib/queries';
import { useCompose } from '../lib/store';
import { Avatar, IconButton } from './ui';

const quote = (m: MessageDetail) =>
  `\n\nOn ${fullDate(m.date)}, ${formatAddress(m.from)} wrote:\n${(m.textBody ?? '')
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n')}`;

export function MessageView({ message, backHref }: { message: MessageDetail; backHref: string }) {
  const { mailboxes } = useSignedIn();
  const { openCompose } = useCompose();
  const update = useUpdateMessages(message.mailboxId);
  const navigate = useNavigate();
  const mailbox = mailboxes.find((mb) => mb.id === message.mailboxId);
  const canSend = mailbox?.permissions.send ?? false;
  const canMove = canSend || (mailbox?.permissions.manage ?? false);
  const setRead = (ids: string[], isRead: boolean) => update.mutate({ ids, isRead });

  // biome-ignore lint/correctness/useExhaustiveDependencies: mark read once per opened message
  useEffect(() => {
    if (!message.isRead) setRead([message.id], true);
  }, [message.id]);

  const reply = () =>
    openCompose({
      fromMailboxId: message.mailboxId,
      to:
        message.status === 'received'
          ? message.from.address
          : message.to.map((a) => a.address).join(', '),
      subject: message.subject.startsWith('Re:') ? message.subject : `Re: ${message.subject}`,
      body: quote(message),
      inReplyTo: message.id,
    });

  const forward = () =>
    openCompose({
      fromMailboxId: message.mailboxId,
      subject: `Fwd: ${message.subject}`,
      body: quote(message),
    });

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
          </div>
          <time className="shrink-0 text-[12px] text-fg-subtle" dateTime={message.date}>
            {fullDate(message.date)}
          </time>
        </div>

        {/* Plain text only for now. HTML bodies will render sanitized in a sandboxed iframe
            with remote images blocked by default. */}
        <div className="mt-8 max-w-3xl whitespace-pre-wrap text-[14px] leading-relaxed text-fg/90">
          {message.textBody || <span className="text-fg-subtle">(empty message)</span>}
        </div>

        {canSend && (
          <div className="mt-10 flex gap-2">
            <button
              type="button"
              onClick={reply}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3.5 text-[13px] hover:bg-raised"
            >
              <Reply className="size-4" /> Reply
            </button>
            <button
              type="button"
              onClick={forward}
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
