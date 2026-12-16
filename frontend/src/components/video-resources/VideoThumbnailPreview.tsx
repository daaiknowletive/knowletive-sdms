"use client";

import { useState, type PointerEventHandler } from "react";
import {
  PLATFORM_GRADIENTS,
  PLATFORM_LABELS,
  buildHoverPreviewEmbedUrl,
  isDirectVideoFile,
  supportsMutedHoverAutoplay,
  type VideoPlatform,
} from "@/components/video-resources/videoResourceTypes";

interface VideoThumbnailPreviewProps {
  title: string;
  platform: VideoPlatform;
  thumbnailUrl?: string | null;
  embedUrl?: string | null;
  isNew?: boolean;
  isHovered?: boolean;
  isPreviewing?: boolean;
  isTouchPreview?: boolean;
  onStopPreview?: () => void;
  onPointerDown?: PointerEventHandler<HTMLButtonElement>;
  onClick?: () => void;
  compact?: boolean;
}

export default function VideoThumbnailPreview({
  title,
  platform,
  thumbnailUrl,
  embedUrl = null,
  isNew = false,
  isHovered = false,
  isPreviewing = false,
  isTouchPreview = false,
  onStopPreview,
  onPointerDown,
  onClick,
  compact = false,
}: VideoThumbnailPreviewProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanThumb =
    typeof thumbnailUrl === "string" && thumbnailUrl.trim()
      ? thumbnailUrl.trim()
      : null;
  const showImage = Boolean(cleanThumb) && failedSrc !== cleanThumb;
  const gradient = PLATFORM_GRADIENTS[platform] ?? PLATFORM_GRADIENTS.OTHER;
  const platformLabel = PLATFORM_LABELS[platform] ?? "Video Link";

  const canAutoplayInline = supportsMutedHoverAutoplay(platform, embedUrl);
  const previewSrc = isPreviewing
    ? buildHoverPreviewEmbedUrl(platform, embedUrl)
    : null;
  const directMediaPreview = Boolean(previewSrc && isDirectVideoFile(embedUrl));
  const activePlayerVisible = Boolean(previewSrc);

  const visualContent = (
    <>
      {showImage ? (
        <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
          {/* Soft ambient backdrop so portrait/square letterbox margins blend cleanly */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cleanThumb!}
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-slate-950/35"
          />
          {/* Complete, uncropped thumbnail image */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cleanThumb!}
            alt={`${title} video thumbnail`}
            loading="lazy"
            onError={() => setFailedSrc(cleanThumb)}
            className="relative z-[1] max-h-full max-w-full object-contain transition-opacity duration-300"
          />
        </div>
      ) : (
        <div
          className={`relative flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-4 text-white ${gradient}`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"
          />
          <span className="relative mb-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[10px] font-bold tracking-wider uppercase backdrop-blur-sm">
            {platformLabel}
          </span>
          {!compact && (
            <p className="relative line-clamp-2 max-w-[85%] text-center text-xs font-semibold text-white/95">
              {title}
            </p>
          )}
        </div>
      )}

      {/* Lazy-mounted inline preview player (YouTube, Shorts, Vimeo, direct video) */}
      {activePlayerVisible && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden bg-slate-950 transition-opacity duration-300">
          {directMediaPreview ? (
            <video
              src={previewSrc!}
              autoPlay
              muted
              playsInline
              preload="metadata"
              className="pointer-events-none h-full w-full object-contain"
            />
          ) : (
            <iframe
              src={previewSrc!}
              title={`${title} live preview`}
              allow="autoplay; encrypted-media; picture-in-picture"
              tabIndex={-1}
              className="pointer-events-none h-full w-full border-0"
            />
          )}
        </div>
      )}

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent transition-opacity duration-300 ${
          activePlayerVisible ? "opacity-30" : "opacity-90"
        }`}
      />

      <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-1.5">
        <span className="rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white ring-1 ring-white/15 backdrop-blur-sm">
          {activePlayerVisible ? "Muted Preview" : platformLabel}
        </span>
      </div>

      {isNew && !activePlayerVisible && (
        <span className="pointer-events-none absolute right-3 top-3 z-20 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          NEW
        </span>
      )}

      {!activePlayerVisible && (
        <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span
            className={`grid h-12 w-12 place-items-center rounded-full shadow-xl shadow-slate-950/35 ring-4 ring-white/25 transition duration-300 ${
              isHovered
                ? "scale-110 bg-blue-600 text-white"
                : "bg-white/95 text-blue-700 group-hover/thumb:scale-110 group-hover/thumb:bg-blue-600 group-hover/thumb:text-white"
            }`}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="translate-x-0.5"
            >
              <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
            </svg>
          </span>
        </span>
      )}

      {isHovered && !activePlayerVisible && !compact && (
        <span className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-full bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md">
          {canAutoplayInline ? "Loading preview..." : "Click to watch"}
        </span>
      )}

      {activePlayerVisible && !isTouchPreview && (
        <span className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md">
          Click for full video
        </span>
      )}
    </>
  );

  return (
    <div className="group/thumb relative aspect-video w-full overflow-hidden bg-slate-900">
      {onClick ? (
        <button
          type="button"
          onPointerDown={onPointerDown}
          onClick={onClick}
          className="absolute inset-0 block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          aria-label={`Play ${title}`}
        >
          {visualContent}
        </button>
      ) : (
        <div className="absolute inset-0 h-full w-full">{visualContent}</div>
      )}

      {isTouchPreview && activePlayerVisible && onStopPreview && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onStopPreview();
          }}
          aria-label={`Stop ${title} preview`}
          className="absolute right-3 top-3 z-30 inline-flex items-center gap-1 rounded-full bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-white shadow-md ring-1 ring-white/25 backdrop-blur-md transition hover:bg-red-600"
        >
          <span aria-hidden="true">×</span> Stop
        </button>
      )}
    </div>
  );
}
