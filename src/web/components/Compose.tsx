import { useEffect, useId, useState } from 'react';
import { errorMessage } from '../lib/api';
import { applySignature } from '../lib/compose';
import { cn } from '../lib/format';
import { useSend, useSignedIn } from '../lib/queries';
import { type ComposeDraft, useCompose } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from './icons';
import { IconButton } from './ui';

const field =
  'h-11 w-full bg-transparent text-body-lg text-on-surface placeholder:text-on-surface-variant focus:outline-none';
const row =
  'flex items-center gap-3 border-b border-outline-variant px-4 focus-within:border-primary';
const rowLabel = 'w-16 shrink-0 text-body text-on-surface-variant';

const splitAddresses = (s: string) =>
  s
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);

export function Compose() {
  const { compose, closeCompose } = useCompose();
  const { mailboxes } = useSignedIn();
  const send = useSend();
  const toast = useToast();
  const [draft, setDraft] = useState<ComposeDraft | null>(compose);
  const [minimized, setMinimized] = useState(false);
  const ids = { from: useId(), to: useId(), cc: useId(), subject: useId(), body: useId() };

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when a new draft opens
  useEffect(() => {
    // New draft: add the From mailbox's signature (above any quoted text).
    const sig = (id?: string) => mailboxes.find((m) => m.id === id)?.signature;
    setDraft(
      compose && {
        ...compose,
        body: applySignature(compose.body, null, sig(compose.fromMailboxId)),
      },
    );
    setMinimized(false);
    send.reset();
  }, [compose]);

  useEffect(() => {
    if (!compose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeCompose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compose, closeCompose]);

  if (!compose || !draft) return null;

  // Only mailboxes the user may send as. The server re-checks send-as on every send.
  const sendable = mailboxes.filter((mb) => mb.permissions.send);
  const set = (patch: Partial<ComposeDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const canSend = draft.to.trim().length > 0 && sendable.some((m) => m.id === draft.fromMailboxId);

  return (
    <section
      aria-label="New message"
      className={cn(
        'fixed right-0 bottom-0 z-40 flex w-full flex-col overflow-hidden bg-surface-container-high shadow-e3 sm:right-6 sm:bottom-4 sm:w-[560px] sm:rounded-2xl',
        minimized ? 'h-14 sm:w-80' : 'h-[100dvh] sm:h-[min(640px,calc(100dvh-2rem))]',
      )}
    >
      <div className="flex h-14 shrink-0 items-center pr-2 pl-5">
        <h2 className="min-w-0 truncate text-title font-medium text-on-surface">
          {draft.subject || 'New message'}
        </h2>
        <div className="ml-auto flex">
          <IconButton
            label={minimized ? 'Expand' : 'Minimize'}
            onClick={() => setMinimized((m) => !m)}
          >
            <Icon
              name={minimized ? 'expand' : 'remove'}
              size={22}
              className={minimized ? 'rotate-180' : ''}
            />
          </IconButton>
          <IconButton label="Discard draft" onClick={closeCompose}>
            <Icon name="close" size={22} />
          </IconButton>
        </div>
      </div>

      {!minimized && (
        <form
          className="mx-2 mb-2 flex min-h-0 flex-1 flex-col rounded-xl bg-sheet"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSend) return;
            send.mutate(
              {
                fromMailboxId: draft.fromMailboxId,
                to: splitAddresses(draft.to),
                cc: splitAddresses(draft.cc),
                subject: draft.subject,
                text: draft.body,
                inReplyTo: draft.inReplyTo,
              },
              {
                onSuccess: () => {
                  closeCompose();
                  toast('Message sent');
                },
              },
            );
          }}
        >
          <div className={row}>
            <label htmlFor={ids.from} className={rowLabel}>
              From
            </label>
            <div className="relative flex-1">
              <select
                id={ids.from}
                value={draft.fromMailboxId}
                onChange={(e) => {
                  const next = e.target.value;
                  const sig = (id: string) => mailboxes.find((m) => m.id === id)?.signature;
                  set({
                    fromMailboxId: next,
                    body: applySignature(draft.body, sig(draft.fromMailboxId), sig(next)),
                  });
                }}
                className={cn(field, 'cursor-pointer appearance-none pr-6')}
              >
                {sendable.map((mb) => (
                  <option key={mb.id} value={mb.id}>
                    {mb.displayName} &lt;{mb.address}&gt;
                  </option>
                ))}
              </select>
              <Icon
                name="expand"
                size={22}
                className="pointer-events-none absolute top-2.5 right-0 text-on-surface-variant"
              />
            </div>
          </div>
          <div className={row}>
            <label htmlFor={ids.to} className={rowLabel}>
              To
            </label>
            <input
              id={ids.to}
              value={draft.to}
              onChange={(e) => set({ to: e.target.value })}
              className={field}
              autoComplete="off"
              // biome-ignore lint/a11y/noAutofocus: focusing the first field of a newly opened composer is expected
              autoFocus={!draft.to}
            />
          </div>
          <div className={row}>
            <label htmlFor={ids.cc} className={rowLabel}>
              Cc
            </label>
            <input
              id={ids.cc}
              value={draft.cc}
              onChange={(e) => set({ cc: e.target.value })}
              className={field}
              autoComplete="off"
            />
          </div>
          <div className={row}>
            <label htmlFor={ids.subject} className={rowLabel}>
              Subject
            </label>
            <input
              id={ids.subject}
              value={draft.subject}
              onChange={(e) => set({ subject: e.target.value })}
              className={field}
            />
          </div>
          <label htmlFor={ids.body} className="sr-only">
            Message
          </label>
          <textarea
            id={ids.body}
            value={draft.body}
            onChange={(e) => set({ body: e.target.value })}
            className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 text-body-lg text-on-surface focus:outline-none"
          />
          <div className="flex items-center gap-3 px-3 py-3">
            <button
              type="submit"
              disabled={!canSend || send.isPending}
              className="state-layer inline-flex h-10 items-center gap-2 rounded-full bg-primary pr-6 pl-4 text-title-sm font-medium text-on-primary transition-shadow hover:shadow-e1 disabled:cursor-not-allowed disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none"
            >
              <Icon name="send" filled size={18} />
              {send.isPending ? 'Sending…' : 'Send'}
            </button>
            {send.error && (
              <span role="alert" className="min-w-0 text-body-sm text-error">
                {errorMessage(send.error)}
              </span>
            )}
            {sendable.length === 0 && (
              <span className="text-body-sm text-on-surface-variant">
                You can’t send from any mailbox.
              </span>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
