import type { ProviderSummary } from '@shared/types';
import { AlertTriangle, Check, X } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { errorMessage } from '../lib/api';
import { cn } from '../lib/format';
import {
  type ProviderInput,
  type TestResult,
  useProviderMutations,
  useProviders,
} from '../lib/queries';

const input =
  'h-9 w-full rounded-lg border border-line-strong bg-bg px-3 text-[13px] text-fg placeholder:text-fg-subtle focus:border-accent-line focus:outline-none';
const button =
  'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-3 text-[12px] text-fg-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-40';

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-[12px] text-fg-muted">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function TestBadge({ result }: { result?: TestResult | null }) {
  if (!result) return null;
  return result.ok ? (
    <span className="inline-flex items-center gap-1 text-[12px] text-accent">
      <Check className="size-3.5" /> Connected
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[12px] text-red-400">
      <X className="size-3.5" /> {result.error}
    </span>
  );
}

function ProviderRow({ p }: { p: ProviderSummary }) {
  const m = useProviderMutations();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[14px]">
          {p.name}
          <span className="rounded bg-raised px-1.5 py-0.5 text-[11px] uppercase tracking-wide text-fg-muted">
            {p.type}
          </span>
          {p.isDefault && (
            <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] text-accent">
              Default
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate font-mono text-[12px] text-fg-subtle">{p.hint}</div>
        <div className="mt-1">
          <TestBadge result={m.testSaved.data} />
        </div>
      </div>
      <button
        type="button"
        className={button}
        disabled={m.testSaved.isPending}
        onClick={() => m.testSaved.mutate(p.id)}
      >
        {m.testSaved.isPending ? 'Testing…' : 'Test'}
      </button>
      {!p.isDefault && (
        <button type="button" className={button} onClick={() => m.setDefault.mutate(p.id)}>
          Make default
        </button>
      )}
      {confirming ? (
        <span className="flex items-center gap-1">
          <button
            type="button"
            className={cn(button, 'text-red-400')}
            onClick={() => m.remove.mutate(p.id)}
          >
            Delete
          </button>
          <button type="button" className={button} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </span>
      ) : (
        <button type="button" className={button} onClick={() => setConfirming(true)}>
          Remove
        </button>
      )}
    </li>
  );
}

const SMTP_PORTS = { starttls: 587, tls: 465, none: 25 } as const;

function AddProvider({ onDone }: { onDone: () => void }) {
  const m = useProviderMutations();
  const [type, setType] = useState<'resend' | 'smtp'>('resend');
  const [name, setName] = useState('Resend');
  const [apiKey, setApiKey] = useState('');
  const [smtp, setSmtp] = useState({
    host: '',
    port: 587,
    security: 'starttls' as 'tls' | 'starttls' | 'none',
    username: '',
    password: '',
  });

  const payload = (): ProviderInput =>
    type === 'resend'
      ? { type, config: { apiKey } }
      : {
          type,
          config: {
            host: smtp.host,
            port: smtp.port,
            security: smtp.security,
            ...(smtp.username && { username: smtp.username }),
            ...(smtp.password && { password: smtp.password }),
          },
        };

  const error = m.create.error ?? m.testUnsaved.error;

  return (
    <form
      className="space-y-4 rounded-xl border border-line bg-panel p-5"
      onSubmit={(e) => {
        e.preventDefault();
        m.create.mutate({ name, ...payload() }, { onSuccess: onDone });
      }}
    >
      <div className="inline-flex rounded-lg border border-line p-0.5">
        {(['resend', 'smtp'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setType(t);
              setName(t === 'resend' ? 'Resend' : 'SMTP');
              m.testUnsaved.reset();
            }}
            className={cn(
              'h-7 rounded-md px-3 text-[12px]',
              type === t ? 'bg-raised text-fg' : 'text-fg-muted hover:text-fg',
            )}
          >
            {t === 'resend' ? 'Resend' : 'SMTP'}
          </button>
        ))}
      </div>

      <Field label="Name">
        {(id) => (
          <input
            id={id}
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        )}
      </Field>

      {type === 'resend' ? (
        <Field label="API key">
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="off"
              placeholder="re_…"
              className={input}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required
            />
          )}
        </Field>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_100px] gap-3">
            <Field label="Host">
              {(id) => (
                <input
                  id={id}
                  className={input}
                  placeholder="smtp.example.com"
                  value={smtp.host}
                  onChange={(e) => setSmtp({ ...smtp, host: e.target.value })}
                  required
                />
              )}
            </Field>
            <Field label="Port">
              {(id) => (
                <input
                  id={id}
                  type="number"
                  className={input}
                  value={smtp.port}
                  onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value) })}
                  required
                />
              )}
            </Field>
          </div>
          <Field label="Security">
            {(id) => (
              <select
                id={id}
                className={input}
                value={smtp.security}
                onChange={(e) => {
                  const security = e.target.value as typeof smtp.security;
                  setSmtp({ ...smtp, security, port: SMTP_PORTS[security] });
                }}
              >
                <option value="starttls">STARTTLS (587)</option>
                <option value="tls">TLS (465)</option>
                <option value="none">None (local relays only)</option>
              </select>
            )}
          </Field>
          {smtp.security === 'none' && (
            <p className="flex items-center gap-2 text-[12px] text-amber-300">
              <AlertTriangle className="size-3.5 shrink-0" />
              Mail is sent unencrypted. Use only for a relay on the same machine or private network.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Username">
              {(id) => (
                <input
                  id={id}
                  autoComplete="off"
                  className={input}
                  value={smtp.username}
                  onChange={(e) => setSmtp({ ...smtp, username: e.target.value })}
                />
              )}
            </Field>
            <Field label="Password">
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  className={input}
                  value={smtp.password}
                  onChange={(e) => setSmtp({ ...smtp, password: e.target.value })}
                />
              )}
            </Field>
          </div>
        </>
      )}

      {error && <p className="text-[12px] text-red-400">{errorMessage(error)}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={m.create.isPending}
          className="h-8 rounded-lg bg-accent px-4 text-[12px] font-semibold text-black hover:bg-accent-strong disabled:opacity-50"
        >
          Save provider
        </button>
        <button
          type="button"
          className={button}
          disabled={m.testUnsaved.isPending}
          onClick={() => m.testUnsaved.mutate(payload())}
        >
          {m.testUnsaved.isPending ? 'Testing…' : 'Test connection'}
        </button>
        <button type="button" className={button} onClick={onDone}>
          Cancel
        </button>
        <TestBadge result={m.testUnsaved.data} />
      </div>
      <p className="text-[12px] text-fg-subtle">
        Credentials are encrypted before they are stored and are never shown again.
      </p>
    </form>
  );
}

export function ProvidersPanel() {
  const { data, isPending } = useProviders();
  const [adding, setAdding] = useState(false);
  return (
    <section className="max-w-2xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold">Mail providers</h2>
          <p className="mt-1 text-[13px] text-fg-muted">
            How Wren sends mail. The default provider is used by every mailbox unless a mailbox or
            domain chooses another.
          </p>
        </div>
        {!adding && (
          <button type="button" className={button} onClick={() => setAdding(true)}>
            Add provider
          </button>
        )}
      </div>
      <div className="mt-4 space-y-4">
        {adding && <AddProvider onDone={() => setAdding(false)} />}
        {!isPending && data?.length === 0 && !adding && (
          <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[13px] text-fg-subtle">
            No providers yet. Add Resend or an SMTP server to start sending.
          </p>
        )}
        {data && data.length > 0 && (
          <ul className="rounded-xl border border-line bg-panel">
            {data.map((p) => (
              <ProviderRow key={p.id} p={p} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
