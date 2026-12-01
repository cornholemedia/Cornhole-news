import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { storyReleasedAt } from "@/lib/time";
import Comments from "@/components/Comments";
import MobileAd from "@/components/MobileAd";
import AdminPostControls from "@/components/AdminPostControls";
import PoliticsBadge from "@/components/PoliticsBadge";
import StoryStateLine from "@/components/StoryStateLine";
import LivePoints from "@/components/LivePoints";
import TimeAgo from "@/components/TimeAgo";
import { postLinkHost, safePostUrl } from "@/lib/post-fields";
import { getPostById } from "@/lib/posts";
import { pageMeta, summarize } from "@/lib/seo";

// One hour. Publish and edit refresh this path on demand, and comments load
// in the browser, so the page does not need to regenerate every few minutes.
// Next.js only accepts a literal here.
export const revalidate = 3600;

// Nothing is prebuilt. The first request renders the page and caches it.
// Unknown ids stay reachable: dynamicParams stays on.
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const postId = Number(id);
  const post = Number.isInteger(postId) ? await getPostById(postId) : null;

  if (!post) {
    return pageMeta({
      title: "Story not found",
      description: "That story is not on Cornhole News.",
      path: `/item/${id}`,
      noIndex: true,
    });
  }

  const description = summarize(
    post.body?.trim() || `A story shared on Cornhole News: ${post.title}`
  );

  return pageMeta({
    title: post.title,
    description,
    path: `/item/${post.id}`,
    ogType: "article",
  });
}

export default async function ItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const postId = Number(id);
  const post = Number.isInteger(postId) ? await getPostById(postId) : null;

  if (!post) {
    notFound();
  }

  const href = safePostUrl(post.url);
  const domain = postLinkHost(post.url);

  return (
    <div>
      <MobileAd />
      <div className="mb-4">
        <div className="text-lg font-medium text-black">
          {href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {post.title}
            </a>
          ) : (
            post.title
          )}
          {post.is_political ? <PoliticsBadge /> : null}
          {domain ? <span className="ml-1 text-sm text-[#666]">({domain})</span> : null}
        </div>
        <StoryStateLine code={post.state} />

        <div className="mt-1 text-[13px] text-[#666]">
          <LivePoints postId={post.id} points={post.points} /> by{" "}
          <Link href={`/user/${post.author_username}`} className="hover:underline">
            {post.author_username}
          </Link>{" "}
          <TimeAgo iso={storyReleasedAt(post)} />
        </div>

        {post.body && (
          <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-black">
            {post.body}
          </p>
        )}

        <AdminPostControls postId={post.id} authorId={post.author_id} />
      </div>

      <Comments postId={post.id} />
    </div>
  );
}
