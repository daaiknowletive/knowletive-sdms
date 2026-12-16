"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserAvatar } from "@/components/common/UserAvatar";

type Role = "SUPER_ADMIN" | "FACULTY" | "STUDENT";

type Attachment = {
  id: string;
  attachment_type: "IMAGE" | "FILE";
  original_filename: string;
  content_type: string;
  file_size: number;
};

type Comment = {
  id: string;
  user_id: string;
  user_name: string;
  user_profile_pic_url?: string | null;
  content: string;
  parent_comment_id: string | null;
  replies?: Comment[];
  created_at: string;
};

type Post = {
  id: string;
  author_id: string;
  author_name: string;
  author_profile_pic_url?: string | null;
  title: string;
  description: string;
  category: string;
  visibility: "ALL" | "BATCHES";
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  published_at: string | null;
  created_at: string;
  batch_ids: string[];
  attachments: Attachment[];
  like_count: number;
  comment_count: number;
  is_liked: boolean;
};

type BatchOption = {
  id: string;
  name: string;
};

const CATEGORIES = [
  ["JOB_OPPORTUNITIES", "Job Opportunities"],
  ["INTERNSHIPS", "Internships"],
  ["CAREER_GUIDANCE", "Career Guidance"],
  ["STUDY_MATERIALS", "Study Materials"],
  ["CERTIFICATIONS", "Certifications"],
  ["WORKSHOPS_EVENTS", "Workshops & Events"],
  ["TECHNICAL_UPDATES", "Technical Updates"],
  ["COLLEGE_ANNOUNCEMENTS", "College Announcements"],
  ["OTHER", "Other"],
] as const;

const categoryLabel = (value: string) =>
  CATEGORIES.find(([key]) => key === value)?.[1] ?? value;

const CARD_STYLE =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]";

const CATEGORY_STYLES: Record<
  string,
  { bar: string; chip: string; tile: string; dot: string }
> = {
  JOB_OPPORTUNITIES: {
    bar: "from-blue-500 to-sky-400",
    chip: "bg-blue-50 text-blue-700 ring-blue-200",
    tile: "bg-blue-50 text-blue-600 ring-blue-100",
    dot: "bg-blue-500",
  },
  INTERNSHIPS: {
    bar: "from-indigo-500 to-blue-400",
    chip: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    tile: "bg-indigo-50 text-indigo-600 ring-indigo-100",
    dot: "bg-indigo-500",
  },
  CAREER_GUIDANCE: {
    bar: "from-violet-500 to-fuchsia-400",
    chip: "bg-violet-50 text-violet-700 ring-violet-200",
    tile: "bg-violet-50 text-violet-600 ring-violet-100",
    dot: "bg-violet-500",
  },
  STUDY_MATERIALS: {
    bar: "from-emerald-500 to-teal-400",
    chip: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    tile: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    dot: "bg-emerald-500",
  },
  CERTIFICATIONS: {
    bar: "from-amber-500 to-orange-400",
    chip: "bg-amber-50 text-amber-700 ring-amber-200",
    tile: "bg-amber-50 text-amber-600 ring-amber-100",
    dot: "bg-amber-500",
  },
  WORKSHOPS_EVENTS: {
    bar: "from-rose-500 to-pink-400",
    chip: "bg-rose-50 text-rose-700 ring-rose-200",
    tile: "bg-rose-50 text-rose-600 ring-rose-100",
    dot: "bg-rose-500",
  },
  TECHNICAL_UPDATES: {
    bar: "from-sky-500 to-cyan-400",
    chip: "bg-sky-50 text-sky-700 ring-sky-200",
    tile: "bg-sky-50 text-sky-600 ring-sky-100",
    dot: "bg-sky-500",
  },
  COLLEGE_ANNOUNCEMENTS: {
    bar: "from-teal-500 to-emerald-400",
    chip: "bg-teal-50 text-teal-700 ring-teal-200",
    tile: "bg-teal-50 text-teal-600 ring-teal-100",
    dot: "bg-teal-500",
  },
  OTHER: {
    bar: "from-slate-400 to-slate-500",
    chip: "bg-slate-100 text-slate-700 ring-slate-200",
    tile: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
  },
};

const categoryStyle = (value: string) =>
  CATEGORY_STYLES[value] ?? CATEGORY_STYLES.OTHER;

function CategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: string;
  className?: string;
}) {
  const paths: Record<string, React.ReactNode> = {
    JOB_OPPORTUNITIES: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
      </>
    ),
    INTERNSHIPS: (
      <>
        <path d="m2 8 10-5 10 5-10 5L2 8Z" />
        <path d="M6 10v6c3.5 3 8.5 3 12 0v-6" />
      </>
    ),
    CAREER_GUIDANCE: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
      </>
    ),
    STUDY_MATERIALS: (
      <>
        <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
        <path d="M4 19a2 2 0 0 1 2-2h13" />
      </>
    ),
    CERTIFICATIONS: (
      <>
        <circle cx="12" cy="9" r="6" />
        <path d="M8.5 14 7 22l5-3 5 3-1.5-8" />
      </>
    ),
    WORKSHOPS_EVENTS: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    TECHNICAL_UPDATES: <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />,
    COLLEGE_ANNOUNCEMENTS: (
      <>
        <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" />
        <path d="M15 9a4 4 0 0 1 0 6" />
      </>
    ),
    OTHER: (
      <>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </>
    ),
  };

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[category] ?? paths.OTHER}
    </svg>
  );
}

function formatDate(value: string | null) {
  if (!value) return "Not published";
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readError(response: Response) {
  try {
    const data = await response.json();
    return data.detail || data.message || "Something went wrong.";
  } catch {
    return "Something went wrong. Please try again.";
  }
}

export default function CommunityFeed({ role }: { role: Role }) {
  const router = useRouter();
  const isManager = role === "SUPER_ADMIN" || role === "FACULTY";

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState(
    isManager ? "ALL" : "PUBLISHED"
  );

  const [showComposer, setShowComposer] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("CAREER_GUIDANCE");
  const [visibility, setVisibility] = useState<"ALL" | "BATCHES">("ALL");
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [batchError, setBatchError] = useState("");

  const [expandedComments, setExpandedComments] = useState<string[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, Comment[]>
  >({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {}
  );
  const [replyTargets, setReplyTargets] = useState<Record<string, string>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [commentLoading, setCommentLoading] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: "1",
        page_size: "50",
      });

      if (categoryFilter !== "ALL") {
        params.set("category", categoryFilter);
      }

      if (isManager && statusFilter !== "ALL") {
        params.set("status_filter", statusFilter);
      }

      const response = await fetch(`/api/community/posts?${params}`, {
        cache: "no-store",
      });

      if (!response.ok) throw new Error(await readError(response));

      const data = await response.json();
      setPosts(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load posts.");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, isManager, statusFilter]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    if (!isManager) return;

    let cancelled = false;

    async function loadBatches() {
      try {
        const endpoint =
          role === "SUPER_ADMIN"
            ? "/api/admin/batches"
            : "/api/faculty/me/assignments";

        const response = await fetch(endpoint, { cache: "no-store" });

        if (!response.ok) {
          throw new Error(await readError(response));
        }

        const data = await response.json();

        const source = Array.isArray(data)
          ? data
          : data.items ?? data.assignments ?? data.batches ?? [];

        const normalized: BatchOption[] = source
          .map((item: Record<string, unknown>) => {
            const batch =
              (item.batch as Record<string, unknown> | undefined) ?? item;

            const id = String(batch.id ?? batch.batch_id ?? "");
            const name = String(
              batch.name ??
                batch.batch_name ??
                batch.title ??
                "Batch"
            );

            return { id, name };
          })
          .filter((item: BatchOption) => item.id);

        if (!cancelled) setBatches(normalized);
      } catch (err) {
        if (!cancelled) {
          setBatchError(
            err instanceof Error ? err.message : "Unable to load batches."
          );
        }
      }
    }

    loadBatches();

    return () => {
      cancelled = true;
    };
  }, [isManager, role]);

  function resetComposer() {
    setTitle("");
    setDescription("");
    setCategory("CAREER_GUIDANCE");
    setVisibility("ALL");
    setSelectedBatchIds([]);
    setPublishImmediately(true);
    setSelectedFiles([]);
    setShowComposer(false);
  }

  function toggleBatch(id: string) {
    setSelectedBatchIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  async function createPost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim() || !description.trim()) {
      setError("Enter both a title and a description.");
      return;
    }

    if (visibility === "BATCHES" && selectedBatchIds.length === 0) {
      setError("Select at least one batch.");
      return;
    }

    if (selectedFiles.length > 5) {
      setError("Maximum 5 attachments are allowed.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          visibility,
          batch_ids: visibility === "BATCHES" ? selectedBatchIds : [],
          status: "DRAFT",
        }),
      });

      if (!response.ok) throw new Error(await readError(response));

      const post: Post = await response.json();

      if (selectedFiles.length > 0) {
        const formData = new FormData();
        selectedFiles.forEach((file) => formData.append("files", file));

        const uploadResponse = await fetch(
          `/api/community/posts/${post.id}/attachments`,
          {
            method: "POST",
            body: formData,
          }
        );

        if (!uploadResponse.ok) {
          throw new Error(
            `Post saved as draft, but attachment upload failed: ${await readError(uploadResponse)}`
          );
        }
      }

      if (publishImmediately) {
        const publishResponse = await fetch(
          `/api/community/posts/${post.id}/publish`,
          { method: "POST" }
        );

        if (!publishResponse.ok) {
          throw new Error(
            `Post saved as draft, but publishing failed: ${await readError(publishResponse)}`
          );
        }
      }

      setNotice(
        publishImmediately
          ? "Your post has been published successfully."
          : "Your post has been saved as a draft."
      );

      resetComposer();
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create post.");
    } finally {
      setSaving(false);
    }
  }

  async function publishPost(postId: string) {
    setError("");
    try {
      const response = await fetch(
        `/api/community/posts/${postId}/publish`,
        { method: "POST" }
      );

      if (!response.ok) throw new Error(await readError(response));

      setNotice("Post published successfully.");
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to publish post.");
    }
  }

  async function archivePost(postId: string) {
    if (!window.confirm("Are you sure you want to archive this post?")) return;

    try {
      const response = await fetch(
        `/api/community/posts/${postId}/archive`,
        { method: "POST" }
      );

      if (!response.ok) throw new Error(await readError(response));

      setNotice("Post archived.");
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to archive post.");
    }
  }

  async function deletePost(postId: string) {
    if (!window.confirm("Permanently delete this post?")) return;

    try {
      const response = await fetch(`/api/community/posts/${postId}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error(await readError(response));

      setNotice("Post deleted.");
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete post.");
    }
  }

  async function toggleLike(postId: string) {
    try {
      const response = await fetch(
        `/api/community/posts/${postId}/like`,
        { method: "POST" }
      );

      if (!response.ok) throw new Error(await readError(response));

      const result = await response.json();

      setPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? {
                ...post,
                is_liked: result.is_liked,
                like_count: result.like_count,
              }
            : post
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update like.");
    }
  }

  async function loadComments(postId: string) {
    setCommentLoading(postId);

    try {
      const response = await fetch(
        `/api/community/posts/${postId}/comments?page=1&page_size=50`,
        { cache: "no-store" }
      );

      if (!response.ok) throw new Error(await readError(response));

      const data = await response.json();

      setCommentsByPost((current) => ({
        ...current,
        [postId]: data.items ?? [],
      }));

      setExpandedComments((current) =>
        current.includes(postId) ? current : [...current, postId]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load comments.");
    } finally {
      setCommentLoading(null);
    }
  }

  async function submitComment(postId: string, parentId?: string) {
    const content = parentId
      ? replyDrafts[parentId]?.trim()
      : commentDrafts[postId]?.trim();

    if (!content) return;

    try {
      const response = await fetch(
        `/api/community/posts/${postId}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content,
            parent_comment_id: parentId ?? null,
          }),
        }
      );

      if (!response.ok) throw new Error(await readError(response));

      if (parentId) {
        setReplyDrafts((current) => ({ ...current, [parentId]: "" }));
        setReplyTargets((current) => {
          const next = { ...current };
          delete next[postId];
          return next;
        });
      } else {
        setCommentDrafts((current) => ({ ...current, [postId]: "" }));
      }

      await loadComments(postId);
      setPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? { ...post, comment_count: post.comment_count + 1 }
            : post
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add comment.");
    }
  }

  async function downloadAttachment(attachment: Attachment) {
    try {
      const response = await fetch(
        `/api/community/attachments/${attachment.id}/download`
      );

      if (!response.ok) throw new Error(await readError(response));

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = attachment.original_filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    }
  }

  const categoryMix = CATEGORIES.map(([value, label]) => ({
    value,
    label,
    count: posts.filter((post) => post.category === value).length,
  })).filter((item) => item.count > 0);

  const topPosts = [...posts]
    .filter(
      (post) =>
        post.status === "PUBLISHED" &&
        (post.like_count || 0) + (post.comment_count || 0) > 0
    )
    .sort(
      (a, b) =>
        (b.like_count || 0) +
        (b.comment_count || 0) -
        ((a.like_count || 0) + (a.comment_count || 0))
    )
    .slice(0, 3);

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] px-4 py-6 text-[#17243a] antialiased sm:px-6 lg:px-8">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>
      <div className="mx-auto max-w-6xl">
        <div className="k-rise relative mb-7 flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#1e1b4b] via-[#3730a3] to-[#6366f1] p-6 text-white shadow-[0_30px_60px_-30px_rgba(55,48,163,0.7)] sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]"
          />
          <div className="relative max-w-xl">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-indigo-200">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-300 shadow-[0_0_8px_rgba(165,180,252,0.9)]" />
              Knowletive · Community
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-[-0.04em] sm:text-4xl">
              Community Feed
            </h1>
            <p className="mt-2 text-sm leading-6 text-indigo-100/90">
              {role === "STUDENT"
                ? "Discover opportunities, updates and learning resources."
                : "Share updates, opportunities and resources with students."}
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              {[
                { label: "Posts", value: posts.length },
                {
                  label: "Likes",
                  value: posts.reduce((sum, p) => sum + (p.like_count || 0), 0),
                },
                {
                  label: "Comments",
                  value: posts.reduce((sum, p) => sum + (p.comment_count || 0), 0),
                },
              ].map((chip) => (
                <div
                  key={chip.label}
                  className="min-w-[96px] rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 backdrop-blur-sm"
                >
                  <div className="text-xl font-bold tracking-[-0.04em]">
                    {chip.value}
                  </div>
                  <div className="mt-0.5 text-[10px] font-semibold tracking-[0.14em] text-indigo-100/80">
                    {chip.label.toUpperCase()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                router.push(
                  role === "SUPER_ADMIN"
                    ? "/super-admin/dashboard"
                    : role === "FACULTY"
                      ? "/faculty/dashboard"
                      : "/student/dashboard"
                )
              }
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/10 backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="m3 10 9-7 9 7" />
                <path d="M5 9v11h14V9M9 20v-7h6v7" />
              </svg>
              Go to Dashboard
            </button>

            {isManager && (
              <button
                type="button"
                onClick={() => setShowComposer((value) => !value)}
                className="relative rounded-xl bg-white px-5 py-3 text-sm font-semibold text-indigo-700 shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-50"
              >
                {showComposer ? "Close composer" : "+ Create post"}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="k-fade mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
            {error}
            <button
              onClick={() => setError("")}
              className="ml-3 font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div className="k-fade mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 shadow-sm">
            {notice}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
        {showComposer && isManager && (
          <form
            onSubmit={createPost}
            className="k-rise mb-6 p-5 sm:p-7 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">Create community post</h2>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                New post
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Post title
                </span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={200}
                  required
                  placeholder="Enter an informative title"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Category
                </span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                >
                  {CATEGORIES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Who can see this post?
                </span>
                <select
                  value={visibility}
                  onChange={(event) =>
                    setVisibility(event.target.value as "ALL" | "BATCHES")
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                >
                  <option value="ALL">All active students</option>
                  <option value="BATCHES">Selected batches</option>
                </select>
              </label>

              {visibility === "BATCHES" && (
                <div className="sm:col-span-2">
                  <div className="mb-2 text-sm font-semibold">
                    Select batches
                  </div>

                  {batchError && (
                    <p className="mb-2 text-xs text-red-600">{batchError}</p>
                  )}

                  {batches.length === 0 ? (
                    <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                      No assigned batches are available. Check your batch
                      access and try again.
                    </p>
                  ) : (
                    <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:grid-cols-2">
                      {batches.map((batch) => (
                        <label
                          key={batch.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm transition hover:bg-blue-50"
                        >
                          <input
                            type="checkbox"
                            checked={selectedBatchIds.includes(batch.id)}
                            onChange={() => toggleBatch(batch.id)}
                            className="h-4 w-4 accent-blue-600"
                          />
                          {batch.name}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Description
                </span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  required
                  rows={5}
                  placeholder="Write the details of your announcement..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 resize-y"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Images and attachments
                </span>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar"
                  onChange={(event) =>
                    setSelectedFiles(Array.from(event.target.files ?? []))
                  }
                  className="block w-full cursor-pointer rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-4 text-sm transition hover:border-blue-300 hover:bg-blue-50/40 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-gradient-to-r file:from-blue-600 file:to-blue-500 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                />
                <span className="mt-1 block text-xs text-slate-500">
                  Maximum 5 files, 10 MB per file.
                </span>
                {selectedFiles.length > 0 && (
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    {selectedFiles.map((file) => (
                      <div key={`${file.name}-${file.size}`}>
                        {file.name} · {formatSize(file.size)}
                      </div>
                    ))}
                  </div>
                )}
              </label>
            </div>

            <label className="mt-5 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(event) =>
                  setPublishImmediately(event.target.checked)
                }
                className="h-4 w-4 accent-blue-600"
              />
              Publish immediately after saving
            </label>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={resetComposer}
                disabled={saving}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl px-6 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30"
              >
                {saving ? "Saving..." : publishImmediately ? "Publish post" : "Save draft"}
              </button>
            </div>
          </form>
        )}

        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="-mx-1 flex w-full gap-2 overflow-x-auto px-1 pb-1">
            {([["ALL", "All"], ...CATEGORIES] as readonly (readonly [string, string])[]).map(
              ([value, label]) => {
                const active = categoryFilter === value;

                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setCategoryFilter(value)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                      active
                        ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25"
                        : "border border-slate-200 bg-white text-slate-600 shadow-sm hover:border-blue-200 hover:text-blue-700"
                    }`}
                  >
                    {value !== "ALL" && (
                      <CategoryIcon category={value} className="h-3.5 w-3.5" />
                    )}
                    {label}
                  </button>
                );
              }
            )}
          </div>


          {isManager && (
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            >
              <option value="ALL">All posts</option>
              <option value="DRAFT">Drafts</option>
              <option value="PUBLISHED">Published</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          )}

          <button
            onClick={loadPosts}
            className="ml-auto rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
          >
            ↻ Refresh
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] p-12 text-center text-sm text-slate-500">
            Loading community posts...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] px-6 py-16 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-2xl text-blue-600">
              ✦
            </div>
            <h2 className="mt-4 font-bold">No community posts yet</h2>
            <p className="mt-1 text-sm text-slate-500">
              {isManager
                ? "Create your first post to share an update with students."
                : "New announcements and learning resources will appear here."}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {posts.map((post) => {
              const commentsOpen = expandedComments.includes(post.id);
              const comments = commentsByPost[post.id] ?? [];
              const theme = categoryStyle(post.category);

              return (
                <article
                  key={post.id}
                  id={`community-post-${post.id}`}
                  className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.3)]"
                >
                  <div
                    aria-hidden="true"
                    className={`h-1.5 bg-gradient-to-r ${theme.bar}`}
                  />
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          src={post.author_profile_pic_url}
                          name={post.author_name || "K"}
                          size="md"
                          className="ring-1 ring-slate-200 shadow-sm"
                          fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 text-base font-bold text-white shadow-sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold">
                            {post.author_name}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {formatDate(post.published_at ?? post.created_at)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${theme.chip}`}
                        >
                          <CategoryIcon category={post.category} className="h-3.5 w-3.5" />
                          {categoryLabel(post.category)}
                        </span>
                        {isManager && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
                              post.status === "PUBLISHED"
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : post.status === "DRAFT"
                                  ? "bg-amber-50 text-amber-700 ring-amber-200"
                                  : "bg-slate-100 text-slate-600 ring-slate-200"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                post.status === "PUBLISHED"
                                  ? "bg-emerald-500"
                                  : post.status === "DRAFT"
                                    ? "bg-amber-500"
                                    : "bg-slate-400"
                              }`}
                            />
                            {post.status}
                          </span>
                        )}
                      </div>
                    </div>

                    <h2 className="mt-5 text-lg font-bold tracking-[-0.02em] text-slate-900 sm:text-xl">
                      {post.title}
                    </h2>

                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                      {post.description}
                    </p>

                    {post.attachments?.some(
                      (attachment) =>
                        attachment.attachment_type === "IMAGE" ||
                        attachment.content_type?.startsWith("image/")
                    ) && (
                      <div className="mt-5 space-y-4">
                        {post.attachments
                          .filter(
                            (attachment) =>
                              attachment.attachment_type === "IMAGE" ||
                              attachment.content_type?.startsWith("image/")
                          )
                          .map((attachment) => (
                            <figure
                              key={attachment.id}
                              className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 ring-1 ring-black/5"
                            >
                              <img
                                src={`/api/community/attachments/${attachment.id}/preview`}
                                alt={attachment.original_filename}
                                loading="lazy"
                                decoding="async"
                                className="block h-auto max-h-[720px] min-h-[180px] w-full bg-slate-100 object-contain"
                              />
                              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2">
                                <span className="min-w-0 truncate text-xs text-slate-600">
                                  {attachment.original_filename}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => downloadAttachment(attachment)}
                                  className="shrink-0 text-xs font-semibold text-blue-600 hover:text-blue-700"
                                >
                                  Download image
                                </button>
                              </figcaption>
                            </figure>
                          ))}
                      </div>
                    )}

                    {post.attachments?.some(
                      (attachment) =>
                        attachment.attachment_type !== "IMAGE" &&
                        !attachment.content_type?.startsWith("image/")
                    ) && (
                      <div className="mt-5 grid gap-2 sm:grid-cols-2">
                        {post.attachments
                          .filter(
                            (attachment) =>
                              attachment.attachment_type !== "IMAGE" &&
                              !attachment.content_type?.startsWith("image/")
                          )
                          .map((attachment) => (
                            <button
                              key={attachment.id}
                              type="button"
                              onClick={() => downloadAttachment(attachment)}
                              className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50"
                            >
                              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-lg ring-1 ring-blue-100">
                                📎
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-semibold text-slate-800">
                                  {attachment.original_filename}
                                </span>
                                <span className="mt-1 block text-[10px] text-slate-500">
                                  {formatSize(attachment.file_size)} · Download
                                </span>
                              </span>
                            </button>
                          ))}
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                      {post.status === "PUBLISHED" && (
                        <>
                          <button
                            onClick={() => toggleLike(post.id)}
                            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                              post.is_liked
                                ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                                : "text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {post.is_liked ? "♥ Liked" : "♡ Like"} · {post.like_count}
                          </button>

                          <button
                            onClick={() =>
                              commentsOpen
                                ? setExpandedComments((current) =>
                                    current.filter((id) => id !== post.id)
                                  )
                                : loadComments(post.id)
                            }
                            className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
                          >
                            ◷ Comments · {post.comment_count}
                          </button>
                        </>
                      )}

                      {isManager && (
                        <div className="ml-auto flex flex-wrap gap-2">
                          {post.status === "DRAFT" && (
                            <button
                              onClick={() => publishPost(post.id)}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-700"
                            >
                              Publish
                            </button>
                          )}
                          {post.status === "PUBLISHED" && (
                            <button
                              onClick={() => archivePost(post.id)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                            >
                              Archive
                            </button>
                          )}
                          <button
                            onClick={() => deletePost(post.id)}
                            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>

                    {commentsOpen && (
                      <div className="mt-4 border-t border-slate-100 pt-4">
                        <h3 className="mb-3 text-sm font-bold">Discussion</h3>

                        {commentLoading === post.id ? (
                          <p className="text-sm text-slate-500">Loading comments...</p>
                        ) : comments.length === 0 ? (
                          <p className="mb-3 text-sm text-slate-500">
                            No comments yet. Start the discussion.
                          </p>
                        ) : (
                          <div className="space-y-4">
                            {comments.map((comment) => (
                              <div key={comment.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                                <div className="flex items-center gap-2 text-xs font-bold">
                                  <UserAvatar
                                    src={comment.user_profile_pic_url}
                                    name={comment.user_name}
                                    size="xs"
                                    fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                                  />
                                  <span>{comment.user_name}</span>
                                </div>
                                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                                  {comment.content}
                                </p>

                                <button
                                  onClick={() =>
                                    setReplyTargets((current) => ({
                                      ...current,
                                      [post.id]: current[post.id] === comment.id ? "" : comment.id,
                                    }))
                                  }
                                  className="mt-2 text-xs font-semibold text-blue-600 hover:underline"
                                >
                                  Reply
                                </button>

                                {comment.replies?.map((reply) => (
                                  <div
                                    key={reply.id}
                                    className="ml-5 mt-3 border-l-2 border-blue-100 pl-3"
                                  >
                                    <div className="flex items-center gap-2 text-xs font-bold">
                                      <UserAvatar
                                        src={reply.user_profile_pic_url}
                                        name={reply.user_name}
                                        sizeClass="h-5 w-5 text-[10px]"
                                        fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                                      />
                                      <span>{reply.user_name}</span>
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                                      {reply.content}
                                    </p>
                                  </div>
                                ))}

                                {replyTargets[post.id] === comment.id && (
                                  <div className="mt-3 flex gap-2">
                                    <input
                                      value={replyDrafts[comment.id] ?? ""}
                                      onChange={(event) =>
                                        setReplyDrafts((current) => ({
                                          ...current,
                                          [comment.id]: event.target.value,
                                        }))
                                      }
                                      placeholder="Write a reply..."
                                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                                    />
                                    <button
                                      onClick={() => submitComment(post.id, comment.id)}
                                      className="rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:shadow-md"
                                    >
                                      Reply
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-4 flex gap-2">
                          <input
                            value={commentDrafts[post.id] ?? ""}
                            onChange={(event) =>
                              setCommentDrafts((current) => ({
                                ...current,
                                [post.id]: event.target.value,
                              }))
                            }
                            placeholder="Write a comment..."
                            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                          />
                          <button
                            onClick={() => submitComment(post.id)}
                            className="rounded-xl px-4 py-3 text-sm font-semibold transition duration-200 bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30"
                          >
                            Send
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        </div>

        {/* SIDEBAR */}
        <aside className="space-y-5 lg:sticky lg:top-6">
          {categoryMix.length > 0 && (
            <section className={`${CARD_STYLE} k-rise p-5`}>
              <h3 className="font-bold tracking-tight text-slate-900">
                Category mix
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Posts currently in view, by category.
              </p>

              <div className="mt-4 space-y-3.5">
                {categoryMix.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setCategoryFilter(item.value)}
                    className="group block w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-slate-700 transition group-hover:text-blue-700">
                        <span
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ring-1 ${categoryStyle(item.value).tile}`}
                        >
                          <CategoryIcon category={item.value} className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="font-bold text-slate-900">{item.count}</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${categoryStyle(item.value).bar} transition-[width] duration-700`}
                        style={{ width: `${(item.count / posts.length) * 100}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {topPosts.length > 0 && (
            <section className={`${CARD_STYLE} k-rise p-5`}>
              <h3 className="font-bold tracking-tight text-slate-900">
                Most engaging
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Top posts by likes and comments.
              </p>

              <div className="mt-4 space-y-2">
                {topPosts.map((post, index) => (
                  <a
                    key={post.id}
                    href={`#community-post-${post.id}`}
                    className="flex items-start gap-3 rounded-xl border border-transparent p-2.5 transition hover:border-blue-100 hover:bg-blue-50/50"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 text-xs font-bold text-white shadow-sm shadow-blue-600/25">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 block text-sm font-semibold leading-snug text-slate-800">
                        {post.title}
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-500">
                        ♥ {post.like_count || 0} · ◷ {post.comment_count || 0}
                      </span>
                    </span>
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="k-rise relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e1b4b] via-[#3730a3] to-[#6366f1] p-5 text-white shadow-[0_20px_40px_-24px_rgba(55,48,163,0.7)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border border-white/15 shadow-[0_0_0_24px_rgba(255,255,255,0.05)]"
            />
            <h3 className="relative font-bold tracking-tight">
              Community guidelines
            </h3>
            <p className="relative mt-2 text-xs leading-5 text-indigo-100/90">
              Keep posts respectful, relevant and helpful. Share what you know,
              ask thoughtful questions and support one another.
            </p>
          </section>
        </aside>
        </div>
      </div>
    </main>
  );
}