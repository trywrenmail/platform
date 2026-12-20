import { and, eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { auditLog, folders, messages, settings, users } from '../src/server/db/schema';
import {
  DEMO_PASSWORD,
  type DemoState,
  demoBlockReason,
  getDemoState,
  maybeResetDemo,
} from '../src/server/services/demo';
import { browser, createTestApp, seedTeam } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => ctx?.cleanup());

async function setup() {
  ctx = await createTestApp();
  const team = await seedTeam(ctx.platform);
  const owner = browser(ctx.app);
  expect((await owner.login('admin@acme.test')).status).toBe(200);
  return { team, owner };
}

async function enable(owner: ReturnType<typeof browser>) {
  const res = await owner.post('/api/admin/demo', { confirm: true });
  expect(res.status).toBe(200);
  const state = await getDemoState(ctx.platform.db);
  if (!state) throw new Error('demo state missing');
  return state;
}

async function visitor(email = 'alex@wren.example') {
  const b = browser(ctx.app);
  expect((await b.login(email, DEMO_PASSWORD)).status).toBe(200);
  return b;
}

describe('turning demo mode on', () => {
  it('is off by default and the public endpoint says so', async () => {
    await setup();
    const res = await browser(ctx.app).get('/api/demo');
    expect(await res.json()).toEqual({ enabled: false });
  });

  it('needs an admin and an explicit confirmation, and only works once', async () => {
    const { owner } = await setup();
    const user = browser(ctx.app);
    await user.login('user@acme.test');
    expect((await user.post('/api/admin/demo', { confirm: true })).status).toBe(403);
    expect((await owner.post('/api/admin/demo', {})).status).toBe(400);
    await enable(owner);
    expect((await owner.post('/api/admin/demo', { confirm: true })).status).toBe(409);
  });

  it('seeds the sample team and shows its sign-in details publicly', async () => {
    const { owner } = await setup();
    await enable(owner);
    const info = await (await browser(ctx.app).get('/api/demo')).json();
    expect(info.enabled).toBe(true);
    expect(info.password).toBe(DEMO_PASSWORD);
    expect(info.accounts.map((a: { email: string }) => a.email)).toEqual([
      'alex@wren.example',
      'taylor@wren.example',
      'sam@wren.example',
    ]);
    const alex = await visitor();
    const me = await (await alex.get('/api/auth/me')).json();
    expect(me.user.role).toBe('admin');
    expect(me.mailboxes.length).toBeGreaterThanOrEqual(3);
    const [audit] = await ctx.platform.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'demo.enable'));
    expect(audit).toBeDefined();
  });

  it('works when the team already uses the sample handles', async () => {
    const { owner } = await setup();
    const res = await owner.post('/api/admin/users', {
      name: 'Alex Real',
      email: 'alex@acme.test',
      handle: 'alex',
      password: 'real-alex-pass',
    });
    expect(res.status).toBe(201);
    await enable(owner);
    const handles = (await ctx.platform.db.select({ h: users.handle }).from(users)).map((r) => r.h);
    expect(handles).toEqual(expect.arrayContaining(['alex', 'alex-demo', 'taylor', 'sam']));
    await visitor('alex@wren.example');
  });

  it('has no route that turns it off', async () => {
    const { owner } = await setup();
    await enable(owner);
    expect((await owner.del('/api/admin/demo')).status).toBe(404);
    expect((await owner.put('/api/admin/demo', { enabled: false })).status).toBe(404);
  });
});

describe('what demo visitors cannot do', () => {
  it('blocks credentials, providers, inbound, demo controls and owner data', async () => {
    const { owner, team } = await setup();
    const state = await enable(owner);
    const alex = await visitor();
    const taylorId = state.seeded.users[1];

    const blocked = [
      await alex.post('/api/account/password', { current: DEMO_PASSWORD, next: 'something-new-1' }),
      await alex.post('/api/admin/providers', { name: 'x', type: 'resend', config: {} }),
      await alex.post('/api/admin/providers/test', { type: 'resend', config: {} }),
      await alex.post('/api/admin/inbound/imap/test', {}),
      await alex.put('/api/admin/default-provider', { providerId: null }),
      await alex.post('/api/admin/demo/reset'),
      await alex.patch(`/api/admin/users/${team.admin.userId}`, { disabled: true }),
      await alex.post(`/api/admin/users/${taylorId}/password`, { password: 'changed-pass-1' }),
      await alex.patch(`/api/admin/shared-mailboxes/${team.support}`, { displayName: 'Mine' }),
      await alex.put(`/api/mailboxes/${team.support}/members/${state.seeded.users[0]}`, {
        canRead: true,
      }),
    ];
    for (const res of blocked) {
      expect(res.status).toBe(403);
      expect((await res.json()).error).toBe('demo_locked');
    }
    // the owner's account is untouched
    const [ownerRow] = await ctx.platform.db
      .select()
      .from(users)
      .where(eq(users.id, team.admin.userId));
    expect(ownerRow?.disabledAt).toBeNull();
  });

  it('still lets visitors create and edit their own things', async () => {
    const { owner } = await setup();
    await enable(owner);
    const alex = await visitor();
    const res = await alex.post('/api/admin/users', {
      name: 'Visitor',
      email: 'visitor@wren.example',
      handle: 'visitor',
      password: 'visitor-pass-1',
    });
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect((await alex.patch(`/api/admin/users/${id}`, { role: 'manager' })).status).toBe(200);
    expect((await alex.patch('/api/account', { name: 'Alex R.' })).status).toBe(200);
  });

  it('never locks a demo account out through the login limit', async () => {
    const { owner } = await setup();
    await enable(owner);
    const b = browser(ctx.app);
    for (let i = 0; i < 12; i++) await b.login('sam@wren.example', 'wrong-password');
    expect((await b.login('sam@wren.example', DEMO_PASSWORD)).status).toBe(200);
  });

  it('keeps blocking rules in one pure function', () => {
    const state: DemoState = {
      enabledAt: '',
      enabledBy: '',
      lastResetAt: '',
      preserved: { users: ['u_owner'], mailboxes: ['m_owner'], domains: ['d_owner'] },
      seeded: { users: ['u_demo'], mailboxes: ['m_demo'] },
      accounts: [],
    };
    expect(demoBlockReason(state, 'GET', '/api/admin/providers')).toBeNull();
    expect(demoBlockReason(state, 'POST', '/api/admin/providers/p1/test')).not.toBeNull();
    expect(demoBlockReason(state, 'PATCH', '/api/mailboxes/m_owner/settings')).not.toBeNull();
    expect(demoBlockReason(state, 'PATCH', '/api/mailboxes/m_demo/messages')).toBeNull();
    expect(demoBlockReason(state, 'PATCH', '/api/admin/shared-mailboxes/m_demo')).toBeNull();
    expect(demoBlockReason(state, 'DELETE', '/api/admin/shared-mailboxes/m_demo')).not.toBeNull();
    expect(demoBlockReason(state, 'DELETE', '/api/admin/domains/d_owner')).not.toBeNull();
    expect(demoBlockReason(state, 'DELETE', '/api/admin/domains/d_new')).toBeNull();
  });
});

describe('demo mail', () => {
  it('is never handed to a provider, and reaches demo inboxes on this instance', async () => {
    const { owner } = await setup();
    const state = await enable(owner);
    const alex = await visitor();
    const me = await (await alex.get('/api/auth/me')).json();
    const personal = me.mailboxes.find((m: { kind: string }) => m.kind === 'personal');

    // no provider is configured at all, yet the send succeeds
    const res = await alex.post('/api/send', {
      fromMailboxId: personal.id,
      to: ['taylor@wren.example', 'admin@acme.test', 'someone@example.com'],
      subject: 'Hello from the demo',
      text: 'Hi Taylor',
    });
    expect(res.status).toBe(201);
    expect((await res.json()).status).toBe('sent');

    const copies = await ctx.platform.db
      .select({ mailboxId: messages.mailboxId, folder: folders.systemKind })
      .from(messages)
      .innerJoin(folders, eq(folders.id, messages.folderId))
      .where(and(eq(messages.subject, 'Hello from the demo'), eq(messages.direction, 'in')));
    // Taylor got a copy; the owner's real mailbox did not
    expect(copies).toEqual([{ mailboxId: state.seeded.mailboxes[1], folder: 'inbox' }]);
  });

  it('still uses the real provider path for the owner', async () => {
    const { owner, team } = await setup();
    await enable(owner);
    const res = await owner.post('/api/send', {
      fromMailboxId: team.admin.mailboxId,
      to: ['someone@example.com'],
      subject: 'Real mail',
      text: 'x',
    });
    expect((await res.json()).error).toBe('no_provider');
  });
});

describe('resetting', () => {
  it('removes what visitors made, keeps the owner, and reseeds the sample team', async () => {
    const { owner, team } = await setup();
    const before = await enable(owner);
    const alex = await visitor();
    await alex.post('/api/admin/users', {
      name: 'Visitor',
      email: 'visitor@wren.example',
      handle: 'visitor',
      password: 'visitor-pass-1',
    });

    expect((await owner.post('/api/admin/demo/reset')).status).toBe(200);
    const rows = await ctx.platform.db.select({ id: users.id, email: users.email }).from(users);
    const emails = rows.map((r) => r.email);
    expect(emails).toContain('admin@acme.test');
    expect(emails).not.toContain('visitor@wren.example');
    expect(emails).toContain('alex@wren.example');
    expect(rows.some((r) => r.id === team.admin.userId)).toBe(true);
    expect(rows.some((r) => r.id === before.seeded.users[0])).toBe(false);
    // the old visitor session is gone with its user; signing in again works
    expect((await alex.get('/api/auth/me')).status).toBe(401);
    await visitor();
  });

  it('runs from the scheduler once a day', async () => {
    const { owner } = await setup();
    const state = await enable(owner);
    await maybeResetDemo(ctx.platform);
    expect((await getDemoState(ctx.platform.db))?.seeded.users).toEqual(state.seeded.users);

    const old = { ...state, lastResetAt: new Date(Date.now() - 25 * 3600_000).toISOString() };
    await ctx.platform.db.update(settings).set({ value: old }).where(eq(settings.key, 'demo_mode'));
    await maybeResetDemo(ctx.platform);
    const after = await getDemoState(ctx.platform.db);
    expect(after?.seeded.users).not.toEqual(state.seeded.users);
    expect(new Date(after?.lastResetAt ?? 0).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });
});
