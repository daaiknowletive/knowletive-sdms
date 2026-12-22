"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";

type FacultyItem = {
  faculty_id: string;
  full_name: string;
  email: string;
  employee_code: string | null;
};

type StudentRow = {
  enrollment_id: string;
  student_id: string;
  student_code: string;
  full_name: string;
  email: string;
  phone: string | null;
  course_name: string | null;
  enrollment_date: string | null;
  enrollment_status: string;
  student_status: string;
};

type RecentActivity = {
  type: "ATTENDANCE" | "ASSIGNMENT" | string;
  title: string;
  date: string;
};

type BatchDetailsResponse = {
  batch: {
    id: string;
    name: string;
    code: string | null;
    course_name: string | null;
    academic_year_name: string | null;
    capacity: number | null;
    start_date: string | null;
    end_date: string | null;
    duration_days: number | null;
    course_duration_months: number | null;
    is_active: boolean;
    computed_status: string;
    total_assigned_students: number;
    created_at: string | null;
  };
  assigned_faculty: FacultyItem[];
  attendance_overview: {
    total_lectures: number;
    average_attendance_percent: number;
  };
  students: {
    items: StudentRow[];
    total: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
  recent_activities: RecentActivity[];
};

const CARD =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

function statusBadgeClasses(status: string) {
  const s = status.toUpperCase();
  if (s === "ACTIVE") return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (s === "UPCOMING") return "bg-blue-50 text-blue-700 ring-blue-200";
  if (s === "COMPLETED") return "bg-indigo-50 text-indigo-700 ring-indigo-200";
  if (s === "ON_HOLD") return "bg-amber-50 text-amber-800 ring-amber-200";
  if (s === "TRANSFERRED") return "bg-sky-50 text-sky-700 ring-sky-200";
  return "bg-slate-100 text-slate-600 ring-slate-200";
}

export default function BatchDetailsPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = use(params);
  const [data, setData] = useState<BatchDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (searchQuery.trim()) qs.set("search", searchQuery.trim());

      const res = await fetch(
        `/api/admin/batches/${encodeURIComponent(batchId)}/details?${qs.toString()}`,
        {
          credentials: "include",
          cache: "no-store",
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof body?.detail === "string"
            ? body.detail
            : "Unable to load batch details."
        );
      }
      setData(body as BatchDetailsResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load batch details."
      );
    } finally {
      setLoading(false);
    }
  }, [batchId, page, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDetails();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetails]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput);
  }

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] text-slate-900 antialiased">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              Academic Management / Batches / Details
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
              {data?.batch.name || "Batch Details"}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/super-admin/batches"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              ← Back to Batches
            </Link>
            <button
              type="button"
              onClick={() => void loadDetails()}
              disabled={loading}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              ↻ Refresh
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className={`${CARD} p-12 text-center text-sm text-slate-500`}>
            Loading batch details...
          </div>
        ) : data ? (
          <>
            {/* BATCH INFORMATION CARD */}
            <section className={`${CARD} p-6`}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-bold text-slate-900">
                      Batch Information
                    </h2>
                    <span
                      className={`inline-flex rounded-full px-3 py-0.5 text-xs font-bold ring-1 ${statusBadgeClasses(
                        data.batch.computed_status
                      )}`}
                    >
                      {data.batch.computed_status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Code: {data.batch.code || "—"} • Batch ID:{" "}
                    <span className="font-mono">{data.batch.id}</span>
                  </p>
                </div>

                <div className="rounded-xl bg-blue-50 px-4 py-2 text-right ring-1 ring-blue-100">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-600">
                    Total Assigned Students
                  </p>
                  <p className="text-2xl font-bold text-blue-900">
                    {data.batch.total_assigned_students}
                    {data.batch.capacity ? (
                      <span className="text-sm font-medium text-blue-600">
                        {" "}
                        / {data.batch.capacity}
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>

              <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    Course / Program
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {data.batch.course_name || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    Academic Year
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {data.batch.academic_year_name || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    Start Date
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {formatDate(data.batch.start_date)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    End Date
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {formatDate(data.batch.end_date)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    Batch Duration
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {data.batch.duration_days
                      ? `${data.batch.duration_days} days`
                      : data.batch.course_duration_months
                        ? `${data.batch.course_duration_months} months`
                        : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    Lectures Conducted
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {data.attendance_overview.total_lectures}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    Avg. Attendance
                  </dt>
                  <dd className="mt-0.5 font-semibold text-emerald-700">
                    {data.attendance_overview.average_attendance_percent}%
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-400">
                    Created On
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {formatDate(data.batch.created_at)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* ASSIGNED FACULTY & RECENT ACTIVITY */}
            <div className="grid gap-5 lg:grid-cols-2">
              <section className={`${CARD} p-5`}>
                <h2 className="text-sm font-bold text-slate-900">
                  Assigned Faculty ({data.assigned_faculty.length})
                </h2>
                {data.assigned_faculty.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No faculty members currently assigned to this batch.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100 text-xs">
                    {data.assigned_faculty.map((fac) => (
                      <li
                        key={fac.faculty_id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {fac.full_name}
                          </p>
                          <p className="text-slate-500">{fac.email}</p>
                        </div>
                        {fac.employee_code && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                            {fac.employee_code}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className={`${CARD} p-5`}>
                <h2 className="text-sm font-bold text-slate-900">
                  Recent Batch Activities
                </h2>
                {data.recent_activities.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No recent attendance or assignment activity recorded for this batch.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100 text-xs">
                    {data.recent_activities.map((act, idx) => (
                      <li
                        key={`${act.type}-${act.date}-${idx}`}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                              act.type === "ATTENDANCE"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {act.type}
                          </span>
                          <span className="font-medium text-slate-800">
                            {act.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-slate-400">
                          {formatDate(act.date)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* ASSIGNED STUDENTS SECTION */}
            <section className={`${CARD} overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Students Assigned to This Batch
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Showing only students enrolled in {data.batch.name}. Total:{" "}
                    <span className="font-semibold text-slate-700">
                      {data.students.total}
                    </span>
                  </p>
                </div>

                <form
                  onSubmit={handleSearchSubmit}
                  className="flex items-center gap-2"
                >
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (!e.target.value.trim()) {
                        setPage(1);
                        setSearchQuery("");
                      }
                    }}
                    placeholder="Search name, ID, email..."
                    className="w-60 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Search
                  </button>
                </form>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Student Name</th>
                      <th className="px-5 py-3.5">Student ID</th>
                      <th className="px-5 py-3.5">Email</th>
                      <th className="px-5 py-3.5">Contact</th>
                      <th className="px-5 py-3.5">Course</th>
                      <th className="px-5 py-3.5">Enrollment Date</th>
                      <th className="px-5 py-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.students.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-5 py-10 text-center text-sm text-slate-500"
                        >
                          {searchQuery
                            ? "No students match your search in this batch."
                            : "No students are assigned to this batch yet."}
                        </td>
                      </tr>
                    ) : (
                      data.students.items.map((stu) => (
                        <tr
                          key={stu.enrollment_id}
                          className="transition hover:bg-blue-50/30"
                        >
                          <td className="px-5 py-3.5 font-semibold text-slate-900">
                            {stu.full_name}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-slate-600">
                            {stu.student_code}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600">
                            {stu.email}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600">
                            {stu.phone || "—"}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600">
                            {stu.course_name || "—"}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600">
                            {formatDate(stu.enrollment_date)}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${statusBadgeClasses(
                                stu.enrollment_status === "ACTIVE"
                                  ? stu.student_status
                                  : stu.enrollment_status
                              )}`}
                            >
                              {(stu.enrollment_status === "ACTIVE"
                                ? stu.student_status
                                : stu.enrollment_status
                              ).replace(/_/g, " ")}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION */}
              {data.students.total_pages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5 text-xs">
                  <span className="text-slate-500">
                    Page {data.students.page} of {data.students.total_pages} (
                    {data.students.total} students)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= data.students.total_pages || loading}
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
