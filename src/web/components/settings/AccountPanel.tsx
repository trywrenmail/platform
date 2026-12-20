import { useState } from 'react';
import { useAccountMutations, useSignedIn } from '../../lib/queries';
import { useToast } from '../../lib/toast';
import { Avatar } from '../ui';
import { Card, ErrorText, Field, inputCls, primaryCls, RoleBadge, Section } from './kit';

export function AccountPanel() {
  const { user } = useSignedIn();
  const m = useAccountMutations();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const mismatch = pw.confirm.length > 0 && pw.next !== pw.confirm;

  return (
    <Section title="Account" description="Your profile and password.">
      <Card className="p-5">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} size={40} />
          <div className="leading-tight">
            <div className="flex items-center gap-2 text-[14px]">
              {user.name} <RoleBadge role={user.role} />
            </div>
            <div className="text-[12px] text-fg-subtle">
              {user.email} · @{user.handle}
            </div>
          </div>
        </div>
        <form
          className="mt-5 flex items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            m.rename.mutate(name, { onSuccess: () => toast('Name updated') });
          }}
        >
          <Field label="Display name" className="flex-1">
            {(id) => (
              <input
                id={id}
                className={inputCls}
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}
          </Field>
          <button
            type="submit"
            className={primaryCls}
            disabled={name.trim() === user.name || m.rename.isPending}
          >
            Save
          </button>
        </form>
        <ErrorText error={m.rename.error} />
      </Card>

      <Card className="p-5">
        <h3 className="text-[14px] font-medium">Change password</h3>
        <p className="mt-1 text-[12px] text-fg-subtle">
          You stay signed in here; every other session is signed out.
        </p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (mismatch) return;
            m.changePassword.mutate(
              { current: pw.current, next: pw.next },
              {
                onSuccess: () => {
                  setPw({ current: '', next: '', confirm: '' });
                  toast('Password changed');
                },
              },
            );
          }}
        >
          <Field label="Current password">
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="current-password"
                className={inputCls}
                value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })}
                required
              />
            )}
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="New password" hint="At least 10 characters.">
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  className={inputCls}
                  value={pw.next}
                  onChange={(e) => setPw({ ...pw, next: e.target.value })}
                  required
                />
              )}
            </Field>
            <Field
              label="Repeat new password"
              hint={mismatch ? "Passwords don't match." : undefined}
            >
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  className={inputCls}
                  value={pw.confirm}
                  onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                  required
                />
              )}
            </Field>
          </div>
          <ErrorText error={m.changePassword.error} />
          <button
            type="submit"
            className={primaryCls}
            disabled={mismatch || m.changePassword.isPending}
          >
            Change password
          </button>
        </form>
      </Card>
    </Section>
  );
}
