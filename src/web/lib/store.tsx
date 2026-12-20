import type { AddressDto, MessageDetail } from '@shared/types';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import * as mock from '../data/mock';

// In-memory store backed by mock data. The same surface will be backed by the API later.

export interface ComposeDraft {
  fromMailboxId: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
  inReplyTo?: string;
}

interface MailStore {
  user: typeof mock.currentUser;
  mailboxes: typeof mock.mailboxes;
  folders: typeof mock.folders;
  messages: MessageDetail[];
  toggleStar(id: string): void;
  setRead(ids: string[], read: boolean): void;
  moveToTrash(ids: string[]): void;
  compose: ComposeDraft | null;
  openCompose(init?: Partial<ComposeDraft>): void;
  closeCompose(): void;
  send(draft: ComposeDraft): void;
}

const Ctx = createContext<MailStore | null>(null);

const parseAddresses = (s: string): AddressDto[] =>
  s
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((address) => ({ address }));

export function MailStoreProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState(mock.messages);
  const [compose, setCompose] = useState<ComposeDraft | null>(null);

  const update = useCallback(
    (ids: string[], fn: (m: MessageDetail) => MessageDetail) =>
      setMessages((all) => all.map((m) => (ids.includes(m.id) ? fn(m) : m))),
    [],
  );

  const value = useMemo<MailStore>(() => {
    const sendable = mock.mailboxes.filter((mb) => mb.permissions.send);
    return {
      user: mock.currentUser,
      mailboxes: mock.mailboxes,
      folders: mock.folders,
      messages,
      toggleStar: (id) => update([id], (m) => ({ ...m, isStarred: !m.isStarred })),
      setRead: (ids, read) => update(ids, (m) => ({ ...m, isRead: read })),
      moveToTrash: (ids) => update(ids, (m) => ({ ...m, folder: 'trash' })),
      compose,
      openCompose: (init) =>
        setCompose({
          fromMailboxId: sendable[0]?.id ?? '',
          to: '',
          cc: '',
          subject: '',
          body: '',
          ...init,
        }),
      closeCompose: () => setCompose(null),
      send: (draft) => {
        const mailbox = mock.mailboxes.find((mb) => mb.id === draft.fromMailboxId);
        if (!mailbox?.permissions.send) return; // the server enforces this for real
        const id = `local_${Date.now()}`;
        setMessages((all) => [
          {
            id,
            mailboxId: mailbox.id,
            threadId: id,
            folder: 'sent',
            from: { name: mailbox.displayName, address: mailbox.address },
            to: parseAddresses(draft.to),
            cc: parseAddresses(draft.cc),
            subject: draft.subject || '(no subject)',
            snippet: draft.body.slice(0, 200),
            textBody: draft.body,
            date: new Date().toISOString(),
            isRead: true,
            isStarred: false,
            status: 'sent',
            hasAttachments: false,
          },
          ...all,
        ]);
        setCompose(null);
      },
    };
  }, [messages, compose, update]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMail(): MailStore {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useMail must be used inside MailStoreProvider');
  return ctx;
}
