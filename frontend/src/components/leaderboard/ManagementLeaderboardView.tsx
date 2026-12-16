"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { UserAvatar } from "@/components/common/UserAvatar";
import {
  CrownedAvatar,
  type LeaderboardComparisonItem,
  type LeaderboardEntry,
  type LeaderboardPayload,
} from "@/components/student/LeaderboardSection";

export type ManagementRole = "FACULTY" | "COLLEGE_FACULTY" | "SUPER_ADMIN";

type BreakdownPayload = {
  entry: LeaderboardEntry;
  scope_label: string;
  period_type: string;
  period_label: string;
  date_from?: string | null;
  date_to?: string | null;
  weights: Record<string, number>;
  roll_number?: string | null;
  admission_date?: string | null;
  attendance_present: number;
  attendance_total_lectures: number;
  evaluated_daily_work_count: number;
  published_assessments_count: number;
  reviewed_projects_count: number;
  daily_work_items: Array<{
    title: string;
    marks_obtained: number;
    max_marks: number;
    percent: number;
    attempt_number?: number;
    evaluated_at?: string | null;
  }>;
  assessment_items: Array<{
    period_name: string;
    total_score: number;
    start_date: string;
    end_date: string;
  }>;
  project_items: Array<{
    project_title: string;
    marks_obtained: number;
    max_marks: number;
    percent: number;
    reviewed_at?: string | null;
  }>;
};

type ComparisonTabKey = "institutions" | "departments" | "courses" | "batches";

function formatPct(value?: number | null) {
  if (value === null || value === undefined) return "—";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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
      card: "border-amber-200/90 bg-gradient-to-b from-amber-50/75 via-white to-white shadow-sm md:-translate-y-2",
      badge: "bg-amber-50 text-amber-800 ring-amber-200",
      score: "text-amber-700",
      avatarBg: "bg-gradient-to-br from-amber-400 to-amber-600 text-white",
    };
  }
  if (rank === 2) {
    return {
      card: "border-slate-200 bg-gradient-to-b from-slate-50/85 via-white to-white shadow-sm",
      badge: "bg-slate-100 text-slate-700 ring-slate-200",
      score: "text-slate-700",
      avatarBg: "bg-gradient-to-br from-slate-400 to-slate-600 text-white",
    };
  }
  return {
    card: "border-orange-200/80 bg-gradient-to-b from-orange-50/65 via-white to-white shadow-sm",
    badge: "bg-orange-50 text-orange-800 ring-orange-200",
    score: "text-orange-700",
    avatarBg: "bg-gradient-to-br from-orange-400 to-amber-700 text-white",
  };
}

function tierBadge(tier?: string) {
  if (tier === "TOP_PERFORMER") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
        Top Performer
      </span>
    );
  }
  if (tier === "NEEDS_SUPPORT") {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
        Needs Support
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-200">
      On Track
    </span>
  );
}

const ROLE_META: Record<
  ManagementRole,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
  }
> = {
  FACULTY: {
    eyebrow: "FACULTY PORTAL · LIVE RANKINGS",
    title: "Student Leaderboard & Top Performers",
    subtitle:
      "Track rankings across your assigned batches, spot top performers, and identify students needing improvement.",
  },
  COLLEGE_FACULTY: {
    eyebrow: "COLLEGE FACULTY PORTAL · COLLEGE RANKINGS",
    title: "Student Leaderboard & Top Performers",
    subtitle:
      "Compare student performance across authorized courses and batches within your assigned college.",
  },
  SUPER_ADMIN: {
    eyebrow: "SUPER ADMIN ANALYTICS · INSTITUTION-WIDE RANKINGS",
    title: "Student Performance Analytics & Leaderboard",
    subtitle:
      "Compare colleges, departments, courses, and batches across the entire institution using one consistent formula.",
  },
};

export default function ManagementLeaderboardView({
  role,
}: {
  role: ManagementRole;
}) {
  const [data, setData] = useState<LeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [recalculateNotice, setRecalculateNotice] = useState("");
  const [error, setError] = useState("");

  // Server-backed filters
  const [institutionId, setInstitutionId] = useState("");
  const [department, setDepartment] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [periodType, setPeriodType] = useState<
    "OVERALL" | "MONTHLY" | "SEMESTER" | "CUSTOM"
  >("OVERALL");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [semester, setSemester] = useState<"SEM_1" | "SEM_2" | "FULL">("SEM_1");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Client-side quick views & search
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<
    "ALL" | "TOP_PERFORMER" | "ON_TRACK" | "NEEDS_SUPPORT"
  >("ALL");
  const [comparisonTab, setComparisonTab] =
    useState<ComparisonTabKey>("batches");

  // Detailed student report modal
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<BreakdownPayload | null>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState("");

  const buildParams = useCallback(() => {
    const params = new URLSearchParams();
    if (institutionId) params.set("institution_id", institutionId);
    if (department) params.set("department", department);
    if (courseId) params.set("course_id", courseId);
    if (batchId) params.set("batch_id", batchId);
    if (academicYearId) params.set("academic_year_id", academicYearId);
    params.set("period_type", periodType);
    if (periodType === "MONTHLY" && month) params.set("month", month);
    if (periodType === "SEMESTER" && semester) params.set("semester", semester);
    if (periodType === "CUSTOM") {
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
    }
    return params.toString();
  }, [
    academicYearId,
    batchId,
    courseId,
    dateFrom,
    dateTo,
    department,
    institutionId,
    month,
    periodType,
    semester,
  ]);

  const fetchLeaderboard = useCallback(
    async (silent = false) => {
      if (periodType === "CUSTOM" && !dateFrom && !dateTo) {
        return;
      }
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError("");

      try {
        const query = buildParams();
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
    [buildParams, dateFrom, dateTo, periodType]
  );

  useEffect(() => {
    if (periodType === "CUSTOM" && !dateFrom && !dateTo) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const query = buildParams();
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
        void fetchLeaderboard(true);
      }
    }, 20000);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchLeaderboard(true);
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
  }, [buildParams, dateFrom, dateTo, fetchLeaderboard, periodType]);

  const openStudentReport = async (studentId: string) => {
    setSelectedStudentId(studentId);
    setBreakdown(null);
    setBreakdownError("");
    setBreakdownLoading(true);
    try {
      const query = buildParams();
      const res = await fetch(
        `/api/leaderboard/students/${encodeURIComponent(studentId)}${
          query ? `?${query}` : ""
        }`,
        { cache: "no-store" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof json.detail === "string"
            ? json.detail
            : "Unable to load student performance report."
        );
      }
      setBreakdown(json as BreakdownPayload);
    } catch (err) {
      setBreakdownError(
        err instanceof Error
          ? err.message
          : "Unable to load student performance report."
      );
    } finally {
      setBreakdownLoading(false);
    }
  };

  const resetFilters = () => {
    setInstitutionId("");
    setDepartment("");
    setCourseId("");
    setBatchId("");
    setAcademicYearId("");
    setPeriodType("OVERALL");
    setDateFrom("");
    setDateTo("");
    setSearch("");
    setTierFilter("ALL");
  };

  const handleRecalculateAll = async () => {
    setRecalculating(true);
    setRecalculateNotice("");
    setError("");
    try {
      const res = await fetch("/api/leaderboard/recalculate", {
        method: "POST",
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof json.detail === "string"
            ? json.detail
            : "Unable to recalculate leaderboard snapshots."
        );
      }
      setRecalculateNotice(
        `Recalculated ${json.batches_recalculated ?? 0} batches (${
          json.snapshot_rows ?? 0
        } batch leaderboard entries).`
      );
      await fetchLeaderboard(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to recalculate leaderboard snapshots."
      );
    } finally {
      setRecalculating(false);
    }
  };

  const topThree = data?.top_three ?? [];
  const rank1 = topThree.find((e) => e.rank === 1);
  const rank2 = topThree.find((e) => e.rank === 2);
  const rank3 = topThree.find((e) => e.rank === 3);
  const orderedPodium = [rank2, rank1, rank3].filter(
    (item): item is LeaderboardEntry => Boolean(item)
  );

  const visibleEntries = useMemo(() => {
    const entries = data?.entries ?? [];
    const term = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (tierFilter !== "ALL" && entry.performance_tier !== tierFilter) {
        return false;
      }
      if (!term) return true;
      return (
        entry.display_name.toLowerCase().includes(term) ||
        entry.student_code.toLowerCase().includes(term) ||
        entry.batch_name.toLowerCase().includes(term) ||
        (entry.course_name ?? "").toLowerCase().includes(term) ||
        (entry.institution_name ?? "").toLowerCase().includes(term) ||
        (entry.department ?? "").toLowerCase().includes(term)
      );
    });
  }, [data?.entries, search, tierFilter]);

  const topPerformersList = useMemo(
    () =>
      (data?.entries ?? [])
        .filter((e) => e.performance_tier === "TOP_PERFORMER")
        .slice(0, 5),
    [data?.entries]
  );

  const needsSupportList = useMemo(
    () =>
      (data?.entries ?? [])
        .filter((e) => e.performance_tier === "NEEDS_SUPPORT")
        .slice(0, 5),
    [data?.entries]
  );

  const comparisonTabs = useMemo(() => {
    const tabs: Array<{
      key: ComparisonTabKey;
      label: string;
      items: LeaderboardComparisonItem[];
    }> = [];
    if (role === "SUPER_ADMIN" && (data?.institution_comparisons?.length ?? 0) > 1) {
      tabs.push({
        key: "institutions",
        label: "Colleges / Institutes",
        items: data?.institution_comparisons ?? [],
      });
    }
    if ((data?.department_comparisons?.length ?? 0) > 1) {
      tabs.push({
        key: "departments",
        label: "Departments",
        items: data?.department_comparisons ?? [],
      });
    }
    if ((data?.course_comparisons?.length ?? 0) > 1) {
      tabs.push({
        key: "courses",
        label: "Courses",
        items: data?.course_comparisons ?? [],
      });
    }
    if ((data?.batch_comparisons?.length ?? 0) > 1) {
      tabs.push({
        key: "batches",
        label: "Batches",
        items: data?.batch_comparisons ?? [],
      });
    }
    return tabs;
  }, [data, role]);

  const activeComparison =
    comparisonTabs.find((t) => t.key === comparisonTab) ?? comparisonTabs[0];

  const meta = ROLE_META[role];
  const filterOpts = data?.filter_options;
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_24px_50px_-25px_rgba(29,78,216,0.65)] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-sky-300/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[10.5px] font-bold tracking-[0.16em] text-sky-100">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                {meta.eyebrow}
              </span>
              {data?.period_label && (
                <span className="rounded-full border border-white/20 bg-white/15 px-3 py-1 text-[11px] font-semibold text-white">
                  {data.period_label}
                </span>
              )}
            </div>

            <h2 className="mt-3 font-[family-name:var(--font-brand)] text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
              {meta.title}
            </h2>
            <p className="mt-1.5 text-sm text-blue-100/90">{meta.subtitle}</p>
            <p className="mt-2 text-xs text-sky-100/85">
              Scoring Formula: Attendance (20%) · Daily Work (25%) · Assessments
              (30%) · Projects (25%)
              {data?.last_updated_at
                ? ` · Updated: ${formatTimestamp(data.last_updated_at)}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {role === "SUPER_ADMIN" && (
              <button
                type="button"
                disabled={recalculating}
                onClick={() => void handleRecalculateAll()}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:bg-blue-50 disabled:opacity-60"
              >
                {recalculating ? "Recalculating..." : "Recalculate All Rankings"}
              </button>
            )}
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchLeaderboard(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-4 py-2.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/25 disabled:opacity-60"
            >
              {refreshing ? "Refreshing..." : "Refresh Live Rankings"}
            </button>
          </div>
        </div>
      </section>

      {recalculateNotice && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          {recalculateNotice}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Ranked Students</p>
          <p className="mt-2 font-[family-name:var(--font-brand)] text-2xl font-extrabold text-slate-900">
            {summary?.eligible_students ?? 0}
            <span className="ml-1.5 text-sm font-semibold text-slate-400">
              / {summary?.total_students ?? 0} active
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Scope: {data?.scope_label ?? "Loading..."}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Cohort Average</p>
          <p className="mt-2 font-[family-name:var(--font-brand)] text-2xl font-extrabold text-blue-700">
            {formatPct(summary?.average_overall_score)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Weighted normalized score across scope
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setTierFilter((prev) =>
              prev === "TOP_PERFORMER" ? "ALL" : "TOP_PERFORMER"
            )
          }
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${
            tierFilter === "TOP_PERFORMER"
              ? "border-emerald-400 bg-emerald-50/70 ring-2 ring-emerald-200"
              : "border-slate-200/70 bg-white hover:border-emerald-300"
          }`}
        >
          <p className="text-xs font-semibold text-slate-500">
            Consistent High Performers
          </p>
          <p className="mt-2 font-[family-name:var(--font-brand)] text-2xl font-extrabold text-emerald-700">
            {summary?.top_performers_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            85%+ score & healthy attendance · Click to filter
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setTierFilter((prev) =>
              prev === "NEEDS_SUPPORT" ? "ALL" : "NEEDS_SUPPORT"
            )
          }
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${
            tierFilter === "NEEDS_SUPPORT"
              ? "border-rose-400 bg-rose-50/70 ring-2 ring-rose-200"
              : "border-slate-200/70 bg-white hover:border-rose-300"
          }`}
        >
          <p className="text-xs font-semibold text-slate-500">
            Needs Academic Support
          </p>
          <p className="mt-2 font-[family-name:var(--font-brand)] text-2xl font-extrabold text-rose-600">
            {summary?.needs_support_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Score &lt;60% or attendance &lt;75% · Click to filter
          </p>
        </button>
      </div>

      {/* Filters Panel */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-[family-name:var(--font-brand)] text-sm font-bold text-slate-900">
              Filters & Academic Period
            </h3>
            <p className="text-xs text-slate-400">
              Narrow rankings by period, organization level, or performance status
            </p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <label className="text-xs font-semibold text-slate-600">
            Search Student
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, code, batch..."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
          </label>

          <label className="text-xs font-semibold text-slate-600">
            Academic Period
            <select
              value={periodType}
              onChange={(e) =>
                setPeriodType(
                  e.target.value as "OVERALL" | "MONTHLY" | "SEMESTER" | "CUSTOM"
                )
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="OVERALL">Overall</option>
              <option value="MONTHLY">Monthly</option>
              <option value="SEMESTER">Semester-wise</option>
              <option value="CUSTOM">Custom Date Range</option>
            </select>
          </label>

          {periodType === "MONTHLY" && (
            <label className="text-xs font-semibold text-slate-600">
              Select Month
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              />
            </label>
          )}

          {periodType === "SEMESTER" && (
            <label className="text-xs font-semibold text-slate-600">
              Semester Window
              <select
                value={semester}
                onChange={(e) =>
                  setSemester(e.target.value as "SEM_1" | "SEM_2" | "FULL")
                }
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              >
                <option value="SEM_1">Semester 1</option>
                <option value="SEM_2">Semester 2</option>
                <option value="FULL">Full Academic Year</option>
              </select>
            </label>
          )}

          {periodType === "CUSTOM" && (
            <>
              <label className="text-xs font-semibold text-slate-600">
                From Date
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                To Date
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                />
              </label>
            </>
          )}

          {(role === "SUPER_ADMIN" ||
            (role === "COLLEGE_FACULTY" &&
              (filterOpts?.institutions.length ?? 0) > 0)) && (
            <label className="text-xs font-semibold text-slate-600">
              College / Institute
              <select
                value={institutionId}
                onChange={(e) => {
                  setInstitutionId(e.target.value);
                  setBatchId("");
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              >
                <option value="">All Colleges / Institutes</option>
                {(filterOpts?.institutions ?? []).map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(role === "SUPER_ADMIN" || role === "COLLEGE_FACULTY") &&
            (filterOpts?.departments.length ?? 0) > 0 && (
              <label className="text-xs font-semibold text-slate-600">
                Department
                <select
                  value={department}
                  onChange={(e) => {
                    setDepartment(e.target.value);
                    setBatchId("");
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                >
                  <option value="">All Departments</option>
                  {(filterOpts?.departments ?? []).map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </label>
            )}

          <label className="text-xs font-semibold text-slate-600">
            Course
            <select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setBatchId("");
              }}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="">All Courses</option>
              {(filterOpts?.courses ?? []).map((course) => (
                <option key={course.id} value={course.id}>
                  {course.label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-600">
            Batch
            <select
              value={batchId || data?.scope_id || ""}
              onChange={(e) => setBatchId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            >
              {(filterOpts?.batches ?? []).length === 0 ? (
                <option value="">No batches available</option>
              ) : (
                (filterOpts?.batches ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                    {b.secondary_label ? ` (${b.secondary_label})` : ""}
                  </option>
                ))
              )}
            </select>
          </label>

          {(filterOpts?.academic_years.length ?? 0) > 0 && (
            <label className="text-xs font-semibold text-slate-600">
              Academic Year
              <select
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value);
                  setBatchId("");
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              >
                <option value="">All Academic Years</option>
                {(filterOpts?.academic_years ?? []).map((ay) => (
                  <option key={ay.id} value={ay.id}>
                    {ay.label}
                    {ay.secondary_label ? ` (${ay.secondary_label})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="text-xs font-semibold text-slate-600">
            Performance Tier
            <select
              value={tierFilter}
              onChange={(e) =>
                setTierFilter(
                  e.target.value as
                    | "ALL"
                    | "TOP_PERFORMER"
                    | "ON_TRACK"
                    | "NEEDS_SUPPORT"
                )
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="ALL">All Ranked Students</option>
              <option value="TOP_PERFORMER">Top Performers (85%+)</option>
              <option value="ON_TRACK">On Track (60–84.9%)</option>
              <option value="NEEDS_SUPPORT">Needs Academic Support</option>
            </select>
          </label>
        </div>
      </section>

      {/* Main Data States */}
      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-48 animate-pulse rounded-2xl bg-white/80 ring-1 ring-slate-200"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl bg-white/80 ring-1 ring-slate-200" />
        </div>
      ) : error && !data ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
          <p className="font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => void fetchLeaderboard(false)}
            className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <section className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
                Top 3 Performers
              </h3>
              <span className="text-xs font-semibold text-slate-400">
                {data?.scope_label}
              </span>
            </div>

            {orderedPodium.length > 0 ? (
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
                      </span>

                      <div className="pt-3">
                        <CrownedAvatar
                          initial={student.avatar_initial}
                          name={student.display_name}
                          photoUrl={
                            student.profile_pic_url ??
                            student.profile_photo_url ??
                            null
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
                        {student.course_name ? ` · ${student.course_name}` : ""}
                      </p>
                      {student.institution_name && (
                        <p className="mt-0.5 truncate text-[11px] font-medium text-blue-600">
                          {student.institution_name}
                        </p>
                      )}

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
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                <p className="text-sm font-bold text-slate-700">
                  No ranked students match the current selection
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Rankings appear once students have submitted attendance,
                  evaluated daily work, published assessments, or project reviews
                  within the selected window.
                </p>
              </div>
            )}
          </section>

          {/* Consistent Performers vs Needs Support */}
          {(data?.entries.length ?? 0) > 0 && (
            <div className="grid gap-5 lg:grid-cols-2">
              <section className="rounded-2xl border border-emerald-200/70 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-[family-name:var(--font-brand)] text-sm font-bold text-slate-900">
                      Consistently High Performers
                    </h3>
                    <p className="text-xs text-slate-500">
                      Students achieving 85%+ overall performance with strong attendance
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                    {summary?.top_performers_count ?? 0} students
                  </span>
                </div>

                {topPerformersList.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                    No students currently meet the 85%+ high performer threshold in this view.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {topPerformersList.map((stu) => (
                      <div
                        key={stu.student_id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            src={stu.profile_pic_url ?? stu.profile_photo_url}
                            name={stu.display_name}
                            size="sm"
                            fallbackClassName="bg-emerald-600 text-white"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              #{stu.rank} {stu.display_name}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {stu.batch_name} · Att {formatPct(stu.attendance_percent)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openStudentReport(stu.student_id)}
                          className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          {formatPct(stu.overall_score)}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-rose-200/70 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-[family-name:var(--font-brand)] text-sm font-bold text-slate-900">
                      Students Requiring Academic Support
                    </h3>
                    <p className="text-xs text-slate-500">
                      Students below 60% overall score or below 75% attendance
                    </p>
                  </div>
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                    {summary?.needs_support_count ?? 0} students
                  </span>
                </div>

                {needsSupportList.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                    All ranked students in this view are currently on track or above 60% &amp; 75% attendance.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {needsSupportList.map((stu) => (
                      <div
                        key={stu.student_id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50/40 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            src={stu.profile_pic_url ?? stu.profile_photo_url}
                            name={stu.display_name}
                            size="sm"
                            fallbackClassName="bg-rose-600 text-white"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              #{stu.rank} {stu.display_name}
                            </p>
                            <p className="truncate text-[11px] text-rose-700">
                              {stu.needs_attention_reason ?? stu.batch_name}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openStudentReport(stu.student_id)}
                          className="shrink-0 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
                        >
                          {formatPct(stu.overall_score)}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Cross-Group Comparisons */}
          {comparisonTabs.length > 0 && activeComparison && (
            <section className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-[family-name:var(--font-brand)] text-base font-bold text-slate-900">
                    Performance Comparison Breakdown
                  </h3>
                  <p className="text-xs text-slate-500">
                    Compare cohorts side-by-side using the same weighted formula
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
                  {comparisonTabs.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setComparisonTab(t.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeComparison.key === t.key
                          ? "bg-white text-blue-700 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t.label} ({t.items.length})
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {activeComparison.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 transition hover:border-blue-200 hover:bg-white"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate font-[family-name:var(--font-brand)] text-sm font-bold text-slate-900">
                          {item.name}
                        </h4>
                        {item.secondary_label && (
                          <p className="truncate text-[11px] text-slate-500">
                            {item.secondary_label}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-extrabold text-blue-700">
                        {formatPct(item.average_score)}
                      </span>
                    </div>

                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                        style={{
                          width: `${Math.min(100, Math.max(0, item.average_score))}%`,
                        }}
                      />
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                      <span>Students: {item.student_count}</span>
                      <span>Att Avg: {formatPct(item.average_attendance)}</span>
                      <span>Daily Work: {formatPct(item.average_assignment)}</span>
                      <span>Assessments: {formatPct(item.average_assessment)}</span>
                    </div>

                    {item.top_student_name && (
                      <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px]">
                        <span className="truncate text-slate-500">
                          Top:{" "}
                          <strong className="text-slate-800">
                            {item.top_student_name}
                          </strong>
                        </span>
                        <span className="font-bold text-amber-700">
                          {formatPct(item.top_student_score)}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Full Rankings Table */}
          <section className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
                  Ranked Leaderboard Standings ({visibleEntries.length})
                </h3>
              </div>
              {error && (
                <span className="text-xs font-semibold text-rose-600">
                  {error}
                </span>
              )}
            </div>

            {visibleEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                No students match your current search or tier filter.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Batch / Program</th>
                      <th className="px-4 py-3">Attendance</th>
                      <th className="px-4 py-3">Daily Work</th>
                      <th className="px-4 py-3">Assessments</th>
                      <th className="px-4 py-3">Projects</th>
                      <th className="px-4 py-3">Standing</th>
                      <th className="px-4 py-3 text-right">Overall Score</th>
                      <th className="px-4 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {visibleEntries.map((row) => (
                      <tr
                        key={row.student_id}
                        className="transition hover:bg-blue-50/40"
                      >
                        <td className="px-4 py-3 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <span>#{row.rank}</span>
                            {row.rank <= 3 && (
                              <span className="text-xs" aria-label={`Rank ${row.rank}`}>
                                {row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : "🥉"}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              src={row.profile_pic_url ?? row.profile_photo_url ?? null}
                              name={row.display_name || row.avatar_initial}
                              size="sm"
                              className="ring-1 ring-slate-200/80 shadow-sm"
                              fallbackClassName="bg-gradient-to-br from-blue-600 to-blue-700 text-white"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {row.display_name}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {row.student_code}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-slate-800">
                            {row.batch_name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {[row.course_name, row.institution_name, row.department]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </p>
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
                        <td className="px-4 py-3">
                          {tierBadge(row.performance_tier)}
                        </td>
                        <td className="px-4 py-3 text-right font-[family-name:var(--font-brand)] text-sm font-extrabold text-blue-700">
                          {formatPct(row.overall_score)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openStudentReport(row.student_id)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50"
                          >
                            Report →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Student Performance Breakdown Modal */}
      {selectedStudentId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Student Performance Report"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                  Detailed Performance Breakdown
                </p>
                <h3 className="mt-1 font-[family-name:var(--font-brand)] text-xl font-bold text-slate-900">
                  {breakdown?.entry.display_name ?? "Loading Student Report..."}
                </h3>
                {breakdown && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Rank #{breakdown.entry.rank} · {breakdown.entry.student_code} ·{" "}
                    {breakdown.entry.batch_name}
                    {breakdown.entry.institution_name
                      ? ` · ${breakdown.entry.institution_name}`
                      : ""}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedStudentId(null)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            {breakdownLoading ? (
              <div className="space-y-3 py-8">
                <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
                <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
              </div>
            ) : breakdownError ? (
              <div className="my-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                {breakdownError}
              </div>
            ) : breakdown ? (
              <div className="mt-5 space-y-5">
                <div className="grid gap-3 sm:grid-cols-5">
                  <div className="rounded-2xl bg-blue-50 p-3.5 sm:col-span-1">
                    <p className="text-[11px] font-bold text-blue-700">Overall</p>
                    <p className="mt-1 text-xl font-extrabold text-blue-800">
                      {formatPct(breakdown.entry.overall_score)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Attendance (20%)
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {formatPct(breakdown.entry.attendance_percent)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {breakdown.attendance_present}/{breakdown.attendance_total_lectures} lectures
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Daily Work (25%)
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {formatPct(breakdown.entry.assignment_percent)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {breakdown.evaluated_daily_work_count} evaluated
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Assessments (30%)
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {formatPct(breakdown.entry.assessment_percent)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {breakdown.published_assessments_count} published
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Projects (25%)
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {formatPct(breakdown.entry.project_percent)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {breakdown.reviewed_projects_count} reviewed
                    </p>
                  </div>
                </div>

                {/* Daily Work Details */}
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Daily Work Evaluations ({breakdown.daily_work_items.length})
                  </h4>
                  {breakdown.daily_work_items.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                      No evaluated Daily Work submissions in this period.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {breakdown.daily_work_items.map((item, idx) => (
                        <div
                          key={`${item.title}-${idx}`}
                          className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-800">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Evaluated {formatDate(item.evaluated_at)}
                            </p>
                          </div>
                          <span className="font-bold text-blue-700">
                            {item.marks_obtained}/{item.max_marks} ({item.percent}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Assessment Details */}
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Published Assessments ({breakdown.assessment_items.length})
                  </h4>
                  {breakdown.assessment_items.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                      No published assessment periods in this window.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {breakdown.assessment_items.map((item, idx) => (
                        <div
                          key={`${item.period_name}-${idx}`}
                          className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-800">
                              {item.period_name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatDate(item.start_date)} –{" "}
                              {formatDate(item.end_date)}
                            </p>
                          </div>
                          <span className="font-bold text-blue-700">
                            {item.total_score}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Project Evaluation Details */}
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Project Evaluations ({breakdown.project_items.length})
                  </h4>
                  {breakdown.project_items.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                      No graded project evaluations in this period.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {breakdown.project_items.map((item, idx) => (
                        <div
                          key={`${item.project_title}-${idx}`}
                          className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-800">
                              {item.project_title}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Reviewed {formatDate(item.reviewed_at)}
                            </p>
                          </div>
                          <span className="font-bold text-blue-700">
                            {item.marks_obtained}/{item.max_marks} ({item.percent}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
