"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import PoliticsField from "@/components/PoliticsField";
import StateField from "@/components/StateField";
import { revalidatePublishedPost } from "@/app/item/actions";
import { cleanPostBody, cleanPostTitle, safePostUrl } from "@/lib/post-fields";
import { cleanStoryState, missingPostStateColumn, STORY_STATE_MIGRATION_HINT } from "@/lib/story-state";

type PostRow = {
  id: number;
  title: string;
  url: string | null;
  body: string | null;
  author_id: string;
  is_political: boolean;
  state?: string | null;
};

export default function EditPostPage() {
  const params = useParams<{ id: string }>();
  const postId = Number(params.id);
  const supabase = createClient();
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [body, setBody] = useState("");
  const [isPolitical, setIsPolitical] = useState(false);
  const [state, setState] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        router.replace("/login");
        return;
      }

      const profileQuery = supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();
      let postQuery = await supabase
        .from("posts")
        .select("id, title, url, body, author_id, is_political, state")
        .eq("id", postId)
        .single();
      if (
        postQuery.error &&
        missingPostStateColumn(postQuery.error.message)
      ) {
        postQuery = await supabase
          .from("posts")
          .select("id, title, url, body, author_id, is_political")
          .eq("id", postId)
          .single();
      }
      const [{ data: profile }, { data: post, error: postError }] = await Promise.all([
        profileQuery,
        Promise.resolve(postQuery),
      ]);

      if (!active) return;

      if (postError || !post) {
        setError(postError?.message ?? "Post not found");
        setLoading(false);
        return;
      }

      const row = post as PostRow;
      const isAdmin = Boolean(profile?.is_admin);
      if (!isAdmin && row.author_id !== user.id) {
        setError("You do not have permission to edit this post.");
        setAllowed(false);
        setLoading(false);
        return;
      }

      setTitle(row.title);
      setUrl(row.url ?? "");
      setBody(row.body ?? "");
      setIsPolitical(row.is_political === true);
      setState(typeof row.state === "string" ? row.state : "");
      setAllowed(true);
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [supabase, postId, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const nextTitle = cleanPostTitle(title);
    if (!nextTitle) {
      setSaving(false);
      setError("Title is required and must be 300 characters or fewer.");
      return;
    }

    const rawUrl = url.trim();
    const nextUrl = rawUrl ? safePostUrl(rawUrl) : null;
    if (rawUrl && !nextUrl) {
      setSaving(false);
      setError("Enter a valid http or https link.");
      return;
    }

    const nextBody = cleanPostBody(body);
    if (nextBody === null) {
      setSaving(false);
      setError("The text must be 10,000 characters or fewer.");
      return;
    }

    const nextState = cleanStoryState(state);
    if (!nextState.ok) {
      setSaving(false);
      setError(nextState.error);
      return;
    }

    const payload = {
      title: nextTitle,
      url: nextUrl,
      body: nextBody || null,
      is_political: isPolitical,
    };

    let { error: updateError } = await supabase
      .from("posts")
      .update({ ...payload, state: nextState.value })
      .eq("id", postId);

    if (updateError && nextState.value === null && missingPostStateColumn(updateError.message)) {
      const retry = await supabase.from("posts").update(payload).eq("id", postId);
      updateError = retry.error;
    }

    setSaving(false);
    if (updateError) {
      if (missingPostStateColumn(updateError.message)) {
        setError(STORY_STATE_MIGRATION_HINT);
      } else if (/posts_state_check/i.test(updateError.message)) {
        setError("Choose a Midwest state, or leave it blank.");
      } else {
        setError(updateError.message);
      }
      return;
    }

    await revalidatePublishedPost(postId);
    router.push(`/item/${postId}`);
    router.refresh();
  }

  if (loading) {
    return <p className="text-[15px] text-[#666]">Loading…</p>;
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg">
        <p className="text-sm text-red-600">{error ?? "Not allowed"}</p>
        <Link href="/" className="mt-4 inline-block text-[#3f679b] hover:underline">
          ← Back to Top
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-4 text-2xl font-bold">Edit post</h1>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="edit-title" className="field-label">
            Title
          </label>
          <input
            id="edit-title"
            type="text"
            required
            maxLength={300}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="edit-url" className="field-label">
            URL (optional)
          </label>
          <input
            id="edit-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="edit-body" className="field-label">
            Text (optional)
          </label>
          <textarea
            id="edit-body"
            rows={6}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="field-input"
          />
        </div>

        <StateField id="edit-state" value={state} onChange={setState} />

        <PoliticsField id="edit-politics" checked={isPolitical} onChange={setIsPolitical} />

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="field-button rounded bg-[#3f679b] px-4 py-2 text-[15px] font-medium text-white hover:bg-[#345580] disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <Link href={`/item/${postId}`} prefetch={false} className="text-sm text-[#3f679b] hover:underline">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
