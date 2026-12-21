"use client";

import { useEffect, useState } from "react";

interface LiveClassMeeting {
  id: string;
  title: string | null;
  description: string | null;
  meeting_url: string;
  scheduled_at: string | null;
  is_active: boolean;
  created_by_name: string | null;
  updated_at: string;
}

function isValidMeetUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase() === "meet.google.com" &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

function formatScheduledAt(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function GoogleMeetLogo() {
  return (
    <svg
      className="h-7 w-7 shrink-0"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="meetBodyGrad" x1="8" y1="10" x2="33" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE14D" />
          <stop offset="60%" stopColor="#FFC800" />
          <stop offset="100%" stopColor="#FF9E1B" />
        </linearGradient>
        <radialGradient id="meetPinkGlow" cx="31" cy="24" r="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFAAD4" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#FFAD42" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#FFC800" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="meetLensGrad" x1="33" y1="14" x2="45" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFAD0A" />
          <stop offset="100%" stopColor="#FF8800" />
        </linearGradient>
      </defs>
      <path
        d="M17 11H29C31.2 11 33 12.8 33 15V33C33 35.2 31.2 37 29 37H11C8.8 37 7 35.2 7 33V21C7 15.5 11.5 11 17 11Z"
        fill="url(#meetBodyGrad)"
      />
      <path
        d="M17 11H29C31.2 11 33 12.8 33 15V33C33 35.2 31.2 37 29 37H11C8.8 37 7 35.2 7 33V21C7 15.5 11.5 11 17 11Z"
        fill="url(#meetPinkGlow)"
      />
      <circle cx="14.5" cy="30" r="3.4" fill="#FFFFFF" />
      <path
        d="M34.5 21.6L41.6 15.5C42.9 14.4 45 15.3 45 17.1V30.9C45 32.7 42.9 33.6 41.6 32.5L34.5 26.4C33.1 25.1 33.1 22.9 34.5 21.6Z"
        fill="url(#meetLensGrad)"
      />
    </svg>
  );
}

export default function StudentLiveClassCard({
  cardClass = "",
  brandFontClass = "",
}: {
  cardClass?: string;
  brandFontClass?: string;
}) {
  const [meeting, setMeeting] = useState<LiveClassMeeting | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchCurrent() {
      try {
        const res = await fetch("/api/live-classes/current", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as LiveClassMeeting | null;
        if (active) {
          setMeeting(data && data.is_active ? data : null);
        }
      } catch {
        // Keep previous state cleanly on transient network issues
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchCurrent();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchCurrent();
      }
    }, 20000);

    const onFocus = () => {
      void fetchCurrent();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const hasValidLink = Boolean(
    meeting?.is_active && isValidMeetUrl(meeting.meeting_url)
  );
  const scheduledLabel = formatScheduledAt(meeting?.scheduled_at ?? null);

  async function handleCopy() {
    if (!hasValidLink || !meeting?.meeting_url) return;
    try {
      await navigator.clipboard.writeText(meeting.meeting_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for non-secure or restricted clipboard contexts
      const input = document.createElement("input");
      input.value = meeting.meeting_url;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <section
      aria-label="Live Class Google Meet"
      className={`${cardClass} relative mb-4 rounded-2xl px-4 py-2.5 sm:px-5`}
    >
      {copied && (
        <div
          role="status"
          className="absolute right-4 top-0 -translate-y-1/2 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-md"
        >
          Meeting link copied!
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-100" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-40 animate-pulse rounded bg-slate-100" />
              <div className="h-2.5 w-48 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
          <div className="h-8 w-full animate-pulse rounded-lg bg-slate-100 sm:w-56" />
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Google Meet branding + heading */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50/70 ring-1 ring-amber-200/70">
              <GoogleMeetLogo />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2
                  className={`${brandFontClass} text-sm font-bold tracking-tight text-slate-900`}
                >
                  Live Class / Google Meet
                </h2>
                {hasValidLink && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Active
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-500">
                {hasValidLink
                  ? meeting?.title || "Join your upcoming live class session."
                  : "No live class scheduled currently."}
                {hasValidLink && scheduledLabel && (
                  <span className="ml-2 font-medium text-blue-600">
                    • {scheduledLabel}
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Center + Right: Read-only URL + Copy + Join Meeting */}
          {hasValidLink && meeting && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:max-w-[54%] lg:flex-1 lg:justify-end">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/90 px-2.5 py-1">
                <input
                  type="text"
                  readOnly
                  value={meeting.meeting_url}
                  aria-label="Google Meet link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-700 outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {copied ? (
                    <>
                      <svg
                        className="h-3 w-3 text-emerald-600"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                      Copied
                    </>
                  ) : (
                    <>
                      <svg
                        className="h-3 w-3"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                      </svg>
                      Copy
                    </>
                  )}
                </button>
              </div>

              <a
                href={meeting.meeting_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:-translate-y-0.5 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              >
                Join Meeting
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M15 3h6v6" />
                  <path d="M10 14 21 3" />
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                </svg>
              </a>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
