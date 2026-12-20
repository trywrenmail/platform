import type { MailboxSummary } from '@shared/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { useId, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { cn } from '../lib/format';
import { keys, useSignedIn } from '../lib/queries';
import { useToast } from '../lib/toast';
import { Avatar } from './ui';

type Settings = { signature: string | null; fromNameMode: MailboxSummary['fromNameMode'] };

function useSaveSettings(mailboxId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<Settings>) => api.patch(`/mailboxes/${mailboxId}/settings`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.me }),
  });
}

function MailboxCard({ mailbox, userName }: { mailbox: MailboxSummary; userName: string }) {
  const save = useSaveSettings(mailbox.id);
  const toast = useToast();
  const sigId = useId();
  const [signature, setSignature] = useState(mailbox.signature ?? '');
  const [mode, setMode] = useState(mailbox.fromNameMode);
  const dirty = signature !== (mailbox.signature ?? '') || mode !== mailbox.fromNameMode;
  const shared = mailbox.kind === 'shared';

  const preview = (m: Settings['fromNameMode']) =>
    m === 'user_and_mailbox' ? `${userName} (${mailbox.displayName})` : mailbox.displayName;

  return (
    <form
      className="rounded-xl border border-line bg-panel p-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          { signature: signature || null, ...(shared && { fromNameMode: mode }) },
          { onSuccess: () => toast(`Saved ${mailbox.displayName}`) },
        );
      }}
    >
      <div className="flex items-center gap-3">
        {shared ? (
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-raised">
            <Users className="size-4 text-fg-muted" />
          </span>
        ) : (
          <Avatar name={mailbox.displayName} size={32} />
        )}
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[14px]">{mailbox.displayName}</div>
          <div className="truncate text-[12px] text-fg-subtle">{mailbox.address}</div>
        </div>
      </div>

      <div className="mt-4 space-y-1">
        <label htmlFor={sigId} className="block text-[12px] text-fg-muted">
          Signature
        </label>
        <textarea
          id={sigId}
          rows={3}
          maxLength={2000}
          value={signature}
          onChange={(e) => setSignature(e.target.value)}
          placeholder={shared ? `The ${mailbox.displayName} team` : 'Your name, role, phone…'}
          className="w-full resize-y rounded-lg border border-line-strong bg-bg px-3 py-2 text-[13px] text-fg placeholder:text-fg-subtle focus:border-accent-line focus:outline-none"
        />
        <p className="text-[12px] text-fg-subtle">
          Added to new messages and replies sent from this mailbox. Senders can edit it per message.
        </p>
      </div>

      {shared && (
        <fieldset className="mt-4 space-y-2">
          <legend className="text-[12px] text-fg-muted">Sender name on outgoing mail</legend>
          {(['mailbox', 'user_and_mailbox'] as const).map((m) => (
            <label
              key={m}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-[13px]',
                mode === m ? 'border-accent-line bg-accent-soft' : 'border-line hover:bg-hover',
              )}
            >
              <input
                type="radio"
                name={`mode-${mailbox.id}`}
                checked={mode === m}
                onChange={() => setMode(m)}
                className="accent-[var(--color-accent)]"
              />
              <span className="flex-1">
                {m === 'mailbox' ? 'Mailbox name only' : 'Teammate and mailbox'}
              </span>
              <code className="truncate text-[12px] text-fg-subtle">
                {preview(m)} &lt;{mailbox.address}&gt;
              </code>
            </label>
          ))}
        </fieldset>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="submit"
          disabled={!dirty || save.isPending}
          className="h-8 rounded-lg bg-accent px-4 text-[12px] font-semibold text-black hover:bg-accent-strong disabled:opacity-40"
        >
          Save
        </button>
        {save.error && <span className="text-[12px] text-red-400">{errorMessage(save.error)}</span>}
      </div>
    </form>
  );
}

/** Mailboxes the current user manages: their own, plus shared ones they're a manager of. */
export function MailboxSettingsPanel() {
  const { user, mailboxes } = useSignedIn();
  const managed = mailboxes.filter((m) => m.permissions.manage);
  if (!managed.length) return null;
  return (
    <section className="max-w-2xl">
      <h2 className="text-[16px] font-semibold">Mailboxes</h2>
      <p className="mt-1 text-[13px] text-fg-muted">
        Signatures and how your name appears when you send from a shared mailbox.
      </p>
      <div className="mt-4 space-y-4">
        {managed.map((m) => (
          <MailboxCard key={m.id} mailbox={m} userName={user.name} />
        ))}
      </div>
    </section>
  );
}
