import { and, asc, desc, eq, inArray, like, lt, ne, or, type SQL, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { newId } from '../crypto/tokens';
import { folders, messages } from '../db/schema';
import { badRequest, HttpError, notFound, parseJson } from '../http';
import { currentUser, requireUser } from '../middleware/auth';
import { audit, auditQuery } from '../services/audit';
import { toFolderSummary, toMessageDetail, toMessageSummary } from '../services/dto';
import { loadMailboxSummaries } from '../services/mailboxes';
import { requireAccess } from '../services/permissions';

const SYSTEM_KEYS = ['inbox', 'sent', 'drafts', 'spam', 'trash'] as const;

const listQuery = z.object({
  folder: z.string().min(1).max(64).default('inbox'),
  q: z.string().trim().max(200).optional(),
  before: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const folderInput = z.object({
  name: z.string().trim().min(1).max(40),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#3b82f6'),
});

const patchInput = z
  .object({
    ids: z.array(z.string().min(1).max(64)).min(1).max(500),
    isRead: z.boolean().optional(),
    isStarred: z.boolean().optional(),
    /** system key or custom folder id */
    folder: z.string().min(1).max(64).optional(),
  })
  .refine((v) => v.isRead !== undefined || v.isStarred !== undefined || v.folder !== undefined, {
    message: 'nothing to change',
  });

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`);

export const mailboxRoutes = new Hono<AppEnv>()
  .use('*', requireUser)
  .get('/', async (c) => {
    return c.json(await loadMailboxSummaries(c.get('platform').db, currentUser(c)));
  })

  .get('/:id/folders', async (c) => {
    const { db } = c.get('platform');
    const { mailbox } = await requireAccess(db, currentUser(c), c.req.param('id'), 'read');
    const rows = await db
      .select({ folder: folders, count: sql<number>`count(${messages.id})` })
      .from(folders)
      .leftJoin(messages, eq(messages.folderId, folders.id))
      .where(and(eq(folders.mailboxId, mailbox.id), sql`${folders.systemKind} is null`))
      .groupBy(folders.id)
      .orderBy(asc(folders.position), asc(folders.name));
    return c.json(rows.map((r) => toFolderSummary(r.folder, Number(r.count))));
  })

  .post('/:id/folders', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const { mailbox } = await requireAccess(platform.db, user, c.req.param('id'), 'manage');
    const input = await parseJson(c, folderInput);
    const id = newId('fld');
    try {
      await platform.db.batch([
        platform.db.insert(folders).values({
          id,
          mailboxId: mailbox.id,
          name: input.name,
          color: input.color,
          position: 100,
        }),
        auditQuery(platform.db, {
          actorUserId: user.id,
          action: 'folder.create',
          mailboxId: mailbox.id,
          targetType: 'folder',
          targetId: id,
          metadata: { name: input.name },
          ip: platform.clientIp(c),
        }),
      ]);
    } catch {
      throw new HttpError(409, 'folder_exists');
    }
    return c.json({ id }, 201);
  })

  .get('/:id/messages', async (c) => {
    const { db } = c.get('platform');
    const { mailbox } = await requireAccess(db, currentUser(c), c.req.param('id'), 'read');
    const query = listQuery.safeParse(c.req.query());
    if (!query.success) throw badRequest('invalid_query');
    const { folder, q, before, limit } = query.data;

    const mailboxFolders = await db.select().from(folders).where(eq(folders.mailboxId, mailbox.id));
    const byId = new Map(mailboxFolders.map((f) => [f.id, f]));
    const trash = mailboxFolders.find((f) => f.systemKind === 'trash');

    const where: SQL[] = [eq(messages.mailboxId, mailbox.id)];
    if (folder === 'starred') {
      where.push(eq(messages.isStarred, true));
      if (trash) where.push(ne(messages.folderId, trash.id));
    } else {
      const target = mailboxFolders.find((f) =>
        (SYSTEM_KEYS as readonly string[]).includes(folder)
          ? f.systemKind === folder
          : f.id === folder,
      );
      if (!target) throw notFound();
      where.push(eq(messages.folderId, target.id));
    }
    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      const match = or(
        like(messages.subject, pattern),
        like(messages.snippet, pattern),
        like(messages.fromAddr, pattern),
        like(messages.fromName, pattern),
      );
      if (match) where.push(match);
    }
    if (before) where.push(lt(messages.date, new Date(before)));

    const rows = await db
      .select()
      .from(messages)
      .where(and(...where))
      .orderBy(desc(messages.date))
      .limit(limit);

    return c.json(
      rows.flatMap((m) => {
        const f = byId.get(m.folderId);
        return f ? [toMessageSummary(m, f)] : [];
      }),
    );
  })

  .get('/:id/messages/:messageId', async (c) => {
    const { db } = c.get('platform');
    const { mailbox } = await requireAccess(db, currentUser(c), c.req.param('id'), 'read');
    // Scoped by mailbox id as well as message id: a message id from another mailbox 404s.
    const [row] = await db
      .select({ message: messages, folder: folders })
      .from(messages)
      .innerJoin(folders, eq(folders.id, messages.folderId))
      .where(and(eq(messages.id, c.req.param('messageId')), eq(messages.mailboxId, mailbox.id)))
      .limit(1);
    if (!row) throw notFound();
    return c.json(toMessageDetail(row.message, row.folder));
  })

  /**
   * Flags need `read`. Moving messages (including to trash) needs `send` or `manage`,
   * so read-only members of a shared mailbox can't hide mail from the rest of the team.
   */
  .patch('/:id/messages', async (c) => {
    const platform = c.get('platform');
    const { db } = platform;
    const user = currentUser(c);
    const input = await parseJson(c, patchInput);
    const { mailbox, access } = await requireAccess(db, user, c.req.param('id'), 'read');

    let folderId: string | undefined;
    if (input.folder !== undefined) {
      if (!access.send && !access.manage) throw new HttpError(403, 'missing_send_permission');
      const [target] = await db
        .select()
        .from(folders)
        .where(
          and(
            eq(folders.mailboxId, mailbox.id),
            (SYSTEM_KEYS as readonly string[]).includes(input.folder)
              ? sql`${folders.systemKind} = ${input.folder}`
              : eq(folders.id, input.folder),
          ),
        )
        .limit(1);
      if (!target) throw notFound();
      folderId = target.id;
    }

    const result = await db
      .update(messages)
      .set({
        ...(input.isRead !== undefined && { isRead: input.isRead }),
        ...(input.isStarred !== undefined && { isStarred: input.isStarred }),
        ...(folderId && { folderId }),
      })
      // mailbox_id in the WHERE stops ids from other mailboxes being touched
      .where(and(eq(messages.mailboxId, mailbox.id), inArray(messages.id, input.ids)))
      .returning({ id: messages.id });

    if (folderId) {
      await audit(db, {
        actorUserId: user.id,
        action: 'message.move',
        mailboxId: mailbox.id,
        targetType: 'folder',
        targetId: folderId,
        metadata: { messageIds: result.map((r) => r.id) },
        ip: platform.clientIp(c),
      });
    }
    return c.json({ updated: result.length });
  });
