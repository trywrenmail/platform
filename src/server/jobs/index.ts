import type { Platform } from '../platform';
import { maybeResetDemo } from '../services/demo';
import { pollAllImap } from '../services/inbound';
import { purgeExpiredSessions } from '../services/sessions';

/**
 * Periodic work. Cloudflare calls this from a Cron Trigger; Node from a setInterval loop.
 * Each task is isolated so one failure doesn't stop the others.
 */
export async function runScheduled(platform: Platform): Promise<void> {
  const tasks: [string, () => Promise<unknown>][] = [
    ['imap', () => pollAllImap(platform)],
    ['sessions', () => purgeExpiredSessions(platform.db)],
    ['demo', () => maybeResetDemo(platform)],
  ];
  for (const [name, run] of tasks) {
    try {
      await run();
    } catch (err) {
      console.error(`[wren] scheduled task ${name} failed`, err);
    }
  }
}
