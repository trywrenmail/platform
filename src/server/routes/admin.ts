import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { providers } from '../db/schema';
import { HttpError, notFound, parseJson } from '../http';
import { TransportError } from '../mail/types';
import { currentUser, requireRole } from '../middleware/auth';
import { auditQuery } from '../services/audit';
import {
  buildTransport,
  createProviderQueries,
  listProviders,
  loadProviderTransport,
  parseProviderConfig,
  setDefaultProviderQuery,
} from '../services/providers';

const providerInput = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(['resend', 'smtp']),
  config: z.unknown(),
});

async function verifyOrExplain(run: () => Promise<void>) {
  try {
    await run();
    return { ok: true as const };
  } catch (err) {
    if (err instanceof TransportError) return { ok: false as const, error: err.message };
    if (err instanceof HttpError) throw err;
    console.error('[wren] provider test failed', err);
    return { ok: false as const, error: 'Unexpected error while testing the connection' };
  }
}

/** Admin-only. Provider secrets go in and never come back out: responses carry only a hint. */
export const adminRoutes = new Hono<AppEnv>()
  .use('*', requireRole('admin'))

  .get('/providers', async (c) => c.json(await listProviders(c.get('platform'))))

  .post('/providers', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const input = await parseJson(c, providerInput);
    const provider = parseProviderConfig(input.type, input.config);
    const { id, queries } = await createProviderQueries(platform, {
      name: input.name,
      provider,
      createdBy: user.id,
    });
    await platform.db.batch([
      ...queries,
      auditQuery(platform.db, {
        actorUserId: user.id,
        action: 'provider.create',
        targetType: 'provider',
        targetId: id,
        metadata: { name: input.name, type: input.type },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ id }, 201);
  })

  /** Test unsaved settings from the "add provider" form. */
  .post('/providers/test', async (c) => {
    const platform = c.get('platform');
    const input = await parseJson(c, providerInput.omit({ name: true }));
    const transport = buildTransport(platform, parseProviderConfig(input.type, input.config));
    return c.json(await verifyOrExplain(() => transport.verify()));
  })

  .post('/providers/:id/test', async (c) => {
    const { transport } = await loadProviderTransport(c.get('platform'), c.req.param('id'));
    return c.json(await verifyOrExplain(() => transport.verify()));
  })

  .delete('/providers/:id', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const id = c.req.param('id');
    const [row] = await platform.db.select().from(providers).where(eq(providers.id, id));
    if (!row) throw notFound();
    const current = await listProviders(platform);
    const wasDefault = current.find((p) => p.id === id)?.isDefault;
    // Mailboxes and domains using it fall back to the default (FKs are ON DELETE SET NULL).
    await platform.db.batch([
      platform.db.delete(providers).where(eq(providers.id, id)),
      ...(wasDefault ? [setDefaultProviderQuery(platform, null)] : []),
      auditQuery(platform.db, {
        actorUserId: user.id,
        action: 'provider.delete',
        targetType: 'provider',
        targetId: id,
        metadata: { name: row.name, type: row.type },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  })

  .put('/default-provider', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const { providerId } = await parseJson(
      c,
      z.object({ providerId: z.string().max(64).nullable() }),
    );
    if (providerId) {
      const [row] = await platform.db.select().from(providers).where(eq(providers.id, providerId));
      if (!row) throw notFound();
    }
    await platform.db.batch([
      setDefaultProviderQuery(platform, providerId),
      auditQuery(platform.db, {
        actorUserId: user.id,
        action: 'settings.update',
        targetType: 'setting',
        targetId: 'default_provider_id',
        metadata: { providerId },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
  });
