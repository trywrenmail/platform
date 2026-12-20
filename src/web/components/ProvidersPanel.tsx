import type { ProviderSummary } from '@shared/types';
import { useState } from 'react';
import { errorMessage } from '../lib/api';
import { cn } from '../lib/format';
import {
  type ProviderInput,
  type TestResult,
  useProviderMutations,
  useProviders,
} from '../lib/queries';
import { Icon } from './icons';
import { buttonCls, Field, inputCls, primaryCls } from './settings/kit';

const input = inputCls;
const button = buttonCls;

function TestBadge({ result }: { result?: TestResult | null }) {
  if (!result) return null;
  return result.ok ? (
    <span className="inline-flex items-center gap-1 text-label text-primary">
      <Icon name="checkCircle" filled size={18} /> Connected
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-label text-error">
      <Icon name="error" size={18} /> {result.error}
    </span>
  );
}

function ProviderRow({ p }: { p: ProviderSummary }) {
  const m = useProviderMutations();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-outline-variant px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-body">
          {p.name}
          <span className="rounded bg-surface-container-high px-1.5 py-0.5 text-label-sm uppercase tracking-wide text-on-surface-variant">
            {p.type}
          </span>
          {p.isDefault && (
            <span className="rounded bg-primary-container px-1.5 py-0.5 text-label-sm text-primary">
              Default
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate font-mono text-label text-on-surface-variant">{p.hint}</div>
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
            className={cn(button, 'text-error')}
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
      className="space-y-4 rounded-2xl bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        m.create.mutate({ name, ...payload() }, { onSuccess: onDone });
      }}
    >
      <div className="inline-flex overflow-hidden rounded-full border border-outline">
        {(['resend', 'smtp'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => {
              setType(t);
              setName(t === 'resend' ? 'Resend' : 'SMTP');
              m.testUnsaved.reset();
            }}
            className={cn(
              'state-layer inline-flex h-10 items-center gap-2 px-4 text-title-sm font-medium [&+&]:border-l [&+&]:border-outline',
              type === t ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface',
            )}
          >
            {type === t && <Icon name="check" size={18} />}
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
            <p className="flex items-center gap-2 text-label text-warning">
              <Icon name="warning" size={18} className="shrink-0" />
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

      {error && <p className="text-label text-error">{errorMessage(error)}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={m.create.isPending} className={primaryCls}>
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
      <p className="text-label text-on-surface-variant">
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
          <h2 className="text-headline-sm text-on-surface">Mail providers</h2>
          <p className="mt-2 max-w-[65ch] text-body-lg text-on-surface-variant">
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
          <p className="rounded-xl border border-dashed border-outline-variant px-4 py-6 text-center text-body-sm text-on-surface-variant">
            No providers yet. Add Resend or an SMTP server to start sending.
          </p>
        )}
        {data && data.length > 0 && (
          <ul className="rounded-2xl bg-card">
            {data.map((p) => (
              <ProviderRow key={p.id} p={p} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
