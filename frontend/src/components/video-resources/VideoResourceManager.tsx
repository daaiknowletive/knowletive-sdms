"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import VideoPlayerModal from "@/components/video-resources/VideoPlayerModal";
import VideoThumbnailPreview from "@/components/video-resources/VideoThumbnailPreview";
import {
  PLATFORM_LABELS,
  formatVideoDate,
  getSafeExternalHref,
  readApiResponse,
  type VideoPreviewParseResponse,
  type VideoResourceItem,
  type VideoResourceListResponse,
  type VideoStatus,
  type VideoTargetOptionsResponse,
  type VideoTargetScope,
} from "@/components/video-resources/videoResourceTypes";

interface VideoResourceManagerProps {
  role: "FACULTY" | "SUPER_ADMIN";
}

interface FormState {
  title: string;
  description: string;
  video_url: string;
  thumbnail_url: string;
  category: string;
  customCategory: string;
  target_scope: VideoTargetScope;
  batch_ids: string[];
  student_ids: string[];
  status: VideoStatus;
}

const INITIAL_FORM: FormState = {
  title: "",
  description: "",
  video_url: "",
  thumbnail_url: "",
  category: "Python",
  customCategory: "",
  target_scope: "ALL",
  batch_ids: [],
  student_ids: [],
  status: "PUBLISHED",
};

const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;
const ALLOWED_THUMBNAIL_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100";

const LABEL_CLASS = "mb-1.5 block text-xs font-semibold text-slate-600";

export default function VideoResourceManager({
  role,
}: VideoResourceManagerProps) {
  const [videos, setVideos] = useState<VideoResourceItem[]>([]);
  const [categories, setCategories] = useState<string[]>([
    "Python",
    "Django",
    "React",
    "Data Analytics",
    "Web Development",
    "Spoken English",
    "SQL",
    "Career & Placement",
    "General",
  ]);
  const [options, setOptions] = useState<VideoTargetOptionsResponse>({
    batches: [],
    students: [],
    categories: [],
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingVideo, setEditingVideo] = useState<VideoResourceItem | null>(null);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [previewInfo, setPreviewInfo] = useState<VideoPreviewParseResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [thumbnailUploading, setThumbnailUploading] = useState<boolean>(false);
  const [thumbnailUploadError, setThumbnailUploadError] = useState<string | null>(null);
  const [showThumbnailUrlInput, setShowThumbnailUrlInput] = useState<boolean>(false);
  const thumbFileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetSearch, setTargetSearch] = useState<string>("");

  const [playerVideo, setPlayerVideo] = useState<VideoResourceItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [listRes, optRes] = await Promise.all([
        fetch("/api/video-resources/manage", { cache: "no-store" }),
        fetch("/api/video-resources/target-options", { cache: "no-store" }),
      ]);
      const [listData, optData] = await Promise.all([
        readApiResponse<VideoResourceListResponse>(listRes),
        readApiResponse<VideoTargetOptionsResponse>(optRes),
      ]);
      setVideos(listData.items ?? []);
      if (listData.categories?.length) {
        setCategories(listData.categories);
      }
      setOptions(optData);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load video resources."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [listRes, optRes] = await Promise.all([
          fetch("/api/video-resources/manage", { cache: "no-store" }),
          fetch("/api/video-resources/target-options", { cache: "no-store" }),
        ]);
        const [listData, optData] = await Promise.all([
          readApiResponse<VideoResourceListResponse>(listRes),
          readApiResponse<VideoTargetOptionsResponse>(optRes),
        ]);
        if (!active) return;
        setVideos(listData.items ?? []);
        if (listData.categories?.length) {
          setCategories(listData.categories);
        }
        setOptions(optData);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load video resources."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const parsePreviewUrl = useCallback(async (rawUrl: string) => {
    const cleaned = rawUrl.trim();
    if (!cleaned || (!cleaned.startsWith("http://") && !cleaned.startsWith("https://"))) {
      setPreviewInfo(null);
      setPreviewError(null);
      return;
    }

    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await fetch("/api/video-resources/parse-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_url: cleaned }),
      });
      const data = await readApiResponse<VideoPreviewParseResponse>(res);
      setPreviewInfo(data);
    } catch (err) {
      setPreviewInfo(null);
      setPreviewError(
        err instanceof Error ? err.message : "Could not parse video URL."
      );
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  const openCreateModal = useCallback(() => {
    setEditingVideo(null);
    setForm({
      ...INITIAL_FORM,
      category: options.categories[0] || categories[0] || "Python",
    });
    setFormError(null);
    setPreviewInfo(null);
    setPreviewError(null);
    setThumbnailUploadError(null);
    setShowThumbnailUrlInput(false);
    setTargetSearch("");
    setIsModalOpen(true);
  }, [options.categories, categories]);

  const openEditModal = useCallback(
    (video: VideoResourceItem) => {
      const presetList = options.categories.length ? options.categories : categories;
      const isPreset = presetList.some(
        (cat) => cat.toLowerCase() === video.category.toLowerCase()
      );
      setEditingVideo(video);
      setForm({
        title: video.title,
        description: video.description || "",
        video_url: video.video_url,
        thumbnail_url: video.thumbnail_url || "",
        category: isPreset ? video.category : "__CUSTOM__",
        customCategory: isPreset ? "" : video.category,
        target_scope: video.target_scope,
        batch_ids: [...video.batch_ids],
        student_ids: [...video.student_ids],
        status: video.status,
      });
      setPreviewInfo({
        video_url: video.video_url,
        platform: video.platform,
        embed_url: video.embed_url,
        thumbnail_url: video.thumbnail_url,
      });
      setFormError(null);
      setPreviewError(null);
      setThumbnailUploadError(null);
      setShowThumbnailUrlInput(false);
      setTargetSearch("");
      setIsModalOpen(true);
    },
    [options.categories, categories]
  );

  const handleThumbnailUpload = useCallback(async (file: File) => {
    setThumbnailUploadError(null);
    const ext = file.name.toLowerCase().split(".").pop() || "";
    const validType =
      ALLOWED_THUMBNAIL_TYPES.has(file.type.toLowerCase()) ||
      ["jpg", "jpeg", "png", "webp"].includes(ext);

    if (!validType) {
      setThumbnailUploadError("Please select a JPG, PNG, or WEBP image file.");
      return;
    }
    if (file.size > MAX_THUMBNAIL_BYTES) {
      setThumbnailUploadError("Thumbnail image must be 5 MB or smaller.");
      return;
    }

    setThumbnailUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/video-resources/thumbnail-upload", {
        method: "POST",
        body: formData,
      });
      const data = await readApiResponse<{ message: string; thumbnail_url: string }>(res);
      setForm((prev) => ({ ...prev, thumbnail_url: data.thumbnail_url }));
    } catch (err) {
      setThumbnailUploadError(
        err instanceof Error ? err.message : "Could not upload thumbnail image."
      );
    } finally {
      setThumbnailUploading(false);
    }
  }, []);

  const handleThumbnailDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const file = event.dataTransfer.files?.[0];
      if (file) {
        void handleThumbnailUpload(file);
      }
    },
    [handleThumbnailUpload]
  );

  const toggleSelection = useCallback(
    (field: "batch_ids" | "student_ids", id: string) => {
      setForm((prev) => {
        const exists = prev[field].includes(id);
        return {
          ...prev,
          [field]: exists
            ? prev[field].filter((item) => item !== id)
            : [...prev[field], id],
        };
      });
    },
    []
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const resolvedCategory =
      form.category === "__CUSTOM__" ? form.customCategory.trim() : form.category.trim();

    if (!form.title.trim() || form.title.trim().length < 2) {
      setFormError("Please enter a clear video title.");
      return;
    }
    if (!form.video_url.trim()) {
      setFormError("Please paste a valid video URL.");
      return;
    }
    if (!resolvedCategory) {
      setFormError("Please select or enter a category.");
      return;
    }
    if (form.target_scope === "BATCH" && form.batch_ids.length === 0) {
      setFormError("Select at least one batch for batch-targeted videos.");
      return;
    }
    if (form.target_scope === "STUDENT" && form.student_ids.length === 0) {
      setFormError("Select at least one student for student-targeted videos.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        video_url: form.video_url.trim(),
        thumbnail_url: form.thumbnail_url.trim() || null,
        category: resolvedCategory,
        target_scope: form.target_scope,
        batch_ids: form.target_scope === "BATCH" ? form.batch_ids : [],
        student_ids: form.target_scope === "STUDENT" ? form.student_ids : [],
        status: form.status,
      };

      const res = await fetch(
        editingVideo
          ? `/api/video-resources/${editingVideo.id}`
          : "/api/video-resources",
        {
          method: editingVideo ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      await readApiResponse<VideoResourceItem>(res);

      setIsModalOpen(false);
      setToast(
        editingVideo
          ? "Video resource updated successfully."
          : form.status === "PUBLISHED"
            ? "Video published and shared with selected students."
            : "Video saved as draft."
      );
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not save video resource."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePublish = async (video: VideoResourceItem) => {
    const nextStatus: VideoStatus =
      video.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    try {
      const res = await fetch(`/api/video-resources/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      await readApiResponse<VideoResourceItem>(res);
      setToast(
        nextStatus === "PUBLISHED"
          ? "Video published to students."
          : "Video moved back to draft."
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update publication status."
      );
    }
  };

  const handleDelete = async (videoId: string) => {
    setDeletingId(videoId);
    try {
      const res = await fetch(`/api/video-resources/${videoId}`, {
        method: "DELETE",
      });
      await readApiResponse<{ message: string }>(res);
      setConfirmDeleteId(null);
      setToast("Video resource deleted.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete video.");
    } finally {
      setDeletingId(null);
    }
  };

  const stats = useMemo(() => {
    const total = videos.length;
    const published = videos.filter((v) => v.status === "PUBLISHED").length;
    const drafts = total - published;
    const recent = videos.filter((v) => v.is_new).length;
    return { total, published, drafts, recent };
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return videos.filter((video) => {
      if (
        categoryFilter !== "ALL" &&
        video.category.toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (statusFilter !== "ALL" && video.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        video.title.toLowerCase().includes(term) ||
        (video.description || "").toLowerCase().includes(term) ||
        video.category.toLowerCase().includes(term) ||
        video.faculty_name.toLowerCase().includes(term)
      );
    });
  }, [videos, categoryFilter, statusFilter, searchQuery]);

  const filteredBatches = useMemo(() => {
    const term = targetSearch.trim().toLowerCase();
    if (!term) return options.batches;
    return options.batches.filter(
      (b) =>
        b.name.toLowerCase().includes(term) ||
        (b.code || "").toLowerCase().includes(term)
    );
  }, [options.batches, targetSearch]);

  const filteredStudents = useMemo(() => {
    const term = targetSearch.trim().toLowerCase();
    if (!term) return options.students;
    return options.students.filter(
      (s) =>
        s.full_name.toLowerCase().includes(term) ||
        (s.student_code || "").toLowerCase().includes(term) ||
        (s.batch_name || "").toLowerCase().includes(term)
    );
  }, [options.students, targetSearch]);

  const categoryChoices = useMemo(() => {
    const combined = [...options.categories, ...categories];
    return Array.from(new Set(combined));
  }, [options.categories, categories]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_24px_50px_-28px_rgba(29,78,216,0.75)] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full border border-white/15 bg-white/5"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold tracking-[0.16em] text-sky-100">
              {role === "SUPER_ADMIN" ? "SUPER ADMIN VIDEO HUB" : "FACULTY VIDEO STUDIO"}
            </span>
            <h2 className="mt-3 font-[family-name:var(--font-brand)] text-2xl font-bold tracking-tight sm:text-3xl">
              Learning Resources &amp; Video Updates
            </h2>
            <p className="mt-1.5 text-sm text-blue-100/90">
              Share YouTube tutorials, Shorts, Google Drive recordings, Vimeo classes, and video links directly to Student Dashboards.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-blue-700 shadow-xl shadow-blue-950/25 transition hover:-translate-y-0.5 hover:bg-blue-50"
          >
            + Post New Video
          </button>
        </div>

        {/* Summary Stats */}
        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Total Posts", value: stats.total },
            { label: "Published", value: stats.published },
            { label: "Drafts", value: stats.drafts },
            { label: "Recent (7 Days)", value: stats.recent },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm"
            >
              <div className="text-[10px] font-bold tracking-wider text-blue-100/80 uppercase">
                {stat.label}
              </div>
              <div className="mt-1 text-xl font-bold text-white">{stat.value}</div>
            </div>
          ))}
        </div>
      </section>

      {toast && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-bold text-emerald-700 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadData}
            className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className={LABEL_CLASS}>Search Videos</label>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, description, category, or faculty..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="ALL">All Categories</option>
              {categoryChoices.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL_CLASS}>Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="ALL">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
            </select>
          </div>
        </div>
      </section>

      {/* Video List */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="animate-pulse overflow-hidden rounded-3xl border border-slate-200 bg-white"
            >
              <div className="aspect-video bg-slate-200" />
              <div className="space-y-3 p-5">
                <div className="h-4 w-24 rounded-full bg-slate-200" />
                <div className="h-5 w-3/4 rounded bg-slate-200" />
                <div className="h-4 w-full rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <h3 className="font-[family-name:var(--font-brand)] text-lg font-bold text-slate-900">
            {videos.length === 0
              ? "No learning videos posted yet"
              : "No matching video posts"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {videos.length === 0
              ? "Click '+ Post New Video' to publish your first lecture or tutorial for students."
              : "Adjust your search or category filter to see more videos."}
          </p>
          {videos.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              + Post New Video
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredVideos.map((video) => {
            const externalHref = getSafeExternalHref(video.video_url);
            const audienceLabel =
              video.target_scope === "ALL"
                ? video.posted_by_role === "FACULTY"
                  ? "All Assigned Students"
                  : "All Students"
                : video.target_scope === "BATCH"
                  ? video.batches.length === 1
                    ? video.batches[0].name
                    : `${video.batches.length} Batches`
                  : video.students.length === 1
                    ? video.students[0].full_name
                    : `${video.students.length} Students`;

            return (
              <article
                key={video.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg"
              >
                <VideoThumbnailPreview
                  title={video.title}
                  platform={video.platform}
                  thumbnailUrl={video.thumbnail_url}
                  isNew={video.is_new}
                  onClick={() => setPlayerVideo(video)}
                />

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700 ring-1 ring-blue-100">
                        {video.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${
                          video.status === "PUBLISHED"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-amber-50 text-amber-700 ring-amber-200"
                        }`}
                      >
                        {video.status}
                      </span>
                    </div>

                    <span className="text-[11px] font-medium text-slate-400">
                      {formatVideoDate(video.published_at || video.created_at)}
                    </span>
                  </div>

                  <h4 className="mt-3 line-clamp-2 text-base font-bold text-slate-900">
                    {video.title}
                  </h4>

                  {video.description && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {video.description}
                    </p>
                  )}

                  <div className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Posted by</span>
                      <span className="truncate font-semibold text-slate-800">
                        {video.faculty_name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Audience</span>
                      <span className="truncate font-semibold text-blue-700">
                        {audienceLabel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-auto pt-4">
                    {confirmDeleteId === video.id ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5">
                        <span className="text-xs font-semibold text-red-700">
                          Delete this video?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === video.id}
                            onClick={() => handleDelete(video.id)}
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {deletingId === video.id ? "Deleting..." : "Confirm"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPlayerVideo(video)}
                          className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(video)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(video)}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {video.status === "PUBLISHED" ? "Move to Draft" : "Publish"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(video.id)}
                          className="ml-auto rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
                        >
                          Delete
                        </button>
                        {externalHref && (
                          <a
                            href={externalHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-500 hover:text-blue-700"
                            title="Open Original URL"
                          >
                            ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="font-[family-name:var(--font-brand)] text-lg font-bold text-slate-900">
                  {editingVideo ? "Edit Video Resource" : "Post New Learning Video"}
                </h3>
                <p className="text-xs text-slate-500">
                  Supports YouTube, YouTube Shorts, Google Drive (public link), Vimeo, and direct video links.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-5 overflow-y-auto px-6 py-5"
            >
              {formError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className={LABEL_CLASS}>Video Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g., Python Pandas Data Cleaning Masterclass"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Short Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Summarize what students will learn in this video..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Video URL *</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    value={form.video_url}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, video_url: e.target.value }))
                    }
                    onBlur={(e) => parsePreviewUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... or Google Drive / Vimeo URL"
                    className={INPUT_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => parsePreviewUrl(form.video_url)}
                    disabled={previewLoading}
                    className="shrink-0 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                  >
                    {previewLoading ? "Checking..." : "Detect Preview"}
                  </button>
                </div>
                {previewError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">
                    {previewError}
                  </p>
                )}
              </div>

              {/* Thumbnail Picture Direct Upload + Platform Preview */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Thumbnail Picture
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Click or drop an image directly onto the thumbnail, or leave blank to use auto-detected video thumbnail.
                    </p>
                  </div>

                  {previewInfo && (
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
                        {PLATFORM_LABELS[previewInfo.platform]}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          previewInfo.embed_url
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {previewInfo.embed_url ? "Inline Player" : "External Link"}
                      </span>
                    </div>
                  )}
                </div>

                <input
                  ref={thumbFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) {
                      void handleThumbnailUpload(selected);
                    }
                    e.currentTarget.value = "";
                  }}
                />

                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleThumbnailDrop}
                    className="group/thumbbox relative w-full shrink-0 overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-900 transition hover:border-blue-400 sm:w-64"
                  >
                    <VideoThumbnailPreview
                      title={form.title || "Thumbnail Preview"}
                      platform={previewInfo?.platform || "OTHER"}
                      thumbnailUrl={
                        form.thumbnail_url.trim() || previewInfo?.thumbnail_url || null
                      }
                      onClick={() => thumbFileInputRef.current?.click()}
                      compact
                    />

                    <button
                      type="button"
                      disabled={thumbnailUploading}
                      onClick={() => thumbFileInputRef.current?.click()}
                      className="absolute inset-x-2.5 bottom-2.5 z-30 flex items-center justify-center gap-1.5 rounded-xl bg-slate-950/85 px-3 py-1.5 text-[11px] font-semibold text-white shadow-md ring-1 ring-white/25 backdrop-blur-md transition hover:bg-blue-600 disabled:opacity-70"
                    >
                      {thumbnailUploading
                        ? "Uploading image..."
                        : form.thumbnail_url.trim()
                          ? "Change Thumbnail Image"
                          : "Upload Image"}
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={thumbnailUploading}
                        onClick={() => thumbFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                      >
                        {thumbnailUploading
                          ? "Uploading..."
                          : form.thumbnail_url.trim()
                            ? "Replace Thumbnail Image"
                            : "Choose Image File"}
                      </button>

                      {form.thumbnail_url.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setThumbnailUploadError(null);
                            setForm((p) => ({ ...p, thumbnail_url: "" }));
                          }}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          Use Auto / Remove
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500">
                      JPG, PNG, or WEBP up to 5 MB (preserves original landscape, square, or portrait aspect ratio).
                    </p>

                    {thumbnailUploadError && (
                      <p className="text-xs font-semibold text-red-600">
                        {thumbnailUploadError}
                      </p>
                    )}

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowThumbnailUrlInput((prev) => !prev)}
                        className="text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        {showThumbnailUrlInput
                          ? "Hide image URL field"
                          : "Or paste a thumbnail URL instead"}
                      </button>
                      {showThumbnailUrlInput && (
                        <input
                          type="text"
                          value={form.thumbnail_url}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, thumbnail_url: e.target.value }))
                          }
                          placeholder="https://... (or uploaded thumbnail path)"
                          className={`${INPUT_CLASS} mt-2`}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLASS}>Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  >
                    {categoryChoices.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Custom Category...</option>
                  </select>
                </div>

                <div>
                  <label className={LABEL_CLASS}>Publishing Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        status: e.target.value as VideoStatus,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="PUBLISHED">Publish Immediately</option>
                    <option value="DRAFT">Save as Draft</option>
                  </select>
                </div>
              </div>

              {form.category === "__CUSTOM__" && (
                <div>
                  <label className={LABEL_CLASS}>Custom Category Name *</label>
                  <input
                    type="text"
                    required
                    value={form.customCategory}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, customCategory: e.target.value }))
                    }
                    placeholder="e.g., Interview Prep"
                    className={INPUT_CLASS}
                  />
                </div>
              )}

              {/* Target Audience */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <label className={LABEL_CLASS}>Target Audience *</label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    {
                      value: "ALL" as VideoTargetScope,
                      label:
                        role === "FACULTY"
                          ? "All Assigned Students"
                          : "All Students",
                    },
                    { value: "BATCH" as VideoTargetScope, label: "Specific Batches" },
                    { value: "STUDENT" as VideoTargetScope, label: "Specific Students" },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setForm((p) => ({ ...p, target_scope: item.value }));
                        setTargetSearch("");
                      }}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        form.target_scope === item.value
                          ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                          : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {form.target_scope !== "ALL" && (
                  <div className="mt-3 space-y-2.5">
                    <input
                      type="search"
                      value={targetSearch}
                      onChange={(e) => setTargetSearch(e.target.value)}
                      placeholder={
                        form.target_scope === "BATCH"
                          ? "Filter batches..."
                          : "Filter students by name, ID, or batch..."
                      }
                      className={INPUT_CLASS}
                    />

                    <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5">
                      {form.target_scope === "BATCH" ? (
                        filteredBatches.length === 0 ? (
                          <p className="p-2 text-xs text-slate-400">
                            No eligible batches available.
                          </p>
                        ) : (
                          filteredBatches.map((batch) => {
                            const checked = form.batch_ids.includes(batch.id);
                            return (
                              <label
                                key={batch.id}
                                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-blue-50/60"
                              >
                                <span className="flex items-center gap-2 font-semibold text-slate-800">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      toggleSelection("batch_ids", batch.id)
                                    }
                                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                  />
                                  {batch.name}
                                </span>
                                {batch.code && (
                                  <span className="text-[11px] text-slate-400">
                                    {batch.code}
                                  </span>
                                )}
                              </label>
                            );
                          })
                        )
                      ) : filteredStudents.length === 0 ? (
                        <p className="p-2 text-xs text-slate-400">
                          No eligible students available.
                        </p>
                      ) : (
                        filteredStudents.map((student) => {
                          const checked = form.student_ids.includes(student.id);
                          return (
                            <label
                              key={student.id}
                              className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-blue-50/60"
                            >
                              <span className="flex items-center gap-2 font-semibold text-slate-800">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleSelection("student_ids", student.id)
                                  }
                                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                />
                                {student.full_name}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {[student.student_code, student.batch_name]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting
                    ? "Saving..."
                    : editingVideo
                      ? "Save Changes"
                      : form.status === "PUBLISHED"
                        ? "Publish Video"
                        : "Save Draft"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <VideoPlayerModal
        video={playerVideo}
        onClose={() => setPlayerVideo(null)}
      />
    </div>
  );
}
