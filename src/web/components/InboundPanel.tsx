import type { InboundSourceSummary } from '@shared/types';
import { type ReactNode, useState } from 'react';
import { errorMessage } from '../lib/api';
import { cn, timeAgo } from '../lib/format';
import {
  type ImapInput,
  useAdminMailboxes,
  useImapSources,
  useInboundMutations,
  useProviders,
  useResendInbound,
} from '../lib/queries';
import { Icon } from './icons';
import { buttonCls, Field, inputCls, primaryCls } from './settings/kit';

const input = inputCls;
const button = buttonCls;
const primary = primaryCls;

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-card p-5">
      <h3 className="text-body font-medium">{title}</h3>
      <div className="mt-3 space-y-4">{children}</div>
    </div>
  );
}

function ResendInbound() {
  const { data } = useResendInbound();
  const { data: providers = [] } = useProviders();
  const m = useInboundMutations();
  const resendProviders = providers.filter((p) => p.type === 'resend');
  const [secret, setSecret] = useState('');
  const [providerId, setProviderId] = useState('');
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}${data?.webhookPath ?? '/api/webhooks/resend'}`;
  const chosen = providerId || data?.providerId || resendProviders[0]?.id || '';

  return (
    <Card title="Resend inbound">
      <p className="text-body-sm text-on-surface-variant">
        In Resend, enable receiving on your domain and add a webhook for the{' '}
        <code className="text-on-surface">email.received</code> event pointing at this URL. Works on
        both Docker and Cloudflare.
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-label">
          {url}
        </code>
        <button
          type="button"
          className={button}
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Icon name={copied ? 'check' : 'copy'} size={18} />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {resendProviders.length === 0 ? (
        <p className="text-label text-warning">
          Add a Resend provider above first: Wren uses its API key to download received mail.
        </p>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            m.saveResend.mutate({ secret, providerId: chosen }, { onSuccess: () => setSecret('') });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Signing secret">
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="off"
                  placeholder={data?.configured ? 'Saved (enter a new one to replace)' : 'whsec_…'}
                  className={input}
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  required
                />
              )}
            </Field>
            <Field label="Fetch mail with">
              {(id) => (
                <select
                  id={id}
                  className={input}
                  value={chosen}
                  onChange={(e) => setProviderId(e.target.value)}
                >
                  {resendProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.hint})
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className={primary} disabled={m.saveResend.isPending}>
              {data?.configured ? 'Update' : 'Enable'}
            </button>
            {data?.configured && (
              <button type="button" className={button} onClick={() => m.saveResend.mutate(null)}>
                Disable
              </button>
            )}
            {data?.configured && (
              <span className="inline-flex items-center gap-1 text-label text-primary">
                <Icon name="checkCircle" filled size={18} /> Receiving
              </span>
            )}
            {m.saveResend.error && (
              <span className="text-label text-error">{errorMessage(m.saveResend.error)}</span>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}

function ImapRow({ s, mailbox }: { s: InboundSourceSummary; mailbox?: string }) {
  const m = useInboundMutations();
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-outline-variant px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="text-body">{mailbox ?? s.mailboxId}</div>
        <div className="truncate font-mono text-label text-on-surface-variant">{s.hint}</div>
        <div className="mt-1 text-label">
          {s.lastError ? (
            <span className="text-error">{s.lastError}</span>
          ) : s.lastRunAt ? (
            <span className="text-on-surface-variant">Checked {timeAgo(s.lastRunAt)}</span>
          ) : (
            <span className="text-on-surface-variant">Not checked yet</span>
          )}
          {m.sync.data && !m.sync.data.error && (
            <span className="ml-2 text-primary">{m.sync.data.imported} new</span>
          )}
        </div>
      </div>
      <button
        type="button"
        className={button}
        disabled={m.sync.isPending}
        onClick={() => m.sync.mutate(s.id)}
      >
        {m.sync.isPending ? 'Checking…' : 'Check now'}
      </button>
      <button type="button" className={button} onClick={() => m.remove.mutate(s.id)}>
        Remove
      </button>
    </li>
  );
}

function AddImap({ onDone }: { onDone: () => void }) {
  const { data: mailboxes = [] } = useAdminMailboxes();
  const m = useInboundMutations();
  const [mailboxId, setMailboxId] = useState('');
  const [cfg, setCfg] = useState<ImapInput>({
    host: '',
    port: 993,
    security: 'tls',
    username: '',
    password: '',
    folder: 'INBOX',
  });
  const target = mailboxId || mailboxes[0]?.id || '';
  const set = (patch: Partial<ImapInput>) => setCfg((c) => ({ ...c, ...patch }));
  const error = m.addImap.error ?? m.testImap.error;
  const test = m.testImap.data;

  return (
    <form
      className="space-y-3 rounded-lg border border-outline-variant p-4"
      onSubmit={(e) => {
        e.preventDefault();
        m.addImap.mutate({ mailboxId: target, config: cfg }, { onSuccess: onDone });
      }}
    >
      <Field label="Deliver into mailbox">
        {(id) => (
          <select
            id={id}
            className={input}
            value={target}
            onChange={(e) => setMailboxId(e.target.value)}
          >
            {mailboxes.map((mb) => (
              <option key={mb.id} value={mb.id}>
                {mb.displayName} &lt;{mb.address}&gt;
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="grid grid-cols-[1fr_90px_140px] gap-3">
        <Field label="IMAP host">
          {(id) => (
            <input
              id={id}
              className={input}
              placeholder="imap.example.com"
              value={cfg.host}
              onChange={(e) => set({ host: e.target.value })}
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
              value={cfg.port}
              onChange={(e) => set({ port: Number(e.target.value) })}
            />
          )}
        </Field>
        <Field label="Security">
          {(id) => (
            <select
              id={id}
              className={input}
              value={cfg.security}
              onChange={(e) => {
                const security = e.target.value as ImapInput['security'];
                set({ security, port: security === 'tls' ? 993 : 143 });
              }}
            >
              <option value="tls">TLS (993)</option>
              <option value="starttls">STARTTLS (143)</option>
            </select>
          )}
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Username">
          {(id) => (
            <input
              id={id}
              autoComplete="off"
              className={input}
              value={cfg.username}
              onChange={(e) => set({ username: e.target.value })}
              required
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
              value={cfg.password}
              onChange={(e) => set({ password: e.target.value })}
              required
            />
          )}
        </Field>
        <Field label="Folder">
          {(id) => (
            <input
              id={id}
              className={input}
              value={cfg.folder}
              onChange={(e) => set({ folder: e.target.value })}
            />
          )}
        </Field>
      </div>
      {error && <p className="text-label text-error">{errorMessage(error)}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={primary} disabled={m.addImap.isPending || !target}>
          Save
        </button>
        <button
          type="button"
          className={button}
          disabled={m.testImap.isPending}
          onClick={() => m.testImap.mutate(cfg)}
        >
          {m.testImap.isPending ? 'Testing…' : 'Test connection'}
        </button>
        <button type="button" className={button} onClick={onDone}>
          Cancel
        </button>
        {test && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-label',
              test.ok ? 'text-primary' : 'text-error',
            )}
          >
            <Icon name={test.ok ? 'checkCircle' : 'error'} filled={test.ok} size={18} />
            {test.ok ? 'Connected' : test.error}
          </span>
        )}
      </div>
      <p className="text-label text-on-surface-variant">
        Read-only: Wren copies new mail every minute and never deletes or changes anything on the
        server. The first check imports the 50 newest messages.
      </p>
    </form>
  );
}

function ImapSources() {
  const { data: sources = [] } = useImapSources();
  const { data: mailboxes = [] } = useAdminMailboxes();
  const [adding, setAdding] = useState(false);
  const name = (id: string) => mailboxes.find((m) => m.id === id)?.address;
  return (
    <Card title="IMAP accounts">
      <p className="text-body-sm text-on-surface-variant">
        Pull mail from any IMAP server into a Wren mailbox. Docker only: Cloudflare Workers can't
        keep IMAP connections open.
      </p>
      {sources.length > 0 && (
        <ul className="rounded-lg border border-outline-variant">
          {sources.map((s) => (
            <ImapRow key={s.id} s={s} mailbox={name(s.mailboxId)} />
          ))}
        </ul>
      )}
      {adding ? (
        <AddImap onDone={() => setAdding(false)} />
      ) : (
        <button type="button" className={button} onClick={() => setAdding(true)}>
          Add IMAP account
        </button>
      )}
    </Card>
  );
}

export function InboundPanel() {
  return (
    <section className="max-w-2xl">
      <h2 className="text-headline-sm text-on-surface">Inbound mail</h2>
      <p className="mt-2 max-w-[65ch] text-body-lg text-on-surface-variant">
        How mail reaches Wren. Mail is delivered to the mailbox whose address matches a recipient.
        On Cloudflare deployments, Email Routing can also deliver directly to the Worker.
      </p>
      <div className="mt-4 space-y-4">
        <ResendInbound />
        <ImapSources />
      </div>
    </section>
  );
}
