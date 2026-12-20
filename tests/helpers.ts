import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNodePlatform } from '../src/runtimes/node/platform';
import { createApp } from '../src/server/app';
import { hashPassword } from '../src/server/crypto/password';
import { newId } from '../src/server/crypto/tokens';
import { folders, mailboxes, mailboxMembers, messages, threads } from '../src/server/db/schema';
import type { Platform } from '../src/server/platform';
import { createUserQueries, systemFolderRows } from '../src/server/services/users';

export const PASSWORD = 'correct horse battery';

/** Fresh file-backed SQLite per test (libsql's :memory: does not share data across batches). */
export async function createTestApp(opts: { setupToken?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'wren-test-'));
  const { platform, client } = await createNodePlatform({
    databaseUrl: `file:${join(dir, 'test.db')}`,
    blobDir: join(dir, 'blobs'),
    migrationsDir: join(import.meta.dirname, '..', 'migrations'),
    config: { secretKey: 'x'.repeat(43), setupToken: opts.setupToken },
  });
  platform.log = () => {};
  const app = createApp(platform);
  return {
    app,
    platform,
    cleanup: () => {
      client.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Minimal cookie-keeping client that behaves like a same-origin browser tab. */
export function browser(app: ReturnType<typeof createApp>) {
  let cookie = '';
  const call = async (
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) => {
    const res = await app.request(`http://wren.test${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(method !== 'GET' && { 'x-wren': '1', origin: 'http://wren.test' }),
        ...(cookie && { cookie }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) {
      const [pair] = set.split(';');
      cookie = pair?.endsWith('=') ? '' : (pair ?? '');
    }
    return res;
  };
  return {
    get: (p: string) => call('GET', p),
    post: (p: string, b?: unknown, h?: Record<string, string>) => call('POST', p, b ?? {}, h),
    patch: (p: string, b: unknown) => call('PATCH', p, b),
    put: (p: string, b: unknown) => call('PUT', p, b),
    del: (p: string, b?: unknown) => call('DELETE', p, b),
    login: (email: string, password = PASSWORD) =>
      call('POST', '/api/auth/login', { email, password }),
  };
}

/**
 * Admin (personal mailbox), manager, plain user, and a shared "support" mailbox where the
 * manager has manage+send and the user is read-only. Each mailbox gets one inbox message.
 */
export async function seedTeam(platform: Platform) {
  const db = platform.db;
  const passwordHash = await hashPassword(PASSWORD);
  const mk = (handle: string, role: 'admin' | 'manager' | 'user') =>
    createUserQueries(db, {
      name: handle,
      handle,
      email: `${handle}@acme.test`,
      role,
      passwordHash,
    });
  const admin = mk('admin', 'admin');
  const manager = mk('manager', 'manager');
  const user = mk('user', 'user');
  const support = newId('mbx');
  const supportFolders = systemFolderRows(support);

  await db.batch([
    ...admin.queries,
    ...manager.queries,
    ...user.queries,
    db.insert(mailboxes).values({
      id: support,
      kind: 'shared',
      address: 'support@acme.test',
      displayName: 'Support',
    }),
    db.insert(folders).values(supportFolders),
    db.insert(mailboxMembers).values([
      { mailboxId: support, userId: manager.userId, canRead: true, canSend: true, canManage: true },
      { mailboxId: support, userId: user.userId, canRead: true },
    ]),
  ]);

  const allFolders = await db.select().from(folders);
  const messageIn = async (mailboxId: string) => {
    const inbox = allFolders.find((f) => f.mailboxId === mailboxId && f.systemKind === 'inbox');
    if (!inbox) throw new Error('no inbox');
    const threadId = newId('thr');
    const id = newId('msg');
    await db.batch([
      db
        .insert(threads)
        .values({ id: threadId, mailboxId, subjectNorm: 'hi', lastMessageAt: new Date() }),
      db.insert(messages).values({
        id,
        mailboxId,
        threadId,
        folderId: inbox.id,
        direction: 'in',
        status: 'received',
        messageIdHdr: `<${id}@test>`,
        fromAddr: 'someone@example.com',
        subject: `hello ${mailboxId}`,
        date: new Date(),
      }),
    ]);
    return id;
  };

  return {
    admin,
    manager,
    user,
    support,
    messages: {
      admin: await messageIn(admin.mailboxId),
      support: await messageIn(support),
    },
  };
}
