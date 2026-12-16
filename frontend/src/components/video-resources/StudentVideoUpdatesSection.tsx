"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import VideoPlayerModal from "@/components/video-resources/VideoPlayerModal";
import VideoThumbnailPreview from "@/components/video-resources/VideoThumbnailPreview";
import {
  formatVideoDate,
  getSafeExternalHref,
  readApiResponse,
  supportsMutedHoverAutoplay,
  type VideoResourceItem,
  type VideoResourceListResponse,
} from "@/components/video-resources/videoResourceTypes";

const INITIAL_VISIBLE_LIMIT = 6;
const HOVER_PREVIEW_DELAY_MS = 180;

interface StudentVideoCardProps {
  video: VideoResourceItem;
  isHovered: boolean;
  isPreviewing: boolean;
  isTouchPreview: boolean;
  onPointerEnter: (video: VideoResourceItem) => void;
  onPointerLeave: (videoId: string) => void;
  onStopPreview: (videoId: string) => void;
  onStartTouchPreview: (videoId: string) => void;
  onOpenModal: (video: VideoResourceItem) => void;
}

function StudentVideoCard({
  video,
  isHovered,
  isPreviewing,
  isTouchPreview,
  onPointerEnter,
  onPointerLeave,
  onStopPreview,
  onStartTouchPreview,
  onOpenModal,
}: StudentVideoCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const lastPointerTypeRef = useRef<string>("mouse");

  useEffect(() => {
    if (!isPreviewing) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            onStopPreview(video.id);
          }
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isPreviewing, onStopPreview, video.id]);

  const externalHref = getSafeExternalHref(video.video_url);
  const dateLabel = formatVideoDate(video.published_at || video.created_at);
  const isElevated = isHovered || (isTouchPreview && isPreviewing);

  const handleThumbnailClick = () => {
    const pointerType = lastPointerTypeRef.current;
    const supportsInline = supportsMutedHoverAutoplay(video.platform, video.embed_url);

    if (
      (pointerType === "touch" || pointerType === "pen") &&
      supportsInline &&
      !isPreviewing
    ) {
      onStartTouchPreview(video.id);
      return;
    }

    onOpenModal(video);
  };

  return (
    <article
      ref={cardRef}
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        onPointerEnter(video);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") return;
        onPointerLeave(video.id);
      }}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white transform-gpu origin-center transition-all duration-300 ease-out ${
        isElevated
          ? "z-30 scale-[1.05] border-blue-400 shadow-[0_24px_48px_-14px_rgba(29,78,216,0.34)]"
          : "z-0 border-slate-200/90 shadow-sm"
      }`}
    >
      <VideoThumbnailPreview
        title={video.title}
        platform={video.platform}
        thumbnailUrl={video.thumbnail_url}
        embedUrl={video.embed_url}
        isNew={video.is_new}
        isHovered={isHovered}
        isPreviewing={isPreviewing}
        isTouchPreview={isTouchPreview}
        onStopPreview={() => onStopPreview(video.id)}
        onPointerDown={(event) => {
          lastPointerTypeRef.current = event.pointerType || "mouse";
        }}
        onClick={handleThumbnailClick}
      />

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-blue-700 ring-1 ring-blue-100">
            {video.category}
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            {dateLabel}
          </span>
        </div>

        <h4
          className={`mt-2.5 line-clamp-2 text-sm font-bold leading-snug transition-colors duration-300 ${
            isElevated ? "text-blue-900" : "text-slate-900"
          }`}
        >
          {video.title}
        </h4>

        {video.description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
            {video.description}
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span className="truncate">
              By{" "}
              <strong className="font-semibold text-slate-700">
                {video.faculty_name}
              </strong>
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            {video.embed_url ? (
              <button
                type="button"
                onClick={() => onOpenModal(video)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
                </svg>
                Watch Video
              </button>
            ) : externalHref ? (
              <a
                href={externalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
              >
                Watch Video ↗
              </a>
            ) : null}

            {video.embed_url && externalHref && (
              <a
                href={externalHref}
                target="_blank"
                rel="noopener noreferrer"
                title="Open video in new tab"
                aria-label={`Open ${video.title} in a new tab`}
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
              >
                ↗
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function StudentVideoUpdatesSection() {
  const [videos, setVideos] = useState<VideoResourceItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showAll, setShowAll] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeVideo, setActiveVideo] = useState<VideoResourceItem | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    id: string;
    viaTouch: boolean;
  } | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const stopPreview = useCallback(
    (videoId?: string) => {
      clearHoverTimer();
      setPreviewState((prev) => {
        if (!prev) return null;
        if (videoId && prev.id !== videoId) return prev;
        return null;
      });
    },
    [clearHoverTimer]
  );

  useEffect(() => {
    return () => {
      clearHoverTimer();
    };
  }, [clearHoverTimer]);

  useEffect(() => {
    if (!previewState) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPreview();
        setHoveredCardId(null);
      }
    };

    const handleWindowBlur = () => {
      stopPreview();
      setHoveredCardId(null);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [previewState, stopPreview]);

  useEffect(() => {
    let cancelled = false;

    async function loadFeed() {
      try {
        const res = await fetch("/api/video-resources/student/feed", {
          cache: "no-store",
        });
        const data = await readApiResponse<VideoResourceListResponse>(res);
        if (!cancelled) {
          setVideos(data.items ?? []);
          setCategories(data.categories ?? []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load learning video updates."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadFeed();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const handleRefresh = useCallback(() => {
    stopPreview();
    setHoveredCardId(null);
    setLoading(true);
    setReloadTick((prev) => prev + 1);
  }, [stopPreview]);

  const handleCardPointerEnter = useCallback(
    (video: VideoResourceItem) => {
      if (activeVideo) return;
      clearHoverTimer();
      setHoveredCardId(video.id);
      setPreviewState((prev) => (prev && prev.id === video.id ? prev : null));

      if (!supportsMutedHoverAutoplay(video.platform, video.embed_url)) {
        return;
      }

      hoverTimerRef.current = setTimeout(() => {
        setPreviewState({ id: video.id, viaTouch: false });
      }, HOVER_PREVIEW_DELAY_MS);
    },
    [activeVideo, clearHoverTimer]
  );

  const handleCardPointerLeave = useCallback(
    (videoId: string) => {
      clearHoverTimer();
      setHoveredCardId((prev) => (prev === videoId ? null : prev));
      setPreviewState((prev) => (prev && prev.id === videoId ? null : prev));
    },
    [clearHoverTimer]
  );

  const handleStartTouchPreview = useCallback(
    (videoId: string) => {
      clearHoverTimer();
      setHoveredCardId(null);
      setPreviewState({ id: videoId, viaTouch: true });
    },
    [clearHoverTimer]
  );

  const handleOpenModal = useCallback(
    (video: VideoResourceItem) => {
      clearHoverTimer();
      setHoveredCardId(null);
      setPreviewState(null);
      setActiveVideo(video);
    },
    [clearHoverTimer]
  );

  const filteredVideos = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return videos.filter((video) => {
      if (
        selectedCategory !== "ALL" &&
        video.category.toLowerCase() !== selectedCategory.toLowerCase()
      ) {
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
  }, [videos, selectedCategory, searchQuery]);

  const displayedVideos = useMemo(() => {
    if (showAll) return filteredVideos;
    return filteredVideos.slice(0, INITIAL_VISIBLE_LIMIT);
  }, [filteredVideos, showAll]);

  const hasMore = filteredVideos.length > INITIAL_VISIBLE_LIMIT;

  return (
    <>
      <section className="relative overflow-visible rounded-3xl border border-slate-200/80 bg-white/95 p-6 shadow-[0_12px_34px_-22px_rgba(30,64,140,0.3)] backdrop-blur xl:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-[family-name:var(--font-brand)] text-lg font-bold tracking-[-0.03em] text-slate-900">
                Learning Resources &amp; Video Updates
              </h3>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-blue-700 ring-1 ring-blue-100">
                {videos.length} {videos.length === 1 ? "VIDEO" : "VIDEOS"}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Explore the latest learning videos and resources shared by your faculty.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasMore && (
              <button
                type="button"
                onClick={() => {
                  stopPreview();
                  setHoveredCardId(null);
                  setShowAll((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                {showAll
                  ? `Show Latest ${INITIAL_VISIBLE_LIMIT}`
                  : `See All (${filteredVideos.length})`}
              </button>
            )}
          </div>
        </div>

        {/* Category Filters & Search */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                stopPreview();
                setHoveredCardId(null);
                setSelectedCategory("ALL");
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategory === "ALL"
                  ? "bg-blue-600 text-white shadow-sm shadow-blue-600/25"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700"
              }`}
            >
              All
            </button>
            {categories.map((cat) => {
              const active = selectedCategory.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    stopPreview();
                    setHoveredCardId(null);
                    setSelectedCategory(cat);
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-600/25"
                      : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {videos.length > 0 && (
            <div className="relative w-full sm:w-56">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  stopPreview();
                  setHoveredCardId(null);
                  setSearchQuery(e.target.value);
                }}
                placeholder="Search videos..."
                aria-label="Search learning videos"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100"
              />
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </div>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="animate-pulse overflow-hidden rounded-2xl border border-slate-200/80 bg-white"
              >
                <div className="aspect-video w-full bg-slate-200" />
                <div className="space-y-2.5 p-4">
                  <div className="h-4 w-20 rounded-full bg-slate-200" />
                  <div className="h-4 w-4/5 rounded bg-slate-200" />
                  <div className="h-3 w-full rounded bg-slate-100" />
                  <div className="h-8 w-full rounded-xl bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center">
            <p className="text-sm font-semibold text-red-700">{error}</p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
            >
              Try Again
            </button>
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="5" width="15" height="14" rx="2.5" />
                <path d="m17 10 5-3v10l-5-3z" />
              </svg>
            </div>
            <h4 className="mt-3 text-sm font-bold text-slate-800">
              {videos.length === 0
                ? "No video updates shared yet"
                : "No videos match your filter"}
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              {videos.length === 0
                ? "When your faculty shares recorded lectures, tutorials, or walkthroughs, they will appear right here."
                : "Try selecting All categories or clearing your search query."}
            </p>
            {videos.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopPreview();
                  setHoveredCardId(null);
                  setSelectedCategory("ALL");
                  setSearchQuery("");
                }}
                className="mt-3 rounded-xl border border-blue-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {displayedVideos.map((video) => (
              <StudentVideoCard
                key={video.id}
                video={video}
                isHovered={hoveredCardId === video.id}
                isPreviewing={previewState?.id === video.id}
                isTouchPreview={
                  Boolean(previewState?.viaTouch) && previewState?.id === video.id
                }
                onPointerEnter={handleCardPointerEnter}
                onPointerLeave={handleCardPointerLeave}
                onStopPreview={stopPreview}
                onStartTouchPreview={handleStartTouchPreview}
                onOpenModal={handleOpenModal}
              />
            ))}
          </div>
        )}
      </section>

      <VideoPlayerModal
        video={activeVideo}
        onClose={() => setActiveVideo(null)}
      />
    </>
  );
}
