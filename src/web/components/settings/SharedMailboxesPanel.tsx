import type { AdminSharedMailbox } from '@shared/types';
import { Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useProviders, useSharedMailboxes, useSharedMailboxMutations } from '../../lib/queries';
import { useToast } from '../../lib/toast';
import {
  buttonCls,
  Card,
  dangerCls,
  Empty,
  ErrorText,
  Field,
  inputCls,
  primaryCls,
  Section,
} from './kit';

function ProviderSelect({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  const { data: providers = [] } = useProviders();
  return (
    <select
      id={id}
      className={inputCls}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">Default provider</option>
      {providers.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} ({p.type})
        </option>
      ))}
    </select>
  );
}

function MailboxRow({ mb }: { mb: AdminSharedMailbox }) {
  const m = useSharedMailboxMutations();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(mb.displayName);
  const [provider, setProvider] = useState(mb.providerId);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState('');

  return (
    <li className="border-b border-line px-4 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-raised">
          <Users className="size-4 text-fg-muted" />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[14px]">{mb.displayName}</div>
          <div className="truncate text-[12px] text-fg-subtle">
            {mb.address} · {mb.memberCount} member{mb.memberCount === 1 ? '' : 's'}
          </div>
        </div>
        <Link to={`/settings/members?mailbox=${mb.id}`} className={buttonCls}>
          Members
        </Link>
        <button type="button" className={buttonCls} onClick={() => setEditing((e) => !e)}>
          Edit
        </button>
        <button type="button" className={buttonCls} onClick={() => setDeleting((d) => !d)}>
          Delete
        </button>
      </div>

      {editing && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            m.update.mutate(
              { id: mb.id, displayName: name, providerId: provider },
              { onSuccess: () => setEditing(false) },
            );
          }}
        >
          <Field label="Display name" className="min-w-48 flex-1">
            {(id) => (
              <input
                id={id}
                className={inputCls}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}
          </Field>
          <Field label="Send with" className="min-w-48 flex-1">
            {(id) => <ProviderSelect id={id} value={provider} onChange={setProvider} />}
          </Field>
          <button type="submit" className={primaryCls} disabled={m.update.isPending}>
            Save
          </button>
          <ErrorText error={m.update.error} />
        </form>
      )}

      {deleting && (
        <form
          className="mt-3 space-y-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            m.remove.mutate(
              { id: mb.id, confirm },
              { onSuccess: () => toast(`Deleted ${mb.address}`) },
            );
          }}
        >
          <p className="text-[12px] text-red-300">
            This permanently deletes the mailbox, all of its mail and attachments, and its member
            list. The audit log keeps a record. This cannot be undone.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={`Type ${mb.address} to confirm`} className="min-w-64 flex-1">
              {(id) => (
                <input
                  id={id}
                  className={inputCls}
                  value={confirm}
                  autoComplete="off"
                  onChange={(e) => setConfirm(e.target.value)}
                />
              )}
            </Field>
            <button
              type="submit"
              className={dangerCls}
              disabled={confirm.trim().toLowerCase() !== mb.address || m.remove.isPending}
            >
              Delete forever
            </button>
          </div>
          <ErrorText error={m.remove.error} />
        </form>
      )}
    </li>
  );
}

function CreateMailbox({ onDone }: { onDone: () => void }) {
  const m = useSharedMailboxMutations();
  const toast = useToast();
  const [address, setAddress] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [providerId, setProviderId] = useState<string | null>(null);
  return (
    <Card className="p-5">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          m.create.mutate(
            { address, displayName, providerId },
            {
              onSuccess: () => {
                toast(`Created ${address}`);
                onDone();
              },
            },
          );
        }}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Address">
            {(id) => (
              <input
                id={id}
                type="email"
                className={inputCls}
                placeholder="support@acme.com"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            )}
          </Field>
          <Field label="Display name">
            {(id) => (
              <input
                id={id}
                className={inputCls}
                placeholder="Support"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            )}
          </Field>
          <Field label="Send with">
            {(id) => <ProviderSelect id={id} value={providerId} onChange={setProviderId} />}
          </Field>
        </div>
        <p className="text-[12px] text-fg-subtle">
          Mail for this address is delivered here once your inbound source (Resend, Email Routing or
          IMAP) receives it. Add members next.
        </p>
        <ErrorText error={m.create.error} />
        <div className="flex gap-2">
          <button type="submit" className={primaryCls} disabled={m.create.isPending}>
            Create mailbox
          </button>
          <button type="button" className={buttonCls} onClick={onDone}>
            Cancel
          </button>
        </div>
      </form>
    </Card>
  );
}

export function SharedMailboxesPanel() {
  const { data, isPending } = useSharedMailboxes();
  const [adding, setAdding] = useState(false);
  return (
    <Section
      title="Shared mailboxes"
      description="Team addresses like support@ or sales@ that several people work from."
      action={
        !adding && (
          <button type="button" className={buttonCls} onClick={() => setAdding(true)}>
            New shared mailbox
          </button>
        )
      }
    >
      {adding && <CreateMailbox onDone={() => setAdding(false)} />}
      {!isPending && data?.length === 0 && !adding && <Empty>No shared mailboxes yet.</Empty>}
      {data && data.length > 0 && (
        <Card>
          <ul>
            {data.map((mb) => (
              <MailboxRow key={mb.id} mb={mb} />
            ))}
          </ul>
        </Card>
      )}
    </Section>
  );
}

export { ProviderSelect };
