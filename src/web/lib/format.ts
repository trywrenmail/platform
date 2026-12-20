const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** Compact relative time for list rows: "now", "2 mins", "5 hrs", "3 days", "Dec 3". */
export function relativeTime(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const diff = Math.max(0, now - date.getTime());
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'now';
  if (mins < 60) return plural(mins, 'min');
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return plural(hrs, 'hr');
  const days = Math.floor(hrs / 24);
  if (days < 7) return plural(days, 'day');
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** "just now", "5 mins ago", "Dec 3" (older dates read fine without "ago"). */
export function timeAgo(iso: string, now = Date.now()): string {
  const rel = relativeTime(iso, now);
  if (rel === 'now') return 'just now';
  return /\d+ (min|hr|day)/.test(rel) ? `${rel} ago` : `on ${rel}`;
}

export function fullDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatAddress(a: { name?: string; address: string }): string {
  return a.name ? `${a.name} <${a.address}>` : a.address;
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
