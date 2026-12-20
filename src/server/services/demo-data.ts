import { newId } from '../crypto/tokens';
import {
  type Address,
  folders,
  mailboxes,
  mailboxMembers,
  messages,
  type Role,
  threads,
} from '../db/schema';
import type { Db } from '../platform';
import { createUserQueries, systemFolderRows } from './users';

/**
 * The sample team used by `pnpm db:seed` (development) and by demo mode (a showcase
 * instance). Everything is created under one email domain so it is easy to tell apart.
 */
export interface DemoAccount {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** one line for the sign-in screen: what this account can see */
  blurb: string;
}

export interface SeededDemo {
  accounts: DemoAccount[];
  userIds: string[];
  mailboxIds: string[];
  messageCount: number;
}

interface Seed {
  mailboxId: string;
  folderId: string;
  from: Address;
  to: Address[];
  subject: string;
  body: string;
  html?: string;
  minutes: number;
  out?: boolean;
  draft?: boolean;
  read?: boolean;
  starred?: boolean;
  sentBy?: string;
}

export async function seedDemoData(
  db: Db,
  opts: { domain: string; passwordHash: string; takenHandles?: Iterable<string> },
): Promise<SeededDemo> {
  const at = (local: string) => `${local}@${opts.domain}`;
  // handles are unique across the instance, and a real team may already have an "alex"
  const taken = new Set(opts.takenHandles ?? []);
  const freeHandle = (base: string) => {
    for (let i = 1; ; i++) {
      const h = i === 1 ? base : i === 2 ? `${base}-demo` : `${base}-demo${i - 1}`;
      if (!taken.has(h)) {
        taken.add(h);
        return h;
      }
    }
  };
  const mkUser = (name: string, handle: string, role: Role) =>
    createUserQueries(db, {
      name,
      handle: freeHandle(handle),
      email: at(handle),
      role,
      passwordHash: opts.passwordHash,
    });

  const alex = mkUser('Alex Rivera', 'alex', 'admin');
  const taylor = mkUser('Taylor Brooks', 'taylor', 'manager');
  const sam = mkUser('Sam Patel', 'sam', 'user');

  const team = newId('mbx');
  const support = newId('mbx');
  await db.batch([
    ...alex.queries,
    ...taylor.queries,
    ...sam.queries,
    db.insert(mailboxes).values([
      { id: team, kind: 'shared', address: at('team'), displayName: 'Organisation' },
      {
        id: support,
        kind: 'shared',
        address: at('support'),
        displayName: 'Support',
        fromNameMode: 'user_and_mailbox',
        signature: 'The Support team',
      },
    ]),
    db.insert(folders).values([...systemFolderRows(team), ...systemFolderRows(support)]),
    db.insert(mailboxMembers).values([
      { mailboxId: team, userId: alex.userId, canRead: true, canSend: true },
      { mailboxId: team, userId: taylor.userId, canRead: true, canSend: true },
      { mailboxId: support, userId: alex.userId, canRead: true },
      { mailboxId: support, userId: taylor.userId, canRead: true, canSend: true, canManage: true },
      { mailboxId: support, userId: sam.userId, canRead: true },
    ]),
  ]);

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

  const alexAddr: Address = { name: 'Alex Rivera', address: at('alex') };
  const taylorAddr: Address = { name: 'Taylor Brooks', address: at('taylor') };

  const seeds: Seed[] = [
    ...(
      [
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
          'Free coding platform for coding club students',
          20,
        ],
      ] as const
    ).map(([name, address, subject, minutes]) => ({
      mailboxId: alex.mailboxId,
      folderId: outreach,
      from: alexAddr,
      to: [{ name, address }],
      subject,
      body: `Hi ${name.split(' ')[0]},\n\nI'm reaching out from the education team at Acme. I came across your club listing and loved the approach you take with new members.\n\nWould a short call next week work?\n\nBest,\nAlex`,
      minutes,
      out: true,
    })),
    {
      mailboxId: alex.mailboxId,
      folderId: folderOf(alex.mailboxId, 'inbox'),
      from: { name: 'Morgan Diaz', address: 'morgan@district.example' },
      to: [alexAddr],
      subject: 'December report',
      body: 'Your December report\n\nHi team, the numbers are in. View online.\n\nThanks,\nMorgan',
      // shows off the safe HTML view: the tracker image stays blocked until someone asks
      html: '<h2 style="color:#0a7d3b;font-family:sans-serif">Your December report</h2><p style="font-family:sans-serif">Hi team, the numbers are in. <a href="https://example.com/report">View online</a>.</p><p style="font-family:sans-serif">Thanks,<br>Morgan</p><img src="https://example.com/pixel.gif" width="1" height="1" alt="">',
      minutes: 12,
    },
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
      from: taylorAddr,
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
      to: [{ address: at('team') }],
      subject: 'Partnership inquiry',
      body: 'Hello team,\n\nWe would love to explore a partnership for the spring semester.\n\nCasey',
      minutes: 180,
    },
    {
      mailboxId: support,
      folderId: folderOf(support, 'inbox'),
      from: { name: 'Pat Kim', address: 'pat@customer.example' },
      to: [{ address: at('support') }],
      subject: 'Cannot reset my password',
      body: "I clicked the reset link but it says it's expired. Can you help?\n\nPat",
      minutes: 8,
    },
    {
      mailboxId: support,
      folderId: folderOf(support, 'inbox'),
      from: { name: 'Quinn Harper', address: 'quinn@customer.example' },
      to: [{ address: at('support') }],
      subject: 'Invoice for November',
      body: 'Hi, could you resend the November invoice? Our finance team needs it by Friday.\n\nQuinn',
      minutes: 60 * 5,
      read: true,
    },
    {
      mailboxId: support,
      folderId: folderOf(support, 'sent'),
      from: { name: 'Taylor Brooks (Support)', address: at('support') },
      to: [{ name: 'Robin Ellis', address: 'robin@customer.example' }],
      subject: 'Re: Login trouble',
      body: 'Hi Robin,\n\nThat should be fixed now. Let us know if it happens again.\n\nTaylor\nThe Support team',
      minutes: 60 * 30,
      out: true,
      sentBy: taylor.userId,
    },
  ];

  const now = Date.now();
  const statements = seeds.flatMap((s) => {
    const threadId = newId('thr');
    const date = new Date(now - s.minutes * 60_000);
    const snippet = s.body.replace(/\s+/g, ' ').slice(0, 200);
    return [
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
        messageIdHdr: `<${newId('seed')}@${opts.domain}>`,
        fromAddr: s.from.address,
        fromName: s.from.name ?? null,
        to: s.to,
        subject: s.subject,
        snippet,
        textBody: s.body,
        htmlBody: s.html ?? null,
        size: (s.html ?? s.body).length,
        isRead: s.read ?? Boolean(s.out),
        isStarred: s.starred ?? false,
        sentByUserId: s.sentBy ?? (s.out && s.mailboxId === alex.mailboxId ? alex.userId : null),
        date,
      }),
    ];
  });
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);

  return {
    accounts: [
      {
        id: alex.userId,
        name: 'Alex Rivera',
        email: at('alex'),
        role: 'admin',
        blurb: 'Admin: every setting, plus a personal inbox and the Organisation mailbox.',
      },
      {
        id: taylor.userId,
        name: 'Taylor Brooks',
        email: at('taylor'),
        role: 'manager',
        blurb: 'Manager of Support: replies as the team and manages its members.',
      },
      {
        id: sam.userId,
        name: 'Sam Patel',
        email: at('sam'),
        role: 'user',
        blurb: 'Teammate with read-only access to Support.',
      },
    ],
    userIds: [alex.userId, taylor.userId, sam.userId],
    mailboxIds: [alex.mailboxId, taylor.mailboxId, sam.mailboxId, team, support],
    messageCount: seeds.length,
  };
}
