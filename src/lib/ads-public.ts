import "server-only";

import { isAdCurrentlyLive, isAdId, pickStableAd, type AdPlacement, type LiveAd } from "@/lib/ads";
import { adsEnabled } from "@/lib/site";
import { createPublicClient } from "@/lib/supabase/public";

type CurrentAdRow = {
  id?: string;
  image_url?: string;
  alt_text?: string;
  active?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
};

function liveAd(row: CurrentAdRow | null | undefined): LiveAd | null {
  if (!row?.id || !row.image_url || !isAdId(row.id)) return null;
  if (!row.image_url.startsWith("https://")) return null;
  return {
    id: row.id,
    imageUrl: row.image_url,
    altText: row.alt_text?.trim() || "Advertisement",
  };
}

/**
 * Current creative for one placement. Anonymous read so the page can be cached.
 * Several live rows rotate once a day. A random pick would make every
 * rebuild look like a new page, even when the story did not change.
 */
export async function getCurrentAd(placement: AdPlacement): Promise<LiveAd | null> {
  if (!adsEnabled()) return null;

  try {
    const supabase = createPublicClient();
    if (!supabase) return null;
    const { data, error } = await supabase
      .from("ads")
      .select("id, image_url, alt_text, active, starts_at, ends_at")
      .eq("placement", placement);
    if (error) {
      console.error("Could not load an ad:", error.message);
      return null;
    }
    const now = Date.now();
    const rows = (Array.isArray(data) ? data : []) as CurrentAdRow[];
    const live = rows
      .filter((row) =>
        isAdCurrentlyLive(
          {
            active: row.active !== false,
            startsAt: typeof row.starts_at === "string" ? row.starts_at : null,
            endsAt: typeof row.ends_at === "string" ? row.ends_at : null,
          },
          now
        )
      )
      .map((row) => liveAd(row))
      .filter((ad): ad is LiveAd => ad != null);
    return pickStableAd(live, now);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load an ad.";
    console.error("Could not load an ad:", message);
    return null;
  }
}
