import "server-only";

import {
  ANNOUNCEMENT_COLOR_MIGRATION_HINT,
  ANNOUNCEMENT_DEFAULT_COLOR,
  ANNOUNCEMENT_MIGRATION_HINT,
  announcementColorOrDefault,
  missingAnnouncementColorColumn,
  type AnnouncementDraft,
} from "@/lib/announcement";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

function fromRow(
  row: { body?: string; link_url?: string | null; active?: boolean; background_color?: string | null } | null
): AnnouncementDraft {
  return {
    body: typeof row?.body === "string" ? row.body : "",
    linkUrl: typeof row?.link_url === "string" && row.link_url ? row.link_url : null,
    active: row?.active === true,
    backgroundColor: announcementColorOrDefault(row?.background_color),
  };
}

export async function getAnnouncementForAdmin(): Promise<{
  announcement: AnnouncementDraft;
  loadError: string | null;
}> {
  const empty: AnnouncementDraft = {
    body: "",
    linkUrl: null,
    active: false,
    backgroundColor: ANNOUNCEMENT_DEFAULT_COLOR,
  };
  if (!isSupabaseConfigured()) {
    return { announcement: empty, loadError: "Supabase is not configured." };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_announcement")
      .select("body, link_url, active, background_color")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("Could not load the announcement:", error.message);
      if (missingAnnouncementColorColumn(error.message)) {
        return { announcement: empty, loadError: ANNOUNCEMENT_COLOR_MIGRATION_HINT };
      }
      const missing = /site_announcement|schema cache|does not exist/i.test(error.message);
      return {
        announcement: empty,
        loadError: missing ? ANNOUNCEMENT_MIGRATION_HINT : error.message,
      };
    }
    if (!data) return { announcement: empty, loadError: ANNOUNCEMENT_MIGRATION_HINT };
    return { announcement: fromRow(data), loadError: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the announcement.";
    console.error("Could not load the announcement:", message);
    return { announcement: empty, loadError: message };
  }
}
