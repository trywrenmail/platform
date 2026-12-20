import type { AuditEntryDto } from '@shared/types';
import { useState } from 'react';
import { fullDate } from '../../lib/format';
import { useAudit, useSharedMailboxes, useSignedIn } from '../../lib/queries';
import { buttonCls, Card, Empty, Field, inputCls, Section } from './kit';

const ACTIONS = [
  'message.send',
  'message.send_failed',
  'message.move',
  'member.add',
  'member.update',
  'member.remove',
  'auth.login',
  'auth.login_failed',
  'user.create',
  'user.update',
  'user.disable',
  'user.enable',
  'user.password_reset',
  'mailbox.create',
  'mailbox.update',
  'mailbox.delete',
  'folder.create',
  'provider.create',
  'provider.delete',
  'domain.create',
  'domain.update',
  'domain.delete',
  'inbound.create',
  'inbound.delete',
  'settings.update',
  'setup.complete',
  'demo.enable',
  'demo.reset',
];

type Perms = { read?: boolean; send?: boolean; manage?: boolean } | null | undefined;
const permText = (p: Perms) =>
  p ? (['read', 'send', 'manage'] as const).filter((k) => p[k]).join(' + ') || 'none' : 'none';

/** One human-readable line per entry; the raw metadata is a click away. */
function describe(e: AuditEntryDto): string {
  const m = (e.metadata ?? {}) as Record<string, unknown>;
  switch (e.action) {
    case 'message.send': {
      const to = Array.isArray(m.to) ? m.to.join(', ') : '';
      return `sent “${m.subject ?? ''}” from ${m.from} to ${to}`;
    }
    case 'message.send_failed':
      return `send failed: ${m.error ?? ''}`;
    case 'member.add':
      return `added ${m.user} with ${permText(m.after as Perms)}`;
    case 'member.update':
      return `changed ${m.user}: ${permText(m.before as Perms)} → ${permText(m.after as Perms)}`;
    case 'member.remove':
      return `removed ${m.user}`;
    case 'user.update':
      return m.role
        ? `changed role: ${(m.role as { from: string }).from} → ${(m.role as { to: string }).to}`
        : 'updated a user';
    case 'demo.enable':
      return 'turned on demo mode';
    case 'demo.reset':
      return e.actor ? 'reset the demo data' : 'demo data reset (daily)';
    case 'mailbox.create':
    case 'mailbox.delete':
      return `${e.action === 'mailbox.create' ? 'created' : 'deleted'} ${m.address}`;
    default:
      return e.action.replace('.', ' ').replace('_', ' ');
  }
}

function Row({ e }: { e: AuditEntryDto }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-outline-variant px-4 py-2.5 last:border-b-0">
      <button type="button" className="w-full text-left" onClick={() => setOpen((o) => !o)}>
        <div className="flex items-baseline gap-3 text-body-sm">
          <time
            className="w-40 shrink-0 text-label text-on-surface-variant tabular-nums"
            dateTime={e.createdAt}
          >
            {fullDate(e.createdAt)}
          </time>
          <span className="shrink-0 font-medium">{e.actor?.name ?? 'system'}</span>
          <span className="min-w-0 flex-1 truncate text-on-surface-variant">{describe(e)}</span>
          {e.mailbox && (
            <span className="hidden shrink-0 text-label text-on-surface-variant md:inline">
              {e.mailbox.address}
            </span>
          )}
        </div>
      </button>
      {open && (
        <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-container-lowest p-3 text-label-sm text-on-surface-variant">
          {JSON.stringify(
            { action: e.action, target: `${e.targetType}:${e.targetId}`, ip: e.ip, ...e.metadata },
            null,
            2,
          )}
        </pre>
      )}
    </li>
  );
}

export function AuditPanel() {
  const { user, mailboxes } = useSignedIn();
  const isAdmin = user.role === 'admin';
  const { data: shared = [] } = useSharedMailboxes(isAdmin);
  const options = isAdmin
    ? shared.map((m) => ({ id: m.id, label: m.address }))
    : mailboxes
        .filter((m) => m.permissions.manage && m.kind === 'shared')
        .map((m) => ({ id: m.id, label: m.address }));
  const [mailboxId, setMailboxId] = useState('');
  const [action, setAction] = useState('');
  const q = useAudit({ mailboxId: mailboxId || undefined, action: action || undefined });
  const entries = q.data?.pages.flat() ?? [];

  return (
    <Section
      title="Audit log"
      description={
        isAdmin
          ? 'Who did what, and when: sends, permission changes, sign-ins and admin actions. Entries cannot be edited or deleted.'
          : 'Activity in the mailboxes you manage. Entries cannot be edited or deleted.'
      }
    >
      <div className="flex flex-wrap gap-3">
        <Field label="Mailbox" className="w-64">
          {(id) => (
            <select
              id={id}
              className={inputCls}
              value={mailboxId}
              onChange={(e) => setMailboxId(e.target.value)}
            >
              <option value="">{isAdmin ? 'All activity' : 'All my mailboxes'}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Action" className="w-56">
          {(id) => (
            <select
              id={id}
              className={inputCls}
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              <option value="">Any</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {!q.isPending && entries.length === 0 ? (
        <Empty>No matching entries.</Empty>
      ) : (
        <Card>
          <ul>
            {entries.map((e) => (
              <Row key={e.id} e={e} />
            ))}
          </ul>
        </Card>
      )}
      {q.hasNextPage && (
        <button
          type="button"
          className={buttonCls}
          disabled={q.isFetchingNextPage}
          onClick={() => q.fetchNextPage()}
        >
          {q.isFetchingNextPage ? 'Loading…' : 'Load older entries'}
        </button>
      )}
    </Section>
  );
}
