import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

// Client-only UI state. Server data lives in TanStack Query (see queries.ts).

export interface ComposeDraft {
  fromMailboxId: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
  inReplyTo?: string;
}

interface ComposeStore {
  compose: ComposeDraft | null;
  openCompose(init?: Partial<ComposeDraft>): void;
  closeCompose(): void;
}

const Ctx = createContext<ComposeStore | null>(null);

export function ComposeProvider({ children }: { children: ReactNode }) {
  const [compose, setCompose] = useState<ComposeDraft | null>(null);
  const value = useMemo<ComposeStore>(
    () => ({
      compose,
      openCompose: (init) =>
        setCompose({ fromMailboxId: '', to: '', cc: '', subject: '', body: '', ...init }),
      closeCompose: () => setCompose(null),
    }),
    [compose],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCompose(): ComposeStore {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCompose must be used inside ComposeProvider');
  return ctx;
}
