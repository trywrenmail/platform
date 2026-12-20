import type { MailboxSummary } from '@shared/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { cn } from '../lib/format';
import { keys, useSignedIn } from '../lib/queries';
import { useToast } from '../lib/toast';
import { ErrorText, Field, primaryCls, textareaCls } from './settings/kit';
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
  const [signature, setSignature] = useState(mailbox.signature ?? '');
  const [mode, setMode] = useState(mailbox.fromNameMode);
  const dirty = signature !== (mailbox.signature ?? '') || mode !== mailbox.fromNameMode;
  const shared = mailbox.kind === 'shared';

  const preview = (m: Settings['fromNameMode']) =>
    m === 'user_and_mailbox' ? `${userName} (${mailbox.displayName})` : mailbox.displayName;

  return (
    <form
      className="rounded-2xl bg-card p-5"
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
          <Avatar name={mailbox.address} icon="group" size={40} />
        ) : (
          <Avatar name={mailbox.displayName} size={32} />
        )}
        <div className="min-w-0 leading-tight">
          <div className="truncate text-body">{mailbox.displayName}</div>
          <div className="truncate text-label text-on-surface-variant">{mailbox.address}</div>
        </div>
      </div>

      <Field
        label="Signature"
        className="mt-4"
        hint="Added to new messages and replies sent from this mailbox. Senders can edit it per message."
      >
        {(id) => (
          <textarea
            id={id}
            rows={3}
            maxLength={2000}
            value={signature}
            onChange={(e) => setSignature(e.target.value)}
            placeholder={shared ? `The ${mailbox.displayName} team` : 'Your name, role, phone…'}
            className={textareaCls}
          />
        )}
      </Field>

      {shared && (
        <fieldset className="mt-5 min-w-0 space-y-2">
          <legend className="mb-2 px-1 text-title-sm font-medium text-on-surface-variant">
            Sender name on outgoing mail
          </legend>
          {(['mailbox', 'user_and_mailbox'] as const).map((m) => (
            <label
              key={m}
              className={cn(
                'state-layer flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 text-body',
                mode === m
                  ? 'border-transparent bg-secondary-container text-on-secondary-container'
                  : 'border-outline-variant text-on-surface',
              )}
            >
              <input
                type="radio"
                name={`mode-${mailbox.id}`}
                checked={mode === m}
                onChange={() => setMode(m)}
                className="size-5 accent-[var(--md-primary)]"
              />
              <span className="min-w-0 flex-1">
                {m === 'mailbox' ? 'Mailbox name only' : 'Teammate and mailbox'}
              </span>
              <code className="min-w-0 truncate text-label text-on-surface-variant">
                {preview(m)} &lt;{mailbox.address}&gt;
              </code>
            </label>
          ))}
        </fieldset>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button type="submit" disabled={!dirty || save.isPending} className={primaryCls}>
          Save
        </button>
        <ErrorText error={save.error} />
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
      <h2 className="text-headline-sm text-on-surface">Signatures</h2>
      <p className="mt-2 max-w-[65ch] text-body-lg text-on-surface-variant">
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
