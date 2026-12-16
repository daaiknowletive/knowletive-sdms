"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type Student = {
  student_id: string;
  student_code: string;
  roll_number: string | null;
  student_name: string;
  student_status: string;
  student_profile_pic_url?: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
  course_id: string;
  course_name: string;
  academic_year_id: string;
  academic_year: string;
};

type ActivityEvent = {
  event_type: string;
  event_date: string;
  title: string;
  status: string;
  details: {
    late_minutes?: number | null;
    remarks?: string | null;
    learning_hours?: number;
    daily_summary?: string | null;
    achievements?: string | null;
    challenges?: string | null;
    faculty_feedback?: string | null;
    reviewed_at?: string | null;
    tasks?: {
      title: string;
      description: string | null;
      status: string;
    }[];
    activity_type?: string;
    end_date?: string;
    venue?: string | null;
    score?: number | null;
    feedback?: string | null;
    total_score?: number;
    total_points?: number;
    period_start?: string;
    period_end?: string;
  };
};

type TimelineResponse = {
  student: {
    student_id: string;
    student_code: string;
    student_name: string;
    roll_number: string | null;
    status: string;
    student_profile_pic_url?: string | null;
    profile_photo_url?: string | null;
    profile_pic_url?: string | null;
  };
  total_events: number;
  timeline: ActivityEvent[];
};

type Pagination = {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
};

type StudentListResponse = {
  items: Student[];
  pagination: Pagination;
};

type FilterOption = {
  id: string;
  name: string;
  code?: string | null;
};

type FilterOptionsResponse = {
  batches: FilterOption[];
  courses: FilterOption[];
  academic_years: FilterOption[];
};

const INPUT_CLASS =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60";

const BUTTON_CLASS =
  "rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100";

function formatDate(value: string) {
  if (!value) return "—";

  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

function formatLabel(value: string) {
  return value.replaceAll("_", " ");
}

function getErrorMessage(data: unknown, fallback: string) {
  if (
    data &&
    typeof data === "object" &&
    "detail" in data &&
    typeof data.detail === "string"
  ) {
    return data.detail;
  }

  return fallback;
}

function eventColor(type: string) {
  switch (type) {
    case "ATTENDANCE":
      return "bg-blue-50 text-blue-700 ring-1 ring-blue-200";
    case "DAILY_TRACKER":
      return "bg-violet-50 text-violet-700 ring-1 ring-violet-200";
    case "ACTIVITY":
      return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
    case "SCORING":
      return "bg-amber-50 text-amber-700 ring-1 ring-amber-200";
    default:
      return "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
  }
}

function eventAccent(type: string) {
  switch (type) {
    case "ATTENDANCE":
      return "from-blue-500 to-sky-400";
    case "DAILY_TRACKER":
      return "from-violet-500 to-fuchsia-400";
    case "ACTIVITY":
      return "from-emerald-500 to-teal-400";
    case "SCORING":
      return "from-amber-500 to-orange-400";
    default:
      return "from-slate-400 to-slate-500";
  }
}

function statusColor(status: string) {
  switch (status.toUpperCase()) {
    case "PRESENT":
    case "COMPLETED":
    case "REVIEWED":
    case "ATTENDED":
    case "PUBLISHED":
      return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
    case "ABSENT":
    case "CANCELLED":
      return "bg-red-50 text-red-700 ring-1 ring-red-200";
    case "LATE":
    case "PENDING":
    case "REGISTERED":
    case "SUBMITTED":
      return "bg-amber-50 text-amber-700 ring-1 ring-amber-200";
    default:
      return "bg-slate-100 text-slate-600 ring-1 ring-slate-200";
  }
}

export default function StudentActivityPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [search, setSearch] = useState("");
  const [batchId, setBatchId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");

  // Filter dropdown options
  const [filterOptions, setFilterOptions] =
    useState<FilterOptionsResponse>({
      batches: [],
      courses: [],
      academic_years: [],
    });

  const [loadingFilters, setLoadingFilters] = useState(true);
  const [filterError, setFilterError] = useState("");

  const [page, setPage] = useState(1);

  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [timelineData, setTimelineData] =
    useState<TimelineResponse | null>(null);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [loadingStudents, setLoadingStudents] = useState(true);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  const [error, setError] = useState("");
  const [timelineError, setTimelineError] = useState("");

  // --------------------------------------------------
  // LOAD FILTER OPTIONS
  // --------------------------------------------------

  const loadFilterOptions = useCallback(async () => {
    setLoadingFilters(true);
    setFilterError("");

    try {
      const response = await fetch(
        "/api/admin/student-activity/filters",
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Unable to load filter options.")
        );
      }

      setFilterOptions({
        batches: data.batches || [],
        courses: data.courses || [],
        academic_years: data.academic_years || [],
      });
    } catch (err) {
      setFilterError(
        err instanceof Error
          ? err.message
          : "Unable to load filter options."
      );
    } finally {
      setLoadingFilters(false);
    }
  }, []);

  // --------------------------------------------------
  // LOAD STUDENTS
  // --------------------------------------------------

  const loadStudents = useCallback(async () => {
    setLoadingStudents(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: "20",
      });

      if (search.trim()) params.set("search", search.trim());
      if (batchId) params.set("batch_id", batchId);
      if (courseId) params.set("course_id", courseId);

      if (academicYearId) {
        params.set("academic_year_id", academicYearId);
      }

      const response = await fetch(
        `/api/admin/student-activity/students?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Unable to load students.")
        );
      }

      const result = data as StudentListResponse;

      setStudents(result.items || []);
      setPagination(result.pagination || null);

      setSelectedStudentId((current) => {
        if (
          current &&
          result.items.some((student) => student.student_id === current)
        ) {
          return current;
        }

        return "";
      });

      setTimelineData(null);
    } catch (err) {
      setStudents([]);
      setPagination(null);
      setError(
        err instanceof Error ? err.message : "Unable to load students."
      );
    } finally {
      setLoadingStudents(false);
    }
  }, [search, batchId, courseId, academicYearId, page]);

  // --------------------------------------------------
  // INITIAL DATA LOADING
  // --------------------------------------------------

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadStudents();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadStudents]);

  useEffect(() => {
    loadFilterOptions();
  }, [loadFilterOptions]);

  // --------------------------------------------------
  // LOAD STUDENT TIMELINE
  // --------------------------------------------------

  async function loadTimeline(studentId: string) {
    if (!studentId) {
      setTimelineData(null);
      return;
    }

    setSelectedStudentId(studentId);
    setLoadingTimeline(true);
    setTimelineError("");
    setTimelineData(null);

    try {
      const params = new URLSearchParams();

      if (fromDate) params.set("from_date", fromDate);
      if (toDate) params.set("to_date", toDate);

      const query = params.toString();

      const response = await fetch(
        `/api/admin/student-activity/students/${encodeURIComponent(
          studentId
        )}/timeline${query ? `?${query}` : ""}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Unable to load student timeline.")
        );
      }

      setTimelineData(data as TimelineResponse);
    } catch (err) {
      setTimelineError(
        err instanceof Error
          ? err.message
          : "Unable to load student timeline."
      );
    } finally {
      setLoadingTimeline(false);
    }
  }

  // --------------------------------------------------
  // SELECTED STUDENT
  // --------------------------------------------------

  const selectedStudent = students.find(
    (student) => student.student_id === selectedStudentId
  );

  // --------------------------------------------------
  // SUMMARY
  // --------------------------------------------------

  const summary = {
    attendance:
      timelineData?.timeline.filter(
        (event) => event.event_type === "ATTENDANCE"
      ).length || 0,

    trackers:
      timelineData?.timeline.filter(
        (event) => event.event_type === "DAILY_TRACKER"
      ).length || 0,

    activities:
      timelineData?.timeline.filter(
        (event) => event.event_type === "ACTIVITY"
      ).length || 0,

    scores:
      timelineData?.timeline.filter(
        (event) => event.event_type === "SCORING"
      ).length || 0,
  };

  // --------------------------------------------------
  // RESET FILTERS
  // --------------------------------------------------

  function resetFilters() {
    setSearch("");
    setBatchId("");
    setCourseId("");
    setAcademicYearId("");
    setPage(1);
    setSelectedStudentId("");
    setTimelineData(null);
    setFromDate("");
    setToDate("");
  }

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>
      <div className="mx-auto max-w-7xl space-y-6 px-5 py-6 sm:py-8">
        <div>
          {/* HERO */}
          <header className="k-rise relative flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 pb-24 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-10 sm:pb-28">
            <div aria-hidden="true" className="pointer-events-none absolute -left-10 bottom-0 h-56 w-56 rounded-full bg-violet-400/30 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-sky-300/30 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]" />
            <svg className="pointer-events-none absolute -bottom-8 right-28 hidden h-64 w-64 -rotate-6 text-white/10 md:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={0.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>

            <div className="relative max-w-2xl">
              <Link
                href="/super-admin/dashboard"
                className="text-xs font-semibold text-sky-100/90 transition hover:text-white"
              >
                ← Back to Dashboard
              </Link>

              <span className="mt-4 flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10.5px] font-bold tracking-[0.18em] text-sky-100 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
                ACTIVITY MONITORING
              </span>

              <h1 className="mt-4 text-3xl font-bold tracking-[-0.04em] sm:text-5xl">
                Student Activity Monitoring
              </h1>

              <p className="mt-3 text-sm leading-6 text-blue-100/90">
                Monitor student attendance, learning progress and activities.
              </p>
            </div>
          </header>

          {/* STATS (overlap the hero) */}
          <div className="relative z-10 -mt-14 grid grid-cols-2 gap-4 px-2 sm:px-6 lg:grid-cols-4">
            {[
              {
                label: "Total students",
                value: pagination?.total ?? students.length,
                bar: "from-blue-500 to-blue-600",
                chip: "bg-blue-50 text-blue-600 ring-blue-100",
                icon: <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
              },
              {
                label: "Shown on this page",
                value: students.length,
                bar: "from-violet-500 to-indigo-500",
                chip: "bg-violet-50 text-violet-600 ring-violet-100",
                icon: <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>,
              },
              {
                label: "Active on this page",
                value: students.filter(
                  (student) => student.student_status?.toUpperCase() === "ACTIVE"
                ).length,
                bar: "from-emerald-400 to-emerald-600",
                chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
                icon: <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></svg>,
              },
              {
                label: "Events in open report",
                value: timelineData ? timelineData.total_events : "—",
                bar: "from-amber-400 to-orange-500",
                chip: "bg-amber-50 text-amber-600 ring-amber-100",
                icon: <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>,
              },
            ].map((stat, i) => (
              <div
                key={stat.label}
                style={{ animationDelay: `${i * 70}ms` }}
                className="k-rise group relative overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]"
              >
                <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.bar}`} />
                <div aria-hidden="true" className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${stat.bar}`} />

                <div className="relative flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-slate-500">{stat.label}</p>
                  <div className={`grid h-10 w-10 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${stat.chip}`}>
                    {stat.icon}
                  </div>
                </div>

                <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* ERROR */}

        {error && (
          <div className="k-fade rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
            {error}
          </div>
        )}

        {/* FILTERS */}

        <section className="k-rise p-5 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">
                Find students
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Search and filter students using their academic details.
              </p>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              Reset filters
            </button>
          </div>

          {/* FILTER ERROR */}

          {filterError && (
            <div className="mb-4 k-fade rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
              {filterError}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {/* SEARCH */}

            <label className="text-sm font-semibold text-slate-700">
              Search student

              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Student name or student code"
                className={INPUT_CLASS}
              />
            </label>

            {/* BATCH DROPDOWN */}

            <label className="text-sm font-semibold text-slate-700">
              Batch

              <select
                value={batchId}
                onChange={(event) => {
                  setBatchId(event.target.value);
                  setPage(1);
                }}
                className={INPUT_CLASS}
                disabled={loadingFilters}
              >
                <option value="">
                  {loadingFilters ? "Loading batches..." : "All batches"}
                </option>

                {filterOptions.batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                    {batch.code ? ` (${batch.code})` : ""}
                  </option>
                ))}
              </select>
            </label>

            {/* COURSE DROPDOWN */}

            <label className="text-sm font-semibold text-slate-700">
              Course

              <select
                value={courseId}
                onChange={(event) => {
                  setCourseId(event.target.value);
                  setPage(1);
                }}
                className={INPUT_CLASS}
                disabled={loadingFilters}
              >
                <option value="">
                  {loadingFilters ? "Loading courses..." : "All courses"}
                </option>

                {filterOptions.courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                  </option>
                ))}
              </select>
            </label>

            {/* ACADEMIC YEAR DROPDOWN */}

            <label className="text-sm font-semibold text-slate-700">
              Academic Year

              <select
                value={academicYearId}
                onChange={(event) => {
                  setAcademicYearId(event.target.value);
                  setPage(1);
                }}
                className={INPUT_CLASS}
                disabled={loadingFilters}
              >
                <option value="">
                  {loadingFilters
                    ? "Loading academic years..."
                    : "All academic years"}
                </option>

                {filterOptions.academic_years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {/* STUDENT LIST */}

        <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h2 className="font-bold text-slate-900">
                Students
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {pagination
                  ? `${pagination.total} accessible student(s)`
                  : "Loading student records..."}
              </p>
            </div>

            <button
              type="button"
              onClick={loadStudents}
              disabled={loadingStudents}
              className={`${BUTTON_CLASS} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
            >
              {loadingStudents ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {loadingStudents ? (
            <div className="grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="animate-pulse overflow-hidden rounded-2xl border border-slate-200/60 bg-white"
                >
                  <div className="h-16 bg-slate-100" />
                  <div className="space-y-3 p-5">
                    <div className="-mt-10 h-14 w-14 rounded-2xl bg-slate-200 ring-4 ring-white" />
                    <div className="h-4 w-2/3 rounded bg-slate-100" />
                    <div className="h-3 w-1/2 rounded bg-slate-100" />
                    <div className="h-12 rounded-xl bg-slate-50" />
                  </div>
                </div>
              ))}
            </div>
          ) : students.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/25 ring-4 ring-blue-100">
                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>
              </div>
              <p className="mt-4 text-lg font-bold tracking-tight text-slate-900">
                No accessible students found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try adjusting the search or filters.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 p-5 sm:grid-cols-2 xl:grid-cols-3">
              {students.map((student, index) => (
                <article
                  key={student.student_id}
                  style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
                  className={`k-rise group overflow-hidden rounded-2xl border bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(30,64,140,0.4)] ${
                    selectedStudentId === student.student_id
                      ? "border-blue-500 ring-4 ring-blue-100"
                      : "border-slate-200/60"
                  }`}
                >
                  <div className="relative h-16 bg-gradient-to-br from-[#1e3a8a] via-blue-600 to-sky-400">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"
                    />
                    {selectedStudentId === student.student_id && (
                      <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold tracking-wide text-blue-700">
                        VIEWING
                      </span>
                    )}
                  </div>

                  <div className="px-5 pb-5">
                    <div className="relative z-10 -mt-7 w-fit transition group-hover:scale-105">
                      <UserAvatar
                        src={student.student_profile_pic_url ?? student.profile_pic_url ?? student.profile_photo_url}
                        name={student.student_name || "?"}
                        sizeClass="h-14 w-14"
                        shapeClass="rounded-2xl"
                        className="shadow-lg shadow-blue-600/30 ring-4 ring-white"
                        fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 text-xl font-bold text-white shadow-lg shadow-blue-600/30 ring-4 ring-white"
                      />
                    </div>

                    <h3 className="mt-3 truncate text-base font-bold tracking-tight text-slate-900">
                      {student.student_name}
                    </h3>

                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
                        {student.student_code}
                      </span>
                      <span className="text-xs text-slate-500">
                        Roll: {student.roll_number || "—"}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <span className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                        {student.batch_name}
                      </span>
                      <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200">
                        {student.course_name}
                      </span>
                      <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                        {student.academic_year}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => loadTimeline(student.student_id)}
                      disabled={loadingTimeline}
                      className="mt-4 w-full rounded-xl border border-blue-200 bg-blue-50/60 py-2.5 text-sm font-semibold text-blue-700 transition hover:border-blue-600 hover:bg-blue-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      View activity
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* PAGINATION */}

          {pagination && pagination.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-5 py-4">
              <p className="text-sm text-slate-500">
                Page {pagination.page} of {pagination.total_pages}
              </p>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loadingStudents}
                  onClick={() => setPage((current) => current - 1)}
                  className={`${BUTTON_CLASS} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
                >
                  Previous
                </button>

                <button
                  type="button"
                  disabled={
                    page >= pagination.total_pages || loadingStudents
                  }
                  onClick={() => setPage((current) => current + 1)}
                  className={`${BUTTON_CLASS} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>

        {/* TIMELINE */}

        {selectedStudentId && (
          <section className="space-y-5">
            {/* STUDENT REPORT */}

            <div className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
              <div className="relative h-24 bg-gradient-to-br from-[#1e3a8a] via-blue-600 to-sky-400">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"
                />
              </div>

              <div className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="relative z-10 -mt-12 shrink-0">
                    <UserAvatar
                      src={
                        timelineData?.student.student_profile_pic_url ??
                        timelineData?.student.profile_pic_url ??
                        timelineData?.student.profile_photo_url ??
                        selectedStudent?.student_profile_pic_url ??
                        selectedStudent?.profile_pic_url ??
                        selectedStudent?.profile_photo_url
                      }
                      name={
                        timelineData?.student.student_name ||
                        selectedStudent?.student_name ||
                        "S"
                      }
                      sizeClass="h-16 w-16"
                      shapeClass="rounded-2xl"
                      className="shadow-xl shadow-blue-600/30 ring-4 ring-white"
                      fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 text-2xl font-bold text-white shadow-xl shadow-blue-600/30 ring-4 ring-white"
                    />
                  </div>

                  <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">
                    Student activity report
                  </p>

                  <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
                    {timelineData?.student.student_name ||
                      selectedStudent?.student_name ||
                      "Student timeline"}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {timelineData?.student.student_code ||
                      selectedStudent?.student_code}
                  </p>
                  </div>
                </div>

                <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                  Read only
                </span>
              </div>

              {/* SUMMARY CARDS */}

              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: "Attendance records",
                    value: summary.attendance,
                    bar: "from-blue-500 to-blue-600",
                    chip: "bg-blue-50 text-blue-600 ring-blue-100",
                    icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18M9 15l2 2 4-4" /></svg>),
                  },
                  {
                    label: "Daily trackers",
                    value: summary.trackers,
                    bar: "from-violet-500 to-violet-600",
                    chip: "bg-violet-50 text-violet-600 ring-violet-100",
                    icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>),
                  },
                  {
                    label: "Activities",
                    value: summary.activities,
                    bar: "from-emerald-400 to-emerald-600",
                    chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
                    icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>),
                  },
                  {
                    label: "Published scores",
                    value: summary.scores,
                    bar: "from-amber-400 to-amber-500",
                    chip: "bg-amber-50 text-amber-600 ring-amber-100",
                    icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6" /><path d="M8.5 14 7 22l5-3 5 3-1.5-8" /></svg>),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-4 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-24px_rgba(30,64,140,0.35)]"
                  >
                    <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${item.bar}`} />

                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[13px] font-semibold text-slate-500">
                        {item.label}
                      </p>

                      <div className={`grid h-10 w-10 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${item.chip}`}>
                        {item.icon}
                      </div>
                    </div>

                    <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
              </div>
            </div>

            {/* DATE FILTER */}

            <div className="k-rise p-5 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
              <h3 className="font-bold text-slate-900">
                Timeline date filter
              </h3>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <label className="text-sm font-semibold text-slate-700">
                  From date

                  <input
                    type="date"
                    value={fromDate}
                    onChange={(event) => setFromDate(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  To date

                  <input
                    type="date"
                    value={toDate}
                    onChange={(event) => setToDate(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => loadTimeline(selectedStudentId)}
                    disabled={loadingTimeline}
                    className={`${BUTTON_CLASS} w-full bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
                  >
                    Apply date filter
                  </button>
                </div>
              </div>

              {timelineError && (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {timelineError}
                </p>
              )}
            </div>

            {/* TIMELINE EVENTS */}

            <div className="k-rise p-5 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900">
                    Student activity timeline
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    Attendance, trackers, activities and published scores.
                  </p>
                </div>

                <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                  {timelineData?.total_events ?? 0} events
                </span>
              </div>

              {loadingTimeline ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Loading student activity timeline...
                </div>
              ) : timelineData?.timeline.length ? (
                <div className="space-y-4">
                  {timelineData.timeline.map((event, index) => (
                    <article
                      key={`${event.event_type}-${event.event_date}-${index}`}
                      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 pl-7 transition hover:border-blue-200 hover:shadow-md"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${eventAccent(event.event_type)}`}
                      />
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${eventColor(
                                event.event_type
                              )}`}
                            >
                              {formatLabel(event.event_type)}
                            </span>

                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${statusColor(
                                event.status
                              )}`}
                            >
                              {formatLabel(event.status)}
                            </span>
                          </div>

                          <h4 className="mt-3 font-bold text-slate-900">
                            {event.title}
                          </h4>
                        </div>

                        <time className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                          {formatDate(event.event_date)}
                        </time>
                      </div>

                      <div className="mt-4 space-y-3 text-sm text-slate-600">
                        {/* ATTENDANCE */}

                        {event.event_type === "ATTENDANCE" && (
                          <>
                            {event.details.late_minutes != null && (
                              <p>
                                Late by: {event.details.late_minutes} minutes
                              </p>
                            )}

                            {event.details.remarks && (
                              <p>Remarks: {event.details.remarks}</p>
                            )}
                          </>
                        )}

                        {/* DAILY TRACKER */}

                        {event.event_type === "DAILY_TRACKER" && (
                          <>
                            <p>
                              <strong>Learning hours:</strong>{" "}
                              {event.details.learning_hours ?? 0}
                            </p>

                            {event.details.daily_summary && (
                              <p>
                                <strong>Daily summary:</strong>{" "}
                                {event.details.daily_summary}
                              </p>
                            )}

                            {event.details.achievements && (
                              <p>
                                <strong>Achievements:</strong>{" "}
                                {event.details.achievements}
                              </p>
                            )}

                            {event.details.challenges && (
                              <p>
                                <strong>Challenges:</strong>{" "}
                                {event.details.challenges}
                              </p>
                            )}

                            {event.details.faculty_feedback && (
                              <p>
                                <strong>Faculty feedback:</strong>{" "}
                                {event.details.faculty_feedback}
                              </p>
                            )}

                            {event.details.reviewed_at && (
                              <p>
                                <strong>Reviewed at:</strong>{" "}
                                {new Date(
                                  event.details.reviewed_at
                                ).toLocaleString("en-IN")}
                              </p>
                            )}

                            {event.details.tasks &&
                              event.details.tasks.length > 0 && (
                                <div>
                                  <strong>Tasks</strong>

                                  <ul className="mt-2 space-y-2">
                                    {event.details.tasks.map(
                                      (task, taskIndex) => (
                                        <li
                                          key={`${task.title}-${taskIndex}`}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                                        >
                                          <span>{task.title}</span>

                                          <span
                                            className={`rounded-full px-2 py-1 text-xs font-semibold ${statusColor(
                                              task.status
                                            )}`}
                                          >
                                            {formatLabel(task.status)}
                                          </span>
                                        </li>
                                      )
                                    )}
                                  </ul>
                                </div>
                              )}
                          </>
                        )}

                        {/* ACTIVITIES */}

                        {event.event_type === "ACTIVITY" && (
                          <>
                            <p>
                              <strong>Activity type:</strong>{" "}
                              {formatLabel(
                                event.details.activity_type || "OTHER"
                              )}
                            </p>

                            {event.details.end_date && (
                              <p>
                                <strong>End date:</strong>{" "}
                                {formatDate(event.details.end_date)}
                              </p>
                            )}

                            {event.details.venue && (
                              <p>
                                <strong>Venue:</strong> {event.details.venue}
                              </p>
                            )}

                            {event.details.score != null && (
                              <p>
                                <strong>Score:</strong> {event.details.score}
                              </p>
                            )}

                            {event.details.feedback && (
                              <p>
                                <strong>Feedback:</strong>{" "}
                                {event.details.feedback}
                              </p>
                            )}
                          </>
                        )}

                        {/* SCORING */}

                        {event.event_type === "SCORING" && (
                          <>
                            <p>
                              <strong>Score:</strong>{" "}
                              {event.details.total_score ?? 0} /{" "}
                              {event.details.total_points ?? 0}
                            </p>

                            {event.details.period_start &&
                              event.details.period_end && (
                                <p>
                                  <strong>Scoring period:</strong>{" "}
                                  {formatDate(event.details.period_start)} –{" "}
                                  {formatDate(event.details.period_end)}
                                </p>
                              )}

                            {event.details.remarks && (
                              <p>
                                <strong>Remarks:</strong>{" "}
                                {event.details.remarks}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : timelineData ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-10 text-center text-sm text-slate-500">
                  No activity records found for this student and date range.
                </div>
              ) : !timelineError ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-10 text-center text-sm text-slate-500">
                  Select a student and click View activity.
                </div>
              ) : null}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}