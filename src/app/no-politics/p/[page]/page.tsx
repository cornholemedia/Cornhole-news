import { notFound, redirect } from "next/navigation";
import HomeFeed, { homeFeedMetadata } from "@/components/HomeFeed";
import { parseHomePageParam } from "@/lib/home-path";

// Half an hour. Keep this number in step with FEED_REVALIDATE_SECONDS.
// Next.js only accepts a literal here.
export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

function pageNumber(value: string): number {
  const page = parseHomePageParam(value);
  if (page == null) notFound();
  if (page === 1) redirect("/no-politics");
  return page;
}

export async function generateMetadata({ params }: { params: Promise<{ page: string }> }) {
  const { page: raw } = await params;
  return homeFeedMetadata(pageNumber(raw), false);
}

export default async function NoPoliticsPageNumber({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const { page: raw } = await params;
  return <HomeFeed page={pageNumber(raw)} showPolitics={false} />;
}
