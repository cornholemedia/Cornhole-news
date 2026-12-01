"use client";

import { useSyncExternalStore } from "react";
import { formatStableDate, formatTimeAgo, timeDateTime } from "@/lib/time";

function subscribe(): () => void {
  return () => {};
}

/**
 * Cached pages render an absolute UTC date. After hydration this switches to
 * "X ago". The server snapshot and the first client paint match, so React
 * does not warn about a hydration mismatch. A mount that never came from
 * the server (comments loaded in the browser) shows the relative time immediately.
 */
export default function TimeAgo({ iso }: { iso: string }) {
  const absolute = formatStableDate(iso);
  const label = useSyncExternalStore(
    subscribe,
    () => formatTimeAgo(iso),
    () => absolute
  );

  return (
    <time dateTime={timeDateTime(iso)} title={absolute}>
      {label}
    </time>
  );
}
