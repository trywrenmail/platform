import { WorkerMailer } from 'worker-mailer';
import {
  type MailTransport,
  type SmtpConfig,
  type SmtpTransportFactory,
  TransportError,
} from '../../server/mail/types';

/**
 * SMTP from Workers over `cloudflare:sockets` (via worker-mailer).
 *
 * Only implicit TLS (usually port 465) is allowed here:
 * - worker-mailer's STARTTLS is opportunistic: if the server (or an attacker in between)
 *   doesn't advertise STARTTLS it continues in plaintext and still sends the password.
 *   We can't enforce the upgrade, so we refuse the mode rather than risk the credentials.
 * - Plaintext would only make sense for local relays, which Workers can't reach anyway.
 * - Workers block outbound port 25.
 */
export const workerSmtpTransport: SmtpTransportFactory = (config: SmtpConfig): MailTransport => {
  const check = () => {
    if (config.security !== 'tls') {
      throw new TransportError(
        'On Cloudflare, SMTP needs implicit TLS (security "tls", usually port 465). STARTTLS and plaintext are not supported here.',
      );
    }
    if (config.port === 25)
      throw new TransportError('Cloudflare Workers cannot connect to port 25.');
  };
  const options = () => ({
    host: config.host.replace(/^\[|\]$/g, ''),
    port: config.port,
    secure: true,
    startTls: false,
    credentials: config.username
      ? { username: config.username, password: config.password ?? '' }
      : undefined,
    authType: ['plain', 'login'] as ('plain' | 'login')[],
    socketTimeoutMs: 15_000,
    responseTimeoutMs: 20_000,
  });
  const wrap = (err: unknown): never => {
    if (err instanceof TransportError) throw err;
    // worker-mailer errors include the server reply, never our credentials
    throw new TransportError(`SMTP: ${(err as Error).message ?? 'send failed'}`, true);
  };

  return {
    async send(m) {
      check();
      const addr = (a: { name?: string; address: string }) => ({ name: a.name, email: a.address });
      const headers: Record<string, string> = { 'Message-ID': m.messageId };
      if (m.inReplyTo) headers['In-Reply-To'] = m.inReplyTo;
      if (m.references?.length) headers.References = m.references.join(' ');
      try {
        await WorkerMailer.send(options(), {
          from: addr(m.from),
          to: m.to.map(addr),
          cc: m.cc.length ? m.cc.map(addr) : undefined,
          bcc: m.bcc.length ? m.bcc.map(addr) : undefined,
          reply: m.replyTo?.[0] ? addr(m.replyTo[0]) : undefined,
          subject: m.subject,
          text: m.text,
          html: m.html,
          headers,
        });
        return {};
      } catch (err) {
        return wrap(err);
      }
    },
    async verify() {
      check();
      try {
        const mailer = await WorkerMailer.connect(options());
        await mailer.close();
      } catch (err) {
        wrap(err);
      }
    },
  };
};
