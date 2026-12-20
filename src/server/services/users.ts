import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { PASSWORD_MAX, PASSWORD_MIN } from '../crypto/password';
import { newId } from '../crypto/tokens';
import { folders, mailboxes, mailboxMembers, type Role, systemFolders, users } from '../db/schema';
import type { Db } from '../platform';

export const emailSchema = z
  .email()
  .max(254)
  .transform((s) => s.trim().toLowerCase());

export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{1,31}$/, 'use 2-32 letters, numbers, dots, dashes or underscores');

export const passwordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

export const newUserSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  handle: handleSchema,
  password: passwordSchema,
});

export interface NewUser {
  name: string;
  email: string;
  handle: string;
  passwordHash: string | null;
  role: Role;
}

/**
 * Builds the batchable statements that create a user together with their personal
 * mailbox, its system folders and the owner membership.
 *
 * With `onlyIfNoUsers`, the user row is inserted only when the users table is empty
 * (first-run setup). If another request won the race, that insert affects no rows and the
 * mailbox insert then fails its foreign key, which rolls the whole batch back.
 */
export function createUserQueries(db: Db, input: NewUser, opts: { onlyIfNoUsers?: boolean } = {}) {
  const userId = newId('usr');
  const mailboxId = newId('mbx');

  const insertUser = opts.onlyIfNoUsers
    ? db.run(sql`INSERT INTO users (id, email, name, handle, password_hash, role)
        SELECT ${userId}, ${input.email}, ${input.name}, ${input.handle}, ${input.passwordHash}, ${input.role}
        WHERE NOT EXISTS (SELECT 1 FROM users)`)
    : db.insert(users).values({
        id: userId,
        email: input.email,
        name: input.name,
        handle: input.handle,
        passwordHash: input.passwordHash,
        role: input.role,
      });

  const queries = [
    insertUser,
    db.insert(mailboxes).values({
      id: mailboxId,
      kind: 'personal',
      address: input.email,
      displayName: input.name,
      ownerUserId: userId,
    }),
    db.insert(folders).values(systemFolderRows(mailboxId)),
    db.insert(mailboxMembers).values({
      mailboxId,
      userId,
      canRead: true,
      canSend: true,
      canManage: true,
      addedBy: userId,
    }),
  ] as const;

  return { userId, mailboxId, queries };
}

/** System folders for a new shared mailbox. */
export function systemFolderRows(mailboxId: string) {
  return systemFolders.map((kind, position) => ({
    id: newId('fld'),
    mailboxId,
    name: kind,
    systemKind: kind,
    position,
  }));
}
