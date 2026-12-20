import { ImapFlow } from 'imapflow';
import type { ImapClientFactory, ImapConfig } from '../../server/mail/types';
import { TransportError } from '../../server/mail/types';

function client(config: ImapConfig) {
  return new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.security === 'tls',
    // starttls: imapflow upgrades automatically and we refuse to continue without it
    doSTARTTLS: config.security === 'starttls' ? true : undefined,
    auth: { user: config.username, pass: config.password },
    logger: false,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 60_000,
    tls: { minVersion: 'TLSv1.2' },
  });
}

const wrap = (err: unknown): never => {
  const e = err as { responseText?: string; message?: string; authenticationFailed?: boolean };
  if (e.authenticationFailed)
    throw new TransportError('IMAP login failed: check username and password');
  throw new TransportError(`IMAP: ${e.responseText ?? e.message ?? 'connection failed'}`, true);
};

/**
 * Read-only IMAP polling: Wren copies messages and never deletes or flags anything on the
 * server, so the original mailbox stays intact and other clients are unaffected.
 */
export const nodeImapClient: ImapClientFactory = (config) => ({
  async verify() {
    const c = client(config);
    try {
      await c.connect();
      await c.mailboxOpen(config.folder, { readOnly: true });
    } catch (err) {
      wrap(err);
    } finally {
      await c.logout().catch(() => {});
    }
  },

  async fetchNew(state, limit) {
    const c = client(config);
    try {
      await c.connect();
      const box = await c.mailboxOpen(config.folder, { readOnly: true });
      const uidValidity = Number(box.uidValidity);
      const uidNext = Number(box.uidNext);
      const fresh = state.uidValidity !== uidValidity || state.lastUid === null;
      const from = fresh ? Math.max(1, uidNext - limit) : (state.lastUid ?? 0) + 1;
      if (from >= uidNext) return { uidValidity, lastUid: uidNext - 1, messages: [] };

      const messages: { uid: number; raw: Uint8Array }[] = [];
      // `from:*` always returns the newest message even when its uid < from, so filter.
      for await (const msg of c.fetch(`${from}:*`, { uid: true, source: true }, { uid: true })) {
        if (msg.uid < from || !msg.source) continue;
        messages.push({ uid: msg.uid, raw: new Uint8Array(msg.source) });
        if (messages.length >= limit) break;
      }
      messages.sort((a, b) => a.uid - b.uid);
      return { uidValidity, lastUid: messages.at(-1)?.uid ?? uidNext - 1, messages };
    } catch (err) {
      return wrap(err);
    } finally {
      await c.logout().catch(() => {});
    }
  },
});
