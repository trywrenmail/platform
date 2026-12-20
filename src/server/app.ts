import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { Platform } from './platform';

export type AppEnv = { Variables: { platform: Platform } };

/** Builds the runtime-agnostic API. Each runtime mounts it under its own entry point. */
export function createApp(platform: Platform) {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('platform', platform);
    await next();
  });

  app.use(
    '/api/*',
    secureHeaders({
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      referrerPolicy: 'no-referrer',
    }),
  );

  const api = new Hono<AppEnv>().get('/health', (c) =>
    c.json({ ok: true, runtime: c.get('platform').runtime }),
  );

  app.route('/api', api);
  app.notFound((c) =>
    c.req.path.startsWith('/api/') ? c.json({ error: 'not_found' }, 404) : c.text('Not found', 404),
  );
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'internal_error' }, 500);
  });

  return app;
}

export type App = ReturnType<typeof createApp>;
