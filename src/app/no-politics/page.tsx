import HomeFeed, { homeFeedMetadata } from "@/components/HomeFeed";

// Half an hour. Keep this number in step with FEED_REVALIDATE_SECONDS.
// Next.js only accepts a literal here.
export const revalidate = 1800;

export function generateMetadata() {
  return homeFeedMetadata(1, false);
}

export default function NoPoliticsPage() {
  return <HomeFeed page={1} showPolitics={false} />;
}
