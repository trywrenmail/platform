import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { inboundSources, messages } from '../src/server/db/schema';
import { runScheduled } from '../src/server/jobs';
import type { ImapClientFactory, ImapState } from '../src/server/mail/types';
import { browser, createTestApp, seedTeam } from './helpers';
import { mime } from './mime';

/** In-memory IMAP server stand-in that follows the ImapClient contract. */
function fakeImap() {
  const box = { uidValidity: 7, messages: [] as { uid: number; raw: Uint8Array }[] };
  const calls: ImapState[] = [];
  const factory: ImapClientFactory = () => ({
    async verify() {},
    async fetchNew(state, limit) {
      calls.push(state);
      const fresh = state.uidValidity !== box.uidValidity || state.lastUid === null;
      const list = fresh
        ? box.messages.slice(-limit)
        : box.messages.filter((m) => m.uid > (state.lastUid ?? 0)).slice(0, limit);
      return {
        uidValidity: box.uidValidity,
        lastUid: list.at(-1)?.uid ?? box.messages.at(-1)?.uid ?? 0,
        messages: list,
      };
    },
  });
  const add = (subject: string) =>
    box.messages.push({
      uid: box.messages.length + 1,
      raw: mime({ subject, to: 'imap@acme.test' }),
    });
  return { box, calls, factory, add };
}

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => ctx?.cleanup());

describe('IMAP polling', () => {
  it('imports new mail into the source mailbox and remembers where it stopped', async () => {
    ctx = await createTestApp();
    const team = await seedTeam(ctx.platform);
    const imap = fakeImap();
    ctx.platform.imap = imap.factory;
    imap.add('first');
    imap.add('second');

    const admin = browser(ctx.app);
    await admin.login('admin@acme.test');
    const created = await admin.post('/api/admin/inbound/imap', {
      mailboxId: team.support,
      config: { host: 'imap.example.com', username: 'u', password: 'p' },
    });
    expect(created.status).toBe(201);
    const { id } = await created.json();

    // the stored config is encrypted
    const [src] = await ctx.platform.db
      .select()
      .from(inboundSources)
      .where(eq(inboundSources.id, id));
    expect(src?.configEnc).not.toContain('imap.example.com');

    await runScheduled(ctx.platform);
    const subjects = async () =>
      (await ctx.platform.db.select().from(messages).where(eq(messages.mailboxId, team.support)))
        .map((m) => m.subject)
        .sort();
    expect(await subjects()).toEqual(['first', `hello ${team.support}`, 'second']);

    imap.add('third');
    const sync = await admin.post(`/api/admin/inbound/${id}/sync`);
    expect(await sync.json()).toEqual({ imported: 1, error: null });
    expect(imap.calls.at(-1)).toEqual({ uidValidity: 7, lastUid: 2 });

    // UIDVALIDITY reset: re-fetches recent mail, and dedupe stops duplicates
    imap.box.uidValidity = 8;
    expect(await (await admin.post(`/api/admin/inbound/${id}/sync`)).json()).toEqual({
      imported: 0,
      error: null,
    });
    expect(await subjects()).toHaveLength(4);
  });

  it('records errors without throwing', async () => {
    ctx = await createTestApp();
    const team = await seedTeam(ctx.platform);
    ctx.platform.imap = () => ({
      async verify() {},
      async fetchNew() {
        throw new Error('IMAP login failed');
      },
    });
    const admin = browser(ctx.app);
    await admin.login('admin@acme.test');
    const { id } = await (
      await admin.post('/api/admin/inbound/imap', {
        mailboxId: team.support,
        config: { host: 'imap.example.com', username: 'u', password: 'p' },
      })
    ).json();
    await runScheduled(ctx.platform);
    const [src] = await ctx.platform.db
      .select()
      .from(inboundSources)
      .where(eq(inboundSources.id, id));
    expect(src?.lastError).toBe('IMAP login failed');
  });

  it('is admin-only', async () => {
    ctx = await createTestApp();
    const team = await seedTeam(ctx.platform);
    const manager = browser(ctx.app);
    await manager.login('manager@acme.test');
    const res = await manager.post('/api/admin/inbound/imap', {
      mailboxId: team.support,
      config: { host: 'imap.example.com', username: 'u', password: 'p' },
    });
    expect(res.status).toBe(403);
  });
});
