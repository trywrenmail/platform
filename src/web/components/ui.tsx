import {
  type ButtonHTMLAttributes,
  forwardRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { cn } from '../lib/format';
import { Icon, type IconName } from './icons';

const AVATAR_TONES = 6; // --md-avatar-0..5 in theme.css

/** FNV-1a with a final mix: a plain *31 hash put most short names on the same tone. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (const ch of s) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

const initialsOf = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * Scalloped avatar (the Wren badge shape) in one of six tonal colours picked from the name.
 * `selected` turns it into the scalloped check used for selection in lists.
 */
export function Avatar({
  name,
  src,
  size = 40,
  selected = false,
  icon,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  selected?: boolean;
  /** show an icon instead of initials (e.g. shared mailboxes) */
  icon?: IconName;
  className?: string;
}) {
  const tone = hash(name.toLowerCase()) % AVATAR_TONES;
  return (
    <span
      aria-hidden
      className={cn(
        'scallop relative inline-flex shrink-0 items-center justify-center font-medium',
        'transition-[transform,background-color,color] duration-300 ease-[var(--ease-emphasized)]',
        selected && 'rotate-[20deg] bg-primary text-on-primary',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        ...(selected
          ? {}
          : {
              backgroundColor: `var(--md-avatar-${tone})`,
              color: `var(--md-on-avatar-${tone})`,
            }),
      }}
    >
      {selected ? (
        <Icon name="check" size={Math.round(size * 0.55)} className="-rotate-[20deg]" />
      ) : src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : icon ? (
        <Icon name={icon} size={Math.round(size * 0.5)} filled />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

/** Material 3 checkbox (native input, so it works with keyboard and screen readers). */
export function Checkbox({
  checked,
  indeterminate,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  className?: string;
}) {
  const on = checked || indeterminate;
  return (
    <span
      className={cn(
        'state-layer relative inline-flex size-10 shrink-0 items-center justify-center rounded-full text-on-surface',
        className,
      )}
    >
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = Boolean(indeterminate);
        }}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(e.target.checked)}
        className={cn(
          'size-[18px] cursor-pointer appearance-none rounded-[3px] border-2 transition-colors',
          on ? 'border-primary bg-primary' : 'border-on-surface-variant bg-transparent',
        )}
      />
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-on-primary">
        {indeterminate ? (
          <Icon name="remove" size={16} />
        ) : checked ? (
          <Icon name="check" size={16} />
        ) : null}
      </span>
    </span>
  );
}

/** Standard Material 3 icon button: 40px target, circular state layer. */
export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; selected?: boolean }
>(function IconButton({ label, className, children, selected, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'state-layer inline-flex size-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant disabled:opacity-38',
        selected && 'text-primary',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

/** Unread or item count, right-aligned in a navigation item. */
export function CountBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={cn('ml-auto text-label font-semibold tabular-nums', className)}>
      {count > 999 ? '999+' : count}
    </span>
  );
}

export interface MenuItem {
  label: string;
  onSelect: () => void;
  icon?: IconName;
  danger?: boolean;
}

/** Material 3 menu: closes on outside click and Escape. */
export function Menu({
  trigger,
  items,
}: {
  trigger: (open: () => void) => ReactNode;
  items: MenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {trigger(() => setOpen((o) => !o))}
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 min-w-52 overflow-hidden rounded-xl bg-surface-container py-2 shadow-e2"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                'state-layer flex h-12 w-full items-center gap-3 px-4 text-left text-body-lg',
                item.danger ? 'text-error' : 'text-on-surface',
              )}
            >
              {item.icon && <Icon name={item.icon} size={22} className="text-on-surface-variant" />}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Material 3 basic dialog on the native <dialog>, which brings the focus trap, Escape to
 * close and inert page behind it. The backdrop does not close it: dialogs here confirm
 * decisions, so leaving is always an explicit button or Escape.
 */
export function Dialog({
  open,
  onClose,
  icon,
  title,
  children,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  icon?: IconName;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={titleId}
      className="m-auto w-[min(560px,calc(100vw-48px))] rounded-[28px] bg-surface-container-high p-6 text-on-surface shadow-e3 backdrop:bg-scrim/32"
    >
      {icon && (
        <div className="mb-4 flex justify-center text-secondary">
          <Icon name={icon} size={24} />
        </div>
      )}
      <h2 id={titleId} className={cn('text-headline-sm', icon && 'text-center')}>
        {title}
      </h2>
      <div className="mt-4 space-y-3 text-body text-on-surface-variant">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>
    </dialog>
  );
}
