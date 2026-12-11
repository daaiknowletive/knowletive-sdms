"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

interface AcademicYear {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  created_at: string;
}

interface AcademicYearResponse {
  items: AcademicYear[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

type ModalMode = "add" | "edit" | "view" | null;

const PAGE_SIZE = 10;

/* Shared class strings */

const CARD =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]";

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

const BTN =
  "rounded-xl px-5 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100";

const BTN_PRIMARY = `${BTN} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`;

const BTN_SECONDARY = `${BTN} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`;

const ROW_BTN =
  "rounded-lg border px-3 py-1.5 text-xs font-semibold transition";

export default function AcademicYearManagementPage() {
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentFilter, setCurrentFilter] = useState("all");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const [modal, setModal] = useState<ModalMode>(null);
  const [selectedYear, setSelectedYear] = useState<AcademicYear | null>(null);

  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isCurrent, setIsCurrent] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Current date is calculated after mounting.
  // This avoids Next.js prerendering errors.
  const [today, setToday] = useState("");

  useEffect(() => {
    setToday(new Date().toISOString().slice(0, 10));
  }, []);

  // Fetch academic years
  const fetchAcademicYears = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
      });

      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }

      if (currentFilter !== "all") {
        params.set("is_current", currentFilter);
      }

      const response = await fetch(
        `/api/admin/academic-years?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load academic years."
        );
      }

      const result = data as AcademicYearResponse;

      setAcademicYears(result.items || []);
      setTotal(result.total || 0);
      setTotalPages(result.total_pages || 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, currentFilter]);

  useEffect(() => {
    fetchAcademicYears();
  }, [fetchAcademicYears]);

  // Clear success notification automatically
  useEffect(() => {
    if (!success) return;

    const timer = setTimeout(() => setSuccess(""), 4000);

    return () => clearTimeout(timer);
  }, [success]);

  // Reset form
  function resetForm() {
    setName("");
    setStartDate("");
    setEndDate("");
    setIsCurrent(false);
    setSelectedYear(null);
    setError("");
  }

  // Open Add Modal
  function openAddModal() {
    resetForm();
    setModal("add");
  }

  // Open Edit Modal
  function openEditModal(year: AcademicYear) {
    setSelectedYear(year);
    setName(year.name);
    setStartDate(year.start_date);
    setEndDate(year.end_date);
    setIsCurrent(year.is_current);
    setError("");
    setModal("edit");
  }

  // Open View Modal
  function openViewModal(year: AcademicYear) {
    setSelectedYear(year);
    setError("");
    setModal("view");
  }

  // Close Modal
  function closeModal() {
    setModal(null);
    resetForm();
  }

  // Add / Update Academic Year
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Please enter an academic year name.");
      return;
    }

    if (!startDate || !endDate) {
      setError("Please select both start date and end date.");
      return;
    }

    if (endDate < startDate) {
      setError("End date cannot be earlier than start date.");
      return;
    }

    const payload = {
      name: name.trim(),
      start_date: startDate,
      end_date: endDate,
      is_current: isCurrent,
    };

    setSaving(true);

    try {
      const isEditing = modal === "edit" && selectedYear !== null;

      const url = isEditing
        ? `/api/admin/academic-years/${selectedYear.id}`
        : "/api/admin/academic-years";

      const response = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to save academic year."
        );
      }

      setModal(null);
      resetForm();

      setSuccess(
        isEditing
          ? "Academic year updated successfully."
          : "Academic year created successfully."
      );

      // Return to the first page after saving.
      if (page !== 1) {
        setPage(1);
      } else {
        await fetchAcademicYears();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  // Set Current Academic Year
  async function handleSetCurrent(year: AcademicYear) {
    if (year.is_current) return;

    const confirmed = window.confirm(
      `Set ${year.name} as the current academic year?`
    );

    if (!confirmed) return;

    setError("");

    try {
      const response = await fetch(
        `/api/admin/academic-years/${year.id}/set-current`,
        { method: "PATCH" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to change current academic year."
        );
      }

      setSuccess(
        `${year.name} is now the current academic year.`
      );

      await fetchAcademicYears();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    }
  }

  // Format Date
  function formatDate(value: string) {
    if (!value) return "—";

    return new Date(`${value}T00:00:00`).toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  }

  // Summary calculations
  const currentYear = academicYears.find(
    (year) => year.is_current
  );

  const upcomingCount = today
    ? academicYears.filter(
        (year) => year.start_date > today
      ).length
    : 0;

  const previousCount = today
    ? academicYears.filter(
        (year) => year.end_date < today
      ).length
    : 0;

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

      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              Academic Management / Academic Years
            </p>

            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
              Academic Year Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Create, manage and configure academic years for your institution.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/super-admin/dashboard" className={BTN_SECONDARY}>
              ← Dashboard
            </Link>

            <button
              type="button"
              onClick={openAddModal}
              className={BTN_PRIMARY}
            >
              + Add Academic Year
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8">
        {/* Success Notification */}
        {success && (
          <div className="k-fade mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 shadow-sm">
            {success}
          </div>
        )}

        {/* Page Error */}
        {error && !modal && (
          <div className="k-fade mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
            {error}
          </div>
        )}

        {/* Summary Cards */}
        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            index={0}
            title="Total Academic Years"
            value={total}
            description="All matching records"
            tone="blue"
            icon={<Icon name="library" />}
          />

          <SummaryCard
            index={1}
            title="Current Academic Year"
            value={currentYear?.name || "Not configured"}
            description="Current page data"
            tone="emerald"
            icon={<Icon name="cap" />}
          />

          <SummaryCard
            index={2}
            title="Upcoming Years"
            value={upcomingCount}
            description="On this page"
            tone="violet"
            icon={<Icon name="calendar" />}
          />

          <SummaryCard
            index={3}
            title="Previous Years"
            value={previousCount}
            description="On this page"
            tone="slate"
            icon={<Icon name="archive" />}
          />
        </div>

        {/* Main Table */}
        <div className={`${CARD} k-rise overflow-hidden`}>
          {/* Filters */}
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Academic Years
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Manage your academic calendar.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-64">
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4" />
                </svg>

                <input
                  type="text"
                  placeholder="Search academic year..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className={`${INPUT} pl-10`}
                />
              </div>

              <select
                value={currentFilter}
                onChange={(e) => {
                  setCurrentFilter(e.target.value);
                  setPage(1);
                }}
                className={`${INPUT} sm:w-auto`}
              >
                <option value="all">All Academic Years</option>
                <option value="true">Current Year</option>
                <option value="false">Non-current Years</option>
              </select>

              <button
                onClick={fetchAcademicYears}
                disabled={loading}
                className={`${BTN_SECONDARY} py-2.5`}
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead className="border-b border-slate-100 bg-slate-50/80">
                <tr className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                  <th className="px-6 py-4">Academic Year</th>
                  <th className="px-6 py-4">Start Date</th>
                  <th className="px-6 py-4">End Date</th>
                  <th className="px-6 py-4">Duration</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-16 text-center text-sm text-slate-500"
                    >
                      Loading academic years...
                    </td>
                  </tr>
                ) : academicYears.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center">
                      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-500">
                        <Icon name="library" className="h-7 w-7" />
                      </div>

                      <p className="mt-3 font-semibold text-slate-800">
                        No academic years found
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        Add an academic year to get started.
                      </p>
                    </td>
                  </tr>
                ) : (
                  academicYears.map((year) => (
                    <tr
                      key={year.id}
                      className="transition hover:bg-blue-50/40"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                            <Icon name="calendar" />
                          </span>

                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">
                              {year.name}
                            </div>

                            <div className="mt-0.5 text-xs text-slate-400">
                              ID: {year.id.slice(0, 8)}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-sm text-slate-600">
                        {formatDate(year.start_date)}
                      </td>

                      <td className="px-6 py-4 text-sm text-slate-600">
                        {formatDate(year.end_date)}
                      </td>

                      <td className="px-6 py-4 text-sm font-medium text-slate-700">
                        {calculateDuration(
                          year.start_date,
                          year.end_date
                        )}
                      </td>

                      <td className="px-6 py-4">
                        {year.is_current ? (
                          <StatusBadge
                            label="Current"
                            color="green"
                          />
                        ) : today && year.start_date > today ? (
                          <StatusBadge
                            label="Upcoming"
                            color="blue"
                          />
                        ) : today && year.end_date < today ? (
                          <StatusBadge
                            label="Previous"
                            color="gray"
                          />
                        ) : (
                          <StatusBadge
                            label="In Progress"
                            color="amber"
                          />
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openViewModal(year)}
                            className={`${ROW_BTN} border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700`}
                          >
                            View
                          </button>

                          <button
                            onClick={() => openEditModal(year)}
                            className={`${ROW_BTN} border-blue-200 bg-blue-50/50 text-blue-700 hover:bg-blue-100`}
                          >
                            Edit
                          </button>

                          {!year.is_current && (
                            <button
                              onClick={() => handleSetCurrent(year)}
                              className={`${ROW_BTN} border-emerald-200 bg-emerald-50/50 text-emerald-700 hover:bg-emerald-100`}
                            >
                              Set Current
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              Showing{" "}
              {academicYears.length
                ? (page - 1) * PAGE_SIZE + 1
                : 0}
              {" – "}
              {Math.min(page * PAGE_SIZE, total)}
              {" of "}
              {total} records
            </p>

            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1 || loading}
                onClick={() =>
                  setPage((p) => Math.max(1, p - 1))
                }
                className={`${BTN_SECONDARY} py-2`}
              >
                Previous
              </button>

              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                Page {page} of {Math.max(totalPages, 1)}
              </span>

              <button
                disabled={
                  page >= totalPages ||
                  loading ||
                  totalPages === 0
                }
                onClick={() => setPage((p) => p + 1)}
                className={`${BTN_SECONDARY} py-2`}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ADD / EDIT MODAL */}
      {(modal === "add" || modal === "edit") && (
        <div className="k-fade fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="k-pop my-auto w-full max-w-lg rounded-3xl border border-white/60 bg-white shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)]">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  {modal === "add"
                    ? "Add Academic Year"
                    : "Edit Academic Year"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Enter the academic year details below.
                </p>
              </div>

              <button
                onClick={closeModal}
                aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-5 p-6"
            >
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Academic Year Name *
                </label>

                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={30}
                  placeholder="Example: 2026-2027"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`${INPUT} py-3`}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Start Date *
                  </label>

                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={`${INPUT} py-3`}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    End Date *
                  </label>

                  <input
                    type="date"
                    required
                    min={startDate || undefined}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className={`${INPUT} py-3`}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-blue-200 hover:bg-blue-50/40">
                <input
                  type="checkbox"
                  checked={isCurrent}
                  onChange={(e) => setIsCurrent(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-blue-600"
                />

                <span>
                  <span className="block text-sm font-semibold text-slate-800">
                    Set as Current Academic Year
                  </span>

                  <span className="mt-1 block text-xs text-slate-500">
                    The previously selected current year will be replaced.
                  </span>
                </span>
              </label>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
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
                  {saving
                    ? "Saving..."
                    : modal === "add"
                      ? "Create Academic Year"
                      : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW MODAL */}
      {modal === "view" && selectedYear && (
        <div className="k-fade fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="k-pop my-auto w-full max-w-lg rounded-3xl border border-white/60 bg-white shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)]">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Academic Year Details
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Complete academic year information.
                </p>
              </div>

              <button
                onClick={closeModal}
                aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <div className="space-y-4 p-6">
              <DetailRow
                label="Academic Year"
                value={selectedYear.name}
              />

              <DetailRow
                label="Start Date"
                value={formatDate(selectedYear.start_date)}
              />

              <DetailRow
                label="End Date"
                value={formatDate(selectedYear.end_date)}
              />

              <DetailRow
                label="Created At"
                value={new Date(
                  selectedYear.created_at
                ).toLocaleString("en-IN")}
              />

              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <span className="text-sm font-medium text-slate-600">
                  Current Status
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
                    selectedYear.is_current
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-slate-100 text-slate-600 ring-slate-200"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      selectedYear.is_current
                        ? "bg-emerald-500"
                        : "bg-slate-400"
                    }`}
                  />
                  {selectedYear.is_current
                    ? "Current"
                    : "Not Current"}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-100 p-5 text-right">
              <button
                onClick={closeModal}
                className={`${BTN} bg-slate-900 text-white hover:bg-slate-800`}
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

/* ---------- Icons ---------- */

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: "library" | "cap" | "calendar" | "archive";
  className?: string;
}) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "library":
      return (
        <svg {...common}>
          <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
          <path d="M4 19a2 2 0 0 1 2-2h13" />
        </svg>
      );
    case "cap":
      return (
        <svg {...common}>
          <path d="m2 8 10-5 10 5-10 5L2 8Z" />
          <path d="M6 10v6c3.5 3 8.5 3 12 0v-6" />
          <path d="M22 8v7" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "archive":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="5" rx="1.5" />
          <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
        </svg>
      );
  }
}

/* ---------- Summary Card ---------- */

const TONES = {
  blue: {
    chip: "bg-blue-50 text-blue-600 ring-blue-100",
    bar: "from-blue-500 to-blue-600",
  },
  emerald: {
    chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    bar: "from-emerald-400 to-emerald-600",
  },
  violet: {
    chip: "bg-violet-50 text-violet-600 ring-violet-100",
    bar: "from-violet-400 to-violet-600",
  },
  slate: {
    chip: "bg-slate-100 text-slate-600 ring-slate-200",
    bar: "from-slate-300 to-slate-500",
  },
} as const;

function SummaryCard({
  title,
  value,
  description,
  icon,
  tone,
  index,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: ReactNode;
  tone: keyof typeof TONES;
  index: number;
}) {
  return (
    <div
      style={{ animationDelay: `${index * 70}ms` }}
      className={`${CARD} k-rise group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${TONES[tone].bar}`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${TONES[tone].bar}`}
      />

      <div className="relative flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-slate-500">
          {title}
        </p>

        <div
          className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${TONES[tone].chip}`}
        >
          {icon}
        </div>
      </div>

      <p className="relative mt-4 break-words text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>

      <p className="relative mt-1 text-xs text-slate-400">
        {description}
      </p>
    </div>
  );
}

/* ---------- Status Badge ---------- */

function StatusBadge({
  label,
  color,
}: {
  label: string;
  color: "green" | "blue" | "gray" | "amber";
}) {
  const styles = {
    green: {
      pill: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      dot: "bg-emerald-500",
    },
    blue: {
      pill: "bg-blue-50 text-blue-700 ring-blue-200",
      dot: "bg-blue-500",
    },
    gray: {
      pill: "bg-slate-100 text-slate-600 ring-slate-200",
      dot: "bg-slate-400",
    },
    amber: {
      pill: "bg-amber-50 text-amber-700 ring-amber-200",
      dot: "bg-amber-500",
    },
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ring-1 ${styles[color].pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles[color].dot}`} />
      {label}
    </span>
  );
}

/* ---------- Detail Row ---------- */

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
        {label}
      </span>

      <span className="break-all text-right text-sm font-semibold text-slate-800">
        {value}
      </span>
    </div>
  );
}

/* ---------- Calculate Duration ---------- */

function calculateDuration(start: string, end: string) {
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);

  let months =
    (endDate.getFullYear() - startDate.getFullYear()) * 12 +
    (endDate.getMonth() - startDate.getMonth());

  if (endDate.getDate() < startDate.getDate()) {
    months--;
  }

  return `${Math.max(0, months)} months`;
}