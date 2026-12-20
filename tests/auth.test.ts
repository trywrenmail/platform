import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { auditLog, users } from '../src/server/db/schema';
import { browser, createTestApp, seedTeam } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => ctx?.cleanup());

describe('login and sessions', () => {
  it('logs in, exposes /me, and logs out', async () => {
    ctx = await createTestApp();
    await seedTeam(ctx.platform);
    const b = browser(ctx.app);

    expect((await b.get('/api/auth/me')).status).toBe(401);
    const res = await b.login('ADMIN@acme.test');
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/wren_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);

    expect((await b.get('/api/auth/me')).status).toBe(200);
    expect((await b.post('/api/auth/logout')).status).toBe(200);
    expect((await b.get('/api/auth/me')).status).toBe(401);
  });

  it('gives the same error for unknown users and wrong passwords', async () => {
    ctx = await createTestApp();
    await seedTeam(ctx.platform);
    const b = browser(ctx.app);
    const wrong = await b.login('admin@acme.test', 'not the password');
    const unknown = await b.login('nobody@acme.test', 'not the password');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it('rate limits repeated attempts on one account', async () => {
    ctx = await createTestApp();
    await seedTeam(ctx.platform);
    const b = browser(ctx.app);
    for (let i = 0; i < 10; i++)
      expect((await b.login('user@acme.test', 'nope nope nope')).status).toBe(401);
    const blocked = await b.login('user@acme.test');
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBeTruthy();
  });

  it('rejects disabled users, including their existing sessions', async () => {
    ctx = await createTestApp();
    const team = await seedTeam(ctx.platform);
    const b = browser(ctx.app);
    await b.login('user@acme.test');
    await ctx.platform.db
      .update(users)
      .set({ disabledAt: new Date() })
      .where(eq(users.id, team.user.userId));
    expect((await b.get('/api/auth/me')).status).toBe(401);
    expect((await browser(ctx.app).login('user@acme.test')).status).toBe(401);
  });

  it('audits logins', async () => {
    ctx = await createTestApp();
    const team = await seedTeam(ctx.platform);
    await browser(ctx.app).login('admin@acme.test');
    const rows = await ctx.platform.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'auth.login'));
    expect(rows.map((r) => r.actorUserId)).toEqual([team.admin.userId]);
  });
});

describe('csrf', () => {
  it('requires the X-Wren header and a same-site Origin on writes', async () => {
    ctx = await createTestApp();
    await seedTeam(ctx.platform);
    const b = browser(ctx.app);
    const body = { email: 'admin@acme.test', password: 'correct horse battery' };

    const noHeader = await ctx.app.request('http://wren.test/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(noHeader.status).toBe(403);

    const crossSite = await b.post('/api/auth/login', body, { origin: 'https://evil.example' });
    expect(crossSite.status).toBe(403);
    expect(await crossSite.json()).toEqual({ error: 'csrf_origin_mismatch' });
  });
});
