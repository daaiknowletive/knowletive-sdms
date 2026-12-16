export type VideoPlatform =
  | "YOUTUBE"
  | "YOUTUBE_SHORTS"
  | "GOOGLE_DRIVE"
  | "VIMEO"
  | "OTHER";

export type VideoTargetScope = "ALL" | "BATCH" | "STUDENT";
export type VideoStatus = "DRAFT" | "PUBLISHED";

export interface VideoBatchTag {
  id: string;
  name: string;
  code: string | null;
}

export interface VideoStudentTag {
  id: string;
  full_name: string;
  student_code: string | null;
}

export interface VideoStudentTargetOption {
  id: string;
  full_name: string;
  student_code: string | null;
  batch_id: string | null;
  batch_name: string | null;
}

export interface VideoTargetOptionsResponse {
  batches: VideoBatchTag[];
  students: VideoStudentTargetOption[];
  categories: string[];
}

export interface VideoResourceItem {
  id: string;
  title: string;
  description: string | null;
  video_url: string;
  embed_url: string | null;
  thumbnail_url: string | null;
  platform: VideoPlatform;
  category: string;
  target_scope: VideoTargetScope;
  status: VideoStatus;
  posted_by: string;
  faculty_name: string;
  posted_by_role: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  is_new: boolean;
  batch_ids: string[];
  student_ids: string[];
  batches: VideoBatchTag[];
  students: VideoStudentTag[];
}

export interface VideoResourceListResponse {
  items: VideoResourceItem[];
  total: number;
  categories: string[];
}

export interface VideoPreviewParseResponse {
  video_url: string;
  platform: VideoPlatform;
  embed_url: string | null;
  thumbnail_url: string | null;
}

export const PLATFORM_LABELS: Record<VideoPlatform, string> = {
  YOUTUBE: "YouTube",
  YOUTUBE_SHORTS: "YouTube Shorts",
  GOOGLE_DRIVE: "Google Drive",
  VIMEO: "Vimeo",
  OTHER: "Video Link",
};

export const PLATFORM_GRADIENTS: Record<VideoPlatform, string> = {
  YOUTUBE: "from-rose-600 via-red-600 to-amber-500",
  YOUTUBE_SHORTS: "from-fuchsia-600 via-rose-600 to-orange-500",
  GOOGLE_DRIVE: "from-sky-600 via-blue-600 to-indigo-600",
  VIMEO: "from-cyan-600 via-sky-600 to-blue-700",
  OTHER: "from-slate-800 via-blue-900 to-indigo-900",
};

export function formatVideoDate(value?: string | null): string {
  if (!value) return "Draft";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Recently";
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function isDirectVideoFile(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".ogg");
}

export function supportsMutedHoverAutoplay(
  platform: VideoPlatform,
  embedUrl?: string | null
): boolean {
  if (!embedUrl) return false;
  if (
    platform === "YOUTUBE" ||
    platform === "YOUTUBE_SHORTS" ||
    platform === "VIMEO"
  ) {
    return true;
  }
  return isDirectVideoFile(embedUrl);
}

export function buildHoverPreviewEmbedUrl(
  platform: VideoPlatform,
  embedUrl?: string | null
): string | null {
  if (!embedUrl || !supportsMutedHoverAutoplay(platform, embedUrl)) {
    return null;
  }
  if (isDirectVideoFile(embedUrl)) {
    return embedUrl;
  }

  try {
    const url = new URL(embedUrl);
    if (platform === "YOUTUBE" || platform === "YOUTUBE_SHORTS") {
      url.searchParams.set("autoplay", "1");
      url.searchParams.set("mute", "1");
      url.searchParams.set("controls", "0");
      url.searchParams.set("modestbranding", "1");
      url.searchParams.set("rel", "0");
      url.searchParams.set("playsinline", "1");
      url.searchParams.set("iv_load_policy", "3");
      url.searchParams.set("disablekb", "1");
      return url.toString();
    }

    if (platform === "VIMEO") {
      url.searchParams.set("autoplay", "1");
      url.searchParams.set("muted", "1");
      url.searchParams.set("controls", "0");
      url.searchParams.set("title", "0");
      url.searchParams.set("byline", "0");
      url.searchParams.set("portrait", "0");
      url.searchParams.set("playsinline", "1");
      return url.toString();
    }
  } catch {
    return null;
  }

  return null;
}

export function getSafeExternalHref(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export async function readApiResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "The request could not be completed."
    );
  }
  return data as T;
}
