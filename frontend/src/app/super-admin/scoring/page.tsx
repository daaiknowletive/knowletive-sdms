"use client";

import React from "react";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type Category = {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  weight: number;
  max_points: number;
  is_active: boolean;
};

type Batch = {
  id: string;
  name: string;
  code: string | null;
  is_active: boolean;
};

type Period = {
  id: number;
  batch_id: string;
  name: string;
  start_date: string;
  end_date: string;
  total_points: number;
  status: string;
};

type Score = {
  id: string;
  student_id: string;
  period_id: string;
  total_score: number;
  remarks?: string | null;
  status: string;
  evaluated_at?: string | null;
  student?: {
    student_code?: string;
    roll_number?: string | null;
    profile_photo_url?: string | null;
    profile_pic_url?: string | null;
    user?: { full_name?: string } | null;
  } | null;
  evaluator?: {
    employee_code?: string;
    user?: { full_name?: string } | null;
  } | null;
  period?: {
    name?: string;
    start_date?: string;
    end_date?: string;
    batch?: { name?: string; code?: string | null } | null;
  } | null;
  details?: Array<{
    id: string;
    awarded_points: number;
    feedback?: string | null;
    category?: { name?: string; max_points?: number; weight?: number } | null;
  }>;
};

type Tab = "categories" | "periods" | "scores";

const API = "/api/admin/scoring";

function getRows<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];

  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;

    for (const key of ["items", "results", "data", "records"]) {
      if (Array.isArray(obj[key])) {
        return obj[key] as T[];
      }
    }
  }

  return [];
}

export default function ScoringPage() {
  const [tab, setTab] = useState<Tab>("categories");

  const [categories, setCategories] = useState<Category[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [scores, setScores] = useState<Score[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [showPeriodForm, setShowPeriodForm] = useState(false);
  const [expandedScoreId, setExpandedScoreId] = useState<string | null>(null);

  const [categoryForm, setCategoryForm] = useState({
    code: "",
    name: "",
    description: "",
    weight: "1",
    max_points: "100",
  });

  const [periodForm, setPeriodForm] = useState({
    batch_id: "",
    name: "",
    start_date: "",
    end_date: "",
    total_points: "100",
  });

  const apiRequest = useCallback(
    async (endpoint: string, options: RequestInit = {}) => {
      const response = await fetch(`${API}/${endpoint}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...options.headers,
        },
        cache: "no-store",
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail || data.message || `Request failed (${response.status})`
        );
      }

      return data;
    },
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.allSettled([
        apiRequest("categories"),
        apiRequest("periods"),
        apiRequest("scores"),

        // Load batches through the existing Batch Management API.
        fetch("/api/admin/batches?page=1&page_size=100", {
          cache: "no-store",
        }).then(async (response) => {
          const data = await response.json().catch(() => ({}));

          if (!response.ok) {
            throw new Error(
              data.detail || "Unable to load batches."
            );
          }

          return data;
        }),
      ]);

      const failures: string[] = [];

      if (results[0].status === "fulfilled") {
        setCategories(getRows<Category>(results[0].value));
      } else {
        setCategories([]);
        failures.push("Categories: " + String(results[0].reason));
      }

      if (results[1].status === "fulfilled") {
        setPeriods(getRows<Period>(results[1].value));
      } else {
        setPeriods([]);
        failures.push("Periods: " + String(results[1].reason));
      }

      if (results[2].status === "fulfilled") {
        setScores(getRows<Score>(results[2].value));
      } else {
        setScores([]);
        failures.push("Scores: " + String(results[2].reason));
      }

      if (results[3].status === "fulfilled") {
        const batchData = results[3].value;

        setBatches(
          getRows<Batch>(batchData).filter(
            (batch) => batch.is_active
          )
        );
      } else {
        setBatches([]);
        failures.push("Batches: " + String(results[3].reason));
      }

      if (failures.length > 0) {
        setError(failures.join(" | "));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load scoring data."
      );
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function submitCategory(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest("categories", {
        method: "POST",
        body: JSON.stringify({
          code: categoryForm.code.trim(),
          name: categoryForm.name.trim(),
          description: categoryForm.description.trim() || null,
          weight: Number(categoryForm.weight),
          max_points: Number(categoryForm.max_points),
        }),
      });

      setSuccess("Scoring category created successfully.");

      setCategoryForm({
        code: "",
        name: "",
        description: "",
        weight: "1",
        max_points: "100",
      });

      setShowCategoryForm(false);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create category."
      );
    } finally {
      setSaving(false);
    }
  }

  async function submitPeriod(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!periodForm.batch_id) {
      setError("Please select a batch.");
      return;
    }

    if (
      periodForm.start_date &&
      periodForm.end_date &&
      periodForm.end_date < periodForm.start_date
    ) {
      setError("End date cannot be earlier than start date.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest("periods", {
        method: "POST",
        body: JSON.stringify({
          batch_id: periodForm.batch_id,
          name: periodForm.name.trim(),
          start_date: periodForm.start_date,
          end_date: periodForm.end_date,
          total_points: Number(periodForm.total_points),
        }),
      });

      setSuccess("Scoring period created successfully.");

      setPeriodForm({
        batch_id: "",
        name: "",
        start_date: "",
        end_date: "",
        total_points: "100",
      });

      setShowPeriodForm(false);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create scoring period."
      );
    } finally {
      setSaving(false);
    }
  }

  async function updatePeriodStatus(
    periodId: number,
    status: "ACTIVE" | "COMPLETED"
  ) {
    setError("");
    setSuccess("");

    try {
      await apiRequest(`periods/${periodId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      setSuccess(`Period status updated to ${status}.`);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update period status."
      );
    }
  }

  const activePeriods = periods.filter(
    (period) => period.status?.toUpperCase() === "ACTIVE"
  ).length;

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  const buttonClass =
    "rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100";

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] text-slate-800 antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

        {/* HEADER */}
        <header className="k-rise relative mb-8 flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]"
          />
          <div className="relative">
            <Link
              href="/super-admin/dashboard"
              className="mb-3 inline-block text-sm font-medium text-sky-100/90 transition hover:text-white"
            >
              ← Back to Dashboard
            </Link>

            <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">
              Scoring Management
            </h1>

            <p className="mt-2 text-sm text-blue-100/90">
              Manage scoring categories, evaluation periods and student scores.
            </p>
          </div>

          <button
            onClick={loadData}
            disabled={loading}
            className={`${buttonClass} relative border border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20`}
          >
            ↻ Refresh
          </button>
        </header>

        {/* ALERTS */}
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
        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Total Categories",
              value: categories.length,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg>),
            },
            {
              label: "Scoring Periods",
              value: periods.length,
              bar: "from-violet-500 to-violet-600",
              chip: "bg-violet-50 text-violet-600 ring-violet-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>),
            },
            {
              label: "Student Scores",
              value: scores.length,
              bar: "from-emerald-400 to-emerald-600",
              chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></svg>),
            },
            {
              label: "Active Periods",
              value: activePeriods,
              bar: "from-amber-400 to-amber-500",
              chip: "bg-amber-50 text-amber-600 ring-amber-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" /></svg>),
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
                <p className="text-[13px] font-semibold text-slate-500">
                  {stat.label}
                </p>

                <div className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${stat.chip}`}>
                  {stat.icon}
                </div>
              </div>

              <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">
                {loading ? "—" : stat.value}
              </p>
            </div>
          ))}
        </section>

        {/* TABS */}
        <nav className="mb-6 inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/70 bg-white p-1.5 shadow-sm">
          {(
            [
              ["categories", "Scoring Categories"],
              ["periods", "Scoring Periods"],
              ["scores", "Student Scores"],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                tab === key
                  ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {loading ? (
          <div className="rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] p-12 text-center text-slate-500">
            Loading scoring information...
          </div>
        ) : (
          <>

            {/* SCORING CATEGORIES */}
            {tab === "categories" && (
              <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-slate-900">
                      Scoring Categories
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      Configure evaluation categories and point limits.
                    </p>
                  </div>

                  <button
                    onClick={() => setShowCategoryForm(!showCategoryForm)}
                    className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
                  >
                    {showCategoryForm ? "Close Form" : "+ Add Category"}
                  </button>
                </div>

                {showCategoryForm && (
                  <form
                    onSubmit={submitCategory}
                    className="grid grid-cols-1 gap-4 border-b border-slate-100 bg-slate-50/70 p-5 sm:p-6 sm:grid-cols-2"
                  >
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Category Code *
                      </label>

                      <input
                        required
                        value={categoryForm.code}
                        onChange={(e) =>
                          setCategoryForm({
                            ...categoryForm,
                            code: e.target.value,
                          })
                        }
                        placeholder="e.g. ATTENDANCE"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Category Name *
                      </label>

                      <input
                        required
                        value={categoryForm.name}
                        onChange={(e) =>
                          setCategoryForm({
                            ...categoryForm,
                            name: e.target.value,
                          })
                        }
                        placeholder="e.g. Attendance"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Weight *
                      </label>

                      <input
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        value={categoryForm.weight}
                        onChange={(e) =>
                          setCategoryForm({
                            ...categoryForm,
                            weight: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Maximum Points *
                      </label>

                      <input
                        required
                        type="number"
                        min="1"
                        step="0.01"
                        value={categoryForm.max_points}
                        onChange={(e) =>
                          setCategoryForm({
                            ...categoryForm,
                            max_points: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Description
                      </label>

                      <textarea
                        rows={2}
                        value={categoryForm.description}
                        onChange={(e) =>
                          setCategoryForm({
                            ...categoryForm,
                            description: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
                      >
                        {saving ? "Saving..." : "Save Category"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                      <tr>
                        <th className="px-5 py-4">Code</th>
                        <th className="px-5 py-4">Category</th>
                        <th className="px-5 py-4">Weight</th>
                        <th className="px-5 py-4">Max Points</th>
                        <th className="px-5 py-4">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {categories.map((category) => (
                        <tr key={category.id} className="transition hover:bg-blue-50/40">
                          <td className="px-5 py-4">
                            <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-700 ring-1 ring-blue-200">
                              {category.code}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-semibold">
                              {category.name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {category.description || "—"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            {category.weight}
                          </td>

                          <td className="px-5 py-4">
                            {category.max_points}
                          </td>

                          <td className="px-5 py-4">
                            <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
                              category.is_active
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : "bg-slate-100 text-slate-600 ring-slate-200"
                            }`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${category.is_active ? "bg-emerald-500" : "bg-slate-400"}`} />
                              {category.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                        </tr>
                      ))}

                      {categories.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                            No scoring categories found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* SCORING PERIODS */}
            {tab === "periods" && (
              <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-slate-900">
                      Scoring Periods
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      Manage evaluation periods for batches.
                    </p>
                  </div>

                  <button
                    onClick={() => setShowPeriodForm(!showPeriodForm)}
                    className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
                  >
                    {showPeriodForm ? "Close Form" : "+ Add Period"}
                  </button>
                </div>

                {showPeriodForm && (
                  <form
                    onSubmit={submitPeriod}
                    className="grid grid-cols-1 gap-4 border-b border-slate-100 bg-slate-50/70 p-5 sm:p-6 sm:grid-cols-2"
                  >

                    {/* BATCH DROPDOWN */}
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Select Batch *
                      </label>

                      <select
                        required
                        value={periodForm.batch_id}
                        onChange={(e) =>
                          setPeriodForm({
                            ...periodForm,
                            batch_id: e.target.value,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="">Choose a batch</option>

                        {batches.map((batch) => (
                          <option key={batch.id} value={batch.id}>
                            {batch.name} — {batch.code || "No batch code"}
                          </option>
                        ))}
                      </select>

                      {batches.length === 0 && (
                        <p className="mt-1 text-xs text-amber-700">
                          No active batches available. Check Batch Management.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Period Name *
                      </label>

                      <input
                        required
                        value={periodForm.name}
                        onChange={(e) =>
                          setPeriodForm({
                            ...periodForm,
                            name: e.target.value,
                          })
                        }
                        placeholder="Semester 1 Evaluation"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Start Date *
                      </label>

                      <input
                        required
                        type="date"
                        value={periodForm.start_date}
                        onChange={(e) =>
                          setPeriodForm({
                            ...periodForm,
                            start_date: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        End Date *
                      </label>

                      <input
                        required
                        type="date"
                        min={periodForm.start_date || undefined}
                        value={periodForm.end_date}
                        onChange={(e) =>
                          setPeriodForm({
                            ...periodForm,
                            end_date: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Total Points *
                      </label>

                      <input
                        required
                        type="number"
                        min="1"
                        step="0.01"
                        value={periodForm.total_points}
                        onChange={(e) =>
                          setPeriodForm({
                            ...periodForm,
                            total_points: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={saving || batches.length === 0}
                        className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
                      >
                        {saving ? "Saving..." : "Create Period"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                      <tr>
                        <th className="px-5 py-4">Period</th>
                        <th className="px-5 py-4">Batch</th>
                        <th className="px-5 py-4">Start Date</th>
                        <th className="px-5 py-4">End Date</th>
                        <th className="px-5 py-4">Points</th>
                        <th className="px-5 py-4">Status</th>
                        <th className="px-5 py-4">Actions</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {periods.map((period) => {
                        const batch = batches.find(
                          (item) => item.id === period.batch_id
                        );

                        return (
                          <tr key={period.id} className="transition hover:bg-blue-50/40">
                            <td className="px-5 py-4 font-semibold">
                              {period.name}
                            </td>

                            <td className="px-5 py-4">
                              {batch
                                ? `${batch.name} — ${batch.code || "No code"}`
                                : period.batch_id}
                            </td>

                            <td className="px-5 py-4">
                              {period.start_date}
                            </td>

                            <td className="px-5 py-4">
                              {period.end_date}
                            </td>

                            <td className="px-5 py-4">
                              {period.total_points}
                            </td>

                            <td className="px-5 py-4">
                              <span
                                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
                                  period.status?.toUpperCase() === "ACTIVE"
                                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                    : period.status?.toUpperCase() === "COMPLETED"
                                      ? "bg-blue-50 text-blue-700 ring-blue-200"
                                      : period.status?.toUpperCase() === "DRAFT"
                                        ? "bg-amber-50 text-amber-700 ring-amber-200"
                                        : "bg-slate-100 text-slate-600 ring-slate-200"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    period.status?.toUpperCase() === "ACTIVE"
                                      ? "bg-emerald-500"
                                      : period.status?.toUpperCase() === "COMPLETED"
                                        ? "bg-blue-500"
                                        : period.status?.toUpperCase() === "DRAFT"
                                          ? "bg-amber-500"
                                          : "bg-slate-400"
                                  }`}
                                />
                                {period.status}
                              </span>
                            </td>

                            <td className="px-5 py-4">
                              {period.status?.toUpperCase() === "DRAFT" && (
                                <button
                                  onClick={() =>
                                    updatePeriodStatus(period.id, "ACTIVE")
                                  }
                                  className="mr-2 rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                                >
                                  Activate
                                </button>
                              )}

                              {period.status?.toUpperCase() === "ACTIVE" && (
                                <button
                                  onClick={() =>
                                    updatePeriodStatus(period.id, "COMPLETED")
                                  }
                                  className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                                >
                                  Complete
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                      {periods.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                            No scoring periods found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* STUDENT SCORES */}
            {tab === "scores" && (
              <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-slate-900">
                      Student Scores
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Student, batch, evaluator and category-wise evaluation details.
                    </p>
                  </div>
                  <Link
                    href="/super-admin/scoring/report"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
                  >
                    Download Overall PDF
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1200px] text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                      <tr>
                        <th className="px-5 py-4">Student</th>
                        <th className="px-5 py-4">Batch</th>
                        <th className="px-5 py-4">Scoring Period</th>
                        <th className="px-5 py-4">Evaluated By</th>
                        <th className="px-5 py-4">Category Marks</th>
                        <th className="px-5 py-4">Overall Score</th>
                        <th className="px-5 py-4">Evaluation Date</th>
                        <th className="px-5 py-4">Remarks</th>
                        <th className="px-5 py-4">Status</th>
                        <th className="px-5 py-4">Report</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {scores.map((score) => {
                        const studentName = score.student?.user?.full_name || "Student name unavailable";
                        const batch = score.period?.batch;
                        const batchName = batch
                          ? `${batch.name}${batch.code ? ` (${batch.code})` : ""}`
                          : "Batch information unavailable";
                        const periodName = score.period?.name || "Period information unavailable";
                        const facultyName = score.evaluator?.user?.full_name || "Faculty information unavailable";
                        const expanded = expandedScoreId === score.id;

                        return (
                          <React.Fragment key={score.id}>
                            <tr className="transition hover:bg-blue-50/40">
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-2.5">
                                  <UserAvatar
                                    src={score.student?.profile_pic_url ?? score.student?.profile_photo_url}
                                    name={studentName}
                                    size="sm"
                                    fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                                  />
                                  <div>
                                    <p className="font-semibold text-slate-900">{studentName}</p>
                                    <p className="mt-1 text-xs text-slate-500">
                                      {score.student?.student_code || "Student code unavailable"}
                                      {score.student?.roll_number ? ` · Roll ${score.student.roll_number}` : ""}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-4">{batchName}</td>
                              <td className="px-5 py-4">{periodName}</td>
                              <td className="px-5 py-4">{facultyName}</td>
                              <td className="px-5 py-4">
                                <div className="space-y-1.5">
                                  {(score.details || []).slice(0, 3).map((detail) => (
                                    <p key={detail.id} className="whitespace-nowrap text-xs text-slate-600">
                                      <span className="font-medium text-slate-800">{detail.category?.name || "Category"}:</span>{" "}
                                      {Number(detail.awarded_points).toFixed(2)} / {Number(detail.category?.max_points ?? 100).toFixed(2)}
                                    </p>
                                  ))}
                                  {(score.details || []).length > 3 && (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedScoreId(expanded ? null : score.id)}
                                      className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                                    >
                                      {expanded ? "Hide details" : `View all ${score.details?.length} categories`}
                                    </button>
                                  )}
                                  {(score.details || []).length <= 3 && score.details?.length ? (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedScoreId(expanded ? null : score.id)}
                                      className="block text-xs font-semibold text-blue-600 hover:text-blue-800"
                                    >
                                      {expanded ? "Hide feedback" : "View details"}
                                    </button>
                                  ) : null}
                                  {!score.details?.length && <span className="text-xs text-slate-400">No category details</span>}
                                </div>
                              </td>
                              <td className="px-5 py-4 font-bold text-blue-700">{Number(score.total_score).toFixed(2)}%</td>
                              <td className="px-5 py-4 whitespace-nowrap text-slate-600">
                                {score.evaluated_at ? new Date(score.evaluated_at).toLocaleDateString("en-IN") : "—"}
                              </td>
                              <td className="max-w-[180px] px-5 py-4 text-slate-600">{score.remarks || "—"}</td>
                              <td className="px-5 py-4">
                                <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
                                  score.status?.toUpperCase() === "PUBLISHED"
                                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                    : "bg-amber-50 text-amber-700 ring-amber-200"
                                }`}>
                                  <span className={`h-1.5 w-1.5 rounded-full ${score.status?.toUpperCase() === "PUBLISHED" ? "bg-emerald-500" : "bg-amber-500"}`} />
                                  {score.status}
                                </span>
                              </td>
                              <td className="px-5 py-4">
                                <Link
                                  href={`/super-admin/scoring/report?student_id=${encodeURIComponent(score.student_id)}&period_id=${encodeURIComponent(score.period_id)}`}
                                  className="whitespace-nowrap text-xs font-semibold text-blue-600 hover:text-blue-800"
                                >
                                  Download PDF
                                </Link>
                              </td>
                            </tr>
                            {expanded && (
                              <tr className="bg-slate-50/80">
                                <td colSpan={10} className="px-6 py-4">
                                  <div className="grid gap-4 md:grid-cols-2">
                                    <div>
                                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">All Category Marks</p>
                                      <div className="space-y-2">
                                        {(score.details || []).map((detail) => (
                                          <div key={detail.id} className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                                            <span className="font-medium text-slate-700">{detail.category?.name || "Category"}</span>
                                            <span className="font-semibold text-slate-900">
                                              {Number(detail.awarded_points).toFixed(2)} / {Number(detail.category?.max_points ?? 100).toFixed(2)}
                                              <span className="ml-2 text-xs font-normal text-slate-500">Weight {Number(detail.category?.weight ?? 0).toFixed(2)}%</span>
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                    <div>
                                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Faculty Feedback</p>
                                      <div className="space-y-2">
                                        {(score.details || []).filter((detail) => detail.feedback).map((detail) => (
                                          <div key={detail.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                                            <p className="font-semibold text-slate-800">{detail.category?.name}</p>
                                            <p className="mt-1 text-slate-600">{detail.feedback}</p>
                                          </div>
                                        ))}
                                        {!score.details?.some((detail) => detail.feedback) && (
                                          <p className="text-sm text-slate-500">No category feedback provided.</p>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}

                      {scores.length === 0 && (
                        <tr>
                          <td colSpan={10} className="px-5 py-12 text-center text-slate-500">
                            No student scores found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}

        <footer className="mt-8 text-center text-xs text-slate-400">
          Knowletive SDMS · Scoring Management
        </footer>

      </div>
    </main>
  );
}