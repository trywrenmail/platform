import type { AddressInfo } from 'node:net';
import { and, eq } from 'drizzle-orm';
import { SMTPServer } from 'smtp-server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditLog, messages, providers } from '../src/server/db/schema';
import { browser, createTestApp, seedTeam } from './helpers';

// --- a real SMTP server on localhost, capturing raw messages -----------------------------
const received: string[] = [];
let smtp: SMTPServer;
let smtpPort = 0;

beforeAll(async () => {
  smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS', 'AUTH'],
    logger: false,
    onRcptTo(address, _session, cb) {
      if (address.address.startsWith('bounce')) {
        return cb(Object.assign(new Error('mailbox unavailable'), { responseCode: 550 }));
      }
      cb();
    },
    onData(stream, _session, cb) {
      let raw = '';
      stream.on('data', (chunk) => {
        raw += chunk;
      });
      stream.on('end', () => {
        received.push(raw);
        cb();
      });
    },
  });
  await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  smtpPort = (smtp.server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((resolve) => smtp.close(resolve)));

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => {
  ctx?.cleanup();
  received.length = 0;
  vi.unstubAllGlobals();
});

async function setup(provider?: 'smtp' | 'resend') {
  ctx = await createTestApp();
  const team = await seedTeam(ctx.platform);
  const as = async (who: 'admin' | 'manager' | 'user') => {
    const b = browser(ctx.app);
    await b.login(`${who}@acme.test`);
    return b;
  };
  const admin = await as('admin');
  if (provider === 'smtp') {
    const res = await admin.post('/api/admin/providers', {
      name: 'Local relay',
      type: 'smtp',
      config: { host: '127.0.0.1', port: smtpPort, security: 'none' },
    });
    expect(res.status).toBe(201);
  }
  if (provider === 'resend') {
    const res = await admin.post('/api/admin/providers', {
      name: 'Resend',
      type: 'resend',
      config: { apiKey: 're_test_secret_1234' },
    });
    expect(res.status).toBe(201);
  }
  return { team, as, admin };
}

describe('sending over SMTP', () => {
  it('sends as a shared mailbox, stores it in Sent and audits it', async () => {
    const { team, as } = await setup('smtp');
    const manager = await as('manager');
    const res = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['customer@example.com'],
      subject: 'Your ticket',
      text: 'Hello from support',
    });
    expect(res.status).toBe(201);
    const sent = await res.json();
    expect(sent).toMatchObject({ status: 'sent', folder: 'sent', subject: 'Your ticket' });

    expect(received).toHaveLength(1);
    const raw = received[0] ?? '';
    expect(raw).toMatch(/^From: Support <support@acme\.test>$/m);
    expect(raw).toMatch(/^To: customer@example\.com$/m);
    expect(raw).toMatch(/^Message-ID: <.+@acme\.test>$/m);

    const [row] = await ctx.platform.db.select().from(messages).where(eq(messages.id, sent.id));
    expect(raw).toContain(`Message-ID: ${row?.messageIdHdr}`);
    expect(row?.sentByUserId).toBe(team.manager.userId);

    const audit = await ctx.platform.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'message.send'));
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ actorUserId: team.manager.userId, mailboxId: team.support });
    expect(audit[0]?.metadata).toMatchObject({
      from: 'support@acme.test',
      to: ['customer@example.com'],
    });
  });

  it('threads replies with In-Reply-To and References', async () => {
    const { team, as } = await setup('smtp');
    const manager = await as('manager');
    const res = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['someone@example.com'],
      subject: 'Re: hello',
      text: 'Thanks!',
      inReplyTo: team.messages.support,
    });
    expect(res.status).toBe(201);
    const raw = received[0] ?? '';
    const parentHeader = `<${team.messages.support}@test>`;
    expect(raw).toContain(`In-Reply-To: ${parentHeader}`);
    expect(raw).toContain(`References: ${parentHeader}`);

    const [parent] = await ctx.platform.db
      .select()
      .from(messages)
      .where(eq(messages.id, team.messages.support));
    const reply = await res.json();
    expect(reply.threadId).toBe(parent?.threadId);
  });

  it('records failures in Sent and the audit log', async () => {
    const { team, as } = await setup('smtp');
    const manager = await as('manager');
    const res = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['bounce@example.com'],
      subject: 'Will fail',
      text: 'x',
    });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('send_failed');
    const rows = await ctx.platform.db
      .select()
      .from(messages)
      .where(and(eq(messages.mailboxId, team.support), eq(messages.status, 'failed')));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.error).toMatch(/550/);
    const failed = await ctx.platform.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'message.send_failed'));
    expect(failed).toHaveLength(1);
  });
});

describe('send-as enforcement and validation', () => {
  it('refuses members without send permission and stores nothing', async () => {
    const { team, as } = await setup('smtp');
    const user = await as('user');
    const res = await user.post('/api/send', {
      fromMailboxId: team.support,
      to: ['x@example.com'],
      text: 'hi',
    });
    expect(res.status).toBe(403);
    const rows = await ctx.platform.db.select().from(messages).where(eq(messages.direction, 'out'));
    expect(rows).toHaveLength(0);
    expect(received).toHaveLength(0);
  });

  it("refuses replying to a message the sender can't read", async () => {
    const { team, as } = await setup('smtp');
    const manager = await as('manager');
    const res = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['x@example.com'],
      text: 'hi',
      inReplyTo: team.messages.admin,
    });
    expect(res.status).toBe(404);
    expect(received).toHaveLength(0);
  });

  it('rejects header injection in the subject', async () => {
    const { team, as } = await setup('smtp');
    const manager = await as('manager');
    const res = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['x@example.com'],
      subject: 'hi\r\nBcc: victim@example.com',
    });
    expect(res.status).toBe(400);
    expect(received).toHaveLength(0);
  });

  it('explains when no provider is configured', async () => {
    const { team, as } = await setup();
    const manager = await as('manager');
    const res = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['x@example.com'],
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'no_provider' });
  });
});

describe('sending with Resend', () => {
  it('calls the API with the right shape and headers', async () => {
    const fetchMock = vi.fn(async () => Response.json({ id: 'resend-123' }));
    vi.stubGlobal('fetch', fetchMock);
    const { team, as } = await setup('resend');
    const manager = await as('manager');
    const res = await manager.post('/api/send', {
      fromMailboxId: team.support,
      to: ['a@example.com'],
      cc: ['b@example.com'],
      subject: 'Re: hello',
      text: 'body',
      inReplyTo: team.messages.support,
    });
    expect(res.status).toBe(201);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer re_test_secret_1234');
    expect(headers['user-agent']).toBe('wren-mail');
    expect(headers['idempotency-key']).toBe((await res.json()).id);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      from: 'Support <support@acme.test>',
      to: ['a@example.com'],
      cc: ['b@example.com'],
      subject: 'Re: hello',
      text: 'body',
    });
    expect(body.headers['In-Reply-To']).toBe(`<${team.messages.support}@test>`);

    const [row] = await ctx.platform.db
      .select()
      .from(messages)
      .where(eq(messages.direction, 'out'));
    expect(row?.providerMessageId).toBe('resend-123');
  });

  it('surfaces Resend errors without leaking the key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { name: 'validation_error', message: 'The domain is not verified' },
          { status: 403 },
        ),
      ),
    );
    const { team, as } = await setup('resend');
    const res = await (await as('manager')).post('/api/send', {
      fromMailboxId: team.support,
      to: ['a@example.com'],
    });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.message).toBe('Resend 403: The domain is not verified');
    expect(JSON.stringify(body)).not.toContain('re_test_secret');
  });
});

describe('provider admin', () => {
  it('is admin-only and never returns secrets', async () => {
    const { as, admin } = await setup('resend');
    expect((await (await as('manager')).get('/api/admin/providers')).status).toBe(403);

    const list = await (await admin.get('/api/admin/providers')).json();
    expect(list).toEqual([
      expect.objectContaining({
        name: 'Resend',
        type: 'resend',
        hint: 're_…1234',
        isDefault: true,
      }),
    ]);
    expect(JSON.stringify(list)).not.toContain('re_test_secret');

    const [row] = await ctx.platform.db.select().from(providers);
    expect(row?.configEnc).not.toContain('re_test_secret');
  });

  it('rejects SMTP passwords over plaintext connections', async () => {
    const { admin } = await setup();
    const res = await admin.post('/api/admin/providers', {
      name: 'Bad',
      type: 'smtp',
      config: {
        host: 'mail.example.com',
        port: 25,
        security: 'none',
        username: 'u',
        password: 'p',
      },
    });
    expect(res.status).toBe(400);
  });

  it('tests a connection before saving', async () => {
    const { admin } = await setup();
    const ok = await admin.post('/api/admin/providers/test', {
      type: 'smtp',
      config: { host: '127.0.0.1', port: smtpPort, security: 'none' },
    });
    expect(await ok.json()).toEqual({ ok: true });
    const bad = await admin.post('/api/admin/providers/test', {
      type: 'smtp',
      config: { host: '127.0.0.1', port: 1, security: 'none' },
    });
    expect((await bad.json()).ok).toBe(false);
  });
});
