import { formatMailbox } from './headers';
import {
  type MailTransport,
  type OutboundMessage,
  type ResendConfig,
  TransportError,
} from './types';

const ENDPOINT = 'https://api.resend.com';
const TIMEOUT_MS = 15_000;
/** Resend caps `to` at 50 addresses per request. */
export const RESEND_MAX_TO = 50;

/** Resend over its HTTPS API. Plain fetch, so it works on every runtime. */
export function resendTransport(
  config: ResendConfig,
  fetchImpl: typeof fetch = fetch,
): MailTransport {
  const headers = {
    authorization: `Bearer ${config.apiKey}`,
    'content-type': 'application/json',
    // Resend rejects requests without a User-Agent, and Workers' fetch doesn't add one.
    'user-agent': 'wren-mail',
  };

  async function call(path: string, init: RequestInit) {
    let res: Response;
    try {
      res = await fetchImpl(`${ENDPOINT}${path}`, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new TransportError('Could not reach Resend', true);
    }
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      // The error body shape isn't documented; prefer a message field, never echo the key.
      const detail =
        (typeof body?.message === 'string' && body.message) ||
        (typeof body?.name === 'string' && body.name) ||
        res.statusText;
      throw new TransportError(
        `Resend ${res.status}: ${detail}`,
        res.status === 429 || res.status >= 500,
      );
    }
    return body;
  }

  return {
    async send(m: OutboundMessage) {
      if (m.to.length > RESEND_MAX_TO) {
        throw new TransportError(`Resend accepts at most ${RESEND_MAX_TO} To recipients`);
      }
      const extra: Record<string, string> = { 'Message-ID': m.messageId };
      if (m.inReplyTo) extra['In-Reply-To'] = m.inReplyTo;
      if (m.references?.length) extra.References = m.references.join(' ');

      const body = await call('/emails', {
        method: 'POST',
        headers: { ...headers, 'idempotency-key': m.idempotencyKey.slice(0, 256) },
        body: JSON.stringify({
          from: formatMailbox(m.from),
          to: m.to.map(formatMailbox),
          ...(m.cc.length && { cc: m.cc.map(formatMailbox) }),
          ...(m.bcc.length && { bcc: m.bcc.map(formatMailbox) }),
          ...(m.replyTo?.length && { reply_to: m.replyTo.map(formatMailbox) }),
          subject: m.subject,
          text: m.text,
          ...(m.html && { html: m.html }),
          headers: extra,
        }),
      });
      return { providerMessageId: typeof body?.id === 'string' ? body.id : undefined };
    },

    async verify() {
      // Listing domains needs only a valid key and sends nothing.
      await call('/domains', { method: 'GET', headers });
    },
  };
}
