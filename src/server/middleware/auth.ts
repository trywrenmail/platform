import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../app';
import type { Role } from '../db/schema';
import { forbidden, unauthorized } from '../http';
import { SESSION_TTL_MS, validateSession } from '../services/sessions';

export const SESSION_COOKIE = 'wren_session';

function isSecure(c: Context<AppEnv>): boolean {
  const appUrl = c.get('platform').config.appUrl;
  if (appUrl) return appUrl.startsWith('https:');
  return new URL(c.req.url).protocol === 'https:';
}

export function setSessionCookie(c: Context<AppEnv>, token: string, expires?: Date) {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isSecure(c),
    sameSite: 'Lax',
    path: '/',
    expires: expires ?? new Date(Date.now() + SESSION_TTL_MS),
  });
}

export function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: isSecure(c) });
}

/** Resolves the session cookie (if any) into c.var.user. Never rejects on its own. */
export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null);
  c.set('sessionId', null);
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const session = await validateSession(c.get('platform').db, token);
    if (session) {
      c.set('user', session.user);
      c.set('sessionId', session.sessionId);
      if (session.refreshedUntil) setSessionCookie(c, token, session.refreshedUntil);
    } else {
      clearSessionCookie(c);
    }
  }
  await next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('user')) throw unauthorized();
  await next();
};

export const requireRole =
  (...roles: Role[]): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const user = c.get('user');
    if (!user) throw unauthorized();
    if (!roles.includes(user.role)) throw forbidden();
    await next();
  };

/** The authenticated user; only call behind requireUser. */
export function currentUser(c: Context<AppEnv>) {
  const user = c.get('user');
  if (!user) throw unauthorized();
  return user;
}
