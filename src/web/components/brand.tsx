import { cn } from '../lib/format';
import { SCALLOP_PATH, W_PATH, W_STROKE } from './brand-geometry';

/**
 * The Wren badge, drawn from the logo's own geometry. Its colours are the theme's primary
 * container pair, which are the logo's exact colours: mint badge with a deep-green W in
 * light, deep-green badge with a mint W in dark.
 */
export function Logomark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className={className}>
      <path d={SCALLOP_PATH} fill="var(--md-primary-container)" />
      <path
        d={W_PATH}
        fill="none"
        stroke="var(--md-on-primary-container)"
        strokeWidth={W_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Badge plus the lowercase "wren" wordmark. */
export function Lockup({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <Logomark size={size} />
      <span
        className="font-semibold text-on-surface"
        style={{ fontSize: size * 0.82, letterSpacing: '-0.03em', lineHeight: 1 }}
      >
        wren
      </span>
    </span>
  );
}

/** Large scalloped badge holding an icon, for empty states and confirmations. */
export function ScallopBadge({
  children,
  size = 96,
  className,
}: {
  children: React.ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'scallop inline-flex shrink-0 items-center justify-center bg-primary-container text-on-primary-container',
        className,
      )}
      style={{ width: size, height: size }}
    >
      {children}
    </span>
  );
}
