import assert from "node:assert/strict";
import test from "node:test";
import { formatStableDate, formatTimeAgo, formatUtcDay, timeDateTime } from "./time.ts";

test("stable dates format a stored timestamp in UTC and ignore the clock", () => {
  const iso = "2026-11-19T15:31:32.498Z";
  assert.equal(formatStableDate(iso), "Nov 19, 2026");
  assert.equal(formatUtcDay(iso), "11/19/2026");
  assert.equal(timeDateTime(iso), "2026-11-19T15:31:32.498Z");
  assert.equal(formatStableDate("not-a-date"), "not-a-date");
  assert.equal(formatUtcDay("  "), "");

  const nearMidnight = "2026-11-20T02:30:00.000Z";
  assert.equal(formatStableDate(nearMidnight), "Nov 20, 2026");
  assert.equal(formatUtcDay(nearMidnight), "11/20/2026");
});

test("relative times are computed from the clock and stay singular at one", () => {
  const now = Date.now();
  assert.equal(formatTimeAgo(new Date(now - 60_000).toISOString()), "1 minute ago");
  assert.equal(formatTimeAgo(new Date(now - 5 * 60_000).toISOString()), "5 minutes ago");
  assert.equal(formatTimeAgo("not-a-date"), "not-a-date");
});
