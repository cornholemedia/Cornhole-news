"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  deleteDigestStory,
  deletePendingDigestStories,
  publishDigestStories,
  releaseDigestStoryNow,
  setDigestStoryPolitics,
  setDigestStoryState,
  unscheduleDigestStory,
  type DigestActionResult,
} from "@/app/admin/review/actions";
import TweetDraftField from "@/components/TweetDraftField";
import { MIDWEST_STATES } from "@/lib/midwest-states";
import { reviewStoryCollapsed } from "@/lib/review-card";

type ReviewStory = {
  id: string;
  headline: string;
  url: string;
  body: string;
  status: "pending" | "published";
  postId: number | null;
  isPolitical: boolean;
  tweetText: string;
  storyState: string | null;
  publishAt: string | null;
  releaseLabel: string;
  scheduled: boolean;
};

type ReviewGroup = {
  section: string;
  stories: ReviewStory[];
};

type DateChoice = {
  date: string;
  label: string;
  pendingCount: number;
};

type PendingAction = {
  id: string;
  action: "publish" | "schedule" | "delete" | "finish" | "politics" | "state" | "release" | "unschedule";
};

export default function DigestReview({
  dates,
  digestDate,
  dateLabel,
  groups,
  pendingCount,
  moreWaiting,
  politicsReady,
  statesReady,
  botReady,
}: {
  dates: DateChoice[];
  digestDate: string;
  dateLabel: string;
  groups: ReviewGroup[];
  pendingCount: number;
  moreWaiting: number;
  politicsReady: boolean;
  statesReady: boolean;
  botReady: boolean;
}) {
  const router = useRouter();
  const busyRef = useRef(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [flagSource, setFlagSource] = useState(groups);
  const [stateChoices, setStateChoices] = useState<Record<string, string>>({});
  const [stateSource, setStateSource] = useState(groups);
  const [message, setMessage] = useState<string | null>(null);
  const [postId, setPostId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [publishedNow, setPublishedNow] = useState<Record<string, true>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [selectedSource, setSelectedSource] = useState(groups);

  if (flagSource !== groups) {
    setFlagSource(groups);
    setFlags((current) => {
      const known = new Map(
        groups.flatMap((group) => group.stories.map((story) => [story.id, story.isPolitical] as const))
      );
      let changed = false;
      const next = { ...current };
      for (const [id, value] of Object.entries(current)) {
        if (known.get(id) === value) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }

  if (stateSource !== groups) {
    setStateSource(groups);
    setStateChoices((current) => {
      const known = new Map(
        groups.flatMap((group) =>
          group.stories.map((story) => [story.id, story.storyState ?? ""] as const)
        )
      );
      let changed = false;
      const next = { ...current };
      for (const [id, value] of Object.entries(current)) {
        if (known.get(id) === value) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }

  if (selectedSource !== groups) {
    setSelectedSource(groups);
    setSelected((current) => {
      const pendingIds = new Set(
        groups.flatMap((group) =>
          group.stories.filter((story) => story.status === "pending").map((story) => story.id)
        )
      );
      const next: Record<string, boolean> = {};
      for (const [id, on] of Object.entries(current)) {
        if (on && pendingIds.has(id)) next[id] = true;
      }
      const same =
        Object.keys(next).length === Object.keys(current).length &&
        Object.keys(current).every((id) => next[id]);
      return same ? current : next;
    });
  }

  async function run(
    id: string,
    actionName: PendingAction["action"],
    action: () => Promise<DigestActionResult>,
    confirmMessage?: string,
    publishedIds?: string[]
  ) {
    if (busyRef.current) return;
    busyRef.current = true;
    if (confirmMessage && !window.confirm(confirmMessage)) {
      busyRef.current = false;
      return;
    }

    setPending({ id, action: actionName });
    setError(null);
    setMessage(null);
    setPostId(null);
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMessage(result.message);
      setPostId(result.postId ?? null);
      if (publishedIds && publishedIds.length > 0) {
        setPublishedNow((current) => {
          const next = { ...current };
          for (const storyId of publishedIds) next[storyId] = true;
          return next;
        });
        setExpanded((current) => {
          const next = { ...current };
          for (const storyId of publishedIds) next[storyId] = false;
          return next;
        });
        setSelected({});
      }
      if (actionName === "unschedule") {
        setPublishedNow((current) => {
          if (!current[id]) return current;
          const next = { ...current };
          delete next[id];
          return next;
        });
      }
      router.refresh();
    } catch {
      setError("That could not be saved.");
    } finally {
      busyRef.current = false;
      setPending(null);
    }
  }

  async function onPolitics(storyId: string, next: boolean) {
    if (busyRef.current || !politicsReady) return;
    busyRef.current = true;
    setFlags((current) => ({ ...current, [storyId]: next }));
    setPending({ id: storyId, action: "politics" });
    setError(null);
    setMessage(null);
    setPostId(null);
    try {
      const result = await setDigestStoryPolitics(storyId, next);
      if (!result.ok) {
        setFlags((current) => {
          const copy = { ...current };
          delete copy[storyId];
          return copy;
        });
        setError(result.error);
        return;
      }
      setMessage(result.message);
      setPostId(result.postId ?? null);
      router.refresh();
    } catch {
      setFlags((current) => {
        const copy = { ...current };
        delete copy[storyId];
        return copy;
      });
      setError("That could not be saved.");
    } finally {
      busyRef.current = false;
      setPending(null);
    }
  }

  async function onState(storyId: string, next: string) {
    if (busyRef.current || !statesReady) return;
    const previous = stateChoices[storyId];
    busyRef.current = true;
    setStateChoices((current) => ({ ...current, [storyId]: next }));
    setPending({ id: storyId, action: "state" });
    setError(null);
    setMessage(null);
    setPostId(null);
    try {
      const result = await setDigestStoryState(storyId, next || null);
      if (!result.ok) {
        setStateChoices((current) => {
          const copy = { ...current };
          if (previous === undefined) delete copy[storyId];
          else copy[storyId] = previous;
          return copy;
        });
        setError(result.error);
        return;
      }
      setMessage(result.message);
      setPostId(result.postId ?? null);
      router.refresh();
    } catch {
      setStateChoices((current) => {
        const copy = { ...current };
        if (previous === undefined) delete copy[storyId];
        else copy[storyId] = previous;
        return copy;
      });
      setError("That could not be saved.");
    } finally {
      busyRef.current = false;
      setPending(null);
    }
  }

  const busy = pending !== null;
  const waiting = pendingCount + moreWaiting;
  const finishing = pending?.action === "finish";
  const scheduling = pending?.action === "schedule";
  const pendingStories = groups.flatMap((group) =>
    group.stories.filter((story) => story.status === "pending" && !publishedNow[story.id])
  );
  const selectedIds = pendingStories.filter((story) => selected[story.id]).map((story) => story.id);
  const releaseRows = groups
    .flatMap((group) => group.stories)
    .filter((story) => (publishedNow[story.id] ? true : story.status === "published"))
    .slice()
    .sort((a, b) => {
      if (a.scheduled !== b.scheduled) return a.scheduled ? 1 : -1;
      if (!a.publishAt && !b.publishAt) return a.headline.localeCompare(b.headline);
      if (!a.publishAt) return -1;
      if (!b.publishAt) return 1;
      return a.publishAt.localeCompare(b.publishAt);
    });

  function releaseControls(story: ReviewStory) {
    const releasing = pending?.id === story.id && pending.action === "release";
    const unscheduling = pending?.id === story.id && pending.action === "unschedule";
    const label = story.releaseLabel || (publishedNow[story.id] ? "Scheduled" : "Published");
    return (
      <div className="flex flex-col gap-2 sm:items-end">
        <span className="text-sm font-medium text-[#1a1a1a]">{label}</span>
        {story.scheduled ? (
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => run(story.id, "release", () => releaseDigestStoryNow(story.id))}
              className="field-button review-publish min-h-11 rounded px-4 text-base font-medium"
            >
              {releasing ? "Releasing..." : "Release now"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(
                  story.id,
                  "unschedule",
                  () => unscheduleDigestStory(story.id),
                  "Take this story off the schedule? It goes back to waiting and stays off the site."
                )
              }
              className="field-button min-h-11 rounded border border-[#c8c8c8] bg-white px-4 text-base font-medium text-[#1a1a1a] disabled:opacity-60"
            >
              {unscheduling ? "Unscheduling..." : "Unschedule"}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <section aria-labelledby="digest-review-heading">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:min-w-80 sm:flex-1">
          <label htmlFor="digest-date" className="field-label text-base">
            Digest date
          </label>
          <select
            id="digest-date"
            value={digestDate}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.value;
              if (next && next !== digestDate) router.push(`/admin/review?date=${next}`);
            }}
            className="field-input min-h-12 text-base"
          >
            {dates.map((option) => (
              <option key={option.date} value={option.date}>
                {option.label} ({option.pendingCount} waiting)
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={busy}
          aria-label={`Mark ${dateLabel} finished`}
          onClick={() =>
            run(
              digestDate,
              "finish",
              () => deletePendingDigestStories(digestDate),
              `Mark ${dateLabel} finished? Every story still waiting for this date will be deleted. Published stories stay on the site. A later digest will not bring these links back for this date.`
            )
          }
          className="field-button min-h-12 w-full rounded border border-red-700 bg-white px-4 text-base font-medium text-red-700 disabled:opacity-60 sm:w-auto"
        >
          {finishing ? "Finishing..." : "Finished"}
        </button>
      </div>

      <div className="rounded border border-[#e0e0e0] bg-white p-4 sm:p-5">
        <h2 id="digest-review-heading" className="text-lg font-semibold leading-snug">
          {dateLabel}
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[#1a1a1a]">
          {waiting === 0
            ? "Nothing is waiting for this date. Published stories stay listed here."
            : `${waiting} ${waiting === 1 ? "story is" : "stories are"} still hidden. Publish spaces the stories you choose from now until 2:00 PM Central. Politics is off until you turn it on.`}
          {moreWaiting > 0 ? (
            <span className="mt-1 block">
              {moreWaiting} of those {moreWaiting === 1 ? "is" : "are"} beyond this list. Finished still includes them.
            </span>
          ) : null}
        </p>

        {message ? (
          <p role="status" className="mt-4 text-base text-[#2f6b3a]">
            {message}
            {postId ? (
              <>
                {" "}
                <Link href={`/item/${postId}`} prefetch={false} className="text-[#3f679b] hover:underline">
                  View post
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-4 text-base text-red-700">
            {error}
          </p>
        ) : null}

        {pendingStories.length > 0 ? (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const allSelected = selectedIds.length === pendingStories.length;
                setSelected(
                  allSelected
                    ? {}
                    : Object.fromEntries(pendingStories.map((story) => [story.id, true]))
                );
              }}
              className="field-button min-h-11 rounded border border-[#c8c8c8] bg-white px-4 text-base font-medium text-[#1a1a1a] disabled:opacity-60"
            >
              {selectedIds.length === pendingStories.length ? "Clear selection" : "Select all waiting"}
            </button>
            <button
              type="button"
              disabled={busy || selectedIds.length === 0 || !botReady}
              onClick={() => {
                const ids = selectedIds.slice();
                void run(
                  "schedule",
                  "schedule",
                  () => publishDigestStories(ids),
                  undefined,
                  ids
                );
              }}
              className="field-button review-publish min-h-11 rounded px-4 text-base font-medium disabled:opacity-60"
            >
              {scheduling
                ? "Scheduling..."
                : selectedIds.length === 0
                  ? "Schedule selected"
                  : selectedIds.length === 1
                    ? "Schedule 1 story"
                    : `Schedule ${selectedIds.length} stories`}
            </button>
          </div>
        ) : null}

        {releaseRows.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-base font-semibold text-[#1a1a1a]">Release times, Central</h3>
            <ul className="mt-2 space-y-1 text-base leading-relaxed text-[#1a1a1a]">
              {releaseRows.map((story) => (
                <li key={story.id}>
                  <span className="font-medium">
                    {story.releaseLabel || (publishedNow[story.id] ? "Scheduled" : "Published")}
                  </span>
                  {" — "}
                  {story.headline}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {groups.map((group) => {
        const sectionId = `section-${group.section.replace(/\s+/g, "-").toLowerCase()}`;
        return (
          <section key={group.section} className="mt-8" aria-labelledby={sectionId}>
            <h2 id={sectionId} className="text-base font-semibold tracking-wide text-[#1a1a1a]">
              {group.section}
            </h2>
            <ul className="mt-3 space-y-3">
              {group.stories.map((story) => {
                const publishing = pending?.id === story.id && pending.action === "publish";
                const deleting = pending?.id === story.id && pending.action === "delete";
                const checked = flags[story.id] ?? story.isPolitical;
                const selectedState = stateChoices[story.id] ?? story.storyState ?? "";
                const status = publishedNow[story.id] ? "published" : story.status;
                const collapsed = reviewStoryCollapsed(status, expanded[story.id] === true);
                if (collapsed) {
                  return (
                    <li key={story.id} className="rounded border border-[#e0e0e0] bg-white p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                        <h3 className="min-w-0 text-base font-semibold leading-snug wrap-break-word text-[#1a1a1a] sm:flex-1">
                          <a
                            href={story.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#3f679b] hover:underline"
                          >
                            {story.headline}
                          </a>
                        </h3>
                        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                          {releaseControls(story)}
                          <button
                            type="button"
                            aria-expanded={false}
                            aria-label={`Expand ${story.headline}`}
                            onClick={() => setExpanded((current) => ({ ...current, [story.id]: true }))}
                            className="field-button min-h-11 shrink-0 rounded border border-[#c8c8c8] bg-white px-4 text-base font-medium text-[#1a1a1a]"
                          >
                            Expand
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                }
                return (
                  <li key={story.id} className="rounded border border-[#e0e0e0] bg-white p-4">
                    {status === "published" ? (
                      <div className="mb-3 flex sm:justify-end">
                        <button
                          type="button"
                          aria-expanded={true}
                          aria-label={`Collapse ${story.headline}`}
                          onClick={() => setExpanded((current) => ({ ...current, [story.id]: false }))}
                          className="field-button min-h-11 w-full rounded border border-[#c8c8c8] bg-white px-4 text-base font-medium text-[#1a1a1a] sm:w-auto"
                        >
                          Collapse
                        </button>
                      </div>
                    ) : null}
                    <h3 className="text-base font-semibold leading-snug wrap-break-word text-[#1a1a1a]">
                      <a
                        href={story.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#3f679b] hover:underline"
                      >
                        {story.headline}
                      </a>
                    </h3>
                    <p className="mt-2 text-base leading-relaxed wrap-break-word text-[#1a1a1a]">
                      {story.body}
                    </p>
                    <TweetDraftField storyId={story.id} initialText={story.tweetText} />
                    {statesReady ? (
                      <div className="mt-4 max-w-xs">
                        <label htmlFor={`state-${story.id}`} className="field-label">
                          State
                        </label>
                        <select
                          id={`state-${story.id}`}
                          value={selectedState}
                          disabled={busy}
                          onChange={(event) => onState(story.id, event.target.value)}
                          className="field-input min-h-11 text-base"
                        >
                          <option value="">None</option>
                          {MIDWEST_STATES.map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                      <label
                        htmlFor={`politics-${story.id}`}
                        className="flex min-h-11 items-center gap-2 text-base text-[#1a1a1a]"
                      >
                        <input
                          id={`politics-${story.id}`}
                          type="checkbox"
                          checked={checked}
                          disabled={busy || !politicsReady}
                          onChange={(event) => onPolitics(story.id, event.target.checked)}
                          className="h-5 w-5 accent-[#3f679b]"
                        />
                        Politics
                      </label>
                      {status === "pending" ? (
                        <>
                          <label
                            htmlFor={`schedule-${story.id}`}
                            className="flex min-h-11 items-center gap-2 text-base text-[#1a1a1a]"
                          >
                            <input
                              id={`schedule-${story.id}`}
                              type="checkbox"
                              checked={selected[story.id] === true}
                              disabled={busy}
                              onChange={(event) =>
                                setSelected((current) => ({
                                  ...current,
                                  [story.id]: event.target.checked,
                                }))
                              }
                              className="h-5 w-5 accent-[#3f679b]"
                            />
                            Include
                          </label>
                          <button
                            type="button"
                            disabled={busy || !botReady}
                            onClick={() =>
                              run(
                                story.id,
                                "publish",
                                () => publishDigestStories([story.id]),
                                undefined,
                                [story.id]
                              )
                            }
                            className="field-button review-publish min-h-11 w-full rounded px-4 text-base font-medium sm:w-auto"
                          >
                            {publishing ? "Publishing..." : "Publish"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              run(
                                story.id,
                                "delete",
                                () => deleteDigestStory(story.id),
                                "Delete this story? It stays off the site, and a later digest will not bring this URL back for this date."
                              )
                            }
                            className="field-button min-h-11 w-full rounded border border-red-700 bg-white px-4 text-base font-medium text-red-700 disabled:opacity-60 sm:w-auto"
                          >
                            {deleting ? "Deleting..." : "Delete"}
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col gap-2 text-base text-[#1a1a1a]">
                          {releaseControls(story)}
                          {!story.scheduled && story.postId ? (
                            <Link
                              href={`/item/${story.postId}`}
                              prefetch={false}
                              className="text-[#3f679b] hover:underline"
                            >
                              View post
                            </Link>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </section>
  );
}
