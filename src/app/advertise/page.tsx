import { notFound } from "next/navigation";
import { createEditablePage } from "@/lib/editable-route";
import { advertiseEnabled } from "@/lib/site";

const page = createEditablePage("advertise");

// One day. Keep this number in step with DOCUMENT_REVALIDATE_SECONDS.
// Next.js only accepts a literal here.
export const revalidate = 86400;

export async function generateMetadata() {
  if (!advertiseEnabled()) notFound();
  return page.generateMetadata();
}

export default async function AdvertisePage() {
  if (!advertiseEnabled()) notFound();
  return page.Page();
}
