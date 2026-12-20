import { sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { users } from '../src/server/db/schema';
import { completeSetup } from '../src/server/services/setup';
import { browser, createTestApp } from './helpers';

const TOKEN = 'test-setup-token-123456';
const admin = {
  name: 'Ada',
  email: 'Ada@Example.com',
  handle: 'ada',
  password: 'correct horse battery',
};

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => ctx?.cleanup());

describe('first-run setup', () => {
  it('requires the setup token, creates the admin and signs them in', async () => {
    ctx = await createTestApp({ setupToken: TOKEN });
    const b = browser(ctx.app);

    expect(await (await b.get('/api/setup/status')).json()).toEqual({ needsSetup: true });
    expect((await b.post('/api/setup', { ...admin, token: 'wrong' })).status).toBe(403);

    const res = await b.post('/api/setup', { ...admin, token: TOKEN });
    expect(res.status).toBe(201);

    const me = await (await b.get('/api/auth/me')).json();
    expect(me.user).toMatchObject({ email: 'ada@example.com', role: 'admin', handle: 'ada' });
    expect(me.mailboxes).toHaveLength(1);
    expect(me.mailboxes[0]).toMatchObject({
      kind: 'personal',
      address: 'ada@example.com',
      permissions: { read: true, send: true, manage: true },
    });

    expect(await (await b.get('/api/setup/status')).json()).toEqual({ needsSetup: false });
    expect((await b.post('/api/setup', { ...admin, token: TOKEN })).status).toBe(409);
  });

  it('generates and stores a token when none is configured', async () => {
    ctx = await createTestApp();
    let logged = '';
    ctx.platform.log = (m) => {
      logged = m;
    };
    await browser(ctx.app).get('/api/setup/status');
    const token = logged.match(/\n\s+(\S+)\n/)?.[1];
    expect(token).toBeTruthy();
    const res = await browser(ctx.app).post('/api/setup', { ...admin, token });
    expect(res.status).toBe(201);
  });

  it('creates exactly one admin when two setups race', async () => {
    ctx = await createTestApp({ setupToken: TOKEN });
    const results = await Promise.allSettled([
      completeSetup(ctx.platform, { ...admin, token: TOKEN }),
      completeSetup(ctx.platform, {
        ...admin,
        email: 'bob@example.com',
        handle: 'bob',
        token: TOKEN,
      }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const [row] = await ctx.platform.db.select({ n: sql<number>`count(*)` }).from(users);
    expect(row?.n).toBe(1);
  });

  it('validates input', async () => {
    ctx = await createTestApp({ setupToken: TOKEN });
    const res = await browser(ctx.app).post('/api/setup', {
      ...admin,
      password: 'short',
      token: TOKEN,
    });
    expect(res.status).toBe(400);
  });
});
