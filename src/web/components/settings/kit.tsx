import type { ReactNode } from 'react';
import { useId } from 'react';
import { errorMessage } from '../../lib/api';
import { cn } from '../../lib/format';

// Shared building blocks for the settings panels, so they look and behave the same.

export const inputCls =
  'h-9 w-full rounded-lg border border-line-strong bg-bg px-3 text-[13px] text-fg placeholder:text-fg-subtle focus:border-accent-line focus:outline-none disabled:opacity-50';
/** Same look as inputCls, for compact inline selects (no full width). */
export const compactSelectCls =
  'h-9 rounded-lg border border-line-strong bg-bg px-2 text-[13px] text-fg focus:border-accent-line focus:outline-none disabled:opacity-50';
export const buttonCls =
  'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-3 text-[12px] text-fg-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-40';
export const primaryCls =
  'inline-flex h-8 shrink-0 items-center rounded-lg bg-accent px-4 text-[12px] font-semibold text-black hover:bg-accent-strong disabled:opacity-50';
export const dangerCls = cn(buttonCls, 'text-red-400 hover:text-red-300');

export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn('space-y-1', className)}>
      <label htmlFor={id} className="block text-[12px] text-fg-muted">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-[12px] text-fg-subtle">{hint}</p>}
    </div>
  );
}

export function Section({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="max-w-3xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold">{title}</h2>
          {description && <p className="mt-1 text-[13px] text-fg-muted">{description}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-xl border border-line bg-panel', className)}>{children}</div>;
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-[12px] text-red-400">
      {errorMessage(error)}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[13px] text-fg-subtle">
      {children}
    </p>
  );
}

export function RoleBadge({ role }: { role: 'admin' | 'manager' | 'user' }) {
  return (
    <span
      className={cn(
        'rounded px-1.5 py-0.5 text-[11px]',
        role === 'admin'
          ? 'bg-accent-soft text-accent'
          : role === 'manager'
            ? 'bg-sky-500/10 text-sky-300'
            : 'bg-raised text-fg-muted',
      )}
    >
      {role}
    </span>
  );
}
