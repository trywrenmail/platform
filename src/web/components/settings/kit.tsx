import type { ReactNode } from 'react';
import { useId } from 'react';
import { errorMessage } from '../../lib/api';
import { cn } from '../../lib/format';
import { Icon } from '../icons';

// Shared Material 3 building blocks for the settings panels.

/** Outlined text field / select (M3, 56px). Pair with Field for the notched label. */
export const inputCls =
  'h-14 w-full rounded-xl border border-outline bg-transparent px-4 text-body-lg text-on-surface placeholder:text-on-surface-variant outline-none transition-colors hover:border-on-surface focus:border-2 focus:border-primary focus:px-[15px] disabled:opacity-38';
/** Multi-line outlined field. */
export const textareaCls =
  'block w-full resize-y rounded-xl border border-outline bg-transparent px-4 py-4 text-body-lg text-on-surface placeholder:text-on-surface-variant outline-none transition-colors hover:border-on-surface focus:border-2 focus:border-primary focus:px-[15px] focus:py-[15px]';
/** Same field for compact inline selects (no full width). */
export const compactSelectCls =
  'h-10 rounded-xl border border-outline bg-transparent px-3 text-body text-on-surface outline-none hover:border-on-surface focus:border-2 focus:border-primary disabled:opacity-38';
/** Outlined button. */
export const buttonCls =
  'state-layer inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-outline px-5 text-title-sm font-medium text-primary disabled:border-on-surface/12 disabled:text-on-surface/38';
/** Filled button: the one primary action in a form. */
export const primaryCls =
  'state-layer inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-title-sm font-medium text-on-primary transition-shadow hover:shadow-e1 disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none';
/** Text button for low-emphasis actions. */
export const textButtonCls =
  'state-layer inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-title-sm font-medium text-primary disabled:text-on-surface/38';
/** Destructive confirmation. */
export const dangerCls =
  'state-layer inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-error px-6 text-title-sm font-medium text-on-error disabled:bg-on-surface/12 disabled:text-on-surface/38';

/**
 * M3 outlined field: the label rests in a notch on the outline. The notch is filled with
 * --field-ground, which each surface sets to its own colour (styles.css), so the label never shows a box.
 */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn('group pt-2', className)}>
      <div className="relative">
        {children(id)}
        <label
          htmlFor={id}
          className="pointer-events-none absolute -top-2.5 left-3 max-w-[calc(100%-1.5rem)] truncate bg-[var(--field-ground,var(--app-sheet))] px-1 text-label text-on-surface-variant group-focus-within:text-primary"
        >
          {label}
        </label>
      </div>
      {hint && <p className="mt-1 px-4 text-label text-on-surface-variant">{hint}</p>}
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-headline-sm text-on-surface">{title}</h2>
          {description && (
            <p className="mt-2 max-w-[65ch] text-body-lg text-on-surface-variant">{description}</p>
          )}
        </div>
        {action}
      </div>
      <div className="mt-6 space-y-4">{children}</div>
    </section>
  );
}

/** Filled card (surface-container-low), M3 style. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('overflow-hidden rounded-2xl bg-card', className)}>{children}</div>;
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-1.5 text-body-sm text-error">
      <Icon name="error" size={18} className="shrink-0" />
      {errorMessage(error)}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-outline-variant px-4 py-8 text-center text-body text-on-surface-variant">
      {children}
    </p>
  );
}

export function RoleBadge({ role }: { role: 'admin' | 'manager' | 'user' }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-lg px-2 text-label font-medium',
        role === 'admin'
          ? 'bg-primary-container text-on-primary-container'
          : role === 'manager'
            ? 'bg-secondary-container text-on-secondary-container'
            : 'bg-surface-container-high text-on-surface-variant',
      )}
    >
      {role}
    </span>
  );
}
