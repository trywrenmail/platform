import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';

interface Toast {
  id: number;
  text: string;
}

const Ctx = createContext<(text: string) => void>(() => {});

/** Material 3 snackbars for confirmations ("Message sent"). Errors stay inline where they happen. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 left-4 z-50 flex flex-col items-start gap-2 max-sm:right-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex min-h-12 min-w-72 items-center rounded-lg bg-inverse-surface px-4 py-3 text-body text-inverse-on-surface shadow-e3 max-sm:w-full"
          >
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
