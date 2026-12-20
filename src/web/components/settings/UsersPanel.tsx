import type { AdminUser } from '@shared/types';
import { useState } from 'react';
import { timeAgo } from '../../lib/format';
import { useSignedIn, useUserMutations, useUsers } from '../../lib/queries';
import { useToast } from '../../lib/toast';
import { Avatar } from '../ui';
import {
  buttonCls,
  Card,
  compactSelectCls,
  ErrorText,
  Field,
  inputCls,
  primaryCls,
  RoleBadge,
  Section,
} from './kit';

const ROLE_HELP: Record<AdminUser['role'], string> = {
  user: 'Personal mailbox plus shared mailboxes they are added to',
  manager: 'Can be made manager of shared mailboxes',
  admin: 'Manages everything: users, mailboxes, providers, domains',
};

function ResetPassword({ user, onDone }: { user: AdminUser; onDone: () => void }) {
  const m = useUserMutations();
  const toast = useToast();
  const [password, setPassword] = useState('');
  return (
    <form
      className="flex flex-wrap items-end gap-2 px-4 pb-3"
      onSubmit={(e) => {
        e.preventDefault();
        m.resetPassword.mutate(
          { id: user.id, password },
          {
            onSuccess: () => {
              toast(`Password reset for ${user.name}`);
              onDone();
            },
          },
        );
      }}
    >
      <Field
        label={`New password for ${user.name}`}
        hint="Their sessions are signed out."
        className="min-w-64 flex-1"
      >
        {(id) => (
          <input
            id={id}
            type="password"
            autoComplete="new-password"
            minLength={10}
            className={inputCls}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        )}
      </Field>
      <button type="submit" className={primaryCls} disabled={m.resetPassword.isPending}>
        Set password
      </button>
      <button type="button" className={buttonCls} onClick={onDone}>
        Cancel
      </button>
      <ErrorText error={m.resetPassword.error} />
    </form>
  );
}

function UserRow({ u, isSelf }: { u: AdminUser; isSelf: boolean }) {
  const m = useUserMutations();
  const [resetting, setResetting] = useState(false);
  return (
    <li className="border-b border-outline-variant last:border-b-0">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <Avatar name={u.name} size={32} className={u.disabled ? 'opacity-40' : ''} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-2 text-body">
            <span className={u.disabled ? 'text-on-surface-variant line-through' : ''}>
              {u.name}
            </span>
            {isSelf && <span className="text-label-sm text-on-surface-variant">(you)</span>}
            {u.disabled && <span className="text-label-sm text-error">disabled</span>}
          </div>
          <div className="truncate text-label text-on-surface-variant">
            {u.email} · @{u.handle} ·{' '}
            {u.lastLoginAt ? `last seen ${timeAgo(u.lastLoginAt)}` : 'never signed in'}
          </div>
          <ErrorText error={m.update.error} />
        </div>
        <select
          aria-label={`Role for ${u.name}`}
          className={`${compactSelectCls} w-28`}
          value={u.role}
          disabled={isSelf}
          title={ROLE_HELP[u.role]}
          onChange={(e) => m.update.mutate({ id: u.id, role: e.target.value as AdminUser['role'] })}
        >
          <option value="user">user</option>
          <option value="manager">manager</option>
          <option value="admin">admin</option>
        </select>
        <button type="button" className={buttonCls} onClick={() => setResetting((r) => !r)}>
          Reset password
        </button>
        {!isSelf && (
          <button
            type="button"
            className={buttonCls}
            onClick={() => m.update.mutate({ id: u.id, disabled: !u.disabled })}
          >
            {u.disabled ? 'Enable' : 'Disable'}
          </button>
        )}
      </div>
      {resetting && <ResetPassword user={u} onDone={() => setResetting(false)} />}
    </li>
  );
}

function CreateUser({ onDone }: { onDone: () => void }) {
  const m = useUserMutations();
  const toast = useToast();
  const [f, setF] = useState({
    name: '',
    email: '',
    handle: '',
    password: '',
    role: 'user' as AdminUser['role'],
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Card className="p-5">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          m.create.mutate(f, {
            onSuccess: () => {
              toast(`Created ${f.name}`);
              onDone();
            },
          });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name">
            {(id) => (
              <input id={id} className={inputCls} value={f.name} onChange={set('name')} required />
            )}
          </Field>
          <Field label="Email" hint="Also the address of their personal mailbox.">
            {(id) => (
              <input
                id={id}
                type="email"
                className={inputCls}
                value={f.email}
                onChange={set('email')}
                required
              />
            )}
          </Field>
          <Field label="Handle">
            {(id) => (
              <input
                id={id}
                className={inputCls}
                value={f.handle}
                onChange={set('handle')}
                placeholder="taylor"
                required
              />
            )}
          </Field>
          <Field label="Role" hint={ROLE_HELP[f.role]}>
            {(id) => (
              <select id={id} className={inputCls} value={f.role} onChange={set('role')}>
                <option value="user">user</option>
                <option value="manager">manager</option>
                <option value="admin">admin</option>
              </select>
            )}
          </Field>
          <Field
            label="Initial password"
            hint="Share it privately; they can change it in Account."
            className="sm:col-span-2"
          >
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="new-password"
                minLength={10}
                className={inputCls}
                value={f.password}
                onChange={set('password')}
                required
              />
            )}
          </Field>
        </div>
        <ErrorText error={m.create.error} />
        <div className="flex gap-2">
          <button type="submit" className={primaryCls} disabled={m.create.isPending}>
            Create user
          </button>
          <button type="button" className={buttonCls} onClick={onDone}>
            Cancel
          </button>
        </div>
      </form>
    </Card>
  );
}

export function UsersPanel() {
  const { user } = useSignedIn();
  const { data = [] } = useUsers();
  const [adding, setAdding] = useState(false);
  return (
    <Section
      title="Users"
      description="Everyone who can sign in. Disabling someone signs them out immediately; their mail is kept."
      action={
        !adding && (
          <button type="button" className={buttonCls} onClick={() => setAdding(true)}>
            Add user
          </button>
        )
      }
    >
      {adding && <CreateUser onDone={() => setAdding(false)} />}
      <Card>
        <ul>
          {data.map((u) => (
            <UserRow key={u.id} u={u} isSelf={u.id === user.id} />
          ))}
        </ul>
      </Card>
      <div className="flex flex-wrap gap-4 text-label text-on-surface-variant">
        {(['user', 'manager', 'admin'] as const).map((r) => (
          <span key={r} className="flex items-center gap-1.5">
            <RoleBadge role={r} /> {ROLE_HELP[r]}
          </span>
        ))}
      </div>
    </Section>
  );
}
