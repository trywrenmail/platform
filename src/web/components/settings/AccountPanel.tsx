import { useState } from 'react';
import { cn } from '../../lib/format';
import { useAccountMutations, useSignedIn } from '../../lib/queries';
import { getThemePref, setThemePref, type ThemePref } from '../../lib/theme';
import { useToast } from '../../lib/toast';
import { Icon, type IconName } from '../icons';
import { Avatar } from '../ui';
import { Card, ErrorText, Field, inputCls, primaryCls, RoleBadge, Section } from './kit';

const THEMES: { value: ThemePref; label: string; icon: IconName }[] = [
  { value: 'system', label: 'System', icon: 'contrast' },
  { value: 'light', label: 'Light', icon: 'lightMode' },
  { value: 'dark', label: 'Dark', icon: 'darkMode' },
];

/** M3 segmented button for the light/dark preference (saved on this device). */
function Appearance() {
  const [pref, setPref] = useState(getThemePref);
  return (
    <Card className="p-5">
      <h3 className="text-title font-medium text-on-surface">Appearance</h3>
      <p className="mt-1 text-body text-on-surface-variant">
        System matches your device's light or dark setting. Saved on this device.
      </p>
      <fieldset className="mt-4 inline-flex overflow-hidden rounded-full border border-outline">
        <legend className="sr-only">Theme</legend>
        {THEMES.map((t, i) => {
          const on = pref === t.value;
          return (
            <label
              key={t.value}
              className={cn(
                'state-layer inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-title-sm font-medium has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-primary',
                i > 0 && 'border-l border-outline',
                on ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface',
              )}
            >
              <input
                type="radio"
                name="theme"
                value={t.value}
                checked={on}
                onChange={() => {
                  setThemePref(t.value);
                  setPref(t.value);
                }}
                className="sr-only"
              />
              <Icon name={on ? 'check' : t.icon} size={18} />
              {t.label}
            </label>
          );
        })}
      </fieldset>
    </Card>
  );
}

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
            <div className="flex items-center gap-2 text-body">
              {user.name} <RoleBadge role={user.role} />
            </div>
            <div className="text-label text-on-surface-variant">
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

      <Appearance />

      <Card className="p-5">
        <h3 className="text-title font-medium text-on-surface">Change password</h3>
        <p className="mt-1 text-body text-on-surface-variant">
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
