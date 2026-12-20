import { describe, expect, it } from 'vitest';
import type { MailboxSummary, MessageDetail } from '../src/shared/types';
import {
  applySignature,
  buildReply,
  defaultFromMailbox,
  replyRecipients,
} from '../src/web/lib/compose';

const msg = (over: Partial<MessageDetail> = {}): MessageDetail => ({
  id: 'm1',
  mailboxId: 'support',
  threadId: 't1',
  folder: 'inbox',
  from: { name: 'Pat', address: 'pat@customer.example' },
  to: [{ address: 'support@acme.test' }],
  cc: [],
  replyTo: [],
  subject: 'Help',
  snippet: '',
  date: '2026-12-14T10:00:00Z',
  isRead: true,
  isStarred: false,
  status: 'received',
  hasAttachments: false,
  sentBy: null,
  textBody: 'line one\nline two',
  html: null,
  attachments: [],
  error: null,
  ...over,
});

const box = (id: string, address: string, over: Partial<MailboxSummary> = {}): MailboxSummary => ({
  id,
  kind: 'shared',
  address,
  displayName: id,
  permissions: { read: true, send: true, manage: false },
  counts: {},
  signature: null,
  fromNameMode: 'mailbox',
  ...over,
});

describe('applySignature', () => {
  it('appends to a fresh draft', () => {
    expect(applySignature('', null, 'Support team')).toBe('\n\n-- \nSupport team');
  });

  it('goes above quoted text', () => {
    const body = 'Thanks!\n\nOn Mon, Pat wrote:\n> hi';
    expect(applySignature(body, null, 'Alex')).toBe(
      'Thanks!\n\n-- \nAlex\n\nOn Mon, Pat wrote:\n> hi',
    );
  });

  it('swaps signatures when the From mailbox changes, keeping typed text', () => {
    const body = applySignature('Hello', null, 'Support team');
    expect(applySignature(body, 'Support team', 'Alex')).toBe('Hello\n\n-- \nAlex');
    expect(applySignature(body, 'Support team', null)).toBe('Hello');
  });

  it('leaves the body alone if the user edited the signature away', () => {
    expect(applySignature('Hello, no sig', 'Support team', 'Alex')).toBe(
      'Hello, no sig\n\n-- \nAlex',
    );
    expect(applySignature('Hello', null, null)).toBe('Hello');
  });
});

describe('reply recipients', () => {
  const own = ['support@acme.test', 'alex@acme.test'];

  it('replies to Reply-To when present, otherwise From', () => {
    expect(replyRecipients(msg(), 'reply', own)).toEqual({ to: ['pat@customer.example'], cc: [] });
    expect(
      replyRecipients(msg({ replyTo: [{ address: 'tickets@customer.example' }] }), 'reply', own).to,
    ).toEqual(['tickets@customer.example']);
  });

  it('reply-all keeps other recipients but drops our own addresses', () => {
    const m = msg({
      to: [{ address: 'support@acme.test' }, { address: 'sam@customer.example' }],
      cc: [{ address: 'alex@acme.test' }, { address: 'boss@customer.example' }],
    });
    expect(replyRecipients(m, 'all', own)).toEqual({
      to: ['pat@customer.example', 'sam@customer.example'],
      cc: ['boss@customer.example'],
    });
  });

  it('replying to our own sent mail goes to its original recipients', () => {
    const m = msg({
      status: 'sent',
      from: { address: 'support@acme.test' },
      to: [{ address: 'pat@customer.example' }],
    });
    expect(replyRecipients(m, 'reply', own).to).toEqual(['pat@customer.example']);
  });
});

describe('default From mailbox', () => {
  const personal = box('me', 'alex@acme.test', { kind: 'personal' });
  const support = box('support', 'support@acme.test', {
    permissions: { read: true, send: false, manage: false },
  });

  it('uses the message mailbox when allowed, else the personal mailbox', () => {
    const team = box('team', 'team@acme.test');
    expect(defaultFromMailbox([personal, team], 'team')?.id).toBe('team');
    expect(defaultFromMailbox([personal, support], 'support')?.id).toBe('me');
  });

  it('builds a reply from the personal mailbox for read-only members', () => {
    const draft = buildReply(msg(), 'reply', [personal, support]);
    expect(draft).toMatchObject({
      fromMailboxId: 'me',
      to: 'pat@customer.example',
      subject: 'Re: Help',
    });
    expect(draft?.body).toContain('> line one');
    expect(buildReply(msg({ subject: 'RE: Help' }), 'reply', [personal])?.subject).toBe('RE: Help');
  });
});
