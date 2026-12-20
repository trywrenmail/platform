import { and, eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { auditLog, folders, mailboxes, messages } from '../src/server/db/schema';
import { resolveProviderId } from '../src/server/services/providers';
import { browser, createTestApp, PASSWORD, seedTeam } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => ctx?.cleanup());

async function setup() {
  ctx = await createTestApp();
  const team = await seedTeam(ctx.platform);
  const as = async (who: 'admin' | 'manager' | 'user') => {
    const b = browser(ctx.app);
    await b.login(`${who}@acme.test`);
    return b;
  };
  return { team, as };
}

const newUser = {
  name: 'Riley New',
  email: 'riley@acme.test',
  handle: 'riley',
  password: 'a very good password',
};

describe('user management', () => {
  it('is admin-only', async () => {
    const { as } = await setup();
    const manager = await as('manager');
    expect((await manager.get('/api/admin/users')).status).toBe(403);
    expect((await manager.post('/api/admin/users', newUser)).status).toBe(403);
  });

  it('creates users with a personal mailbox, and refuses duplicates', async () => {
    const { as } = await setup();
    const admin = await as('admin');
    const res = await admin.post('/api/admin/users', { ...newUser, role: 'manager' });
    expect(res.status).toBe(201);
    expect((await admin.post('/api/admin/users', newUser)).status).toBe(409);
    expect(
      (
        await admin.post('/api/admin/users', {
          ...newUser,
          email: 'support@acme.test',
          handle: 'x2',
        })
      ).status,
    ).toBe(409); // clashes with a shared mailbox address

    const riley = browser(ctx.app);
    expect((await riley.login('riley@acme.test', newUser.password)).status).toBe(200);
    const me = await (await riley.get('/api/auth/me')).json();
    expect(me.user.role).toBe('manager');
    expect(me.mailboxes[0]).toMatchObject({ kind: 'personal', address: 'riley@acme.test' });
  });

  it('never leaves Wren without an active admin, and admins cannot demote themselves', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    const self = await admin.patch(`/api/admin/users/${team.admin.userId}`, { role: 'user' });
    expect(self.status).toBe(400);
    expect(
      (await admin.patch(`/api/admin/users/${team.admin.userId}`, { disabled: true })).status,
    ).toBe(400);

    // promote the manager, who may then demote the original admin
    await admin.patch(`/api/admin/users/${team.manager.userId}`, { role: 'admin' });
    const other = await as('manager');
    expect(
      (await other.patch(`/api/admin/users/${team.admin.userId}`, { role: 'user' })).status,
    ).toBe(200);
    // ...but not themselves: whoever acts is an active admin, so one always remains
    expect(
      (await other.patch(`/api/admin/users/${team.manager.userId}`, { role: 'user' })).status,
    ).toBe(400);
  });

  it('disabling a user ends their sessions; password resets too', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    const user = await as('user');
    expect((await user.get('/api/auth/me')).status).toBe(200);
    await admin.patch(`/api/admin/users/${team.user.userId}`, { disabled: true });
    expect((await user.get('/api/auth/me')).status).toBe(401);
    await admin.patch(`/api/admin/users/${team.user.userId}`, { disabled: false });

    const again = await as('user');
    await admin.post(`/api/admin/users/${team.user.userId}/password`, {
      password: 'reset by the admin',
    });
    expect((await again.get('/api/auth/me')).status).toBe(401);
    expect((await browser(ctx.app).login('user@acme.test', 'reset by the admin')).status).toBe(200);

    const actions = (await ctx.platform.db.select().from(auditLog)).map((a) => a.action);
    expect(actions).toEqual(
      expect.arrayContaining(['user.disable', 'user.enable', 'user.password_reset']),
    );
  });

  it('renames the personal mailbox with the user', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    await admin.patch(`/api/admin/users/${team.user.userId}`, { name: 'Sam Renamed' });
    const [mb] = await ctx.platform.db
      .select()
      .from(mailboxes)
      .where(eq(mailboxes.id, team.user.mailboxId));
    expect(mb?.displayName).toBe('Sam Renamed');
  });
});

describe('members and permissions', () => {
  it('lets managers add, change and remove plain members', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    const { id: rileyId } = await (await admin.post('/api/admin/users', newUser)).json();
    const manager = await as('manager');
    const url = `/api/mailboxes/${team.support}/members`;

    expect(
      (await manager.put(`${url}/${rileyId}`, { read: true, send: false, manage: false })).status,
    ).toBe(201);
    expect(
      (await manager.put(`${url}/${rileyId}`, { read: true, send: true, manage: false })).status,
    ).toBe(200);
    const list = await (await manager.get(url)).json();
    expect(list.find((m: { id: string }) => m.id === rileyId)).toMatchObject({
      permissions: { read: true, send: true, manage: false },
      editable: true,
    });
    // the manager's own row is not editable by them
    expect(list.find((m: { id: string }) => m.id === team.manager.userId).editable).toBe(false);
    expect((await manager.del(`${url}/${rileyId}`)).status).toBe(200);

    const changes = await ctx.platform.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'member.update'), eq(auditLog.targetId, rileyId)));
    expect(changes[0]?.metadata).toMatchObject({
      before: { read: true, send: false, manage: false },
      after: { read: true, send: true, manage: false },
    });
  });

  it('stops managers from escalating or touching other managers', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    const { id: peerId } = await (
      await admin.post('/api/admin/users', { ...newUser, role: 'manager' })
    ).json();
    // the admin makes the new user a co-manager of Support
    expect(
      (
        await admin.put(`/api/mailboxes/${team.support}/members/${peerId}`, {
          read: true,
          send: true,
          manage: true,
        })
      ).status,
    ).toBe(201);

    const manager = await as('manager');
    const url = `/api/mailboxes/${team.support}/members`;
    // granting manage
    expect(
      (await manager.put(`${url}/${team.user.userId}`, { read: true, send: true, manage: true }))
        .status,
    ).toBe(400); // plain users can't hold manage at all
    expect(
      (await admin.put(`${url}/${team.user.userId}`, { read: true, send: true, manage: true }))
        .status,
    ).toBe(400);
    // demoting or removing a peer manager
    expect(
      (await manager.put(`${url}/${peerId}`, { read: true, send: false, manage: false })).status,
    ).toBe(403);
    expect((await manager.del(`${url}/${peerId}`)).status).toBe(403);
    // editing themselves
    expect(
      (
        await manager.put(`${url}/${team.manager.userId}`, {
          read: true,
          send: true,
          manage: false,
        })
      ).status,
    ).toBe(403);
  });

  it('keeps read-only members and outsiders out', async () => {
    const { team, as } = await setup();
    const user = await as('user');
    expect((await user.get(`/api/mailboxes/${team.support}/members`)).status).toBe(403);
    expect((await user.get('/api/users')).status).toBe(403);
    // a manager of Support can't manage someone else's personal mailbox
    const manager = await as('manager');
    expect((await manager.get(`/api/mailboxes/${team.admin.mailboxId}/members`)).status).toBe(404);
  });
});

describe('shared mailboxes and domains', () => {
  it('creates shared mailboxes with folders, and deletes them only with confirmation', async () => {
    const { as } = await setup();
    const admin = await as('admin');
    const res = await admin.post('/api/admin/shared-mailboxes', {
      address: 'Sales@Acme.test',
      displayName: 'Sales',
    });
    expect(res.status).toBe(201);
    const { id } = await res.json();
    const f = await ctx.platform.db.select().from(folders).where(eq(folders.mailboxId, id));
    expect(f.map((x) => x.systemKind).sort()).toEqual(['drafts', 'inbox', 'sent', 'spam', 'trash']);
    expect(
      (
        await admin.post('/api/admin/shared-mailboxes', {
          address: 'sales@acme.test',
          displayName: 'x',
        })
      ).status,
    ).toBe(409);

    const wrong = await admin.del(`/api/admin/shared-mailboxes/${id}`, { confirm: 'nope' });
    expect(wrong.status).toBe(400);
    const ok = await admin.del(`/api/admin/shared-mailboxes/${id}`, { confirm: 'sales@acme.test' });
    expect(ok.status).toBe(200);
    expect(await ctx.platform.db.select().from(mailboxes).where(eq(mailboxes.id, id))).toHaveLength(
      0,
    );
  });

  it('routes a domain to its provider', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    const mk = async (name: string) =>
      (
        await admin.post('/api/admin/providers', {
          name,
          type: 'smtp',
          config: { host: '127.0.0.1', port: 2525, security: 'none' },
        })
      ).json();
    const def = await mk('default');
    const special = await mk('acme relay');
    const res = await admin.post('/api/admin/domains', {
      name: 'acme.test',
      providerId: special.id,
    });
    expect(res.status).toBe(201);

    const [support] = await ctx.platform.db
      .select()
      .from(mailboxes)
      .where(eq(mailboxes.id, team.support));
    expect(support?.domainId).toBeTruthy(); // existing mailboxes were attached
    expect(await resolveProviderId(ctx.platform, support as NonNullable<typeof support>)).toBe(
      special.id,
    );

    const { id: domainId } = await res.json();
    await admin.del(`/api/admin/domains/${domainId}`);
    const [after] = await ctx.platform.db
      .select()
      .from(mailboxes)
      .where(eq(mailboxes.id, team.support));
    expect(await resolveProviderId(ctx.platform, after as NonNullable<typeof after>)).toBe(def.id);
    expect((await admin.post('/api/admin/domains', { name: 'not a domain' })).status).toBe(400);
  });
});

describe('account', () => {
  it('changes the password with the current one and signs out other sessions', async () => {
    const { as } = await setup();
    const here = await as('user');
    const elsewhere = await as('user');
    expect(
      (await here.post('/api/account/password', { current: 'wrong', next: 'a brand new password' }))
        .status,
    ).toBe(400);
    expect(
      (
        await here.post('/api/account/password', {
          current: PASSWORD,
          next: 'a brand new password',
        })
      ).status,
    ).toBe(200);
    expect((await here.get('/api/auth/me')).status).toBe(200);
    expect((await elsewhere.get('/api/auth/me')).status).toBe(401);
  });
});

describe('audit log', () => {
  it('shows admins everything, managers only their mailboxes, users nothing', async () => {
    const { team, as } = await setup();
    const manager = await as('manager');
    await manager.post(`/api/mailboxes/${team.support}/folders`, { name: 'Escalations' });
    const admin = await as('admin');
    await admin.post(`/api/mailboxes/${team.admin.mailboxId}/folders`, { name: 'Private' });

    const all = await (await admin.get('/api/audit')).json();
    expect(all.map((e: { action: string }) => e.action)).toEqual(
      expect.arrayContaining(['folder.create', 'auth.login']),
    );
    const mine = await (await manager.get('/api/audit')).json();
    expect(
      mine.every((e: { mailbox: { id: string } | null }) => e.mailbox?.id === team.support),
    ).toBe(true);
    expect(mine.length).toBeGreaterThan(0);
    expect((await manager.get(`/api/audit?mailboxId=${team.admin.mailboxId}`)).status).toBe(404);
    expect((await (await as('user')).get('/api/audit')).status).toBe(403);

    const page = await (await admin.get('/api/audit?limit=1')).json();
    expect(page).toHaveLength(1);
    const next = await (await admin.get(`/api/audit?limit=1&before=${page[0].createdAt}`)).json();
    expect(next[0]?.id).not.toBe(page[0].id);
  });

  it('keeps entries when a mailbox is deleted', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    const before = await ctx.platform.db
      .select()
      .from(messages)
      .where(eq(messages.mailboxId, team.support));
    expect(before.length).toBeGreaterThan(0);
    const res = await admin.del(`/api/admin/shared-mailboxes/${team.support}`, {
      confirm: 'support@acme.test',
    });
    expect(res.status).toBe(200);
    const entries = await ctx.platform.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'mailbox.delete'));
    expect(entries[0]?.metadata).toMatchObject({ address: 'support@acme.test' });
  });
});
