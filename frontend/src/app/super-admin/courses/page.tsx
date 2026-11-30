"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Course = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  duration_months: number | null;
  is_active: boolean;
  created_at: string;
};

type CourseResponse = {
  items: Course[];
  total: number;
  offset: number;
  limit: number;
};

const PAGE_SIZE = 10;

const initialForm = {
  code: "",
  name: "",
  description: "",
  duration_months: "",
};

function getApiErrorMessage(
  detail: unknown,
  fallback: string
): string {
  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    const messages = detail.map((item) => {
      if (typeof item === "string") {
        return item;
      }

      if (item && typeof item === "object") {
        const error = item as {
          loc?: unknown[];
          msg?: string;
          message?: string;
        };

        const location = Array.isArray(error.loc)
          ? error.loc
              .filter((part) => part !== "body" && part !== "query")
              .join(" → ")
          : "";

        const message = error.msg || error.message || "Invalid value";

        return location ? `${location}: ${message}` : message;
      }

      return String(item);
    });

    return messages.filter(Boolean).join("; ") || fallback;
  }

  if (detail && typeof detail === "object") {
    const error = detail as {
      message?: string;
      msg?: string;
    };

    return error.message || error.msg || fallback;
  }

  return fallback;
}

export default function CourseManagementPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [viewingCourse, setViewingCourse] = useState<Course | null>(null);

  const [form, setForm] = useState(initialForm);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  const activeCount = courses.filter((course) => course.is_active).length;
  const inactiveCount = courses.length - activeCount;

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  const buttonClass =
    "rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100";

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        offset: String(offset),
        limit: String(PAGE_SIZE),
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      if (statusFilter !== "all") {
        params.set("is_active", statusFilter);
      }

      const response = await fetch(
        `/api/admin/courses?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(data.detail, "Unable to load courses.")
        );
      }

      const result = data as CourseResponse;

      setCourses(result.items || []);
      setTotal(result.total || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load courses."
      );
    } finally {
      setLoading(false);
    }
  }, [offset, search, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadCourses();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadCourses]);

  function showMessage(message: string) {
    setSuccess(message);
    setError("");

    window.setTimeout(() => {
      setSuccess("");
    }, 3500);
  }

  function openCreate() {
    setEditingCourse(null);
    setForm(initialForm);
    setError("");
    setShowForm(true);
  }

  function openEdit(course: Course) {
    setEditingCourse(course);

    setForm({
      code: course.code,
      name: course.name,
      description: course.description || "",
      duration_months: course.duration_months
        ? String(course.duration_months)
        : "",
    });

    setError("");
    setViewingCourse(null);
    setShowForm(true);
  }

  async function saveCourse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.code.trim() || !form.name.trim()) {
      setError("Course code and course name are required.");
      return;
    }

    const duration = form.duration_months.trim()
      ? Number(form.duration_months)
      : null;

    if (
      duration !== null &&
      (!Number.isInteger(duration) || duration <= 0)
    ) {
      setError("Duration must be a positive whole number of months.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const isEditing = Boolean(editingCourse);

      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description.trim() || null,
        duration_months: duration,
      };

      const response = await fetch(
        isEditing
          ? `/api/admin/courses/${editingCourse!.id}`
          : "/api/admin/courses",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(
            data.detail,
            isEditing
              ? "Unable to update course."
              : "Unable to create course."
          )
        );
      }

      setShowForm(false);
      setEditingCourse(null);
      setForm(initialForm);

      setOffset(0);

      showMessage(
        isEditing
          ? "Course updated successfully."
          : "Course created successfully."
      );

      if (offset === 0) {
        await loadCourses();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save course."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleCourseStatus(course: Course) {
    const action = course.is_active ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${course.name}"?`
    );

    if (!confirmed) return;

    setError("");

    try {
      const response = await fetch(
        `/api/admin/courses/${course.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            is_active: !course.is_active,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(
            data.detail,
            `Unable to ${action} course.`
          )
        );
      }

      showMessage(
        `Course ${action}d successfully.`
      );

      await loadCourses();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Unable to ${action} course.`
      );
    }
  }

  function StatusBadge({ active }: { active: boolean }) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
          active
            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
            : "bg-slate-100 text-slate-600 ring-slate-200"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            active ? "bg-emerald-500" : "bg-slate-400"
          }`}
        />
        {active ? "Active" : "Inactive"}
      </span>
    );
  }

  function formatDate(value: string) {
    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString("en-IN");
  }

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        @keyframes k-pop{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        .k-pop{animation:k-pop .3s cubic-bezier(.22,1,.36,1) both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade,.k-pop{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              Knowletive SDMS
            </p>

            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              Course Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Create, view and manage academic courses.
            </p>
          </div>

          <Link
            href="/super-admin/dashboard"
            className={`${buttonClass} border border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}
          >
            ← Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8">
        {/* STATISTICS */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              label: "Total courses",
              value: total,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" /><path d="M4 19a2 2 0 0 1 2-2h13" /></svg>),
            },
            {
              label: "Active on this page",
              value: activeCount,
              bar: "from-emerald-400 to-emerald-600",
              chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></svg>),
            },
            {
              label: "Inactive on this page",
              value: inactiveCount,
              bar: "from-slate-300 to-slate-500",
              chip: "bg-slate-100 text-slate-600 ring-slate-200",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M10 9v6M14 9v6" /></svg>),
            },
          ].map((stat, i) => (
            <div
              key={stat.label}
              style={{ animationDelay: `${i * 70}ms` }}
              className="k-rise group relative overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]"
            >
              <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.bar}`} />
              <div aria-hidden="true" className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${stat.bar}`} />
              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-500">{stat.label}</p>
                <div className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${stat.chip}`}>
                  {stat.icon}
                </div>
              </div>
              <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* ALERTS */}
        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm k-fade">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 shadow-sm k-fade">
            {success}
          </div>
        )}

        {/* COURSE TABLE */}
        <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">All Courses</h2>
              <p className="mt-1 text-sm text-slate-500">
                Search and manage registered academic courses.
              </p>
            </div>

            <button
              onClick={openCreate}
              className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
            >
              + Add Course
            </button>
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row">
            <div className="relative flex-1 sm:max-w-xl">
              <svg aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
              placeholder="Search by course name, code or description..."
              className={`${inputClass} mt-0 pl-10`}
            />
            </div>

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setOffset(0);
              }}
              className={`${inputClass} mt-0 sm:w-48`}
            >
              <option value="all">All statuses</option>
              <option value="true">Active courses</option>
              <option value="false">Inactive courses</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                <tr>
                  <th className="px-5 py-4">Course code</th>
                  <th className="px-5 py-4">Course name</th>
                  <th className="px-5 py-4">Duration</th>
                  <th className="px-5 py-4">Created date</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                      Loading courses...
                    </td>
                  </tr>
                ) : courses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                      No courses found.
                    </td>
                  </tr>
                ) : (
                  courses.map((course) => (
                    <tr key={course.id} className="transition hover:bg-blue-50/40">
                      <td className="px-5 py-4">
                        <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-700 ring-1 ring-blue-100">
                          {course.code}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {course.name}
                        </p>
                        <p className="mt-1 max-w-xs truncate text-xs text-slate-500">
                          {course.description || "No description"}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {course.duration_months
                          ? `${course.duration_months} months`
                          : "Not specified"}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {formatDate(course.created_at)}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge active={course.is_active} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setViewingCourse(course)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                          >
                            View
                          </button>

                          <button
                            onClick={() => openEdit(course)}
                            className="rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          <div className="flex flex-col justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-500">
              Page {currentPage} of {totalPages} · {total} courses
            </p>

            <div className="flex gap-2">
              <button
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Previous
              </button>

              <button
                disabled={offset + PAGE_SIZE >= total || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* CREATE / EDIT COURSE MODAL */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
          <form
            onSubmit={saveCourse}
            className="my-8 w-full max-w-2xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  {editingCourse ? "Edit Course" : "Create Course"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the academic course information.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Course code *
                <input
                  required
                  maxLength={50}
                  value={form.code}
                  onChange={(event) =>
                    setForm({ ...form, code: event.target.value })
                  }
                  className={inputClass}
                  placeholder="e.g. BTECH-CSE"
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Course name *
                <input
                  required
                  maxLength={255}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  className={inputClass}
                  placeholder="e.g. B.Tech Computer Science"
                />
              </label>

              <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                Description
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  className={inputClass}
                  placeholder="Enter course description..."
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Duration (months)
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.duration_months}
                  onChange={(event) =>
                    setForm({ ...form, duration_months: event.target.value })
                  }
                  className={inputClass}
                  placeholder="e.g. 48"
                />
              </label>
            </div>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Cancel
              </button>

              <button
                disabled={saving || !form.code.trim() || !form.name.trim()}
                className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
              >
                {saving
                  ? "Saving..."
                  : editingCourse
                    ? "Update Course"
                    : "Create Course"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* COURSE DETAILS MODAL */}
      {viewingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
          <div className="my-8 w-full max-w-2xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Course Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Complete academic course information.
                </p>
              </div>

              <button
                onClick={() => setViewingCourse(null)}
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Course code", viewingCourse.code],
                ["Course name", viewingCourse.name],
                [
                  "Duration",
                  viewingCourse.duration_months
                    ? `${viewingCourse.duration_months} months`
                    : "Not specified",
                ],
                [
                  "Status",
                  viewingCourse.is_active ? "Active" : "Inactive",
                ],
                ["Created date", formatDate(viewingCourse.created_at)],
                ["Description", viewingCourse.description || "Not provided"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-blue-100 hover:bg-blue-50/40"
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    {label}
                  </p>
                  <p className="mt-1 break-words text-sm font-medium text-slate-800">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                onClick={() => toggleCourseStatus(viewingCourse)}
                className={`${buttonClass} border border-amber-300 text-amber-700 hover:bg-amber-50`}
              >
                {viewingCourse.is_active ? "Deactivate" : "Activate"}
              </button>

              <button
                onClick={() => openEdit(viewingCourse)}
                className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
              >
                Edit Course
              </button>

              <button
                onClick={() => setViewingCourse(null)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}