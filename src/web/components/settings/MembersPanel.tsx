import type { MailboxPermissions, MemberSummary } from '@shared/types';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  useDirectory,
  useMemberMutations,
  useMembers,
  useSharedMailboxes,
  useSignedIn,
} from '../../lib/queries';
import { Avatar, Checkbox } from '../ui';
import {
  buttonCls,
  Card,
  dangerCls,
  Empty,
  ErrorText,
  Field,
  inputCls,
  primaryCls,
  RoleBadge,
  Section,
} from './kit';

const PERMS: { key: keyof MailboxPermissions; label: string; hint: string }[] = [
  { key: 'read', label: 'Read', hint: 'See and organize mail' },
  { key: 'send', label: 'Send as', hint: 'Send from this address' },
  { key: 'manage', label: 'Manage', hint: 'Members, folders, signature' },
];

function MemberRow({
  member,
  mailboxId,
  isAdmin,
}: {
  member: MemberSummary;
  mailboxId: string;
  isAdmin: boolean;
}) {
  const m = useMemberMutations(mailboxId);
  const [confirming, setConfirming] = useState(false);
  const set = (key: keyof MailboxPermissions, on: boolean) =>
    m.set.mutate({ userId: member.id, ...member.permissions, [key]: on });
  // the server is the authority; this only avoids offering changes that would be refused
  // Admins manage every shared mailbox by role, so their Manage box is informational.
  const canToggle = (key: keyof MailboxPermissions) =>
    member.editable && (key !== 'manage' || (isAdmin && member.role === 'manager'));

  return (
    <li className="flex flex-wrap items-center gap-4 border-b border-outline-variant px-4 py-3 last:border-b-0">
      <Avatar name={member.name} size={32} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex items-center gap-2 text-body">
          <span className="truncate">{member.name}</span>
          {member.role !== 'user' && <RoleBadge role={member.role} />}
        </div>
        <div className="truncate text-label text-on-surface-variant">{member.email}</div>
        <ErrorText error={m.set.error ?? m.remove.error} />
      </div>
      <div className="flex items-center gap-4">
        {PERMS.map((p) => (
          <div
            key={p.key}
            title={
              p.key === 'manage' && member.role === 'admin'
                ? 'Admins manage every shared mailbox'
                : p.hint
            }
            className={`flex items-center gap-1.5 text-label ${canToggle(p.key) ? 'text-on-surface-variant' : 'text-on-surface-variant opacity-60'}`}
          >
            <Checkbox
              checked={member.permissions[p.key]}
              onChange={(on) => canToggle(p.key) && set(p.key, on)}
              label={`${p.label} for ${member.name}`}
              className={canToggle(p.key) ? '' : 'pointer-events-none'}
            />
            {p.label}
          </div>
        ))}
      </div>
      {member.editable &&
        (confirming ? (
          <span className="flex gap-1">
            <button type="button" className={dangerCls} onClick={() => m.remove.mutate(member.id)}>
              Remove
            </button>
            <button type="button" className={buttonCls} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" className={buttonCls} onClick={() => setConfirming(true)}>
            Remove
          </button>
        ))}
    </li>
  );
}

function AddMember({ mailboxId, existing }: { mailboxId: string; existing: Set<string> }) {
  const { data: people = [] } = useDirectory();
  const m = useMemberMutations(mailboxId);
  const candidates = people.filter((p) => !existing.has(p.id));
  const [userId, setUserId] = useState('');
  const [send, setSend] = useState(true);
  const chosen = userId || candidates[0]?.id || '';
  if (!candidates.length) {
    return (
      <p className="px-4 py-3 text-label text-on-surface-variant">Everyone is already a member.</p>
    );
  }
  return (
    <form
      className="flex flex-wrap items-end gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        m.set.mutate(
          { userId: chosen, read: true, send, manage: false },
          { onSuccess: () => setUserId('') },
        );
      }}
    >
      <Field label="Add a teammate" className="min-w-56 flex-1">
        {(id) => (
          <select
            id={id}
            className={inputCls}
            value={chosen}
            onChange={(e) => setUserId(e.target.value)}
          >
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.email})
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="flex h-9 items-center gap-2 text-label text-on-surface-variant">
        <Checkbox checked={send} onChange={setSend} label="Allow sending as this mailbox" />
        Can send as
      </div>
      <button type="submit" className={primaryCls} disabled={!chosen || m.set.isPending}>
        Add
      </button>
      <ErrorText error={m.set.error} />
    </form>
  );
}

export function MembersPanel() {
  const { user, mailboxes } = useSignedIn();
  const isAdmin = user.role === 'admin';
  // Admins manage every shared mailbox, including ones they aren't a member of.
  const { data: all = [] } = useSharedMailboxes(isAdmin);
  const managed = isAdmin
    ? all.map((m) => ({ id: m.id, displayName: m.displayName, address: m.address }))
    : mailboxes.filter((mb) => mb.kind === 'shared' && mb.permissions.manage);
  const [params, setParams] = useSearchParams();
  const selected = params.get('mailbox') ?? '';
  const mailboxId = managed.some((m) => m.id === selected) ? selected : (managed[0]?.id ?? '');
  const setSelected = (id: string) => setParams({ mailbox: id }, { replace: true });
  const { data: members, isPending } = useMembers(mailboxId);

  return (
    <Section
      title="Members"
      description="Who can use each shared mailbox. Read lets people see the mail, Send as lets them send from its address, Manage lets managers run the mailbox. Every change is recorded in the audit log."
    >
      {managed.length === 0 ? (
        <Empty>You don't manage any shared mailboxes.</Empty>
      ) : (
        <>
          {managed.length > 1 && (
            <Field label="Mailbox" className="max-w-sm">
              {(id) => (
                <select
                  id={id}
                  className={inputCls}
                  value={mailboxId}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {managed.map((mb) => (
                    <option key={mb.id} value={mb.id}>
                      {mb.displayName} &lt;{mb.address}&gt;
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Card>
            {!isPending && members?.length === 0 && (
              <p className="px-4 py-5 text-body-sm text-on-surface-variant">No members yet.</p>
            )}
            <ul>
              {members?.map((mem) => (
                <MemberRow key={mem.id} member={mem} mailboxId={mailboxId} isAdmin={isAdmin} />
              ))}
            </ul>
            <div className="border-t border-outline-variant">
              <AddMember mailboxId={mailboxId} existing={new Set(members?.map((x) => x.id))} />
            </div>
          </Card>
          {!isAdmin && (
            <p className="text-label text-on-surface-variant">
              Managers can add and change members but can't grant Manage or change other managers.
            </p>
          )}
        </>
      )}
    </Section>
  );
}
