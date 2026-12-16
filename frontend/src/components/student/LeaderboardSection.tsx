"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useStudentProfile } from "@/components/student/StudentProfileContext";

export type LeaderboardEntry = {
  rank: number;
  previous_rank?: number | null;
  rank_change: number;
  student_id: string;
  display_name: string;
  student_code: string;
  avatar_initial: string;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  batch_id: string;
  batch_name: string;
  course_id?: string | null;
  course_name?: string | null;
  academic_year_id?: string | null;
  academic_year_name?: string | null;
  institution_id?: string | null;
  institution_name?: string | null;
  department?: string | null;
  attendance_percent?: number | null;
  assignment_percent?: number | null;
  assessment_percent?: number | null;
  project_percent?: number | null;
  overall_score: number;
  metrics_available_count?: number;
  performance_tier?: string;
  needs_attention_reason?: string | null;
  is_current_student: boolean;
};

export type PersonalRankData = {
  rank?: number | null;
  previous_rank?: number | null;
  rank_change: number;
  crown_tier?: number | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  total_students: number;
  eligible_students: number;
  attendance_percent?: number | null;
  assignment_percent?: number | null;
  assessment_percent?: number | null;
  project_percent?: number | null;
  overall_score?: number | null;
  batch_id?: string | null;
  batch_name?: string | null;
  is_ranked: boolean;
  status_note?: string | null;
};

export type LeaderboardScopeOption = {
  scope_type: string;
  scope_id: string;
  label: string;
};

export type LeaderboardFilterOption = {
  id: string;
  label: string;
  secondary_label?: string | null;
};

export type LeaderboardFilterOptions = {
  institutions: LeaderboardFilterOption[];
  departments: string[];
  courses: LeaderboardFilterOption[];
  batches: LeaderboardFilterOption[];
  academic_years: LeaderboardFilterOption[];
};

export type LeaderboardComparisonItem = {
  id: string;
  name: string;
  secondary_label?: string | null;
  student_count: number;
  average_score: number;
  average_attendance?: number | null;
  average_assignment?: number | null;
  average_assessment?: number | null;
  average_project?: number | null;
  top_student_name?: string | null;
  top_student_score?: number | null;
  needs_support_count: number;
};

export type LeaderboardInsightsSummary = {
  total_students: number;
  eligible_students: number;
  average_overall_score?: number | null;
  top_performers_count: number;
  on_track_count: number;
  needs_support_count: number;
};

export type LeaderboardPayload = {
  scope_type: string;
  scope_id?: string | null;
  scope_label: string;
  viewer_role?: string;
  period_type?: string;
  period_label?: string;
  date_from?: string | null;
  date_to?: string | null;
  available_scopes: LeaderboardScopeOption[];
  filter_options?: LeaderboardFilterOptions;
  summary?: LeaderboardInsightsSummary;
  top_three: LeaderboardEntry[];
  entries: LeaderboardEntry[];
  my_rank: PersonalRankData;
  total_students: number;
  institution_comparisons?: LeaderboardComparisonItem[];
  department_comparisons?: LeaderboardComparisonItem[];
  course_comparisons?: LeaderboardComparisonItem[];
  batch_comparisons?: LeaderboardComparisonItem[];
  last_updated_at: string;
};

export function CrownIcon({
  tier,
  className = "h-6 w-6",
}: {
  tier: number;
  className?: string;
}) {
  const fill =
    tier === 1
      ? "#F59E0B"
      : tier === 2
        ? "#CBD5E1"
        : "#D97706";
  const stroke =
    tier === 1
      ? "#B45309"
      : tier === 2
        ? "#64748B"
        : "#92400E";

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-label={`Rank ${tier} crown`}
    >
      <path
        d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="4" y="18.5" width="16" height="2.2" rx="1" fill={stroke} />
    </svg>
  );
}

export function CrownedAvatar({
  initial,
  name,
  photoUrl,
  crownTier,
  sizeClass = "h-12 w-12 text-base",
  bgClass = "bg-gradient-to-br from-blue-500 to-blue-700 text-white",
  crownSizeClass = "h-6 w-6",
}: {
  initial: string;
  name?: string;
  photoUrl?: string | null;
  crownTier?: number | null;
  sizeClass?: string;
  bgClass?: string;
  crownSizeClass?: string;
}) {
  const ringClass =
    crownTier === 1
      ? "ring-2 ring-amber-300 shadow-sm"
      : crownTier === 2
        ? "ring-2 ring-slate-300 shadow-sm"
        : crownTier === 3
          ? "ring-2 ring-orange-300 shadow-sm"
          : "ring-1 ring-slate-200 shadow-sm";

  return (
    <div className="relative inline-flex shrink-0 flex-col items-center">
      {crownTier && crownTier >= 1 && crownTier <= 3 ? (
        <span
          className="pointer-events-none absolute -top-3.5 left-1/2 z-10 -translate-x-1/2 drop-shadow-sm transition-transform duration-300"
          aria-hidden="true"
        >
          <CrownIcon tier={crownTier} className={crownSizeClass} />
        </span>
      ) : null}
      <UserAvatar
        src={photoUrl}
        name={name || initial}
        sizeClass={sizeClass}
        fallbackClassName={bgClass}
        className={ringClass}
      />
    </div>
  );
}

export function useMyLeaderboardCrown(pollMs = 15000) {
  const [crownTier, setCrownTier] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/leaderboard/my-rank", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as PersonalRankData;
        if (!cancelled) {
          setCrownTier(data.crown_tier ?? null);
        }
      } catch {
        // Keep previous tier on transient error
      }
    }

    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void load();
      }
    }, pollMs);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [pollMs]);

  return crownTier;
}

export function DashboardHeaderAvatar({
  initial,
  name,
  photoUrl,
  href = "/student/profile",
}: {
  initial: string;
  name?: string;
  photoUrl?: string | null;
  href?: string;
}) {
  const profileCtx = useStudentProfile();
  const resolvedPhotoUrl =
    profileCtx && profileCtx.fullName !== null
      ? profileCtx.profilePhotoUrl
      : (photoUrl ?? null);
  const displayName = name || profileCtx?.fullName || initial;

  return (
    <Link
      href={href}
      title="Open My Profile"
      aria-label="Open My Profile"
      className="inline-flex shrink-0 items-center justify-center rounded-full transition hover:opacity-90"
    >
      <UserAvatar
        src={resolvedPhotoUrl}
        name={displayName}
        sizeClass="h-9 w-9 text-sm"
        className="border border-slate-200/80 shadow-sm"
        fallbackClassName="bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-sm"
      />
    </Link>
  );
}

function formatPct(value?: number | null) {
  if (value === null || value === undefined) return "—";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function formatTimestamp(value?: string | null) {
  if (!value) return "Just now";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function rankLabel(rank: number) {
  if (rank === 1) return "1st Rank";
  if (rank === 2) return "2nd Rank";
  if (rank === 3) return "3rd Rank";
  return `#${rank}`;
}

function podiumTheme(rank: number) {
  if (rank === 1) {
    return {
      card: "border-amber-200/90 bg-gradient-to-b from-amber-50/70 via-white to-white shadow-sm md:-translate-y-2",
      badge: "bg-amber-50 text-amber-800 ring-amber-200",
      score: "text-amber-700",
      avatarBg: "bg-gradient-to-br from-amber-400 to-amber-600 text-white",
    };
  }
  if (rank === 2) {
    return {
      card: "border-slate-200 bg-gradient-to-b from-slate-50/80 via-white to-white shadow-sm",
      badge: "bg-slate-100 text-slate-700 ring-slate-200",
      score: "text-slate-700",
      avatarBg: "bg-gradient-to-br from-slate-400 to-slate-600 text-white",
    };
  }
  return {
    card: "border-orange-200/80 bg-gradient-to-b from-orange-50/60 via-white to-white shadow-sm",
    badge: "bg-orange-50 text-orange-800 ring-orange-200",
    score: "text-orange-700",
    avatarBg: "bg-gradient-to-br from-orange-400 to-amber-700 text-white",
  };
}

function RankChangeBadge({ change }: { change: number }) {
  if (change > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
        ▲ +{change}
      </span>
    );
  }
  if (change < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
        ▼ {Math.abs(change)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
      • Same
    </span>
  );
}

export default function StudentLeaderboardSection({
  mode = "dashboard",
}: {
  mode?: "dashboard" | "full";
}) {
  const [data, setData] = useState<LeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedScope, setSelectedScope] = useState<{
    scope_type: string;
    scope_id: string;
  } | null>(null);
  const [periodType, setPeriodType] = useState<"OVERALL" | "MONTHLY" | "SEMESTER">("OVERALL");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [semester, setSemester] = useState<"SEM_1" | "SEM_2" | "FULL">("SEM_1");
  const [search, setSearch] = useState("");
  const profileCtx = useStudentProfile();
  const syncedSelfPhotoUrl =
    profileCtx && profileCtx.fullName !== null
      ? profileCtx.profilePhotoUrl
      : undefined;

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (selectedScope) {
      params.set("scope_type", selectedScope.scope_type);
      params.set("scope_id", selectedScope.scope_id);
    }
    params.set("period_type", periodType);
    if (periodType === "MONTHLY" && month) {
      params.set("month", month);
    }
    if (periodType === "SEMESTER" && semester) {
      params.set("semester", semester);
    }
    return params.toString();
  }, [month, periodType, selectedScope, semester]);

  const fetchBoard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError("");

      try {
        const query = buildQueryString();
        const res = await fetch(
          `/api/leaderboard${query ? `?${query}` : ""}`,
          { cache: "no-store" }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof json.detail === "string"
              ? json.detail
              : "Unable to load student leaderboard."
          );
        }
        setData(json as LeaderboardPayload);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load student leaderboard."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildQueryString]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const query = buildQueryString();
        const res = await fetch(
          `/api/leaderboard${query ? `?${query}` : ""}`,
          { cache: "no-store" }
        );
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          throw new Error(
            typeof json.detail === "string"
              ? json.detail
              : "Unable to load student leaderboard."
          );
        }
        setData(json as LeaderboardPayload);
        setError("");
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load student leaderboard."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchBoard(true);
      }
    }, 15000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchBoard(true);
      }
    };
    const onPhotoUpdated = () => {
      void fetchBoard(true);
    };
    document.addEventListener("visibilitychange", onFocusOrVisible);
    window.addEventListener("focus", onFocusOrVisible);
    window.addEventListener("knowletive:profile-photo-updated", onPhotoUpdated);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.removeEventListener("focus", onFocusOrVisible);
      window.removeEventListener("knowletive:profile-photo-updated", onPhotoUpdated);
    };
  }, [buildQueryString, fetchBoard]);

  // Arrange podium cleanly: Rank 2 left, Rank 1 center, Rank 3 right
  const topThree = data?.top_three ?? [];
  const rank1 = topThree.find((e) => e.rank === 1);
  const rank2 = topThree.find((e) => e.rank === 2);
  const rank3 = topThree.find((e) => e.rank === 3);
  const orderedPodium = [rank2, rank1, rank3].filter(
    (item): item is LeaderboardEntry => Boolean(item)
  );

  const visibleEntries = (data?.entries ?? []).filter((entry) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return (
      entry.display_name.toLowerCase().includes(term) ||
      entry.student_code.toLowerCase().includes(term) ||
      entry.batch_name.toLowerCase().includes(term)
    );
  });

  const displayedRows =
    mode === "dashboard" ? visibleEntries.slice(0, 10) : visibleEntries;

  const myRank = data?.my_rank;

  return (
    <section
      aria-label="Student Leaderboard"
      className="mt-10 rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-700 ring-1 ring-amber-200">
              Live Rankings
            </span>
            {data?.scope_label && (
              <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 ring-1 ring-blue-100">
                {data.scope_label}
              </span>
            )}
            {data?.period_label && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
                {data.period_label}
              </span>
            )}
          </div>
          <h2 className="mt-2 font-[family-name:var(--font-brand)] text-xl font-bold tracking-[-0.03em] text-slate-900">
            Student Leaderboard
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Weighted score: Attendance (20%) · Daily Work (25%) · Assessments
            (30%) · Projects (25%)
            {data?.last_updated_at
              ? ` · Last updated: ${formatTimestamp(data.last_updated_at)}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Academic period filter"
            value={periodType}
            onChange={(e) =>
              setPeriodType(
                e.target.value as "OVERALL" | "MONTHLY" | "SEMESTER"
              )
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="OVERALL">Overall Rankings</option>
            <option value="MONTHLY">Monthly</option>
            <option value="SEMESTER">Semester-wise</option>
          </select>

          {periodType === "MONTHLY" && (
            <input
              type="month"
              aria-label="Select month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
            />
          )}

          {periodType === "SEMESTER" && (
            <select
              aria-label="Select semester"
              value={semester}
              onChange={(e) =>
                setSemester(e.target.value as "SEM_1" | "SEM_2" | "FULL")
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="SEM_1">Semester 1</option>
              <option value="SEM_2">Semester 2</option>
              <option value="FULL">Full Academic Year</option>
            </select>
          )}

          {data && data.available_scopes.length > 1 && (
            <select
              aria-label="Leaderboard scope"
              value={
                selectedScope
                  ? `${selectedScope.scope_type}:${selectedScope.scope_id}`
                  : `${data.scope_type}:${data.scope_id ?? ""}`
              }
              onChange={(e) => {
                const [st, sid] = e.target.value.split(":");
                if (st && sid) {
                  setSelectedScope({ scope_type: st, scope_id: sid });
                }
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
            >
              {data.available_scopes.map((opt) => (
                <option
                  key={`${opt.scope_type}:${opt.scope_id}`}
                  value={`${opt.scope_type}:${opt.scope_id}`}
                >
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchBoard(true)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
          >
            {refreshing ? "Updating..." : "Refresh"}
          </button>

          {mode === "dashboard" && (
            <Link
              href="/student/leaderboard"
              className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:opacity-95"
            >
              Full Leaderboard
            </Link>
          )}
        </div>
      </div>

      {/* Loading / Error */}
      {loading && !data ? (
        <div className="space-y-4 py-8">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        </div>
      ) : error && !data ? (
        <div className="my-6 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-sm text-rose-700">
          <p className="font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => void fetchBoard(false)}
            className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-7">
          {/* Personal Ranking Card (Clean typographic summary without duplicate avatar) */}
          {myRank && (
            <div className="rounded-2xl border border-blue-200/70 bg-gradient-to-r from-blue-50/75 via-white to-sky-50/60 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                      Your Leaderboard Position
                    </p>
                    {(data?.entries.find((e) => e.is_current_student)?.display_name ||
                      profileCtx?.fullName) && (
                      <span className="rounded-full bg-blue-100/80 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                        {data?.entries.find((e) => e.is_current_student)
                          ?.display_name ?? profileCtx?.fullName}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2.5">
                    <span className="font-[family-name:var(--font-brand)] text-2xl font-extrabold text-slate-900">
                      {myRank.is_ranked && myRank.rank
                        ? `Current Rank: #${myRank.rank}`
                        : "Not Ranked Yet"}
                    </span>
                    {myRank.is_ranked && (
                      <>
                        <RankChangeBadge change={myRank.rank_change} />
                        {myRank.previous_rank != null && (
                          <span className="text-xs font-medium text-slate-500">
                            Previous: #{myRank.previous_rank}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {myRank.is_ranked
                      ? `Ranked among ${myRank.eligible_students} eligible students (${myRank.total_students} active in scope)`
                      : myRank.status_note}
                  </p>
                </div>

                {myRank.overall_score != null && (
                  <div className="min-w-[180px] text-left sm:text-right">
                    <p className="text-xs font-semibold text-slate-500">
                      Overall Score
                    </p>
                    <p className="font-[family-name:var(--font-brand)] text-2xl font-extrabold text-blue-700">
                      {formatPct(myRank.overall_score)}
                    </p>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-blue-100/60">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-500 transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, myRank.overall_score))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: "Attendance (20%)", val: myRank.attendance_percent },
                  { label: "Daily Work (25%)", val: myRank.assignment_percent },
                  { label: "Assessments (30%)", val: myRank.assessment_percent },
                  { label: "Projects (25%)", val: myRank.project_percent },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  >
                    <p className="text-[11px] font-semibold text-slate-500">
                      {metric.label}
                    </p>
                    <p className="mt-0.5 text-base font-extrabold text-slate-900">
                      {formatPct(metric.val)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top 3 Podium */}
          {orderedPodium.length > 0 ? (
            <div>
              <h3 className="mb-5 text-sm font-extrabold uppercase tracking-wider text-slate-500">
                Top 3 Performers
              </h3>
              <div className="grid gap-4 pt-3 md:grid-cols-3 md:items-end">
                {orderedPodium.map((student) => {
                  const theme = podiumTheme(student.rank);
                  return (
                    <div
                      key={student.student_id}
                      className={`relative flex flex-col items-center rounded-2xl border p-5 text-center transition duration-300 hover:-translate-y-1 ${theme.card}`}
                    >
                      <span
                        className={`mb-4 inline-flex items-center rounded-full px-3 py-1 text-[11px] font-extrabold ring-1 ${theme.badge}`}
                      >
                        {rankLabel(student.rank)}
                        {student.is_current_student ? " · You" : ""}
                      </span>

                      <div className="pt-3">
                        <CrownedAvatar
                          initial={student.avatar_initial}
                          name={student.display_name}
                          photoUrl={
                            student.is_current_student &&
                            syncedSelfPhotoUrl !== undefined
                              ? syncedSelfPhotoUrl
                              : (student.profile_pic_url ?? student.profile_photo_url ?? null)
                          }
                          crownTier={student.rank}
                          sizeClass={
                            student.rank === 1
                              ? "h-16 w-16 text-xl"
                              : "h-14 w-14 text-lg"
                          }
                          bgClass={theme.avatarBg}
                          crownSizeClass={
                            student.rank === 1 ? "h-6 w-6" : "h-5 w-5"
                          }
                        />
                      </div>

                      <h4 className="mt-3 max-w-full truncate font-[family-name:var(--font-brand)] text-base font-bold text-slate-900">
                        {student.display_name}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {student.batch_name}
                      </p>

                      <div
                        className={`mt-3 font-[family-name:var(--font-brand)] text-2xl font-extrabold ${theme.score}`}
                      >
                        {formatPct(student.overall_score)}
                      </div>
                      <p className="text-[11px] font-medium text-slate-400">
                        Overall Performance
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
              <p className="text-sm font-bold text-slate-700">
                No evaluated rankings available yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Rankings appear automatically once attendance, daily work,
                assessments, or project reviews are recorded for this batch.
              </p>
            </div>
          )}

          {/* Full / Remaining Leaderboard Table */}
          {(data?.entries.length ?? 0) > 0 && (
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
                  Leaderboard Standings ({data?.total_students ?? 0})
                </h3>
                {mode === "full" && (
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search student name or batch..."
                    className="w-full max-w-xs rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
                  />
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Attendance</th>
                      <th className="px-4 py-3">Daily Work</th>
                      <th className="px-4 py-3">Assessments</th>
                      <th className="px-4 py-3">Projects</th>
                      <th className="px-4 py-3 text-right">Overall Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {displayedRows.map((row) => (
                      <tr
                        key={row.student_id}
                        className={`transition hover:bg-blue-50/40 ${
                          row.is_current_student ? "bg-blue-50/60" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>#{row.rank}</span>
                            <RankChangeBadge change={row.rank_change} />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              src={
                                row.is_current_student &&
                                syncedSelfPhotoUrl !== undefined
                                  ? syncedSelfPhotoUrl
                                  : (row.profile_pic_url ?? row.profile_photo_url ?? null)
                              }
                              name={row.display_name || row.avatar_initial}
                              size="sm"
                              className="ring-1 ring-slate-200/80 shadow-sm"
                              fallbackClassName="bg-gradient-to-br from-blue-600 to-blue-700 text-white"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {row.display_name}
                                {row.is_current_student && (
                                  <span className="ml-2 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {row.batch_name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                          {formatPct(row.attendance_percent)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                          {formatPct(row.assignment_percent)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                          {formatPct(row.assessment_percent)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                          {formatPct(row.project_percent)}
                        </td>
                        <td className="px-4 py-3 text-right font-[family-name:var(--font-brand)] text-sm font-extrabold text-blue-700">
                          {formatPct(row.overall_score)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
