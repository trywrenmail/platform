import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { hashPassword } from '../crypto/password';
import { newId } from '../crypto/tokens';
import {
  attachments,
  domains,
  folders,
  mailboxes,
  mailboxMembers,
  messages,
  providers,
  roles,
  users,
} from '../db/schema';
import { badRequest, HttpError, notFound, parseJson } from '../http';
import { domainOf } from '../mail/headers';
import { currentUser, requireRole } from '../middleware/auth';
import type { Platform } from '../platform';
import { auditQuery } from '../services/audit';
import { revokeUserSessions } from '../services/sessions';
import {
  createUserQueries,
  emailSchema,
  newUserSchema,
  passwordSchema,
  systemFolderRows,
} from '../services/users';

const isUniqueError = (err: unknown) => /UNIQUE constraint failed/i.test(String(err));

async function addressTaken(platform: Platform, address: string) {
  const [row] = await platform.db
    .select({ id: mailboxes.id })
    .from(mailboxes)
    .where(eq(mailboxes.address, address));
  return Boolean(row);
}

async function domainIdFor(platform: Platform, address: string) {
  const [row] = await platform.db
    .select({ id: domains.id })
    .from(domains)
    .where(eq(domains.name, domainOf(address)));
  return row?.id ?? null;
}

async function assertProvider(platform: Platform, providerId: string | null | undefined) {
  if (!providerId) return;
  const [row] = await platform.db.select().from(providers).where(eq(providers.id, providerId));
  if (!row) throw badRequest('invalid_input', 'unknown provider');
}

/** Admins must never be able to lock everyone out: there is always one active admin. */
async function otherActiveAdmins(platform: Platform, excludeUserId: string) {
  const [row] = await platform.db
    .select({ n: sql<number>`count(*)` })
    .from(users)
    .where(and(eq(users.role, 'admin'), isNull(users.disabledAt), ne(users.id, excludeUserId)));
  return Number(row?.n ?? 0);
}

const userPatch = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    role: z.enum(roles).optional(),
    disabled: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'nothing to change' });

const sharedMailboxInput = z.object({
  address: emailSchema,
  displayName: z.string().trim().min(1).max(100),
  providerId: z.string().max(64).nullable().optional(),
});

const domainName = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'domain name');

/** Admin-only directory: users, shared mailboxes and domains. */
export const directoryRoutes = new Hono<AppEnv>()
  .use('*', requireRole('admin'))

  // --- users -----------------------------------------------------------------------------

  .get('/users', async (c) => {
    const rows = await c.get('platform').db.select().from(users).orderBy(asc(users.name));
    return c.json(
      rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        handle: u.handle,
        role: u.role,
        disabled: Boolean(u.disabledAt),
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
      })),
    );
  })

  .post('/users', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const input = await parseJson(c, newUserSchema.extend({ role: z.enum(roles).default('user') }));
    // the personal mailbox uses the user's email, so it must not collide with a mailbox
    if (await addressTaken(platform, input.email)) throw new HttpError(409, 'address_taken');
    const { userId, mailboxId, queries } = createUserQueries(platform.db, {
      name: input.name,
      email: input.email,
      handle: input.handle,
      role: input.role,
      passwordHash: await hashPassword(input.password),
    });
    try {
      await platform.db.batch([
        ...queries,
        platform.db
          .update(mailboxes)
          .set({ domainId: await domainIdFor(platform, input.email) })
          .where(eq(mailboxes.id, mailboxId)),
        auditQuery(platform.db, {
          actorUserId: actor.id,
          action: 'user.create',
          targetType: 'user',
          targetId: userId,
          metadata: { email: input.email, role: input.role },
          ip: platform.clientIp(c),
        }),
      ]);
    } catch (err) {
      if (isUniqueError(err)) throw new HttpError(409, 'user_exists');
      throw err;
    }
    return c.json({ id: userId }, 201);
  })

  .patch('/users/:id', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const input = await parseJson(c, userPatch);
    const [target] = await platform.db
      .select()
      .from(users)
      .where(eq(users.id, c.req.param('id')));
    if (!target) throw notFound();

    const demoting = input.role !== undefined && input.role !== 'admin' && target.role === 'admin';
    const disabling = input.disabled === true && !target.disabledAt;
    if (target.id === actor.id && (demoting || disabling)) {
      throw new HttpError(400, 'cannot_change_self', 'You cannot demote or disable yourself.');
    }
    if (
      (demoting || (disabling && target.role === 'admin')) &&
      (await otherActiveAdmins(platform, target.id)) === 0
    ) {
      throw new HttpError(400, 'last_admin', 'Wren needs at least one active admin.');
    }

    const set = {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.role !== undefined && { role: input.role }),
      ...(input.disabled !== undefined && { disabledAt: input.disabled ? new Date() : null }),
    };
    const action = disabling
      ? 'user.disable'
      : input.disabled === false && target.disabledAt
        ? 'user.enable'
        : 'user.update';
    await platform.db.batch([
      platform.db.update(users).set(set).where(eq(users.id, target.id)),
      // the personal mailbox's display name follows the user's name
      ...(input.name !== undefined
        ? [
            platform.db
              .update(mailboxes)
              .set({ displayName: input.name })
              .where(and(eq(mailboxes.ownerUserId, target.id), eq(mailboxes.kind, 'personal'))),
          ]
        : []),
      auditQuery(platform.db, {
        actorUserId: actor.id,
        action,
        targetType: 'user',
        targetId: target.id,
        metadata: {
          ...(input.role !== undefined && { role: { from: target.role, to: input.role } }),
          ...(input.name !== undefined && { name: input.name }),
        },
        ip: platform.clientIp(c),
      }),
    ]);
    // disabled users lose access immediately
    if (disabling) await revokeUserSessions(platform.db, target.id);
    return c.json({ ok: true });
  })

  .post('/users/:id/password', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const { password } = await parseJson(c, z.object({ password: passwordSchema }));
    const [target] = await platform.db
      .select()
      .from(users)
      .where(eq(users.id, c.req.param('id')));
    if (!target) throw notFound();
    await platform.db.batch([
      platform.db
        .update(users)
        .set({ passwordHash: await hashPassword(password) })
        .where(eq(users.id, target.id)),
      auditQuery(platform.db, {
        actorUserId: actor.id,
        action: 'user.password_reset',
        targetType: 'user',
        targetId: target.id,
        ip: platform.clientIp(c),
      }),
    ]);
    await revokeUserSessions(platform.db, target.id);
    return c.json({ ok: true });
  })

  // --- shared mailboxes ------------------------------------------------------------------

  .get('/shared-mailboxes', async (c) => {
    const rows = await c
      .get('platform')
      .db.select({
        m: mailboxes,
        members: sql<number>`(select count(*) from ${mailboxMembers} where ${mailboxMembers.mailboxId} = ${mailboxes.id})`,
      })
      .from(mailboxes)
      .where(eq(mailboxes.kind, 'shared'))
      .orderBy(asc(mailboxes.displayName));
    return c.json(
      rows.map(({ m, members }) => ({
        id: m.id,
        address: m.address,
        displayName: m.displayName,
        providerId: m.providerId,
        memberCount: Number(members),
        createdAt: m.createdAt.toISOString(),
      })),
    );
  })

  .post('/shared-mailboxes', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const input = await parseJson(c, sharedMailboxInput);
    await assertProvider(platform, input.providerId);
    const id = newId('mbx');
    try {
      await platform.db.batch([
        platform.db.insert(mailboxes).values({
          id,
          kind: 'shared',
          address: input.address,
          displayName: input.displayName,
          providerId: input.providerId ?? null,
          domainId: await domainIdFor(platform, input.address),
        }),
        platform.db.insert(folders).values(systemFolderRows(id)),
        auditQuery(platform.db, {
          actorUserId: actor.id,
          action: 'mailbox.create',
          mailboxId: id,
          targetType: 'mailbox',
          targetId: id,
          metadata: { address: input.address },
          ip: platform.clientIp(c),
        }),
      ]);
    } catch (err) {
      if (isUniqueError(err)) throw new HttpError(409, 'address_taken');
      throw err;
    }
    return c.json({ id }, 201);
  })

  .patch('/shared-mailboxes/:id', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const input = await parseJson(c, sharedMailboxInput.omit({ address: true }).partial());
    await assertProvider(platform, input.providerId);
    const [mb] = await platform.db
      .select()
      .from(mailboxes)
      .where(and(eq(mailboxes.id, c.req.param('id')), eq(mailboxes.kind, 'shared')));
    if (!mb) throw notFound();
    await platform.db.batch([
      platform.db
        .update(mailboxes)
        .set({
          ...(input.displayName !== undefined && { displayName: input.displayName }),
          ...(input.providerId !== undefined && { providerId: input.providerId }),
        })
        .where(eq(mailboxes.id, mb.id)),
      auditQuery(platform.db, {
        actorUserId: actor.id,
        action: 'mailbox.update',
        mailboxId: mb.id,
        targetType: 'mailbox',
        targetId: mb.id,
        metadata: input,
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  })

  /** Deletes a shared mailbox and all its mail. Requires typing the address to confirm. */
  .delete('/shared-mailboxes/:id', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const { confirm } = await parseJson(c, z.object({ confirm: z.string().max(320) }));
    const [mb] = await platform.db
      .select()
      .from(mailboxes)
      .where(and(eq(mailboxes.id, c.req.param('id')), eq(mailboxes.kind, 'shared')));
    if (!mb) throw notFound();
    if (confirm.trim().toLowerCase() !== mb.address) {
      throw badRequest('confirmation_mismatch', 'Type the mailbox address to confirm.');
    }

    // collect blob keys before the rows (and their cascade) are gone
    const blobs = await platform.db
      .select({ raw: messages.rawKey, html: messages.htmlKey })
      .from(messages)
      .where(eq(messages.mailboxId, mb.id));
    const files = await platform.db
      .select({ key: attachments.storageKey })
      .from(attachments)
      .innerJoin(messages, eq(messages.id, attachments.messageId))
      .where(eq(messages.mailboxId, mb.id));

    await platform.db.batch([
      platform.db.delete(mailboxes).where(eq(mailboxes.id, mb.id)),
      auditQuery(platform.db, {
        actorUserId: actor.id,
        action: 'mailbox.delete',
        targetType: 'mailbox',
        targetId: mb.id,
        metadata: { address: mb.address, messages: blobs.length },
        ip: platform.clientIp(c),
      }),
    ]);
    const keys = [...blobs.flatMap((b) => [b.raw, b.html]), ...files.map((f) => f.key)].filter(
      (k): k is string => Boolean(k),
    );
    if (keys.length) platform.waitUntil(platform.storage.delete(keys));
    return c.json({ ok: true, deletedMessages: blobs.length });
  })

  // --- domains ---------------------------------------------------------------------------

  .get('/domains', async (c) => {
    const rows = await c
      .get('platform')
      .db.select({
        d: domains,
        n: sql<number>`(select count(*) from ${mailboxes} where ${mailboxes.domainId} = ${domains.id})`,
      })
      .from(domains)
      .orderBy(asc(domains.name));
    return c.json(
      rows.map(({ d, n }) => ({
        id: d.id,
        name: d.name,
        providerId: d.providerId,
        mailboxCount: Number(n),
      })),
    );
  })

  .post('/domains', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const input = await parseJson(
      c,
      z.object({ name: domainName, providerId: z.string().max(64).nullable().optional() }),
    );
    await assertProvider(platform, input.providerId);
    const id = newId('dom');
    try {
      await platform.db.batch([
        platform.db
          .insert(domains)
          .values({ id, name: input.name, providerId: input.providerId ?? null }),
        // attach existing mailboxes on this domain
        platform.db
          .update(mailboxes)
          .set({ domainId: id })
          .where(
            sql`lower(substr(${mailboxes.address}, instr(${mailboxes.address}, '@') + 1)) = ${input.name}`,
          ),
        auditQuery(platform.db, {
          actorUserId: actor.id,
          action: 'domain.create',
          targetType: 'domain',
          targetId: id,
          metadata: { name: input.name, providerId: input.providerId ?? null },
          ip: platform.clientIp(c),
        }),
      ]);
    } catch (err) {
      if (isUniqueError(err)) throw new HttpError(409, 'domain_exists');
      throw err;
    }
    return c.json({ id }, 201);
  })

  .patch('/domains/:id', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const { providerId } = await parseJson(
      c,
      z.object({ providerId: z.string().max(64).nullable() }),
    );
    await assertProvider(platform, providerId);
    const [d] = await platform.db
      .select()
      .from(domains)
      .where(eq(domains.id, c.req.param('id')));
    if (!d) throw notFound();
    await platform.db.batch([
      platform.db.update(domains).set({ providerId }).where(eq(domains.id, d.id)),
      auditQuery(platform.db, {
        actorUserId: actor.id,
        action: 'domain.update',
        targetType: 'domain',
        targetId: d.id,
        metadata: { name: d.name, providerId },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  })

  .delete('/domains/:id', async (c) => {
    const platform = c.get('platform');
    const actor = currentUser(c);
    const [d] = await platform.db
      .select()
      .from(domains)
      .where(eq(domains.id, c.req.param('id')));
    if (!d) throw notFound();
    // mailboxes keep working: their domain_id is set to NULL and they use the default provider
    await platform.db.batch([
      platform.db.delete(domains).where(eq(domains.id, d.id)),
      auditQuery(platform.db, {
        actorUserId: actor.id,
        action: 'domain.delete',
        targetType: 'domain',
        targetId: d.id,
        metadata: { name: d.name },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  });
