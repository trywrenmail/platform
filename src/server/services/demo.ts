import { and, eq, inArray } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../app';
import { hashPassword } from '../crypto/password';
import { newId } from '../crypto/tokens';
import {
  type Address,
  attachments,
  domains,
  folders,
  mailboxes,
  messages,
  settings,
  threads,
  users,
} from '../db/schema';
import { HttpError } from '../http';
import type { Platform } from '../platform';
import { auditQuery } from './audit';
import { type DemoAccount, seedDemoData } from './demo-data';

/**
 * Demo mode turns an instance into a public showcase: sample accounts are seeded, their
 * sign-in details appear on the login screen, and a scheduled job reseeds them daily.
 *
 * It cannot be turned off. Everything that existed when it was turned on is "preserved":
 * demo visitors (any account that is not preserved) can't change it, can't change
 * credentials, can't reach the network through provider or IMAP settings, and their mail
 * is never handed to a provider. The daily reset deletes every non-preserved user,
 * mailbox and domain and seeds the sample team again.
 */

const KEY = 'demo_mode';
export const DEMO_DOMAIN = 'wren.example';
/** Public by design: it is printed on the sign-in screen. */
export const DEMO_PASSWORD = 'try-wren-demo';
export const DEMO_RESET_MS = 24 * 60 * 60 * 1000;

export interface DemoState {
  enabledAt: string;
  enabledBy: string;
  lastResetAt: string;
  /** ids that existed before demo mode: never touched by visitors or resets */
  preserved: { users: string[]; mailboxes: string[]; domains: string[] };
  /** the current sample team, recreated on every reset */
  seeded: { users: string[]; mailboxes: string[] };
  accounts: DemoAccount[];
}

export async function getDemoState(db: Platform['db']): Promise<DemoState | null> {
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return (row?.value as DemoState | undefined) ?? null;
}

export const isPreservedUser = (state: DemoState | null, userId: string) =>
  !state || state.preserved.users.includes(userId);

export const nextResetAt = (state: DemoState) =>
  new Date(new Date(state.lastResetAt).getTime() + DEMO_RESET_MS).toISOString();

async function seed(platform: Platform) {
  const handles = await platform.db.select({ handle: users.handle }).from(users);
  return seedDemoData(platform.db, {
    domain: DEMO_DOMAIN,
    passwordHash: await hashPassword(DEMO_PASSWORD),
    takenHandles: handles.map((h) => h.handle),
  });
}

export async function enableDemoMode(
  platform: Platform,
  actorId: string,
  ip?: string,
): Promise<DemoState> {
  const { db } = platform;
  if (await getDemoState(db)) throw new HttpError(409, 'demo_already_on');

  const [userRows, mailboxRows, domainRows] = await Promise.all([
    db.select({ id: users.id, email: users.email }).from(users),
    db.select({ id: mailboxes.id, address: mailboxes.address }).from(mailboxes),
    db.select({ id: domains.id }).from(domains),
  ]);
  const suffix = `@${DEMO_DOMAIN}`;
  if (
    [...userRows.map((u) => u.email), ...mailboxRows.map((m) => m.address)].some((a) =>
      a.endsWith(suffix),
    )
  ) {
    throw new HttpError(409, 'demo_domain_in_use', `Addresses ending in ${suffix} already exist.`);
  }

  const seeded = await seed(platform);
  const now = new Date().toISOString();
  const state: DemoState = {
    enabledAt: now,
    enabledBy: actorId,
    lastResetAt: now,
    preserved: {
      users: userRows.map((u) => u.id),
      mailboxes: mailboxRows.map((m) => m.id),
      domains: domainRows.map((d) => d.id),
    },
    seeded: { users: seeded.userIds, mailboxes: seeded.mailboxIds },
    accounts: seeded.accounts,
  };
  await db.batch([
    db.insert(settings).values({ key: KEY, value: state }),
    auditQuery(db, {
      actorUserId: actorId,
      action: 'demo.enable',
      targetType: 'settings',
      targetId: KEY,
      metadata: { accounts: seeded.accounts.map((a) => a.email) },
      ip,
    }),
  ]);
  return state;
}

// D1 allows at most 100 bound parameters per statement.
const chunks = <T>(xs: T[], n = 90) =>
  Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Deletes everything visitors could have made and seeds the sample team again. */
export async function resetDemoData(
  platform: Platform,
  state: DemoState,
  actorId: string | null,
): Promise<DemoState> {
  const { db } = platform;
  const keepUsers = new Set(state.preserved.users);
  const keepMailboxes = new Set(state.preserved.mailboxes);
  const keepDomains = new Set(state.preserved.domains);

  const [userRows, mailboxRows, domainRows] = await Promise.all([
    db.select({ id: users.id }).from(users),
    db.select({ id: mailboxes.id }).from(mailboxes),
    db.select({ id: domains.id }).from(domains),
  ]);
  const dropUsers = userRows.map((r) => r.id).filter((id) => !keepUsers.has(id));
  const dropMailboxes = mailboxRows.map((r) => r.id).filter((id) => !keepMailboxes.has(id));
  const dropDomains = domainRows.map((r) => r.id).filter((id) => !keepDomains.has(id));

  // blob keys first: the rows that point at them go with the mailbox cascade
  const blobKeys: string[] = [];
  for (const ids of chunks(dropMailboxes)) {
    const msgs = await db
      .select({ raw: messages.rawKey, html: messages.htmlKey })
      .from(messages)
      .where(inArray(messages.mailboxId, ids));
    const files = await db
      .select({ key: attachments.storageKey })
      .from(attachments)
      .innerJoin(messages, eq(messages.id, attachments.messageId))
      .where(inArray(messages.mailboxId, ids));
    for (const k of [...msgs.flatMap((m) => [m.raw, m.html]), ...files.map((f) => f.key)]) {
      if (k) blobKeys.push(k);
    }
  }

  for (const ids of chunks(dropMailboxes))
    await db.delete(mailboxes).where(inArray(mailboxes.id, ids));
  for (const ids of chunks(dropUsers)) await db.delete(users).where(inArray(users.id, ids));
  for (const ids of chunks(dropDomains)) await db.delete(domains).where(inArray(domains.id, ids));
  if (blobKeys.length) platform.waitUntil(platform.storage.delete(blobKeys));

  const seeded = await seed(platform);
  const next: DemoState = {
    ...state,
    lastResetAt: new Date().toISOString(),
    seeded: { users: seeded.userIds, mailboxes: seeded.mailboxIds },
    accounts: seeded.accounts,
  };
  await db.batch([
    db.update(settings).set({ value: next, updatedAt: new Date() }).where(eq(settings.key, KEY)),
    auditQuery(db, {
      actorUserId: actorId,
      action: 'demo.reset',
      targetType: 'settings',
      targetId: KEY,
      metadata: {
        users: dropUsers.length,
        mailboxes: dropMailboxes.length,
        domains: dropDomains.length,
      },
    }),
  ]);
  return next;
}

/** Scheduled task: reseed once a day. Cheap no-op when demo mode is off. */
export async function maybeResetDemo(platform: Platform): Promise<void> {
  const state = await getDemoState(platform.db);
  if (!state) return;
  if (Date.now() < new Date(nextResetAt(state)).getTime()) return;
  await resetDemoData(platform, state, null);
}

/**
 * Why a demo visitor may not make this request, or null when it is fine. Pure, so the
 * rules are easy to test; `path` is the full request path including `/api`.
 */
export function demoBlockReason(state: DemoState, method: string, path: string): string | null {
  if (method === 'GET' || method === 'HEAD') return null;
  const p = state.preserved;
  const owned = "This belongs to the instance owner and can't be changed in the demo.";

  if (path === '/api/account/password') return "Passwords can't be changed in the demo.";
  if (/^\/api\/admin\/(providers|default-provider)(\/|$)/.test(path)) {
    return 'Mail providers are read-only in the demo.';
  }
  if (/^\/api\/admin\/inbound(\/|$)/.test(path)) {
    return 'Inbound mail settings are read-only in the demo.';
  }
  if (/^\/api\/admin\/demo(\/|$)/.test(path)) {
    return 'Only the instance owner can manage demo mode.';
  }

  let m = path.match(/^\/api\/admin\/users\/([^/]+)/);
  if (m?.[1] && (p.users.includes(m[1]) || state.seeded.users.includes(m[1]))) {
    return "The demo accounts can't be edited, so they keep working for everyone. Create your own user to try this.";
  }
  m = path.match(/^\/api\/admin\/shared-mailboxes\/([^/]+)/);
  if (m?.[1]) {
    if (p.mailboxes.includes(m[1])) return owned;
    if (method === 'DELETE' && state.seeded.mailboxes.includes(m[1])) {
      return "The demo mailboxes can't be deleted. Create your own shared mailbox to try this.";
    }
  }
  m = path.match(/^\/api\/mailboxes\/([^/]+)\//);
  if (m?.[1] && p.mailboxes.includes(m[1])) return owned;
  m = path.match(/^\/api\/admin\/domains\/([^/]+)/);
  if (m?.[1] && p.domains.includes(m[1])) return owned;
  return null;
}

/** Applies demoBlockReason to signed-in demo visitors. Runs after the session middleware. */
export const demoGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD') return next();
  const user = c.get('user');
  if (!user) return next();
  const state = await getDemoState(c.get('platform').db);
  if (isPreservedUser(state, user.id) || !state) return next();
  const reason = demoBlockReason(state, c.req.method, c.req.path);
  if (reason) throw new HttpError(403, 'demo_locked', reason);
  return next();
};

/**
 * Demo mail never reaches a provider. A copy lands in the inbox of each recipient that is a
 * demo mailbox on this instance (so visitors can mail each other); other recipients get
 * nothing. Preserved mailboxes never receive demo mail.
 */
export async function deliverDemoCopies(
  platform: Platform,
  state: DemoState,
  sent: typeof messages.$inferSelect,
): Promise<number> {
  const { db } = platform;
  const recipients = [...new Set([...sent.to, ...sent.cc, ...sent.bcc].map((a) => a.address))];
  if (!recipients.length) return 0;
  const targets = (
    await db
      .select()
      .from(mailboxes)
      .where(inArray(mailboxes.address, recipients.slice(0, 90)))
  ).filter((mb) => mb.id !== sent.mailboxId && !state.preserved.mailboxes.includes(mb.id));

  let delivered = 0;
  for (const mb of targets) {
    const [inbox] = await db
      .select()
      .from(folders)
      .where(and(eq(folders.mailboxId, mb.id), eq(folders.systemKind, 'inbox')));
    if (!inbox) continue;
    const threadId = newId('thr');
    const to: Address[] = sent.to;
    await db.batch([
      db.insert(threads).values({
        id: threadId,
        mailboxId: mb.id,
        subjectNorm: sent.subject.replace(/^(re|fwd?):\s*/i, '').toLowerCase(),
        lastMessageAt: sent.date,
        messageCount: 1,
        snippet: sent.snippet,
      }),
      db.insert(messages).values({
        id: newId('msg'),
        mailboxId: mb.id,
        threadId,
        folderId: inbox.id,
        direction: 'in',
        status: 'received',
        messageIdHdr: sent.messageIdHdr,
        inReplyTo: sent.inReplyTo,
        references: sent.references,
        fromAddr: sent.fromAddr,
        fromName: sent.fromName,
        to,
        cc: sent.cc,
        subject: sent.subject,
        snippet: sent.snippet,
        textBody: sent.textBody,
        size: sent.size,
        date: sent.date,
      }),
    ]);
    delivered++;
  }
  return delivered;
}
