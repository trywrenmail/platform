import { and, asc, desc, eq, inArray, like, lt, ne, or, type SQL, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { newId } from '../crypto/tokens';
import { attachments, folders, fromNameModes, mailboxes, messages, users } from '../db/schema';
import { badRequest, HttpError, notFound, parseJson } from '../http';
import { currentUser, requireUser } from '../middleware/auth';
import type { Platform } from '../platform';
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

const settingsInput = z
  .object({
    signature: z
      .string()
      .max(2000)
      .refine((v) => !v.includes('\0'), 'invalid character')
      .nullable()
      .optional(),
    fromNameMode: z.enum(fromNameModes).optional(),
  })
  .refine((v) => v.signature !== undefined || v.fromNameMode !== undefined, {
    message: 'nothing to change',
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

/** Raster images only: SVG can carry script, so it is always downloaded, never inlined. */
const INLINE_SAFE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

const DOWNLOAD_HEADERS = {
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; sandbox",
  'cache-control': 'private, max-age=3600',
  'cross-origin-resource-policy': 'same-origin',
};

/** RFC 6266 filename with an ASCII fallback; quotes and control chars removed. */
function contentDisposition(kind: 'inline' | 'attachment', filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

async function loadMessage(platform: Platform, mailboxId: string, messageId: string) {
  // Scoped by mailbox as well as id: a message id from another mailbox 404s.
  const [row] = await platform.db
    .select({ message: messages, folder: folders })
    .from(messages)
    .innerJoin(folders, eq(folders.id, messages.folderId))
    .where(and(eq(messages.id, messageId), eq(messages.mailboxId, mailboxId)))
    .limit(1);
  if (!row) throw notFound();
  return row;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`);

export const mailboxRoutes = new Hono<AppEnv>()
  .use('*', requireUser)
  .get('/', async (c) => {
    return c.json(await loadMailboxSummaries(c.get('platform').db, currentUser(c)));
  })

  /** Mailbox-level settings managers may change: signature and sender-name style. */
  .patch('/:id/settings', async (c) => {
    const platform = c.get('platform');
    const user = currentUser(c);
    const { mailbox } = await requireAccess(platform.db, user, c.req.param('id'), 'manage');
    const input = await parseJson(c, settingsInput);
    if (input.fromNameMode === 'user_and_mailbox' && mailbox.kind === 'personal') {
      throw badRequest('invalid_input', 'personal mailboxes always send under their own name');
    }
    const changes = {
      ...(input.signature !== undefined && { signature: input.signature?.trim() || null }),
      ...(input.fromNameMode !== undefined && { fromNameMode: input.fromNameMode }),
    };
    await platform.db.batch([
      platform.db.update(mailboxes).set(changes).where(eq(mailboxes.id, mailbox.id)),
      auditQuery(platform.db, {
        actorUserId: user.id,
        action: 'mailbox.update',
        mailboxId: mailbox.id,
        targetType: 'mailbox',
        targetId: mailbox.id,
        metadata: { fields: Object.keys(changes) },
        ip: platform.clientIp(c),
      }),
    ]);
    return c.json({ ok: true });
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
        like(messages.textBody, pattern),
      );
      if (match) where.push(match);
    }
    if (before) where.push(lt(messages.date, new Date(before)));

    const rows = await db
      .select({ m: messages, senderName: users.name })
      .from(messages)
      .leftJoin(users, eq(users.id, messages.sentByUserId))
      .where(and(...where))
      .orderBy(desc(messages.date))
      .limit(limit);

    return c.json(
      rows.flatMap(({ m, senderName }) => {
        const f = byId.get(m.folderId);
        const sentBy =
          m.sentByUserId && senderName ? { id: m.sentByUserId, name: senderName } : null;
        return f ? [toMessageSummary(m, f, sentBy)] : [];
      }),
    );
  })

  .get('/:id/messages/:messageId', async (c) => {
    const platform = c.get('platform');
    const { db } = platform;
    const { mailbox } = await requireAccess(db, currentUser(c), c.req.param('id'), 'read');
    const row = await loadMessage(platform, mailbox.id, c.req.param('messageId'));
    let html = row.message.htmlBody;
    if (!html && row.message.htmlKey) {
      const blob = await platform.storage.get(row.message.htmlKey);
      html = blob ? await new Response(blob.body).text() : null;
    }
    const files = await db
      .select()
      .from(attachments)
      .where(eq(attachments.messageId, row.message.id))
      .orderBy(asc(attachments.filename));
    const [sender] = row.message.sentByUserId
      ? await db
          .select({ id: users.id, name: users.name })
          .from(users)
          .where(eq(users.id, row.message.sentByUserId))
      : [];
    return c.json(
      toMessageDetail(row.message, row.folder, {
        html,
        attachments: files,
        sentBy: sender ?? null,
      }),
    );
  })

  /**
   * Attachment download. Served so that a hostile file can't run in Wren's origin:
   * forced download (except whitelisted raster images used inline), no sniffing, and a
   * sandboxing CSP in case a browser renders it anyway.
   */
  .get('/:id/messages/:messageId/attachments/:attachmentId', async (c) => {
    const platform = c.get('platform');
    const { mailbox } = await requireAccess(platform.db, currentUser(c), c.req.param('id'), 'read');
    const row = await loadMessage(platform, mailbox.id, c.req.param('messageId'));
    const [file] = await platform.db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.id, c.req.param('attachmentId')),
          eq(attachments.messageId, row.message.id),
        ),
      );
    if (!file) throw notFound();
    const blob = await platform.storage.get(file.storageKey);
    if (!blob) throw notFound();
    const inline = c.req.query('inline') === '1' && INLINE_SAFE.has(file.contentType);
    return new Response(blob.body, {
      headers: {
        'content-type': inline ? file.contentType : 'application/octet-stream',
        'content-length': String(blob.size),
        'content-disposition': contentDisposition(inline ? 'inline' : 'attachment', file.filename),
        ...DOWNLOAD_HEADERS,
      },
    });
  })

  .get('/:id/messages/:messageId/raw', async (c) => {
    const platform = c.get('platform');
    const { mailbox } = await requireAccess(platform.db, currentUser(c), c.req.param('id'), 'read');
    const row = await loadMessage(platform, mailbox.id, c.req.param('messageId'));
    const blob = row.message.rawKey ? await platform.storage.get(row.message.rawKey) : null;
    if (!blob) throw notFound();
    return new Response(blob.body, {
      headers: {
        'content-type': 'application/octet-stream',
        'content-disposition': contentDisposition('attachment', `${row.message.id}.eml`),
        ...DOWNLOAD_HEADERS,
      },
    });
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
