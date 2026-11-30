// Short display formats. Imports nothing, for Node's test runner.

// "g1jg8m…fvsqf5" for a long address; a short one is kept as is.
export function shortAddress(bech32: string): string {
  if (bech32.length <= 14) return bech32;
  return `${bech32.slice(0, 6)}…${bech32.slice(-6)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "now", "12m", "3h", "2d", then "Nov 3", or "Nov 3, 2025" for another year.
export function shortTimeAgo(date: Date, now: Date): string {
  const seconds = (now.getTime() - date.getTime()) / 1000;
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`;
  const day = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day}, ${date.getFullYear()}`;
}
