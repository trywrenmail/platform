import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { users } from './db/schema';
import { HttpError } from './http';
import { sessionMiddleware } from './middleware/auth';
import { csrfMiddleware } from './middleware/csrf';
import type { Platform } from './platform';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { mailboxRoutes } from './routes/mailboxes';
import { sendRoutes } from './routes/send';
import { setupRoutes } from './routes/setup';
import { webhookRoutes } from './routes/webhooks';

export type AppEnv = {
  Variables: {
    platform: Platform;
    user: typeof users.$inferSelect | null;
    sessionId: string | null;
  };
};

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
    async (c, next) => {
      await next();
      c.header('Cache-Control', 'no-store');
    },
  );

  // Signature-authenticated provider callbacks: no session, no CSRF header.
  app.route('/api/webhooks', webhookRoutes);

  app.use('/api/*', async (c, next) => {
    if (c.req.path.startsWith('/api/webhooks/')) return next();
    return csrfMiddleware(c, async () => {
      await sessionMiddleware(c, next);
    });
  });

  const api = new Hono<AppEnv>()
    .get('/health', (c) => c.json({ ok: true, runtime: c.get('platform').runtime }))
    .route('/setup', setupRoutes)
    .route('/auth', authRoutes)
    // these routers apply requireUser themselves
    .route('/mailboxes', mailboxRoutes)
    .route('/send', sendRoutes)
    .route('/admin', adminRoutes);

  app.route('/api', api);

  app.notFound((c) =>
    c.req.path.startsWith('/api/') ? c.json({ error: 'not_found' }, 404) : c.text('Not found', 404),
  );
  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json(
        { error: err.code, ...(err.message !== err.code && { message: err.message }) },
        err.status,
      );
    }
    console.error(err);
    return c.json({ error: 'internal_error' }, 500);
  });

  return app;
}

export type App = ReturnType<typeof createApp>;
