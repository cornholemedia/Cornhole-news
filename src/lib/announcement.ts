export const ANNOUNCEMENT_MAX = 280;
export const ANNOUNCEMENT_DEFAULT_COLOR = "#3f679b";
export const ANNOUNCEMENT_DARK_TEXT = "#1a1a1a";
export const ANNOUNCEMENT_LIGHT_TEXT = "#ffffff";
export const ANNOUNCEMENT_MIGRATION = "supabase/migrations/20261104_site_announcement.sql";
export const ANNOUNCEMENT_COLOR_MIGRATION = "supabase/migrations/20261226_announcement_color.sql";

export const ANNOUNCEMENT_MIGRATION_HINT =
  "The announcement banner is not in the database yet. In Supabase, open the SQL editor and run supabase/migrations/20261104_site_announcement.sql.";

export const ANNOUNCEMENT_COLOR_MIGRATION_HINT =
  "The announcement color is not in the database yet. In Supabase, open the SQL editor and run supabase/migrations/20261226_announcement_color.sql before deploying this version of the site.";

export type AnnouncementDraft = {
  body: string;
  linkUrl: string | null;
  active: boolean;
  backgroundColor: string;
};

export function parseAnnouncement(input: {
  body: string;
  linkUrl: string;
  active: boolean;
  backgroundColor?: string;
}): { ok: true; value: AnnouncementDraft } | { ok: false; error: string } {
  const body = input.body.replace(/[\u0000-\u001F\u007F]+/g, " ").replace(/\s+/g, " ").trim();
  if (body.length > ANNOUNCEMENT_MAX) {
    return { ok: false, error: "The banner must be 280 characters or fewer." };
  }
  if (input.active && !body) {
    return { ok: false, error: "Write the banner text before turning it on." };
  }

  const rawColor = (input.backgroundColor ?? "").trim();
  const color = parseAnnouncementColor(rawColor || ANNOUNCEMENT_DEFAULT_COLOR);
  if (!color) {
    return { ok: false, error: "The banner color must be a hex value such as #3f679b." };
  }

  const link = input.linkUrl.trim();
  if (!link) return { ok: true, value: { body, linkUrl: null, active: input.active, backgroundColor: color } };
  if (!isAnnouncementLink(link)) {
    return { ok: false, error: "The link must be an https address or a page on this site." };
  }
  return { ok: true, value: { body, linkUrl: link, active: input.active, backgroundColor: color } };
}

/** Accept only #rgb or #rrggbb. Anything else could inject CSS. */
export function parseAnnouncementColor(value: string): string | null {
  const raw = value.trim();
  const short = /^#([0-9a-fA-F]{3})$/.exec(raw);
  if (short) {
    const [r, g, b] = short[1];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const long = /^#([0-9a-fA-F]{6})$/.exec(raw);
  if (!long) return null;
  return `#${long[1].toLowerCase()}`;
}

export function announcementColorOrDefault(value: string | null | undefined): string {
  if (typeof value !== "string") return ANNOUNCEMENT_DEFAULT_COLOR;
  return parseAnnouncementColor(value) ?? ANNOUNCEMENT_DEFAULT_COLOR;
}

export function announcementForeground(background: string): typeof ANNOUNCEMENT_LIGHT_TEXT | typeof ANNOUNCEMENT_DARK_TEXT {
  const color = announcementColorOrDefault(background);
  const bg = relativeLuminance(color);
  const light = contrastRatio(bg, 1);
  const dark = contrastRatio(bg, relativeLuminance(ANNOUNCEMENT_DARK_TEXT));
  return light >= dark ? ANNOUNCEMENT_LIGHT_TEXT : ANNOUNCEMENT_DARK_TEXT;
}

export function announcementLinkClass(foreground: string): string {
  if (foreground === ANNOUNCEMENT_DARK_TEXT) {
    return "underline decoration-[#1a1a1a]/70 underline-offset-2 hover:decoration-[#1a1a1a]";
  }
  return "underline decoration-white/70 underline-offset-2 hover:decoration-white";
}

export function missingAnnouncementColorColumn(message: string): boolean {
  return /background_color/i.test(message) && /column|schema cache|does not exist|could not find/i.test(message);
}

export function isAnnouncementLink(value: string): boolean {
  if (value.length > 2000 || /[\u0000-\u001F\u007F\s]/.test(value)) return false;
  if (value.startsWith("//") || value.includes("\\")) return false;
  if (value === "/" || /^\/[^/]/.test(value)) return true;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    if (!url.hostname.includes(".")) return false;
    return true;
  } catch {
    return false;
  }
}

function channelLuminance(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const r = channelLuminance(Number.parseInt(hex.slice(1, 3), 16));
  const g = channelLuminance(Number.parseInt(hex.slice(3, 5), 16));
  const b = channelLuminance(Number.parseInt(hex.slice(5, 7), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: number, b: number): number {
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}
