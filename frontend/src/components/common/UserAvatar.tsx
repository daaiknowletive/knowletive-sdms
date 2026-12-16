"use client";

import { useState, type ReactNode } from "react";

export type UserAvatarSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl";

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  xs: "h-7 w-7 text-[11px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-11 w-11 text-sm",
  xl: "h-12 w-12 text-base",
  "2xl": "h-[72px] w-[72px] text-2xl",
};

export function computeAvatarInitials(
  name: string | null | undefined,
  mode: "first" | "two" = "first"
): string {
  const cleaned = (name || "").trim();
  if (!cleaned) return "?";
  if (mode === "two") {
    const parts = cleaned.split(/\s+/);
    const first = parts[0]?.[0] || "?";
    const last = parts.length > 1 ? parts[parts.length - 1][0] || "" : "";
    return `${first}${last}`.toUpperCase();
  }
  return cleaned.charAt(0).toUpperCase() || "?";
}

export interface UserAvatarProps {
  src?: string | null;
  name: string;
  size?: UserAvatarSize;
  sizeClass?: string;
  badge?: ReactNode;
  className?: string;
  fallbackClassName?: string;
  shapeClass?: string;
  initialsMode?: "first" | "two";
  wrapperClassName?: string;
  title?: string;
}

export function UserAvatar({
  src,
  name,
  size = "md",
  sizeClass,
  badge,
  className = "",
  fallbackClassName = "bg-gradient-to-br from-blue-500 to-blue-700 text-white",
  shapeClass = "rounded-full",
  initialsMode = "first",
  wrapperClassName = "",
  title,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = typeof src === "string" && src.trim() ? src.trim() : null;
  const showImage = Boolean(cleanSrc) && failedSrc !== cleanSrc;
  const resolvedSize = sizeClass || SIZE_CLASSES[size];
  const initialText = computeAvatarInitials(name, initialsMode);

  return (
    <span
      title={title ?? name}
      className={`relative inline-flex shrink-0 items-center justify-center ${wrapperClassName}`}
    >
      <span
        className={`grid place-items-center overflow-hidden select-none font-bold ${shapeClass} ${resolvedSize} ${
          showImage ? "bg-slate-100" : fallbackClassName
        } ${className}`}
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cleanSrc!}
            alt={`${name || "Student"} avatar`}
            onError={() => setFailedSrc(cleanSrc)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span aria-hidden="true">{initialText}</span>
        )}
      </span>
      {badge}
    </span>
  );
}

export default UserAvatar;
