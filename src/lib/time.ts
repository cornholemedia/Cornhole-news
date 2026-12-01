/** Public clock for a story. Drip posts use their release time. */
export function storyReleasedAt(post: { created_at: string; released_at?: string | null }): string {
  return post.released_at || post.created_at;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Parse a stored timestamp. Does not read the current clock. */
export function parseStoryTime(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/**
 * Absolute UTC date, such as `Nov 19, 2026`.
 * The same string on the server and in the browser, so cached HTML does not
 * change just because time passed.
 */
export function formatStableDate(dateString: string): string {
  const date = parseStoryTime(dateString);
  if (!date) return dateString.trim();
  const month = MONTHS[date.getUTCMonth()];
  return `${month} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

/** Calendar day in UTC, `M/D/YYYY`, independent of the server locale. */
export function formatUtcDay(dateString: string): string {
  const date = parseStoryTime(dateString);
  if (!date) return dateString.trim();
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()}`;
}

/** ISO-8601 value for a `<time dateTime>` attribute. */
export function timeDateTime(dateString: string): string | undefined {
  return parseStoryTime(dateString)?.toISOString();
}

export function formatTimeAgo(dateString: string): string {
  const then = parseStoryTime(dateString);
  if (!then) return dateString.trim();
  const seconds = Math.floor((Date.now() - then.getTime()) / 1000);
  const units: [number, string][] = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.345, "week"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"],
  ];

  let value = seconds;
  for (const [amount, unit] of units) {
    if (value < amount) {
      const rounded = Math.floor(value);
      return `${rounded} ${unit}${rounded === 1 ? "" : "s"} ago`;
    }
    value = value / amount;
  }
  return "just now";
}
