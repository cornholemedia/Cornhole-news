import Link from "next/link";
import {
  announcementForeground,
  announcementLinkClass,
} from "@/lib/announcement";
import { getActiveAnnouncement } from "@/lib/announcement-public";

export default async function AnnouncementBanner() {
  const banner = await getActiveAnnouncement();
  if (!banner) return null;

  const foreground = announcementForeground(banner.backgroundColor);
  const className = announcementLinkClass(foreground);
  const text = banner.linkUrl ? (
    banner.linkUrl.startsWith("/") ? (
      <Link href={banner.linkUrl} className={className}>
        {banner.body}
      </Link>
    ) : (
      <a href={banner.linkUrl} className={className} target="_blank" rel="noopener noreferrer">
        {banner.body}
      </a>
    )
  ) : (
    banner.body
  );

  return (
    <div
      className="px-4 py-2 text-center text-sm leading-snug"
      style={{ backgroundColor: banner.backgroundColor, color: foreground }}
    >
      <p className="mx-auto max-w-6xl break-words">{text}</p>
    </div>
  );
}
