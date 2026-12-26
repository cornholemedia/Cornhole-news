import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ANNOUNCEMENT_DARK_TEXT,
  ANNOUNCEMENT_DEFAULT_COLOR,
  ANNOUNCEMENT_LIGHT_TEXT,
  announcementForeground,
  isAnnouncementLink,
  parseAnnouncement,
  parseAnnouncementColor,
} from "./announcement.ts";
import { reviewStoryCollapsed } from "./review-card.ts";
import { publicMerchHref } from "./site.ts";

const migration = readFileSync(
  new URL("../../supabase/migrations/20261104_site_announcement.sql", import.meta.url),
  "utf8"
);
const colorMigration = readFileSync(
  new URL("../../supabase/migrations/20261226_announcement_color.sql", import.meta.url),
  "utf8"
);
const banner = readFileSync(new URL("../components/AnnouncementBanner.tsx", import.meta.url), "utf8");
const form = readFileSync(new URL("../components/AnnouncementForm.tsx", import.meta.url), "utf8");
const header = readFileSync(new URL("../components/Header.tsx", import.meta.url), "utf8");
const review = readFileSync(new URL("../components/DigestReview.tsx", import.meta.url), "utf8");
const actions = readFileSync(new URL("../app/admin/announcement/actions.ts", import.meta.url), "utf8");

test("an announcement is short text with an optional site or https link", () => {
  const off = parseAnnouncement({ body: "  ", linkUrl: "", active: false });
  assert.equal(off.ok, true);
  if (off.ok) {
    assert.deepEqual(off.value, {
      body: "",
      linkUrl: null,
      active: false,
      backgroundColor: ANNOUNCEMENT_DEFAULT_COLOR,
    });
  }

  const on = parseAnnouncement({
    body: "  Bags this weekend  ",
    linkUrl: "https://example.com/sale",
    active: true,
  });
  assert.equal(on.ok, true);
  if (on.ok) assert.equal(on.value.body, "Bags this weekend");

  assert.equal(parseAnnouncement({ body: "", linkUrl: "", active: true }).ok, false);
  assert.equal(parseAnnouncement({ body: "Hi", linkUrl: "javascript:alert(1)", active: true }).ok, false);
  assert.equal(isAnnouncementLink("/jobs"), true);
  assert.equal(isAnnouncementLink("//evil.example"), false);
  assert.match(migration, /using \(active = true and char_length\(body\) >= 1\)/);
  assert.match(migration, /using \(\(select public\.is_admin\(\)\)\)/);
  assert.match(actions, /adminClient/);
  assert.match(actions, /revalidatePath\("\/", "layout"\)/);
  assert.match(actions, /background_color/);
});

test("announcement colors stay hex, default to the site blue, and keep readable text", () => {
  assert.equal(parseAnnouncementColor("#3F679B"), "#3f679b");
  assert.equal(parseAnnouncementColor("#fff"), "#ffffff");
  assert.equal(parseAnnouncementColor("red"), null);
  assert.equal(parseAnnouncementColor("#3f679b;background:url(javascript:alert(1))"), null);
  assert.equal(parseAnnouncementColor("rgb(63,103,155)"), null);

  const painted = parseAnnouncement({
    body: "Bags this weekend",
    linkUrl: "",
    active: true,
    backgroundColor: "#F6F6EF",
  });
  assert.equal(painted.ok, true);
  if (painted.ok) assert.equal(painted.value.backgroundColor, "#f6f6ef");

  assert.equal(
    parseAnnouncement({
      body: "Hi",
      linkUrl: "",
      active: true,
      backgroundColor: "expression(alert(1))",
    }).ok,
    false
  );

  assert.equal(announcementForeground(ANNOUNCEMENT_DEFAULT_COLOR), ANNOUNCEMENT_LIGHT_TEXT);
  assert.equal(announcementForeground("#f6f6ef"), ANNOUNCEMENT_DARK_TEXT);
  assert.equal(announcementForeground("#111111"), ANNOUNCEMENT_LIGHT_TEXT);

  assert.match(colorMigration, /background_color text not null default '#3f679b'/);
  assert.match(colorMigration, /background_color ~ '\^#\[0-9a-f\]\{6\}\$'/);
  assert.match(banner, /announcementForeground/);
  assert.match(banner, /backgroundColor: banner.backgroundColor/);
  assert.match(form, /type="color"/);
  assert.match(form, /backgroundColor/);
});

test("published review cards stay collapsed until expanded", () => {
  assert.equal(reviewStoryCollapsed("published", false), true);
  assert.equal(reviewStoryCollapsed("published", true), false);
  assert.equal(reviewStoryCollapsed("pending", false), false);
  assert.match(review, /reviewStoryCollapsed/);
  assert.match(review, /Published/);
  assert.match(review, /Expand/);
  assert.match(review, /publishedIds/);
});

test("Merch is omitted unless the flag is exactly true and the URL is http(s)", () => {
  const show = process.env.NEXT_PUBLIC_SHOW_MERCH;
  const url = process.env.NEXT_PUBLIC_MERCH_URL;
  try {
    delete process.env.NEXT_PUBLIC_SHOW_MERCH;
    delete process.env.NEXT_PUBLIC_MERCH_URL;
    assert.equal(publicMerchHref(), null);
    process.env.NEXT_PUBLIC_SHOW_MERCH = "true";
    process.env.NEXT_PUBLIC_MERCH_URL = "https://shop.example/bags";
    assert.equal(publicMerchHref(), "https://shop.example/bags");
    process.env.NEXT_PUBLIC_SHOW_MERCH = "false";
    assert.equal(publicMerchHref(), null);
    process.env.NEXT_PUBLIC_SHOW_MERCH = "true";
    process.env.NEXT_PUBLIC_MERCH_URL = "javascript:alert(1)";
    assert.equal(publicMerchHref(), null);
  } finally {
    if (show === undefined) delete process.env.NEXT_PUBLIC_SHOW_MERCH;
    else process.env.NEXT_PUBLIC_SHOW_MERCH = show;
    if (url === undefined) delete process.env.NEXT_PUBLIC_MERCH_URL;
    else process.env.NEXT_PUBLIC_MERCH_URL = url;
  }
  assert.match(header, /if \(merchHref\)/);
  assert.match(header, /label: "Merch"/);
});
