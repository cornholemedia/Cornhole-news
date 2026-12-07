import PostList from "@/components/PostList";
import { getNewPosts } from "@/lib/posts";
import { pageMeta } from "@/lib/seo";

// Half an hour. Keep this number in step with FEED_REVALIDATE_SECONDS.
// Next.js only accepts a literal here.
export const revalidate = 1800;

export const metadata = pageMeta({
  title: "New",
  description: "The latest stories and links, newest first.",
  path: "/new",
});

export default async function NewPage() {
  const posts = await getNewPosts();

  return (
    <div>
      <h1 className="mb-4 text-lg font-semibold">New</h1>
      <PostList posts={posts} />
    </div>
  );
}
