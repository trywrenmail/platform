import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../app';
import { forbidden } from '../http';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for cookie-authenticated API calls, in two independent layers:
 *
 * 1. Every state-changing request must send `X-Wren: 1`. Browsers cannot attach custom
 *    headers cross-site without a CORS preflight, and Wren never answers CORS.
 * 2. If the browser sends Origin (all modern browsers do on POST), its host must be ours.
 *
 * SameSite=Lax on the session cookie is a third layer. Webhook routes authenticate with
 * signatures instead and are mounted outside this middleware.
 */
export const csrfMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (SAFE.has(c.req.method)) return next();

  if (c.req.header('x-wren') !== '1') throw forbidden('csrf_header_missing');

  const origin = c.req.header('origin');
  if (origin) {
    let host: string;
    try {
      host = new URL(origin).host;
    } catch {
      throw forbidden('csrf_origin_mismatch');
    }
    const allowed = new Set([new URL(c.req.url).host]);
    const forwarded = c.req.header('x-forwarded-host');
    if (forwarded) allowed.add(forwarded.split(',')[0]?.trim() ?? '');
    const appUrl = c.get('platform').config.appUrl;
    if (appUrl) allowed.add(new URL(appUrl).host);
    if (!allowed.has(host)) throw forbidden('csrf_origin_mismatch');
  }
  await next();
};
