import { asc, eq } from 'drizzle-orm';
import type { ProviderSummary } from '../../shared/types';
import { openJson, sealJson } from '../crypto/secretbox';
import { newId } from '../crypto/tokens';
import { domains, type mailboxes, providers, settings } from '../db/schema';
import { HttpError } from '../http';
import { domainOf } from '../mail/headers';
import { resendTransport } from '../mail/resend';
import {
  type MailTransport,
  type ProviderConfig,
  type ResendConfig,
  resendConfigSchema,
  type SmtpConfig,
  smtpConfigSchema,
} from '../mail/types';
import type { Platform } from '../platform';

type ProviderRow = typeof providers.$inferSelect;
type MailboxRow = typeof mailboxes.$inferSelect;

const DEFAULT_KEY = 'default_provider_id';
const context = (id: string) => `provider:${id}`;

export function parseProviderConfig(type: string, raw: unknown): ProviderConfig {
  const schema = type === 'resend' ? resendConfigSchema : type === 'smtp' ? smtpConfigSchema : null;
  if (!schema) throw new HttpError(400, 'invalid_provider_type');
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(
      400,
      'invalid_input',
      issue ? `${issue.path.join('.')}: ${issue.message}` : undefined,
    );
  }
  return { type, config: parsed.data } as ProviderConfig;
}

export function buildTransport(platform: Platform, p: ProviderConfig): MailTransport {
  if (p.type === 'resend') return resendTransport(p.config);
  if (!platform.smtp) {
    throw new HttpError(400, 'smtp_unavailable', 'SMTP is not available on this runtime');
  }
  return platform.smtp(p.config);
}

function hint(p: ProviderConfig): string {
  if (p.type === 'resend') return `re_…${p.config.apiKey.slice(-4)}`;
  const c: SmtpConfig = p.config;
  return `${c.username ? `${c.username}@` : ''}${c.host}:${c.port} (${c.security})`;
}

async function decrypt(platform: Platform, row: ProviderRow): Promise<ProviderConfig> {
  const config = await openJson<ResendConfig | SmtpConfig>(
    platform.config.secretKey,
    row.configEnc,
    context(row.id),
  );
  return { type: row.type, config } as ProviderConfig;
}

async function defaultProviderId(platform: Platform): Promise<string | null> {
  const [row] = await platform.db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, DEFAULT_KEY));
  return typeof row?.value === 'string' ? row.value : null;
}

export async function listProviders(platform: Platform): Promise<ProviderSummary[]> {
  const [rows, def] = await Promise.all([
    platform.db.select().from(providers).orderBy(asc(providers.createdAt)),
    defaultProviderId(platform),
  ]);
  return Promise.all(
    rows.map(async (row) => {
      let h: string;
      try {
        h = hint(await decrypt(platform, row));
      } catch {
        h = 'cannot decrypt: check WREN_SECRET_KEY';
      }
      return {
        id: row.id,
        name: row.name,
        type: row.type,
        hint: h,
        isDefault: row.id === def,
        createdAt: row.createdAt.toISOString(),
      };
    }),
  );
}

/** Returns batchable inserts; the first provider becomes the default automatically. */
export async function createProviderQueries(
  platform: Platform,
  input: { name: string; provider: ProviderConfig; createdBy: string },
) {
  const id = newId('prv');
  const configEnc = await sealJson(platform.config.secretKey, input.provider.config, context(id));
  const hasDefault = (await defaultProviderId(platform)) !== null;
  const { db } = platform;
  const insert = db.insert(providers).values({
    id,
    name: input.name,
    type: input.provider.type,
    configEnc,
    createdBy: input.createdBy,
  });
  const makeDefault = db
    .insert(settings)
    .values({ key: DEFAULT_KEY, value: id })
    .onConflictDoUpdate({ target: settings.key, set: { value: id, updatedAt: new Date() } });
  return { id, queries: hasDefault ? ([insert] as const) : ([insert, makeDefault] as const) };
}

export function setDefaultProviderQuery(platform: Platform, providerId: string | null) {
  const { db } = platform;
  return providerId
    ? db
        .insert(settings)
        .values({ key: DEFAULT_KEY, value: providerId })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: providerId, updatedAt: new Date() },
        })
    : db.delete(settings).where(eq(settings.key, DEFAULT_KEY));
}

export async function loadProviderConfig(platform: Platform, providerId: string) {
  const [row] = await platform.db.select().from(providers).where(eq(providers.id, providerId));
  if (!row) throw new HttpError(404, 'not_found');
  return decrypt(platform, row);
}

export async function loadProviderTransport(platform: Platform, providerId: string) {
  const [row] = await platform.db.select().from(providers).where(eq(providers.id, providerId));
  if (!row) throw new HttpError(404, 'not_found');
  return { row, transport: buildTransport(platform, await decrypt(platform, row)) };
}

/**
 * Which provider sends for a mailbox, most specific first:
 * the mailbox's own provider, then its domain's, then the global default.
 */
export async function resolveProviderId(
  platform: Platform,
  mailbox: MailboxRow,
): Promise<string | null> {
  if (mailbox.providerId) return mailbox.providerId;
  const { db } = platform;
  const [domain] = mailbox.domainId
    ? await db.select().from(domains).where(eq(domains.id, mailbox.domainId))
    : await db
        .select()
        .from(domains)
        .where(eq(domains.name, domainOf(mailbox.address)));
  if (domain?.providerId) return domain.providerId;
  return defaultProviderId(platform);
}
