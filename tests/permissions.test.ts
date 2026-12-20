import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { messages } from '../src/server/db/schema';
import { canEditMembership, resolveAccess } from '../src/server/services/permissions';
import { browser, createTestApp, seedTeam } from './helpers';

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

describe('mailbox permissions (server-side)', () => {
  it('lists only mailboxes the user can access', async () => {
    const { team, as } = await setup();
    const ids = async (who: 'admin' | 'manager' | 'user') =>
      ((await (await (await as(who)).get('/api/mailboxes')).json()) as { id: string }[]).map(
        (m) => m.id,
      );

    expect(await ids('user')).toEqual([team.user.mailboxId, team.support]);
    expect(await ids('manager')).toEqual([team.manager.mailboxId, team.support]);
    // admins are not auto-members of shared mailboxes and never see others' personal mail
    expect(await ids('admin')).toEqual([team.admin.mailboxId]);
  });

  it("hides other users' personal mailboxes, even from admins", async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    const res = await admin.get(`/api/mailboxes/${team.user.mailboxId}/messages`);
    expect(res.status).toBe(404);
    const user = await as('user');
    expect((await user.get(`/api/mailboxes/${team.admin.mailboxId}/messages`)).status).toBe(404);
    expect(
      (await user.get(`/api/mailboxes/${team.admin.mailboxId}/messages/${team.messages.admin}`))
        .status,
    ).toBe(404);
  });

  it('lets read-only members read and flag, but not move, send or manage', async () => {
    const { team, as } = await setup();
    const user = await as('user');
    const list = await user.get(`/api/mailboxes/${team.support}/messages?folder=inbox`);
    expect(list.status).toBe(200);
    expect(await list.json()).toHaveLength(1);

    const flag = await user.patch(`/api/mailboxes/${team.support}/messages`, {
      ids: [team.messages.support],
      isStarred: true,
    });
    expect(flag.status).toBe(200);

    const move = await user.patch(`/api/mailboxes/${team.support}/messages`, {
      ids: [team.messages.support],
      folder: 'trash',
    });
    expect(move.status).toBe(403);

    const send = await user.post('/api/send', {
      fromMailboxId: team.support,
      to: ['x@example.com'],
    });
    expect(send.status).toBe(403);
    expect(await send.json()).toEqual({ error: 'missing_send_permission' });

    const folder = await user.post(`/api/mailboxes/${team.support}/folders`, { name: 'Mine' });
    expect(folder.status).toBe(403);
  });

  it('lets managers manage the mailboxes they are assigned', async () => {
    const { team, as } = await setup();
    const manager = await as('manager');
    const res = await manager.post(`/api/mailboxes/${team.support}/folders`, {
      name: 'Escalations',
    });
    expect(res.status).toBe(201);
    const dup = await manager.post(`/api/mailboxes/${team.support}/folders`, {
      name: 'Escalations',
    });
    expect(dup.status).toBe(409);
    // send-as passes the permission check; with no provider configured the send stops there
    const send = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['x@example.com'],
    });
    expect(send.status).toBe(409);
  });

  it('lets admins manage shared mailboxes without reading them', async () => {
    const { team, as } = await setup();
    const admin = await as('admin');
    expect(
      (await admin.post(`/api/mailboxes/${team.support}/folders`, { name: 'Ops' })).status,
    ).toBe(201);
    expect((await admin.get(`/api/mailboxes/${team.support}/messages`)).status).toBe(403);
  });

  it('never touches messages from another mailbox via a crafted id', async () => {
    const { team, as } = await setup();
    const user = await as('user');
    const res = await user.patch(`/api/mailboxes/${team.support}/messages`, {
      ids: [team.messages.admin],
      isRead: true,
    });
    expect(await res.json()).toEqual({ updated: 0 });
    const [row] = await ctx.platform.db
      .select({ isRead: messages.isRead })
      .from(messages)
      .where(eq(messages.id, team.messages.admin));
    expect(row?.isRead).toBe(false);
  });

  it('requires a session for every mailbox route', async () => {
    const { team } = await setup();
    const anon = browser(ctx.app);
    expect((await anon.get('/api/mailboxes')).status).toBe(401);
    expect((await anon.get(`/api/mailboxes/${team.support}/messages`)).status).toBe(401);
    expect((await anon.post('/api/send', {})).status).toBe(401);
  });
});

describe('permission rules', () => {
  const shared = {
    id: 'mbx_1',
    kind: 'shared' as const,
    address: 's@x',
    displayName: 'S',
    domainId: null,
    providerId: null,
    ownerUserId: null,
    signature: null,
    fromNameMode: 'mailbox' as const,
    createdAt: new Date(),
  };
  const member = {
    mailboxId: 'mbx_1',
    userId: 'u',
    canRead: true,
    canSend: false,
    canManage: true,
    addedBy: null,
    createdAt: new Date(),
  };

  it('ignores the manage flag for plain users', () => {
    expect(resolveAccess({ id: 'u', role: 'user' }, shared, member).manage).toBe(false);
    expect(resolveAccess({ id: 'u', role: 'manager' }, shared, member).manage).toBe(true);
  });

  it('stops managers from escalating', () => {
    const mgr = { id: 'm', role: 'manager' as const };
    const access = { read: true, send: true, manage: true };
    expect(
      canEditMembership(mgr, access, {
        targetUserId: 'u',
        grantsManage: false,
        targetManages: false,
      }),
    ).toBe(true);
    expect(
      canEditMembership(mgr, access, {
        targetUserId: 'u',
        grantsManage: true,
        targetManages: false,
      }),
    ).toBe(false);
    expect(
      canEditMembership(mgr, access, {
        targetUserId: 'm',
        grantsManage: false,
        targetManages: false,
      }),
    ).toBe(false);
    expect(
      canEditMembership(
        mgr,
        { ...access, manage: false },
        { targetUserId: 'u', grantsManage: false, targetManages: false },
      ),
    ).toBe(false);
    // can't demote or remove a fellow manager
    expect(
      canEditMembership(mgr, access, {
        targetUserId: 'p',
        grantsManage: false,
        targetManages: true,
      }),
    ).toBe(false);
  });
});
