"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";

export type AssignmentProgressData = {
  submittedAssignments: number;
  totalAssignments: number;
  pendingAssignments: number;
  progressPercent: number;
};

type ProgressContextValue = {
  progress: AssignmentProgressData;
  loading: boolean;
  error: boolean;
};

const AssignmentProgressContext = createContext<ProgressContextValue | null>(
  null
);

function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0%";
  const rounded = Math.round(value * 100) / 100;
  return `${Number(rounded.toFixed(2))}%`;
}

export function AssignmentProgressProvider({
  initialProgress,
  children,
}: {
  initialProgress: AssignmentProgressData;
  children: ReactNode;
}) {
  const [progress, setProgress] =
    useState<AssignmentProgressData>(initialProgress);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetchProgress = useCallback(async () => {
    try {
      const response = await fetch(
        "/api/study-materials/my-assignment-progress",
        { cache: "no-store" }
      );
      if (!response.ok) {
        setError(true);
        return;
      }
      setError(false);
      const data = (await response.json()) as AssignmentProgressData;
      if (data && typeof data.totalAssignments === "number") {
        setProgress({
          submittedAssignments: data.submittedAssignments ?? 0,
          totalAssignments: data.totalAssignments ?? 0,
          pendingAssignments: data.pendingAssignments ?? 0,
          progressPercent: data.progressPercent ?? 0,
        });
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void fetchProgress();
    }, 0);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchProgress();
      }
    }, 10000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void fetchProgress();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("knowletive-assignment-progress");
      channel.onmessage = () => {
        void fetchProgress();
      };
    }

    return () => {
      window.clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      channel?.close();
    };
  }, [fetchProgress]);

  return (
    <AssignmentProgressContext.Provider value={{ progress, loading, error }}>
      {children}
    </AssignmentProgressContext.Provider>
  );
}

function useAssignmentProgressContext() {
  const ctx = useContext(AssignmentProgressContext);
  if (!ctx) {
    return {
      progress: {
        submittedAssignments: 0,
        totalAssignments: 0,
        pendingAssignments: 0,
        progressPercent: 0,
      },
      loading: false,
      error: false,
    };
  }
  return ctx;
}

export function AssignmentProgressHeroMiniCard({
  brandFontClass,
}: {
  brandFontClass: string;
}) {
  const { progress } = useAssignmentProgressContext();

  return (
    <div className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 backdrop-blur-sm">
      <div className="truncate text-[10px] font-semibold text-blue-100/80">
        Assignment Submission Progress
      </div>
      <div
        className={`${brandFontClass} mt-0.5 truncate text-base font-bold tracking-[-0.03em]`}
      >
        {progress.submittedAssignments} / {progress.totalAssignments}
      </div>
    </div>
  );
}

function ClipboardCheckIcon({ className = "h-5 w-5" }: { className?: string }) {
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
      <rect x="8" y="3" width="8" height="4" rx="1" />
      <path d="M16 5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2" />
      <path d="m9 14 2 2 4-4" />
    </svg>
  );
}

export function AssignmentProgressKpiCard({
  cardClass,
  brandFontClass,
}: {
  cardClass: string;
  brandFontClass: string;
}) {
  const { progress, loading, error } = useAssignmentProgressContext();
  const clampedPercent = Math.max(0, Math.min(100, progress.progressPercent));
  const pctLabel = formatPercent(progress.progressPercent);

  return (
    <article
      style={{ animationDelay: "140ms" }}
      className={`${cardClass} k-rise group relative flex items-center justify-between gap-3 overflow-hidden px-4 py-2.5 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-18px_rgba(30,64,140,0.32)] sm:col-span-2 xl:col-span-1`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#10B981] to-emerald-600"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full bg-gradient-to-br from-[#10B981] to-emerald-600 opacity-10 blur-xl transition-opacity duration-300 group-hover:opacity-25"
      />

      <div className="relative min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="truncate text-[11px] font-semibold text-slate-500">
            Assignment Submission Progress
          </span>
          <span
            className={`${brandFontClass} text-lg font-bold tracking-[-0.04em] text-slate-900`}
          >
            {loading ? "—" : `${progress.submittedAssignments} / ${progress.totalAssignments}`}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-2">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={Math.round(clampedPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Assignment submission completion"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-emerald-500 transition-all duration-500"
              style={{ width: `${clampedPercent}%` }}
            />
          </div>
          <span className="shrink-0 text-[11px] font-bold tabular-nums text-emerald-700">
            {pctLabel}
          </span>
          <span className="hidden shrink-0 text-[10px] text-slate-400 sm:inline">
            {error
              ? "Last synced"
              : `${progress.submittedAssignments} Submitted | ${progress.pendingAssignments} Pending`}
          </span>
        </div>
      </div>

      <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-[#10B981] ring-1 ring-emerald-100 transition group-hover:scale-105">
        <ClipboardCheckIcon className="h-4 w-4" />
      </div>
    </article>
  );
}
