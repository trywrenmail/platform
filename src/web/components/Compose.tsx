import { ChevronDown, Minus, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { errorMessage } from '../lib/api';
import { applySignature } from '../lib/compose';
import { cn } from '../lib/format';
import { useSend, useSignedIn } from '../lib/queries';
import { type ComposeDraft, useCompose } from '../lib/store';
import { useToast } from '../lib/toast';
import { IconButton } from './ui';

const field =
  'h-10 w-full bg-transparent text-[14px] text-fg placeholder:text-fg-subtle focus:outline-none';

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
        'fixed right-0 bottom-0 z-40 flex w-full flex-col border border-line-strong bg-panel shadow-2xl shadow-black/60 sm:right-6 sm:w-[560px] sm:rounded-t-xl',
        minimized ? 'h-12' : 'h-[min(620px,100dvh)]',
      )}
    >
      <div className="flex h-12 shrink-0 items-center border-b border-line pr-2 pl-4">
        <h2 className="text-[13px] font-medium">{draft.subject || 'New message'}</h2>
        <div className="ml-auto flex">
          <IconButton
            label={minimized ? 'Expand' : 'Minimize'}
            onClick={() => setMinimized((m) => !m)}
          >
            <Minus className="size-4" />
          </IconButton>
          <IconButton label="Discard" onClick={closeCompose}>
            <X className="size-4" />
          </IconButton>
        </div>
      </div>

      {!minimized && (
        <form
          className="flex min-h-0 flex-1 flex-col"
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
          <div className="flex items-center gap-3 border-b border-line px-4">
            <label htmlFor={ids.from} className="w-14 shrink-0 text-[13px] text-fg-subtle">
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
                  <option key={mb.id} value={mb.id} className="bg-panel">
                    {mb.displayName} &lt;{mb.address}&gt;
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-3 right-0 size-4 text-fg-subtle" />
            </div>
          </div>
          <div className="flex items-center gap-3 border-b border-line px-4">
            <label htmlFor={ids.to} className="w-14 shrink-0 text-[13px] text-fg-subtle">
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
          <div className="flex items-center gap-3 border-b border-line px-4">
            <label htmlFor={ids.cc} className="w-14 shrink-0 text-[13px] text-fg-subtle">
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
          <div className="flex items-center gap-3 border-b border-line px-4">
            <label htmlFor={ids.subject} className="w-14 shrink-0 text-[13px] text-fg-subtle">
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
            className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 text-[14px] leading-relaxed text-fg focus:outline-none"
          />
          <div className="flex items-center gap-3 border-t border-line px-4 py-3">
            <button
              type="submit"
              disabled={!canSend || send.isPending}
              className="h-9 rounded-lg bg-accent px-5 text-[13px] font-semibold text-black transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
            >
              Send
            </button>
            {send.error && (
              <span role="alert" className="text-[12px] text-red-400">
                {errorMessage(send.error)}
              </span>
            )}
            {sendable.length === 0 && (
              <span className="text-[12px] text-fg-subtle">You can’t send from any mailbox.</span>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
