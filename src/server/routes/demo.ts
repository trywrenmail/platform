import { Hono } from 'hono';
import { z } from 'zod';
import type { DemoAdminStatus, DemoInfo } from '../../shared/types';
import type { AppEnv } from '../app';
import { HttpError, parseJson } from '../http';
import { currentUser, requireRole } from '../middleware/auth';
import {
  DEMO_PASSWORD,
  enableDemoMode,
  getDemoState,
  isPreservedUser,
  nextResetAt,
  resetDemoData,
} from '../services/demo';

/** Public: the sign-in screen asks whether to show the demo accounts. */
export const demoRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const state = await getDemoState(c.get('platform').db);
  const body: DemoInfo = state
    ? {
        enabled: true,
        password: DEMO_PASSWORD,
        accounts: state.accounts.map(({ name, email, role, blurb }) => ({
          name,
          email,
          role,
          blurb,
        })),
        nextResetAt: nextResetAt(state),
      }
    : { enabled: false };
  return c.json(body);
});

export const demoAdminRoutes = new Hono<AppEnv>()
  .use('/demo', requireRole('admin'))
  .use('/demo/*', requireRole('admin'))

  .get('/demo', async (c) => {
    const state = await getDemoState(c.get('platform').db);
    const user = currentUser(c);
    const body: DemoAdminStatus = state
      ? {
          enabled: true,
          enabledAt: state.enabledAt,
          lastResetAt: state.lastResetAt,
          nextResetAt: nextResetAt(state),
          accounts: state.accounts.map(({ name, email, role }) => ({ name, email, role })),
          canManage: isPreservedUser(state, user.id),
        }
      : { enabled: false, canManage: true };
    return c.json(body);
  })

  /** One way only: there is no route that turns demo mode off. */
  .post('/demo', async (c) => {
    const platform = c.get('platform');
    await parseJson(c, z.object({ confirm: z.literal(true) }));
    await enableDemoMode(platform, currentUser(c).id, platform.clientIp(c));
    return c.json({ ok: true });
  })

  .post('/demo/reset', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const state = await getDemoState(platform.db);
    if (!state) throw new HttpError(409, 'demo_off');
    if (!isPreservedUser(state, user.id)) throw new HttpError(403, 'demo_locked');
    await resetDemoData(platform, state, user.id);
    return c.json({ ok: true });
  });
