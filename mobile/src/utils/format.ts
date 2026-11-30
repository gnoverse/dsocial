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

// "9,979,525.908292 GNOT" for an amount in ugnot (1 GNOT = 1,000,000 ugnot); other denoms are shown as is.
export function formatCoin(amount: bigint | string | number, denom: string): string {
  const value = BigInt(amount);
  if (denom !== "ugnot") return `${value} ${denom}`;
  const whole = (value / 1_000_000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole}${fraction ? "." + fraction : ""} GNOT`;
}

// The singular for exactly one, else the plural.
export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}
