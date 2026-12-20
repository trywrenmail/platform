import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toBase64Url } from '../src/server/crypto/tokens';
import { messages } from '../src/server/db/schema';
import { verifySvix } from '../src/server/mail/svix';
import { browser, createTestApp, seedTeam } from './helpers';
import { mime } from './mime';

const SECRET_BYTES = new TextEncoder().encode('0123456789abcdef0123456789abcdef');
const SECRET = `whsec_${Buffer.from(SECRET_BYTES).toString('base64')}`;

async function sign(id: string, ts: number, body: string, secret = SECRET_BYTES) {
  const key = await crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${id}.${ts}.${body}`),
  );
  return `v1,${Buffer.from(sig).toString('base64')}`;
}

describe('svix verification', () => {
  const now = 1_800_000_000;
  it('accepts a valid signature, among several', async () => {
    const sig = await sign('msg_1', now, '{"a":1}');
    expect(
      await verifySvix(
        SECRET,
        { id: 'msg_1', timestamp: String(now), signature: `v1,bogus ${sig}` },
        '{"a":1}',
        now,
      ),
    ).toEqual({ ok: true });
  });
  it('rejects tampered bodies, wrong secrets and stale timestamps', async () => {
    const sig = await sign('msg_1', now, '{"a":1}');
    const h = { id: 'msg_1', timestamp: String(now), signature: sig };
    expect((await verifySvix(SECRET, h, '{"a":2}', now)).ok).toBe(false);
    expect(
      (await verifySvix(`whsec_${toBase64Url(new Uint8Array(32))}`, h, '{"a":1}', now)).ok,
    ).toBe(false);
    expect((await verifySvix(SECRET, h, '{"a":1}', now + 600)).ok).toBe(false);
    expect((await verifySvix(SECRET, { ...h, signature: undefined }, '{"a":1}', now)).ok).toBe(
      false,
    );
  });
});

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => {
  ctx?.cleanup();
  vi.unstubAllGlobals();
});

describe('Resend inbound webhook', () => {
  async function setup() {
    ctx = await createTestApp();
    const team = await seedTeam(ctx.platform);
    const admin = browser(ctx.app);
    await admin.login('admin@acme.test');
    const created = await admin.post('/api/admin/providers', {
      name: 'Resend',
      type: 'resend',
      config: { apiKey: 're_test_secret_1234' },
    });
    const { id: providerId } = await created.json();
    expect(
      (
        await ctx.app.request('http://wren.test/api/webhooks/resend', {
          method: 'POST',
          body: '{}',
        })
      ).status,
    ).toBe(404); // not configured yet
    const res = await admin.put('/api/admin/inbound/resend', { secret: SECRET, providerId });
    expect(res.status).toBe(200);
    return { team };
  }

  const event = {
    type: 'email.received',
    created_at: '2026-12-14T10:00:00Z',
    data: { email_id: 'em_123', to: ['support@acme.test'], cc: [], bcc: [], received_for: [] },
  };

  async function deliver(body = JSON.stringify(event), ts = Math.floor(Date.now() / 1000)) {
    return ctx.app.request('http://wren.test/api/webhooks/resend', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'svix-id': 'msg_abc',
        'svix-timestamp': String(ts),
        'svix-signature': await sign('msg_abc', ts, body),
      },
      body,
    });
  }

  it('verifies, fetches the raw message from Resend and ingests it once', async () => {
    const { team } = await setup();
    const raw = mime({ subject: 'Via Resend', messageId: '<resend-1@customer.example>' });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === 'https://api.resend.com/emails/receiving/em_123') {
        const headers = init?.headers as Record<string, string> | undefined;
        expect(headers?.authorization).toBe('Bearer re_test_secret_1234');
        return Response.json({
          id: 'em_123',
          raw: { download_url: 'https://cdn.example/raw/em_123' },
        });
      }
      if (url === 'https://cdn.example/raw/em_123') return new Response(Buffer.from(raw));
      return new Response('nope', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await deliver();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.delivered[0]).toMatchObject({ mailboxId: team.support, duplicate: false });
    const [m] = await ctx.platform.db
      .select()
      .from(messages)
      .where(eq(messages.subject, 'Via Resend'));
    expect(m?.mailboxId).toBe(team.support);

    // Resend retries: the second delivery is a no-op
    expect((await (await deliver()).json()).delivered[0].duplicate).toBe(true);
  });

  it('rejects bad signatures and replays outside the time window', async () => {
    await setup();
    vi.stubGlobal('fetch', vi.fn());
    const forged = await ctx.app.request('http://wren.test/api/webhooks/resend', {
      method: 'POST',
      headers: {
        'svix-id': 'x',
        'svix-timestamp': String(Math.floor(Date.now() / 1000)),
        'svix-signature': 'v1,AAAA',
      },
      body: JSON.stringify(event),
    });
    expect(forged.status).toBe(401);
    expect((await deliver(undefined, Math.floor(Date.now() / 1000) - 3600)).status).toBe(401);
  });

  it('ignores other event types', async () => {
    await setup();
    vi.stubGlobal('fetch', vi.fn());
    const res = await deliver(JSON.stringify({ type: 'email.delivered', data: {} }));
    expect(await res.json()).toEqual({ ok: true, ignored: true });
  });
});
