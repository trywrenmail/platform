import { and, eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { folders, messages } from '../src/server/db/schema';
import { ingestRaw } from '../src/server/services/ingest';
import { browser, createTestApp, seedTeam } from './helpers';
import { mime } from './mime';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => ctx?.cleanup());

async function setup() {
  ctx = await createTestApp();
  const team = await seedTeam(ctx.platform);
  const ingest = (raw: Uint8Array, recipients = ['support@acme.test']) =>
    ingestRaw(ctx.platform, { raw, recipients, source: 'test' });
  const as = async (who: 'admin' | 'manager' | 'user') => {
    const b = browser(ctx.app);
    await b.login(`${who}@acme.test`);
    return b;
  };
  return { team, ingest, as };
}

const row = async (id: string) =>
  (await ctx.platform.db.select().from(messages).where(eq(messages.id, id)))[0];

describe('inbound ingest', () => {
  it('routes by recipient, including +tags and case, and reports unknown recipients', async () => {
    const { team, ingest } = await setup();
    const r = await ingest(mime(), ['SUPPORT+billing@Acme.test', 'nobody@acme.test']);
    expect(r.delivered).toHaveLength(1);
    expect(r.delivered[0]).toMatchObject({ mailboxId: team.support, duplicate: false });
    expect(r.unmatched).toEqual(['nobody@acme.test']);
    const m = await row(r.delivered[0]?.messageId ?? '');
    expect(m).toMatchObject({
      fromAddr: 'pat@customer.example',
      fromName: 'Pat Kim',
      status: 'received',
    });
  });

  it('is idempotent for redelivery of the same Message-ID', async () => {
    const { ingest } = await setup();
    const raw = mime({ messageId: '<same@customer.example>' });
    const first = await ingest(raw);
    const again = await ingest(raw);
    expect(again.delivered[0]).toMatchObject({
      duplicate: true,
      messageId: first.delivered[0]?.messageId,
    });
  });

  it('dedupes messages without a Message-ID by content hash', async () => {
    const { ingest } = await setup();
    const raw = mime({ messageId: null });
    await ingest(raw);
    expect((await ingest(raw)).delivered[0]?.duplicate).toBe(true);
  });

  it('threads replies by In-Reply-To / References', async () => {
    const { team, ingest } = await setup();
    const parent = await row(team.messages.support);
    const r = await ingest(
      mime({ subject: 'Something else entirely', inReplyTo: parent?.messageIdHdr }),
    );
    expect((await row(r.delivered[0]?.messageId ?? ''))?.threadId).toBe(parent?.threadId);

    const viaRefs = await ingest(mime({ references: `<unknown@x> ${parent?.messageIdHdr}` }));
    expect((await row(viaRefs.delivered[0]?.messageId ?? ''))?.threadId).toBe(parent?.threadId);
  });

  it('falls back to subject threading only for replies', async () => {
    const { ingest } = await setup();
    const a = await ingest(mime({ subject: 'Invoice 42' }));
    const reply = await ingest(mime({ subject: 'RE: Invoice 42' }));
    const unrelated = await ingest(mime({ subject: 'Invoice 42' }));
    const t = async (r: typeof a) => (await row(r.delivered[0]?.messageId ?? ''))?.threadId;
    expect(await t(reply)).toBe(await t(a));
    expect(await t(unrelated)).not.toBe(await t(a));
  });

  it('files spam-flagged mail into Spam', async () => {
    const { team, ingest } = await setup();
    const r = await ingest(mime({ headers: { 'X-Spam-Flag': 'YES' } }));
    const m = await row(r.delivered[0]?.messageId ?? '');
    const [spam] = await ctx.platform.db
      .select()
      .from(folders)
      .where(and(eq(folders.mailboxId, team.support), eq(folders.systemKind, 'spam')));
    expect(m?.folderId).toBe(spam?.id);
  });
});

describe('message detail and attachments over the API', () => {
  it('returns html and attachments, and serves files safely', async () => {
    const { team, ingest, as } = await setup();
    const r = await ingest(
      mime({
        html: '<p>Hi <img src="cid:logo1"></p>',
        attachments: [
          { filename: 'report.pdf', type: 'application/pdf', content: '%PDF-1.4 fake' },
          { filename: 'logo.png', type: 'image/png', content: 'PNGDATA', cid: 'logo1' },
          { filename: 'evil.svg', type: 'image/svg+xml', content: '<svg onload="alert(1)"/>' },
        ],
      }),
    );
    const id = r.delivered[0]?.messageId ?? '';
    const user = await as('user');
    const detail = await (await user.get(`/api/mailboxes/${team.support}/messages/${id}`)).json();
    expect(detail.html).toContain('cid:logo1');
    expect(detail.hasAttachments).toBe(true);
    const byName = Object.fromEntries(
      (detail.attachments as { filename: string; id: string; inline: boolean }[]).map((a) => [
        a.filename,
        a,
      ]),
    );
    expect(byName['logo.png']?.inline).toBe(true);

    const base = `/api/mailboxes/${team.support}/messages/${id}/attachments`;
    const pdf = await user.get(`${base}/${byName['report.pdf']?.id}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/octet-stream');
    expect(pdf.headers.get('content-disposition')).toMatch(/^attachment; filename="report.pdf"/);
    expect(pdf.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await pdf.text()).toBe('%PDF-1.4 fake');

    const png = await user.get(`${base}/${byName['logo.png']?.id}?inline=1`);
    expect(png.headers.get('content-type')).toBe('image/png');
    expect(png.headers.get('content-disposition')).toMatch(/^inline/);

    // SVG can carry script: never served inline, even when asked
    const svg = await user.get(`${base}/${byName['evil.svg']?.id}?inline=1`);
    expect(svg.headers.get('content-type')).toBe('application/octet-stream');
    expect(svg.headers.get('content-disposition')).toMatch(/^attachment/);

    const raw = await user.get(`/api/mailboxes/${team.support}/messages/${id}/raw`);
    expect(await raw.text()).toContain('Subject: Hello');
  });

  it("doesn't serve attachments to users without access", async () => {
    const { team, ingest, as } = await setup();
    const r = await ingest(
      mime({ attachments: [{ filename: 'a.txt', type: 'text/plain', content: 'secret' }] }),
    );
    const id = r.delivered[0]?.messageId ?? '';
    const user = await as('user');
    const detail = await (await user.get(`/api/mailboxes/${team.support}/messages/${id}`)).json();
    const attId = detail.attachments[0].id;

    const admin = await as('admin'); // admins don't read shared mailboxes without membership
    expect(
      (await admin.get(`/api/mailboxes/${team.support}/messages/${id}/attachments/${attId}`))
        .status,
    ).toBe(403);
    // and the right attachment id under the wrong mailbox is a 404
    expect(
      (await user.get(`/api/mailboxes/${team.user.mailboxId}/messages/${id}/attachments/${attId}`))
        .status,
    ).toBe(404);
  });
});
