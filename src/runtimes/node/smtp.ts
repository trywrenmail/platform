import nodemailer from 'nodemailer';
import { formatMailbox } from '../../server/mail/headers';
import {
  type MailTransport,
  type SmtpConfig,
  type SmtpTransportFactory,
  TransportError,
} from '../../server/mail/types';

/** Generic SMTP for the Node runtime (Docker). */
export const nodeSmtpTransport: SmtpTransportFactory = (config: SmtpConfig): MailTransport => {
  const transport = nodemailer.createTransport({
    host: config.host.replace(/^\[|\]$/g, ''),
    port: config.port,
    secure: config.security === 'tls',
    requireTLS: config.security === 'starttls',
    ignoreTLS: config.security === 'none',
    auth: config.username ? { user: config.username, pass: config.password ?? '' } : undefined,
    // Certificate checks stay on: a self-signed relay must be fixed, not trusted blindly.
    tls: { minVersion: 'TLSv1.2' },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });

  const wrap = (err: unknown): never => {
    const e = err as { code?: string; responseCode?: number; message?: string };
    // nodemailer messages can include the server's reply but never our password
    const retryable = !e.responseCode || (e.responseCode >= 400 && e.responseCode < 500);
    throw new TransportError(
      `SMTP ${e.responseCode ?? e.code ?? 'error'}: ${e.message ?? 'send failed'}`,
      retryable,
    );
  };

  return {
    async send(m) {
      try {
        const info = await transport.sendMail({
          from: formatMailbox(m.from),
          to: m.to.map(formatMailbox),
          cc: m.cc.map(formatMailbox),
          bcc: m.bcc.map(formatMailbox),
          replyTo: m.replyTo?.map(formatMailbox),
          subject: m.subject,
          text: m.text,
          html: m.html,
          messageId: m.messageId,
          inReplyTo: m.inReplyTo,
          references: m.references,
        });
        return { providerMessageId: info.messageId };
      } catch (err) {
        return wrap(err);
      }
    },
    async verify() {
      try {
        await transport.verify();
      } catch (err) {
        wrap(err);
      }
    },
  };
};
