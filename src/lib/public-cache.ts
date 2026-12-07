/**
 * Home, New, the no-politics lists, and their later pages.
 * A scheduled story stays hidden until its release time, and the free
 * Vercel plan can run a cron only once a day, so these pages refresh on
 * a timer. Half an hour still puts a morning release on the site the
 * same morning. Publishing, editing, or deleting a story refreshes
 * these paths immediately.
 */
export const FEED_REVALIDATE_SECONDS = 1800;

/**
 * A member's profile. A new story or a ban refreshes it immediately.
 * Vote totals can wait until the next day.
 */
export const PROFILE_REVALIDATE_SECONDS = 86400;

/**
 * One story. Comments load in the browser, and publishing or editing
 * refreshes this path immediately. Vote totals can wait until the next day.
 */
export const ARTICLE_REVALIDATE_SECONDS = 86400;

/**
 * Jobs and editable pages such as About and the FAQ.
 * Saving an edit refreshes that page immediately.
 */
export const DOCUMENT_REVALIDATE_SECONDS = 86400;

/**
 * Sitemap. A story that is already public refreshes this on demand.
 * Later stories in a morning batch show up on the next pass, within
 * six hours, so they are still listed the same day. The lists themselves
 * stay on FEED_REVALIDATE_SECONDS.
 */
export const SITEMAP_REVALIDATE_SECONDS = 21600;
