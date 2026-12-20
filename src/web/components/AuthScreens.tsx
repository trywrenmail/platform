import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { errorMessage } from '../lib/api';
import { useAuthMutations } from '../lib/queries';
import { Logo } from './ui';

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
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-2xl border border-line bg-panel p-7">
          <h1 className="text-[18px] font-semibold">{title}</h1>
          <p className="mt-1 text-[13px] text-fg-muted">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] text-fg-muted">
        {label}
      </label>
      <input
        id={id}
        required
        className="h-10 w-full rounded-lg border border-line-strong bg-bg px-3 text-[14px] text-fg placeholder:text-fg-subtle focus:border-accent-line focus:outline-none"
        {...input}
      />
      {hint && <p className="text-[12px] text-fg-subtle">{hint}</p>}
    </div>
  );
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-10 w-full rounded-lg bg-accent text-[14px] font-semibold text-black transition-colors hover:bg-accent-strong disabled:opacity-50"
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
      className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-300"
    >
      {errorMessage(error)}
    </p>
  );
}

export function LoginScreen() {
  const { login } = useAuthMutations();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate({ email, password });
  };

  return (
    <Card title="Sign in" subtitle="Use your Wren account.">
      <form onSubmit={submit} className="space-y-4">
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
        className="space-y-4"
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
