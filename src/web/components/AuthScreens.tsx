import { type FormEvent, type ReactNode, useState } from 'react';
import { errorMessage } from '../lib/api';
import { useAuthMutations, useDemoInfo } from '../lib/queries';
import { Lockup } from './brand';
import { Icon } from './icons';
import { inputCls, Field as KitField, RoleBadge } from './settings/kit';
import { Avatar } from './ui';

/** The soft shapes from the Wren banner, as quiet background geometry. */
function BannerShapes() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span
        className="absolute -top-40 -right-32 size-[30rem] rounded-full opacity-80"
        style={{ background: 'var(--md-banner-pink)' }}
      />
      <span
        className="absolute top-1/2 -right-20 size-56 rotate-[20deg] rounded-[38%] opacity-80"
        style={{ background: 'var(--md-banner-butter)' }}
      />
      <span
        className="absolute -bottom-56 left-[8%] size-[26rem] rounded-full opacity-70"
        style={{ background: 'var(--md-banner-lavender)' }}
      />
    </div>
  );
}

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="relative flex min-h-full items-center justify-center bg-app px-4 py-12">
      <BannerShapes />
      <div className="relative w-full max-w-[440px] rounded-[28px] bg-sheet px-6 py-8 shadow-e1 sm:px-10 sm:py-10">
        <Lockup size={40} />
        <h1 className="mt-8 text-headline-sm text-on-surface">{title}</h1>
        <p className="mt-2 text-body-lg text-on-surface-variant">{subtitle}</p>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

/** Sign-in fields: the shared outlined field from settings, always required. */
function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <KitField label={label} hint={hint}>
      {(id) => <input id={id} required className={inputCls} {...input} />}
    </KitField>
  );
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="state-layer h-12 w-full rounded-full bg-primary text-title-sm font-medium text-on-primary transition-shadow hover:shadow-e1 disabled:bg-on-surface/12 disabled:text-on-surface/38"
    >
      {pending ? 'Please wait…' : children}
    </button>
  );
}

function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl bg-error-container px-4 py-3 text-body text-on-error-container"
    >
      <Icon name="error" size={20} className="mt-px shrink-0" />
      {errorMessage(error)}
    </p>
  );
}

export function LoginScreen() {
  const { login } = useAuthMutations();
  const demo = useDemoInfo().data;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [picked, setPicked] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setPicked(null);
    login.mutate({ email, password });
  };

  if (demo?.enabled) {
    const pick = (address: string) => {
      setEmail(address);
      setPassword(demo.password);
      setPicked(address);
      login.mutate({ email: address, password: demo.password });
    };
    return (
      <Card title="Try Wren" subtitle="Pick a demo account. No sign-up needed.">
        <ul className="-mx-2 space-y-1">
          {demo.accounts.map((a) => (
            <li key={a.email}>
              <button
                type="button"
                disabled={login.isPending}
                onClick={() => pick(a.email)}
                className="state-layer flex w-full items-center gap-4 rounded-2xl px-2 py-3 text-left disabled:opacity-60"
              >
                <Avatar name={a.name} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-title-sm font-medium text-on-surface">
                      {a.name}
                    </span>
                    <RoleBadge role={a.role} />
                  </span>
                  <span className="mt-0.5 block text-body-sm text-on-surface-variant">
                    {a.blurb}
                  </span>
                </span>
                <span className="shrink-0 text-on-surface-variant">
                  {login.isPending && picked === a.email ? (
                    <span className="text-label">Signing in…</span>
                  ) : (
                    <Icon name="chevron" size={24} />
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {picked && <ErrorText error={login.error} />}
        <p className="mt-4 text-body-sm text-on-surface-variant">
          Every demo account uses the password{' '}
          <code className="font-mono text-on-surface">{demo.password}</code>. Mail you send stays
          inside the demo, and everything resets daily.
        </p>

        <div className="my-6 flex items-center gap-3 text-label text-on-surface-variant">
          <span className="h-px flex-1 bg-outline-variant" />
          or sign in with your account
          <span className="h-px flex-1 bg-outline-variant" />
        </div>
        <form onSubmit={submit} className="space-y-6">
          <Field
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {!picked && <ErrorText error={login.error} />}
          <Submit pending={login.isPending && !picked}>Sign in</Submit>
        </form>
      </Card>
    );
  }

  return (
    <Card title="Sign in" subtitle="Use your Wren account.">
      <form onSubmit={submit} className="space-y-6">
        <Field
          label="Email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ErrorText error={login.error} />
        <Submit pending={login.isPending}>Sign in</Submit>
      </form>
    </Card>
  );
}

export function SetupScreen() {
  const { setup } = useAuthMutations();
  const [form, setForm] = useState({ token: '', name: '', email: '', handle: '', password: '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Card
      title="Set up Wren"
      subtitle="Create the first admin account. You'll add mailboxes and mail providers next."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setup.mutate(form);
        }}
        className="space-y-6"
      >
        <Field
          label="Setup token"
          hint="Printed in the server logs on first start (docker compose logs, or Workers logs)."
          autoComplete="off"
          spellCheck={false}
          value={form.token}
          onChange={set('token')}
        />
        <Field label="Your name" autoComplete="name" value={form.name} onChange={set('name')} />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={set('email')}
        />
        <Field
          label="Handle"
          hint="Shown as @handle. Letters, numbers, dots, dashes."
          autoComplete="off"
          value={form.handle}
          onChange={set('handle')}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          hint="At least 10 characters."
          value={form.password}
          onChange={set('password')}
        />
        <ErrorText error={setup.error} />
        <Submit pending={setup.isPending}>Create admin account</Submit>
      </form>
    </Card>
  );
}
