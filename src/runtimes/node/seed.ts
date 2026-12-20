/**
 * Development seed: demo users, shared mailboxes, folders and messages.
 *
 *   pnpm db:seed
 *
 * Only runs against an empty database and refuses NODE_ENV=production.
 * Demo accounts (all share SEED_PASSWORD, default below):
 *   alex@acme.test   admin    owns a personal mailbox, member of Organisation and Support
 *   taylor@acme.test manager  manages Support
 *   sam@acme.test    user     read-only member of Support
 */
import { sql } from 'drizzle-orm';
import { hashPassword } from '../../server/crypto/password';
import { newId } from '../../server/crypto/tokens';
import {
  type Address,
  folders,
  mailboxes,
  mailboxMembers,
  messages,
  threads,
  users,
} from '../../server/db/schema';
import type { Db } from '../../server/platform';
import { createUserQueries, systemFolderRows } from '../../server/services/users';
import { loadNodeConfig } from './config';
import { createNodePlatform } from './platform';

const DEV_PASSWORD = process.env.SEED_PASSWORD ?? 'wren-dev-password';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data with NODE_ENV=production.');
  process.exit(1);
}

const config = await loadNodeConfig();
const { platform, client } = await createNodePlatform({
  databaseUrl: config.databaseUrl,
  blobDir: config.blobDir,
  migrationsDir: config.migrationsDir,
  config: { secretKey: config.secretKey },
});
const db: Db = platform.db;

const [existing] = await db.select({ n: sql<number>`count(*)` }).from(users);
if ((existing?.n ?? 0) > 0) {
  console.error('Database already has users; seed only runs on an empty database.');
  process.exit(1);
}

const passwordHash = await hashPassword(DEV_PASSWORD);
const mkUser = (name: string, handle: string, role: 'admin' | 'manager' | 'user') =>
  createUserQueries(db, { name, handle, email: `${handle}@acme.test`, role, passwordHash });

const alex = mkUser('Alex Rivera', 'alex', 'admin');
const taylor = mkUser('Taylor Brooks', 'taylor', 'manager');
const sam = mkUser('Sam Patel', 'sam', 'user');

const team = newId('mbx');
const support = newId('mbx');
const teamFolders = systemFolderRows(team);
const supportFolders = systemFolderRows(support);

await db.batch([
  ...alex.queries,
  ...taylor.queries,
  ...sam.queries,
  db.insert(mailboxes).values([
    { id: team, kind: 'shared', address: 'team@acme.test', displayName: 'Organisation' },
    { id: support, kind: 'shared', address: 'support@acme.test', displayName: 'Support' },
  ]),
  db.insert(folders).values([...teamFolders, ...supportFolders]),
  db.insert(mailboxMembers).values([
    { mailboxId: team, userId: alex.userId, canRead: true, canSend: true },
    { mailboxId: support, userId: alex.userId, canRead: true },
    { mailboxId: support, userId: taylor.userId, canRead: true, canSend: true, canManage: true },
    { mailboxId: support, userId: sam.userId, canRead: true },
  ]),
]);

// custom folders for Alex
const outreach = newId('fld');
await db.insert(folders).values([
  { id: outreach, mailboxId: alex.mailboxId, name: 'Outreach', color: '#3b82f6', position: 100 },
  {
    id: newId('fld'),
    mailboxId: alex.mailboxId,
    name: 'Invoices',
    color: '#f59e0b',
    position: 101,
  },
]);

const allFolders = await db.select().from(folders);
const folderOf = (mailboxId: string, kind: string) => {
  const f = allFolders.find((x) => x.mailboxId === mailboxId && x.systemKind === kind);
  if (!f) throw new Error(`missing ${kind} folder`);
  return f.id;
};

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);
const alexAddr: Address = { name: 'Alex Rivera', address: 'alex@acme.test' };

interface Seed {
  mailboxId: string;
  folderId: string;
  from: Address;
  to: Address[];
  subject: string;
  body: string;
  minutes: number;
  out?: boolean;
  draft?: boolean;
  read?: boolean;
  starred?: boolean;
}

const seeds: Seed[] = [
  ...[
    [
      'Jordan Lee',
      'jordan@example.org',
      'Free, beginner-friendly coding platform for your club',
      2,
    ],
    ['Sam Ortiz', 'sam@codelab.example', 'Java-ready coding platform for CodeLab', 3],
    ['Riley Chen', 'riley@byteclub.example', 'A build-and-deploy platform for Byte Club', 15],
    [
      'Morgan Diaz',
      'morgan@district.example',
      'Free coding platform for PLTW and coding club students',
      20,
    ],
  ].map(([name, address, subject, minutes]) => ({
    mailboxId: alex.mailboxId,
    folderId: outreach,
    from: alexAddr,
    to: [{ name: String(name), address: String(address) }],
    subject: String(subject),
    body: `Hi ${String(name).split(' ')[0]},\n\nI'm reaching out from the education team at Acme. I came across your club listing and loved the approach you take with new members.\n\nWould a short call next week work?\n\nBest,\nAlex`,
    minutes: Number(minutes),
    out: true,
  })),
  {
    mailboxId: alex.mailboxId,
    folderId: folderOf(alex.mailboxId, 'inbox'),
    from: { name: 'Jordan Lee', address: 'jordan@example.org' },
    to: [alexAddr],
    subject: 'Re: Free, beginner-friendly coding platform for your club',
    body: 'Thanks Alex! This looks great. Could you send over a few times that work next week?\n\nJordan',
    minutes: 45,
  },
  {
    mailboxId: alex.mailboxId,
    folderId: folderOf(alex.mailboxId, 'inbox'),
    from: { name: 'Taylor Brooks', address: 'taylor@acme.test' },
    to: [alexAddr],
    subject: 'Q1 planning doc',
    body: "Dropped some notes into the planning doc. Let me know what you think before Friday's sync.",
    minutes: 60 * 26,
    starred: true,
  },
  {
    mailboxId: alex.mailboxId,
    folderId: folderOf(alex.mailboxId, 'drafts'),
    from: alexAddr,
    to: [{ address: 'press@example.com' }],
    subject: 'Launch announcement',
    body: 'We are excited to announce…',
    minutes: 90,
    out: true,
    draft: true,
  },
  {
    mailboxId: team,
    folderId: folderOf(team, 'inbox'),
    from: { name: 'Casey Nguyen', address: 'casey@partner.example' },
    to: [{ address: 'team@acme.test' }],
    subject: 'Partnership inquiry',
    body: 'Hello team,\n\nWe would love to explore a partnership for the spring semester.\n\nCasey',
    minutes: 180,
  },
  {
    mailboxId: support,
    folderId: folderOf(support, 'inbox'),
    from: { name: 'Pat Kim', address: 'pat@customer.example' },
    to: [{ address: 'support@acme.test' }],
    subject: 'Cannot reset my password',
    body: "I clicked the reset link but it says it's expired. Can you help?\n\nPat",
    minutes: 8,
  },
];

for (const s of seeds) {
  const threadId = newId('thr');
  const date = minutesAgo(s.minutes);
  const snippet = s.body.replace(/\s+/g, ' ').slice(0, 200);
  await db.batch([
    db.insert(threads).values({
      id: threadId,
      mailboxId: s.mailboxId,
      subjectNorm: s.subject.replace(/^(re|fwd?):\s*/i, '').toLowerCase(),
      lastMessageAt: date,
      messageCount: 1,
      snippet,
    }),
    db.insert(messages).values({
      id: newId('msg'),
      mailboxId: s.mailboxId,
      threadId,
      folderId: s.folderId,
      direction: s.out ? 'out' : 'in',
      status: s.draft ? 'draft' : s.out ? 'sent' : 'received',
      messageIdHdr: `<${newId('seed')}@acme.test>`,
      fromAddr: s.from.address,
      fromName: s.from.name ?? null,
      to: s.to,
      subject: s.subject,
      snippet,
      textBody: s.body,
      size: s.body.length,
      isRead: s.read ?? Boolean(s.out),
      isStarred: s.starred ?? false,
      date,
    }),
  ]);
}

console.log(
  `Seeded 3 users, 5 mailboxes and ${seeds.length} messages. Sign in as alex@acme.test, taylor@acme.test or sam@acme.test (password: SEED_PASSWORD or the default in src/runtimes/node/seed.ts).`,
);
client.close();
