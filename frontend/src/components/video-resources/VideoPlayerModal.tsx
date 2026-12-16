"use client";

import { useEffect } from "react";
import {
  PLATFORM_GRADIENTS,
  PLATFORM_LABELS,
  formatVideoDate,
  getSafeExternalHref,
  isDirectVideoFile,
  type VideoResourceItem,
} from "@/components/video-resources/videoResourceTypes";

interface VideoPlayerModalProps {
  video: VideoResourceItem | null;
  onClose: () => void;
}

export default function VideoPlayerModal({
  video,
  onClose,
}: VideoPlayerModalProps) {
  useEffect(() => {
    if (!video) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [video, onClose]);

  if (!video) return null;

  const externalHref = getSafeExternalHref(video.video_url);
  const directMedia = isDirectVideoFile(video.embed_url);
  const hasEmbed = Boolean(video.embed_url);
  const platformLabel = PLATFORM_LABELS[video.platform] ?? "Video Link";
  const gradient = PLATFORM_GRADIENTS[video.platform] ?? PLATFORM_GRADIENTS.OTHER;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-player-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 ring-1 ring-blue-100">
                {video.category}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                {platformLabel}
              </span>
              {video.is_new && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  NEW
                </span>
              )}
            </div>
            <h3
              id="video-player-title"
              className="mt-2 font-[family-name:var(--font-brand)] text-lg font-bold tracking-tight text-slate-900 sm:text-xl"
            >
              {video.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          <div className="aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-inner">
            {hasEmbed && directMedia ? (
              <video
                src={video.embed_url!}
                controls
                playsInline
                className="h-full w-full bg-black"
              />
            ) : hasEmbed ? (
              <iframe
                src={video.embed_url!}
                title={video.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : (
              <div
                className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-6 text-center text-white ${gradient}`}
              >
                <p className="text-sm font-semibold text-white/95">
                  Inline embedding is not available for this external video host.
                </p>
                <p className="mt-1 max-w-md text-xs text-white/80">
                  Open the video directly in a new tab using the button below.
                </p>
                {externalHref && (
                  <a
                    href={externalHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 shadow-lg transition hover:bg-blue-50"
                  >
                    Watch External Video ↗
                  </a>
                )}
              </div>
            )}
          </div>

          {video.description && (
            <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 text-sm leading-relaxed text-slate-600">
              {video.description}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Shared by{" "}
                <strong className="font-semibold text-slate-800">
                  {video.faculty_name}
                </strong>
              </span>
              <span>Published {formatVideoDate(video.published_at || video.created_at)}</span>
            </div>

            {externalHref && (
              <a
                href={externalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                Open Original Video ↗
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
