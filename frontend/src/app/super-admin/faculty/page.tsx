"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type FacultyUser = {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  is_verified: boolean;
};

type Faculty = {
  id: string;
  user_id: string;
  employee_code: string;
  designation: string | null;
  department: string | null;
  phone: string | null;
  date_of_joining: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  user: FacultyUser;
};

type FacultyResponse = {
  items: Faculty[];
  total: number;
  offset: number;
  limit: number;
};

type AvailableUsersResponse = {
  items: FacultyUser[];
  total: number;
  offset: number;
  limit: number;
};

type Batch = {
  id: string;
  name: string;
  code?: string | null;
  is_active: boolean;
};

type FacultyBatchAssignment = {
  id: string;
  faculty_id: string;
  batch_id: string;
  assigned_from: string | null;
  assigned_until: string | null;
  is_active: boolean;
  created_at: string;
};

type BatchResponse = {
  items?: Batch[];
  results?: Batch[];
  data?: Batch[] | { items?: Batch[] };
  records?: Batch[];
};

const initialAssignmentForm = {
  batch_id: "",
  assigned_from: "2026-11-05",
  assigned_until: "2027-02-05",
};

const PAGE_SIZE = 10;

const initialCreateForm = {
  user_id: "",
  employee_code: "",
  designation: "",
  department: "",
  phone: "",
  date_of_joining: "",
};

export default function FacultyManagementPage() {
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [availableUsers, setAvailableUsers] = useState<FacultyUser[]>([]);

  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [search, setSearch] = useState("");
  const [availableSearch, setAvailableSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [viewingFaculty, setViewingFaculty] = useState<Faculty | null>(null);

  const [batches, setBatches] = useState<Batch[]>([]);
  const [assignments, setAssignments] = useState<FacultyBatchAssignment[]>([]);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [assignmentError, setAssignmentError] = useState("");
  const [assignmentSuccess, setAssignmentSuccess] = useState("");
  const [assignmentForm, setAssignmentForm] = useState(initialAssignmentForm);

  const [createForm, setCreateForm] = useState(initialCreateForm);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  const activeCount = faculty.filter((member) => member.is_active).length;
  const inactiveCount = faculty.length - activeCount;

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  const buttonClass =
    "rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100";

  const loadFaculty = useCallback(async () => {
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

      const response = await fetch(
        `/api/admin/faculty?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load faculty.");
      }

      const result = data as FacultyResponse;

      setFaculty(result.items || []);
      setTotal(result.total || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load faculty."
      );
    } finally {
      setLoading(false);
    }
  }, [offset, search]);

  const loadAvailableUsers = useCallback(async (searchTerm = "") => {
    setLoadingUsers(true);
    setError("");

    try {
      const params = new URLSearchParams({
        offset: "0",
        limit: "100",
      });

      if (searchTerm.trim()) {
        params.set("search", searchTerm.trim());
      }

      const response = await fetch(
        `/api/admin/faculty/available-users?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load available faculty accounts."
        );
      }

      const result = data as AvailableUsersResponse;
      setAvailableUsers(result.items || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load available faculty accounts."
      );
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadFaculty();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadFaculty]);

  useEffect(() => {
    if (!showCreate) return;

    const timer = window.setTimeout(() => {
      loadAvailableUsers(availableSearch);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [showCreate, availableSearch, loadAvailableUsers]);

  function showMessage(message: string) {
    setSuccess(message);
    setError("");

    window.setTimeout(() => {
      setSuccess("");
    }, 3500);
  }

  function openCreate() {
    setCreateForm(initialCreateForm);
    setAvailableSearch("");
    setError("");
    setShowCreate(true);
  }

  function isValidIndianMobileNumber(value: string) {
    return value === "" || /^[6-9]\d{9}$/.test(value);
  }

  async function createFaculty(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isValidIndianMobileNumber(createForm.phone)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    if (!createForm.employee_code.trim()) {
      setError("Employee code is required.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        user_id: createForm.user_id,
        employee_code: createForm.employee_code.trim(),
        designation: createForm.designation.trim() || null,
        department: createForm.department.trim() || null,
        phone: createForm.phone || null,
        date_of_joining: createForm.date_of_joining || null,
      };

      const response = await fetch("/api/admin/faculty", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to create faculty profile.");
      }

      setShowCreate(false);
      setCreateForm(initialCreateForm);

      setAvailableUsers((previous) =>
        previous.filter((user) => user.id !== payload.user_id)
      );

      setOffset(0);
      showMessage("Faculty profile created successfully.");

      await loadFaculty();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create faculty profile."
      );
    } finally {
      setSaving(false);
    }
  }

  const loadFacultyAssignments = useCallback(async (facultyId: string) => {
    setLoadingAssignments(true);
    setAssignmentError("");

    try {
      const [assignmentResponse, batchResponse] = await Promise.all([
        fetch(`/api/admin/faculty/${encodeURIComponent(facultyId)}/assignments`, {
          cache: "no-store",
        }),
        fetch("/api/admin/batches?page=1&page_size=100", {
          cache: "no-store",
        }),
      ]);

      const assignmentData = await assignmentResponse.json();
      const batchData = await batchResponse.json();

      if (!assignmentResponse.ok) {
        throw new Error(
          assignmentData.detail || "Unable to load faculty batch assignments."
        );
      }

      if (!batchResponse.ok) {
        throw new Error(batchData.detail || "Unable to load active batches.");
      }

      const assignmentRows = Array.isArray(assignmentData.items)
        ? assignmentData.items
        : [];
      setAssignments(assignmentRows);

      const batchRows = Array.isArray(batchData)
        ? batchData
        : Array.isArray(batchData.items)
          ? batchData.items
          : Array.isArray(batchData.results)
            ? batchData.results
            : Array.isArray(batchData.records)
              ? batchData.records
              : Array.isArray(batchData.data)
                ? batchData.data
                : Array.isArray(batchData.data?.items)
                  ? batchData.data.items
                  : [];

      setBatches(batchRows.filter((batch: Batch) => batch.is_active));
    } catch (err) {
      setAssignmentError(
        err instanceof Error
          ? err.message
          : "Unable to load faculty batch assignments."
      );
    } finally {
      setLoadingAssignments(false);
    }
  }, []);

  useEffect(() => {
    if (!viewingFaculty) {
      setAssignments([]);
      setAssignmentError("");
      setAssignmentSuccess("");
      return;
    }

    setAssignmentForm(initialAssignmentForm);
    loadFacultyAssignments(viewingFaculty.id);
  }, [viewingFaculty, loadFacultyAssignments]);

  async function createFacultyAssignment(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!viewingFaculty) return;

    if (!assignmentForm.batch_id) {
      setAssignmentError("Please select a batch.");
      return;
    }

    if (
      assignmentForm.assigned_from &&
      assignmentForm.assigned_until &&
      assignmentForm.assigned_until < assignmentForm.assigned_from
    ) {
      setAssignmentError("End date cannot be earlier than start date.");
      return;
    }

    setSavingAssignment(true);
    setAssignmentError("");
    setAssignmentSuccess("");

    try {
      const response = await fetch(
        `/api/admin/faculty/${encodeURIComponent(viewingFaculty.id)}/assignments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batch_id: assignmentForm.batch_id,
            assigned_from: assignmentForm.assigned_from || null,
            assigned_until: assignmentForm.assigned_until || null,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to create faculty batch assignment."
        );
      }

      setAssignmentSuccess("Batch assigned successfully.");
      setAssignmentForm(initialAssignmentForm);
      await loadFacultyAssignments(viewingFaculty.id);
    } catch (err) {
      setAssignmentError(
        err instanceof Error
          ? err.message
          : "Unable to create faculty batch assignment."
      );
    } finally {
      setSavingAssignment(false);
    }
  }

  function getBatchName(batchId: string) {
    const batch = batches.find((item) => item.id === batchId);
    return batch ? `${batch.name}${batch.code ? ` (${batch.code})` : ""}` : batchId;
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

  function formatDate(value: string | null) {
    if (!value) return "Not provided";

    const date = new Date(`${value.slice(0, 10)}T00:00:00`);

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
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              Knowletive SDMS
            </p>

            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              Faculty Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage faculty profiles and linked user accounts.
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
              label: "Total faculty profiles",
              value: total,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m2 8 10-5 10 5-10 5L2 8Z" /><path d="M6 10v6c3.5 3 8.5 3 12 0v-6" /><path d="M22 8v7" /></svg>),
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

        {/* FACULTY TABLE */}
        <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">All Faculty</h2>
              <p className="mt-1 text-sm text-slate-500">
                Search and manage registered faculty profiles.
              </p>
            </div>

            <button
              onClick={openCreate}
              className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
            >
              + Add Faculty
            </button>
          </div>

          <div className="border-b border-slate-100 p-5">
            <div className="relative sm:max-w-xl">
              <svg aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
              placeholder="Search by name, email, employee code or department..."
              className={`${inputClass} mt-0 pl-10`}
            />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                <tr>
                  <th className="px-5 py-4">Faculty</th>
                  <th className="px-5 py-4">Employee code</th>
                  <th className="px-5 py-4">Designation</th>
                  <th className="px-5 py-4">Department</th>
                  <th className="px-5 py-4">Phone</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-12 text-center text-slate-500"
                    >
                      Loading faculty...
                    </td>
                  </tr>
                ) : faculty.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-12 text-center text-slate-500"
                    >
                      No faculty profiles found.
                    </td>
                  </tr>
                ) : (
                  faculty.map((member) => (
                    <tr key={member.id} className="transition hover:bg-blue-50/40">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-blue-600 text-sm font-bold text-white shadow-md shadow-blue-600/25 ring-2 ring-blue-100">
                            {(member.user?.full_name || "?").charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {member.user?.full_name || "Unknown user"}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {member.user?.email || "No email"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 font-medium text-slate-700">
                        {member.employee_code}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {member.designation || "—"}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {member.department || "—"}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {member.phone || "—"}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge active={member.is_active} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setViewingFaculty(member)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                          >
                            View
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
              Page {currentPage} of {totalPages} · {total} faculty members
            </p>

            <div className="flex gap-2">
              <button
                disabled={offset === 0 || loading}
                onClick={() =>
                  setOffset(Math.max(0, offset - PAGE_SIZE))
                }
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

      {/* CREATE FACULTY MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
          <form
            onSubmit={createFaculty}
            className="my-8 w-full max-w-3xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Create Faculty Profile
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Link an existing FACULTY account to a new profile.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                Search faculty accounts
                <input
                  type="search"
                  value={availableSearch}
                  onChange={(event) =>
                    setAvailableSearch(event.target.value)
                  }
                  className={inputClass}
                  placeholder="Search by faculty name or email..."
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Select faculty account *
                <select
                  required
                  value={createForm.user_id}
                  onChange={(event) =>
                    setCreateForm({
                      ...createForm,
                      user_id: event.target.value,
                    })
                  }
                  className={inputClass}
                >
                  <option value="">Select a faculty account</option>

                  {availableUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.full_name} ({user.email})
                    </option>
                  ))}
                </select>

                {loadingUsers && (
                  <span className="mt-1 block text-xs text-slate-500">
                    Loading available faculty accounts...
                  </span>
                )}

                {!loadingUsers && availableUsers.length === 0 && (
                  <span className="mt-1 block text-xs text-amber-700">
                    No eligible faculty accounts found.
                  </span>
                )}
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-700">
                  Employee code *
                  <input
                    required
                    maxLength={50}
                    value={createForm.employee_code}
                    onChange={(event) =>
                      setCreateForm({
                        ...createForm,
                        employee_code: event.target.value,
                      })
                    }
                    className={inputClass}
                    placeholder="e.g. KN-FAC-001"
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Designation
                  <input
                    maxLength={150}
                    value={createForm.designation}
                    onChange={(event) =>
                      setCreateForm({
                        ...createForm,
                        designation: event.target.value,
                      })
                    }
                    className={inputClass}
                    placeholder="e.g. Senior Faculty"
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Department
                  <input
                    maxLength={150}
                    value={createForm.department}
                    onChange={(event) =>
                      setCreateForm({
                        ...createForm,
                        department: event.target.value,
                      })
                    }
                    className={inputClass}
                    placeholder="e.g. Data Science"
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Phone number
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={createForm.phone}
                    onChange={(event) =>
                      setCreateForm({
                        ...createForm,
                        phone: event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 10),
                      })
                    }
                    className={inputClass}
                    placeholder="10-digit mobile number"
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Date of joining
                  <input
                    type="date"
                    value={createForm.date_of_joining}
                    onChange={(event) =>
                      setCreateForm({
                        ...createForm,
                        date_of_joining: event.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </label>
              </div>
            </div>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Cancel
              </button>

              <button
                disabled={
                  saving ||
                  loadingUsers ||
                  !createForm.user_id ||
                  !createForm.employee_code.trim()
                }
                className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
              >
                {saving ? "Creating..." : "Create Faculty"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FACULTY DETAILS MODAL */}
      {viewingFaculty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
          <div className="my-8 w-full max-w-2xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Faculty Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Faculty profile and linked user account information.
                </p>
              </div>

              <button
                onClick={() => setViewingFaculty(null)}
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Full name", viewingFaculty.user?.full_name],
                ["Email", viewingFaculty.user?.email],
                ["Employee code", viewingFaculty.employee_code],
                ["Designation", viewingFaculty.designation],
                ["Department", viewingFaculty.department],
                ["Phone", viewingFaculty.phone],
                [
                  "Date of joining",
                  formatDate(viewingFaculty.date_of_joining),
                ],
                [
                  "Profile status",
                  viewingFaculty.is_active ? "Active" : "Inactive",
                ],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-blue-100 hover:bg-blue-50/40"
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    {label}
                  </p>

                  <p className="mt-1 break-words text-sm font-medium text-slate-800">
                    {value || "Not provided"}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-lg border border-slate-100 p-4">
              <h3 className="font-semibold text-slate-800">
                Linked user account
              </h3>

              <div className="mt-3 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    viewingFaculty.user?.is_active
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {viewingFaculty.user?.is_active
                    ? "Account active"
                    : "Account inactive"}
                </span>

                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {viewingFaculty.user?.is_verified
                    ? "Verified"
                    : "Not verified"}
                </span>
              </div>
            </div>

            {/* FACULTY BATCH ASSIGNMENTS */}
            <section className="mt-6 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-slate-900">
                    Faculty Batch Assignments
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Assign batches to this faculty member so they can access
                    students and review their daily trackers.
                  </p>
                </div>
                {loadingAssignments && (
                  <span className="text-xs text-slate-500">Loading...</span>
                )}
              </div>

              {assignmentError && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {assignmentError}
                </div>
              )}

              {assignmentSuccess && (
                <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  {assignmentSuccess}
                </div>
              )}

              <form
                onSubmit={createFacultyAssignment}
                className="mt-4 grid gap-3 sm:grid-cols-2"
              >
                <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Select active batch *
                  <select
                    required
                    value={assignmentForm.batch_id}
                    onChange={(event) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        batch_id: event.target.value,
                      })
                    }
                    className={inputClass}
                  >
                    <option value="">Choose a batch</option>
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.name}
                        {batch.code ? ` — ${batch.code}` : ""}
                      </option>
                    ))}
                  </select>
                  {batches.length === 0 && !loadingAssignments && (
                    <span className="mt-1 block text-xs text-amber-700">
                      No active batches were returned. Check Batch Management.
                    </span>
                  )}
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Assignment start date
                  <input
                    type="date"
                    value={assignmentForm.assigned_from}
                    onChange={(event) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        assigned_from: event.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Assignment end date
                  <input
                    type="date"
                    value={assignmentForm.assigned_until}
                    onChange={(event) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        assigned_until: event.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </label>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={
                      savingAssignment ||
                      loadingAssignments ||
                      !assignmentForm.batch_id ||
                      !viewingFaculty.is_active
                    }
                    className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
                  >
                    {savingAssignment ? "Assigning..." : "Assign Batch"}
                  </button>
                </div>
              </form>

              <div className="mt-5">
                <h4 className="text-sm font-semibold text-slate-800">
                  Existing assignments
                </h4>

                {assignments.length === 0 ? (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">
                    No batch assignments found for this faculty member.
                  </p>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Batch</th>
                          <th className="px-3 py-2">Start</th>
                          <th className="px-3 py-2">End</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {assignments.map((assignment) => (
                          <tr key={assignment.id}>
                            <td className="px-3 py-3 font-medium text-slate-800">
                              {getBatchName(assignment.batch_id)}
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              {formatDate(assignment.assigned_from)}
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              {formatDate(assignment.assigned_until)}
                            </td>
                            <td className="px-3 py-3">
                              <StatusBadge active={assignment.is_active} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setViewingFaculty(null)}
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