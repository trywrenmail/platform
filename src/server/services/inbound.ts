import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { openJson, sealJson } from '../crypto/secretbox';
import { newId } from '../crypto/tokens';
import { inboundSources, mailboxes, providers, settings } from '../db/schema';
import { HttpError } from '../http';
import { type ImapConfig, TransportError } from '../mail/types';
import type { Platform } from '../platform';
import { IngestError, ingestRaw, MAX_RAW_BYTES } from './ingest';
import { loadProviderConfig } from './providers';

// ---------------------------------------------------------------------------------------
// Resend inbound
//
// Resend's `email.received` webhook carries metadata only. We look the email up with the
// API (GET /emails/receiving/{id}), download the raw MIME from the signed URL it returns,
// and push that through the normal ingest pipeline.
// ---------------------------------------------------------------------------------------

const RESEND_KEY = 'resend_inbound';
const resendContext = 'settings:resend_inbound';

export const resendInboundSchema = z.object({
  /** webhook signing secret from the Resend dashboard (whsec_...) */
  secret: z.string().trim().min(10).max(200),
  /** which saved Resend provider's API key to use when fetching received mail */
  providerId: z.string().min(1).max(64),
});
export type ResendInbound = z.infer<typeof resendInboundSchema>;

export async function getResendInbound(platform: Platform): Promise<ResendInbound | null> {
  const [row] = await platform.db.select().from(settings).where(eq(settings.key, RESEND_KEY));
  if (typeof row?.value !== 'string') return null;
  return openJson<ResendInbound>(platform.config.secretKey, row.value, resendContext);
}

export function clearResendInboundQuery(platform: Platform) {
  return platform.db.delete(settings).where(eq(settings.key, RESEND_KEY));
}

export async function saveResendInboundQuery(platform: Platform, value: ResendInbound) {
  const { db } = platform;
  const [provider] = await db.select().from(providers).where(eq(providers.id, value.providerId));
  if (provider?.type !== 'resend')
    throw new HttpError(400, 'invalid_input', 'pick a Resend provider');
  const sealed = await sealJson(platform.config.secretKey, value, resendContext);
  // Wrapped in an object: an async function returning a query builder directly would
  // execute it on await (builders are thenables) instead of handing it to batch().
  return {
    query: db
      .insert(settings)
      .values({ key: RESEND_KEY, value: sealed })
      .onConflictDoUpdate({ target: settings.key, set: { value: sealed, updatedAt: new Date() } }),
  };
}

const receivedEvent = z.object({
  type: z.string(),
  data: z
    .object({
      email_id: z.string().min(1).max(100),
      to: z.array(z.string()).default([]),
      cc: z.array(z.string()).default([]),
      bcc: z.array(z.string()).default([]),
      received_for: z.array(z.string()).default([]),
    })
    .passthrough(),
});

async function fetchLimited(url: string, init: RequestInit = {}): Promise<Uint8Array> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new TransportError(`download failed: ${res.status}`, true);
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > MAX_RAW_BYTES) throw new IngestError('too_large');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > MAX_RAW_BYTES) throw new IngestError('too_large');
  return bytes;
}

export async function handleResendEvent(
  platform: Platform,
  config: ResendInbound,
  payload: unknown,
) {
  const event = receivedEvent.safeParse(payload);
  if (!event.success || event.data.type !== 'email.received') return { ignored: true as const };
  const { data } = event.data;

  const provider = await loadProviderConfig(platform, config.providerId);
  if (provider.type !== 'resend') throw new TransportError('inbound provider is not Resend');
  const { apiKey } = provider.config;

  const meta = await fetch(
    `https://api.resend.com/emails/receiving/${encodeURIComponent(data.email_id)}`,
    {
      headers: { authorization: `Bearer ${apiKey}`, 'user-agent': 'wren-mail' },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!meta.ok) throw new TransportError(`Resend ${meta.status} fetching received email`, true);
  const body = (await meta.json()) as { raw?: { download_url?: string } | null };
  const url = body.raw?.download_url;
  // The URL comes from Resend's authenticated API, not from the webhook; still insist on https.
  if (!url?.startsWith('https://')) {
    throw new TransportError('Resend returned no raw download URL', true);
  }
  const raw = await fetchLimited(url);

  // Envelope recipients first (they include Bcc), then the visible headers.
  const recipients = [...data.received_for, ...data.to, ...data.cc, ...data.bcc];
  return ingestRaw(platform, { raw, recipients, source: 'resend' });
}

// ---------------------------------------------------------------------------------------
// IMAP polling (runtimes that provide platform.imap; Node/Docker today)
// ---------------------------------------------------------------------------------------

const imapContext = (id: string) => `inbound:${id}`;

export async function createImapSourceQuery(
  platform: Platform,
  mailboxId: string,
  config: ImapConfig,
) {
  const id = newId('inb');
  const configEnc = await sealJson(platform.config.secretKey, config, imapContext(id));
  return {
    id,
    query: platform.db.insert(inboundSources).values({ id, mailboxId, type: 'imap', configEnc }),
  };
}

export async function openImapConfig(platform: Platform, row: typeof inboundSources.$inferSelect) {
  if (!row.configEnc) throw new Error('IMAP source without config');
  return openJson<ImapConfig>(platform.config.secretKey, row.configEnc, imapContext(row.id));
}

/** How many messages one poll may import per source, to keep each run short. */
export const IMAP_BATCH = 50;

export async function pollImapSource(platform: Platform, row: typeof inboundSources.$inferSelect) {
  if (!platform.imap) throw new HttpError(400, 'imap_unavailable');
  const { db } = platform;
  let imported = 0;
  let lastError: string | null = null;
  try {
    const config = await openImapConfig(platform, row);
    const result = await platform
      .imap(config)
      .fetchNew({ uidValidity: row.imapUidValidity, lastUid: row.imapLastUid }, IMAP_BATCH);
    for (const m of result.messages) {
      try {
        const r = await ingestRaw(platform, {
          raw: m.raw,
          mailboxId: row.mailboxId,
          source: 'imap',
        });
        imported += r.delivered.filter((d) => !d.duplicate).length;
      } catch (err) {
        // Skip one bad message rather than stalling the whole mailbox on it.
        if (!(err instanceof IngestError)) throw err;
        platform.log(`[wren] skipped IMAP uid ${m.uid} for ${row.mailboxId}: ${err.code}`);
      }
      // Advance after each message so a crash mid-batch resumes where it stopped.
      await db
        .update(inboundSources)
        .set({ imapUidValidity: result.uidValidity, imapLastUid: m.uid })
        .where(eq(inboundSources.id, row.id));
    }
    if (!result.messages.length) {
      await db
        .update(inboundSources)
        .set({ imapUidValidity: result.uidValidity, imapLastUid: result.lastUid })
        .where(eq(inboundSources.id, row.id));
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message.slice(0, 500) : 'poll failed';
  }
  await db
    .update(inboundSources)
    .set({ lastRunAt: new Date(), lastError })
    .where(eq(inboundSources.id, row.id));
  return { imported, error: lastError };
}

export async function pollAllImap(platform: Platform) {
  if (!platform.imap) return;
  const rows = await platform.db
    .select()
    .from(inboundSources)
    .innerJoin(mailboxes, eq(mailboxes.id, inboundSources.mailboxId))
    .where(and(eq(inboundSources.type, 'imap'), eq(inboundSources.enabled, true)))
    .orderBy(asc(inboundSources.lastRunAt));
  for (const { inbound_sources: row } of rows) {
    const { error } = await pollImapSource(platform, row);
    if (error) platform.log(`[wren] IMAP poll failed for mailbox ${row.mailboxId}: ${error}`);
  }
}
