import type { AddressInfo } from 'node:net';
import { and, eq } from 'drizzle-orm';
import { SMTPServer } from 'smtp-server';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, mailboxMembers } from '../src/server/db/schema';
import { browser, createTestApp, seedTeam } from './helpers';

const received: string[] = [];
let smtp: SMTPServer;
let port = 0;
beforeAll(async () => {
  smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS', 'AUTH'],
    logger: false,
    onData(stream, _s, cb) {
      let raw = '';
      stream.on('data', (c) => {
        raw += c;
      });
      stream.on('end', () => {
        received.push(raw);
        cb();
      });
    },
  });
  await new Promise<void>((r) => smtp.listen(0, '127.0.0.1', r));
  port = (smtp.server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => smtp.close(r)));

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => {
  ctx?.cleanup();
  received.length = 0;
});

async function setup() {
  ctx = await createTestApp();
  const team = await seedTeam(ctx.platform);
  const as = async (who: 'admin' | 'manager' | 'user') => {
    const b = browser(ctx.app);
    await b.login(`${who}@acme.test`);
    return b;
  };
  await (await as('admin')).post('/api/admin/providers', {
    name: 'relay',
    type: 'smtp',
    config: { host: '127.0.0.1', port, security: 'none' },
  });
  return { team, as };
}

describe('mailbox settings', () => {
  it('lets managers and owners change them, but not read-only members', async () => {
    const { team, as } = await setup();
    const user = await as('user');
    const manager = await as('manager');

    expect(
      (await user.patch(`/api/mailboxes/${team.support}/settings`, { signature: 'nope' })).status,
    ).toBe(403);
    expect(
      (
        await manager.patch(`/api/mailboxes/${team.support}/settings`, {
          signature: 'The Support team',
          fromNameMode: 'user_and_mailbox',
        })
      ).status,
    ).toBe(200);
    // owners manage their personal mailbox, but it always sends under its own name
    expect(
      (await user.patch(`/api/mailboxes/${team.user.mailboxId}/settings`, { signature: 'Sam' }))
        .status,
    ).toBe(200);
    expect(
      (
        await user.patch(`/api/mailboxes/${team.user.mailboxId}/settings`, {
          fromNameMode: 'user_and_mailbox',
        })
      ).status,
    ).toBe(400);

    const me = await (await user.get('/api/auth/me')).json();
    const support = me.mailboxes.find((m: { id: string }) => m.id === team.support);
    expect(support).toMatchObject({
      signature: 'The Support team',
      fromNameMode: 'user_and_mailbox',
    });

    const audits = await ctx.platform.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'mailbox.update'));
    expect(audits.map((a) => a.actorUserId).sort()).toEqual(
      [team.manager.userId, team.user.userId].sort(),
    );
  });
});

describe('send-as identity', () => {
  it('shows the teammate in the From name when the mailbox asks for it', async () => {
    const { team, as } = await setup();
    const manager = await as('manager');
    await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['a@example.com'],
      text: 'x',
    });
    expect(received[0]).toMatch(/^From: Support <support@acme\.test>$/m);

    await manager.patch(`/api/mailboxes/${team.support}/settings`, {
      fromNameMode: 'user_and_mailbox',
    });
    await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['a@example.com'],
      text: 'x',
    });
    expect(received[1]).toMatch(/^From: "manager \(Support\)" <support@acme\.test>$/m);
  });

  it('records who sent each message from a shared mailbox', async () => {
    const { team, as } = await setup();
    const manager = await as('manager');
    const sent = await (
      await manager.post('/api/send', { fromMailboxId: team.support, to: ['a@example.com'] })
    ).json();
    expect(sent.sentBy).toEqual({ id: team.manager.userId, name: 'manager' });

    // a read-only member sees who on the team sent it
    const user = await as('user');
    const list = await (
      await user.get(`/api/mailboxes/${team.support}/messages?folder=sent`)
    ).json();
    expect(list[0].sentBy).toEqual({ id: team.manager.userId, name: 'manager' });
    const detail = await (
      await user.get(`/api/mailboxes/${team.support}/messages/${sent.id}`)
    ).json();
    expect(detail.sentBy?.name).toBe('manager');
  });

  it('allows send-only members to send as the mailbox without reading it', async () => {
    const { team, as } = await setup();
    await ctx.platform.db
      .update(mailboxMembers)
      .set({ canRead: false, canSend: true })
      .where(
        and(
          eq(mailboxMembers.mailboxId, team.support),
          eq(mailboxMembers.userId, team.user.userId),
        ),
      );
    const user = await as('user');

    const me = await (await user.get('/api/auth/me')).json();
    const support = me.mailboxes.find((m: { id: string }) => m.id === team.support);
    expect(support.permissions).toEqual({ read: false, send: true, manage: false });
    expect(support.counts).toEqual({}); // no peeking at unread counts

    expect((await user.get(`/api/mailboxes/${team.support}/messages`)).status).toBe(403);
    const res = await user.post('/api/send', {
      fromMailboxId: team.support,
      to: ['a@example.com'],
    });
    expect(res.status).toBe(201);
  });
});
