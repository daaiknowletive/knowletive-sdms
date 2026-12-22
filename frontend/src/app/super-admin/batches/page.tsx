"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";

type Batch = {
  id: string;
  name: string;
  code: string;
  course_id?: string;
  academic_year_id?: string;
  start_date?: string;
  end_date?: string;
  is_active: boolean;
};

type Option = {
  id: string;
  name: string;
  code?: string;
};

const initialForm = {
  name: "",
  code: "",
  course_id: "",
  academic_year_id: "",
  start_date: "",
  end_date: "",
  is_active: true,
};

function rows<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const value = data as Record<string, unknown>;
    for (const key of ["items", "results", "data", "batches", "courses", "academic_years"]) {
      if (Array.isArray(value[key])) return value[key] as T[];
    }
  }
  return [];
}

async function request(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data.detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : JSON.stringify(detail || "Request failed")
    );
  }

  return data;
}

/* Shared class strings */

const CARD =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]";

const BTN =
  "rounded-xl px-5 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100";

const BTN_PRIMARY = `${BTN} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`;

const BTN_SECONDARY = `${BTN} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`;

const STAT_TONES = {
  blue: {
    chip: "bg-blue-50 text-blue-600 ring-blue-100",
    bar: "from-blue-500 to-blue-600",
  },
  emerald: {
    chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    bar: "from-emerald-400 to-emerald-600",
  },
  slate: {
    chip: "bg-slate-100 text-slate-600 ring-slate-200",
    bar: "from-slate-300 to-slate-500",
  },
} as const;

function StatIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export default function BatchManagementPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [courses, setCourses] = useState<Option[]>([]);
  const [years, setYears] = useState<Option[]>([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Toast notification state
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Edit modal state
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [editForm, setEditForm] = useState(initialForm);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [updatingBatch, setUpdatingBatch] = useState(false);

  // Delete confirmation state
  const [deletingBatch, setDeletingBatch] = useState<Batch | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const showToast = useCallback(
    (type: "success" | "error", message: string) => {
      setToast({ type, message });
      if (type === "success") {
        setSuccess(message);
        setError("");
      } else {
        setError(message);
        setSuccess("");
      }
      window.setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4500);
    },
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const results = await Promise.allSettled([
      request("/api/admin/batches?page=1&page_size=100"),
      request("/api/admin/courses?page=1&page_size=100"),
      request("/api/admin/academic-years?page=1&page_size=100"),
    ]);

    if (results[0].status === "fulfilled") {
      setBatches(rows<Batch>(results[0].value));
    } else {
      setError("Unable to load batches: " + String(results[0].reason));
    }

    if (results[1].status === "fulfilled") {
      setCourses(rows<Option>(results[1].value));
    }

    if (results[2].status === "fulfilled") {
      setYears(rows<Option>(results[2].value));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function createBatch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      if (form.end_date < form.start_date) {
        throw new Error("End date must not be before start date.");
      }

      await request("/api/admin/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          code: form.code.trim(),
          course_id: form.course_id,
          academic_year_id: form.academic_year_id,
          start_date: form.start_date,
          end_date: form.end_date,
          is_active: form.is_active,
        }),
      });

      setSuccess("Batch created successfully.");
      setForm(initialForm);
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create batch.");
    } finally {
      setSaving(false);
    }
  }

  async function openEditModal(batch: Batch) {
    setError("");
    setSuccess("");
    setEditingBatch(batch);
    setEditForm({
      name: batch.name || "",
      code: batch.code || "",
      course_id: batch.course_id || "",
      academic_year_id: batch.academic_year_id || "",
      start_date: batch.start_date || "",
      end_date: batch.end_date || "",
      is_active: batch.is_active,
    });
    setLoadingEdit(true);
    try {
      const fresh = (await request(`/api/admin/batches/${batch.id}`)) as Batch;
      setEditingBatch(fresh);
      setEditForm({
        name: fresh.name || "",
        code: fresh.code || "",
        course_id: fresh.course_id || "",
        academic_year_id: fresh.academic_year_id || "",
        start_date: fresh.start_date || "",
        end_date: fresh.end_date || "",
        is_active: Boolean(fresh.is_active),
      });
    } catch {
      // Keep row snapshot if refresh fails transiently.
    } finally {
      setLoadingEdit(false);
    }
  }

  async function saveBatchEdits(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingBatch || updatingBatch) return;
    setUpdatingBatch(true);
    setError("");
    setSuccess("");

    try {
      if (
        editForm.start_date &&
        editForm.end_date &&
        editForm.end_date < editForm.start_date
      ) {
        throw new Error("End date must not be before start date.");
      }

      await request(`/api/admin/batches/${editingBatch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name.trim(),
          code: editForm.code.trim() || null,
          course_id: editForm.course_id || undefined,
          academic_year_id: editForm.academic_year_id || undefined,
          start_date: editForm.start_date || null,
          end_date: editForm.end_date || null,
          is_active: editForm.is_active,
        }),
      });

      setEditingBatch(null);
      showToast("success", "Batch updated successfully.");
      await loadData();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Unable to update batch."
      );
    } finally {
      setUpdatingBatch(false);
    }
  }

  async function confirmDeleteBatch() {
    if (!deletingBatch || isDeleting) return;
    setIsDeleting(true);
    setError("");
    setSuccess("");

    try {
      const res = await request(`/api/admin/batches/${deletingBatch.id}`, {
        method: "DELETE",
      });
      setDeletingBatch(null);
      showToast(
        "success",
        typeof res?.detail === "string"
          ? res.detail
          : "Batch deleted successfully."
      );
      await loadData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to delete batch.";
      setDeletingBatch(null);
      showToast("error", msg);
    } finally {
      setIsDeleting(false);
    }
  }

  const fieldClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  const activeCount = batches.filter((b) => b.is_active).length;
  const inactiveCount = batches.filter((b) => !b.is_active).length;

  const stats: {
    label: string;
    value: number;
    tone: keyof typeof STAT_TONES;
    icon: ReactNode;
  }[] = [
    {
      label: "Total Batches",
      value: batches.length,
      tone: "blue",
      icon: (
        <StatIcon>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 13 9 5 9-5" />
        </StatIcon>
      ),
    },
    {
      label: "Active Batches",
      value: activeCount,
      tone: "emerald",
      icon: (
        <StatIcon>
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" />
        </StatIcon>
      ),
    },
    {
      label: "Inactive Batches",
      value: inactiveCount,
      tone: "slate",
      icon: (
        <StatIcon>
          <circle cx="12" cy="12" r="9" />
          <path d="M10 9v6M14 9v6" />
        </StatIcon>
      ),
    },
  ];

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] text-slate-900 antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>

      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              Academic Management / Batches
            </p>

            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
              Batch Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              View existing batches and create new academic batches.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/super-admin/dashboard" className={BTN_SECONDARY}>
              ← Dashboard
            </Link>

            <button
              onClick={() => void loadData()}
              disabled={loading}
              className={BTN_SECONDARY}
            >
              ↻ Refresh
            </button>

            <button
              onClick={() => setShowForm(!showForm)}
              className={
                showForm
                  ? BTN_SECONDARY
                  : BTN_PRIMARY
              }
            >
              {showForm ? "Cancel" : "+ Create Batch"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8">
        {error && (
          <div className="k-fade mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700 shadow-sm">
            {error}
          </div>
        )}

        {success && (
          <div className="k-fade mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700 shadow-sm">
            {success}
          </div>
        )}

        {/* STATISTICS */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          {stats.map((stat, i) => (
            <div
              key={stat.label}
              style={{ animationDelay: `${i * 70}ms` }}
              className={`${CARD} k-rise group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]`}
            >
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${STAT_TONES[stat.tone].bar}`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${STAT_TONES[stat.tone].bar}`}
              />

              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-500">
                  {stat.label}
                </p>

                <div
                  className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${STAT_TONES[stat.tone].chip}`}
                >
                  {stat.icon}
                </div>
              </div>

              <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* CREATE FORM */}
        {showForm && (
          <form
            onSubmit={createBatch}
            className={`${CARD} k-rise mb-7 p-6 sm:p-8`}
          >
            <div className="mb-6 flex items-start gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <StatIcon>
                  <path d="M12 5v14M5 12h14" />
                </StatIcon>
              </div>

              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Create New Batch
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Fill in the details below to add a new academic batch.
                </p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Batch Name *
                <input
                  required
                  className={fieldClass + " mt-2"}
                  placeholder="Example: Data Science Batch A"
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Batch Code *
                <input
                  required
                  className={fieldClass + " mt-2"}
                  placeholder="Example: DS-2026-A"
                  value={form.code}
                  onChange={(e) =>
                    setForm({ ...form, code: e.target.value })
                  }
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Course *
                <select
                  required
                  className={fieldClass + " mt-2"}
                  value={form.course_id}
                  onChange={(e) =>
                    setForm({ ...form, course_id: e.target.value })
                  }
                >
                  <option value="">Select Course</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Academic Year *
                <select
                  required
                  className={fieldClass + " mt-2"}
                  value={form.academic_year_id}
                  onChange={(e) =>
                    setForm({ ...form, academic_year_id: e.target.value })
                  }
                >
                  <option value="">Select Academic Year</option>
                  {years.map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Start Date *
                <input
                  type="date"
                  required
                  className={fieldClass + " mt-2"}
                  value={form.start_date}
                  onChange={(e) =>
                    setForm({ ...form, start_date: e.target.value })
                  }
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                End Date *
                <input
                  type="date"
                  required
                  className={fieldClass + " mt-2"}
                  value={form.end_date}
                  onChange={(e) =>
                    setForm({ ...form, end_date: e.target.value })
                  }
                />
              </label>
            </div>

            <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-sm font-semibold text-slate-800 transition hover:border-blue-200 hover:bg-blue-50/40">
              <input
                type="checkbox"
                className="h-4 w-4 accent-blue-600"
                checked={form.is_active}
                onChange={(e) =>
                  setForm({ ...form, is_active: e.target.checked })
                }
              />
              Active Batch
            </label>

            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={saving}
                className={BTN_SECONDARY}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className={BTN_PRIMARY}
              >
                {saving ? "Creating..." : "Create Batch"}
              </button>
            </div>
          </form>
        )}

        {/* BATCH TABLE */}
        <div className={`${CARD} k-rise overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Existing Batches
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                All academic batches in the system.
              </p>
            </div>

            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {batches.length} {batches.length === 1 ? "batch" : "batches"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                <tr>
                  <th className="px-5 py-4">Batch Name</th>
                  <th className="px-5 py-4">Code</th>
                  <th className="px-5 py-4">Start Date</th>
                  <th className="px-5 py-4">End Date</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((batch) => (
                  <tr
                    key={batch.id}
                    className="transition hover:bg-blue-50/40"
                  >
                    <td className="px-5 py-4">
                      <Link
                        href={`/super-admin/batches/${batch.id}`}
                        className="group/link flex items-center gap-3"
                        title="View batch details & assigned students"
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 transition group-hover/link:bg-blue-600 group-hover/link:text-white">
                          <StatIcon>
                            <path d="m12 3 9 5-9 5-9-5 9-5Z" />
                            <path d="m3 13 9 5 9-5" />
                          </StatIcon>
                        </span>
                        <span className="font-semibold text-slate-900 underline-offset-2 transition group-hover/link:text-blue-600 group-hover/link:underline">
                          {batch.name}
                        </span>
                      </Link>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-700 ring-1 ring-blue-100">
                        {batch.code}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {batch.start_date || "—"}
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {batch.end_date || "—"}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={
                          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ring-1 " +
                          (batch.is_active
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-slate-100 text-slate-600 ring-slate-200")
                        }
                      >
                        <span
                          className={
                            "h-1.5 w-1.5 rounded-full " +
                            (batch.is_active
                              ? "bg-emerald-500"
                              : "bg-slate-400")
                          }
                        />
                        {batch.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void openEditModal(batch)}
                          title="Edit Batch"
                          aria-label={`Edit ${batch.name}`}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <svg
                            className="h-4 w-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={1.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBatch(batch)}
                          title="Delete Batch"
                          aria-label={`Delete ${batch.name}`}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                        >
                          <svg
                            className="h-4 w-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={1.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M3 6h18" />
                            <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6M14 11v6" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!loading && batches.length === 0 && (
              <div className="flex flex-col items-center gap-3 p-12 text-center">
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-500">
                  <StatIcon>
                    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
                    <path d="m3 13 9 5 9-5" />
                  </StatIcon>
                </div>
                <p className="text-sm font-medium text-slate-500">
                  No batches found.
                </p>
              </div>
            )}

            {loading && (
              <p className="p-8 text-center text-sm text-slate-500">
                Loading batches...
              </p>
            )}
          </div>
        </div>
      </div>

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          role="status"
          className={`k-fade fixed bottom-5 right-5 z-[60] max-w-md rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* EDIT BATCH MODAL */}
      {editingBatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-batch-title"
        >
          <form
            onSubmit={saveBatchEdits}
            className={`${CARD} k-fade max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 sm:p-7`}
          >
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2
                  id="edit-batch-title"
                  className="text-lg font-bold tracking-tight text-slate-900"
                >
                  Edit Batch
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Update details for <span className="font-semibold text-slate-700">{editingBatch.name}</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                disabled={updatingBatch}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            {loadingEdit ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Loading batch details...
              </p>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">
                    Batch Name *
                    <input
                      required
                      className={fieldClass + " mt-1.5"}
                      value={editForm.name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, name: e.target.value })
                      }
                    />
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Batch Code
                    <input
                      className={fieldClass + " mt-1.5"}
                      value={editForm.code}
                      onChange={(e) =>
                        setEditForm({ ...editForm, code: e.target.value })
                      }
                    />
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Course *
                    <select
                      required
                      className={fieldClass + " mt-1.5"}
                      value={editForm.course_id}
                      onChange={(e) =>
                        setEditForm({ ...editForm, course_id: e.target.value })
                      }
                    >
                      <option value="">Select Course</option>
                      {courses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Academic Year *
                    <select
                      required
                      className={fieldClass + " mt-1.5"}
                      value={editForm.academic_year_id}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          academic_year_id: e.target.value,
                        })
                      }
                    >
                      <option value="">Select Academic Year</option>
                      {years.map((year) => (
                        <option key={year.id} value={year.id}>
                          {year.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Start Date
                    <input
                      type="date"
                      className={fieldClass + " mt-1.5"}
                      value={editForm.start_date}
                      onChange={(e) =>
                        setEditForm({ ...editForm, start_date: e.target.value })
                      }
                    />
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    End Date
                    <input
                      type="date"
                      className={fieldClass + " mt-1.5"}
                      value={editForm.end_date}
                      onChange={(e) =>
                        setEditForm({ ...editForm, end_date: e.target.value })
                      }
                    />
                  </label>
                </div>

                <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm font-semibold text-slate-800 transition hover:border-blue-200 hover:bg-blue-50/40">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-blue-600"
                    checked={editForm.is_active}
                    onChange={(e) =>
                      setEditForm({ ...editForm, is_active: e.target.checked })
                    }
                  />
                  Active Batch
                </label>

                <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setEditingBatch(null)}
                    disabled={updatingBatch}
                    className={BTN_SECONDARY}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updatingBatch}
                    className={BTN_PRIMARY}
                  >
                    {updatingBatch ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingBatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-batch-title"
        >
          <div className={`${CARD} k-fade w-full max-w-md p-6`}>
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-100">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 6h18" />
                  <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                </svg>
              </div>
              <div>
                <h2
                  id="delete-batch-title"
                  className="text-base font-bold text-slate-900"
                >
                  Delete Batch: {deletingBatch.name}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Are you sure you want to delete this batch? This action may affect associated academic records.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDeletingBatch(null)}
                disabled={isDeleting}
                className={BTN_SECONDARY}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteBatch()}
                disabled={isDeleting}
                className={`${BTN} bg-red-600 text-white shadow-md shadow-red-600/20 hover:bg-red-700`}
              >
                {isDeleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}