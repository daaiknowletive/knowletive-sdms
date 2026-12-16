import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";
import { UserAvatar } from "@/components/common/UserAvatar";

export const instant = false;

interface CollegeFacultyUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface ProjectMonitoringItem {
  project_id: string;
  project_title: string;
  project_type: string | null;
  project_status: string;
  progress_percent: number | string | null;
  start_date: string | null;
  expected_end_date: string | null;
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
  academic_year_name: string;
  student_id: string;
  student_name: string;
  student_email: string;
  student_code: string;
  roll_number: string | null;
  student_profile_pic_url?: string | null;
  profile_pic_url?: string | null;
  guide_faculty_id: string | null;
  guide_faculty_name: string | null;
  member_role: string | null;
  is_project_lead: boolean;
}

interface ProjectMonitoringResponse {
  summary: {
    total_projects: number;
    total_students: number;
    average_progress: number | string;
    total_submissions: number;
    total_reviews: number;
  };
  items: ProjectMonitoringItem[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
  };
  filters: {
    batches: { id: string; name: string; code: string | null }[];
  };
}

async function fetchBackend(path: string, token: string) {
  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) throw new Error("Backend configuration is missing.");

  return fetch(`${backendUrl}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

async function logout() {
  "use server";
  const cookieStore = await cookies();
  cookieStore.delete("knowletive_session");
  redirect("/");
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusClass(value: string) {
  switch (value.toUpperCase()) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    case "COMPLETED":
      return "bg-blue-50 text-blue-700 ring-blue-600/20";
    case "ON_HOLD":
      return "bg-amber-50 text-amber-700 ring-amber-600/20";
    case "REJECTED":
    case "ARCHIVED":
      return "bg-slate-100 text-slate-600 ring-slate-500/20";
    default:
      return "bg-violet-50 text-violet-700 ring-violet-600/20";
  }
}

function safeProgress(value: number | string | null) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
}

export default async function CollegeFacultyProjectDevelopmentPage({
  searchParams,
}: {
  searchParams: Promise<{
    batch_id?: string;
    project_status?: string;
    search?: string;
    page?: string;
  }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;
  if (!token) redirect("/");

  let currentUser: CollegeFacultyUser;
  try {
    const meResponse = await fetchBackend("/auth/me", token);
    if (!meResponse.ok) redirect("/");
    currentUser = await meResponse.json();
    if (currentUser.role !== "COLLEGE_FACULTY" || !currentUser.is_active) {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  const params = await searchParams;
  const batchId = (params.batch_id ?? "").trim();
  const projectStatus = (params.project_status ?? "").trim().toUpperCase();
  const search = (params.search ?? "").trim();
  const parsedPage = Number(params.page ?? "1");
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? Math.floor(parsedPage) : 1;

  const query = new URLSearchParams({
    page: String(page),
    page_size: "25",
  });
  if (batchId) query.set("batch_id", batchId);
  if (projectStatus) query.set("project_status", projectStatus);
  if (search) query.set("search", search);

  const emptyData: ProjectMonitoringResponse = {
    summary: {
      total_projects: 0,
      total_students: 0,
      average_progress: 0,
      total_submissions: 0,
      total_reviews: 0,
    },
    items: [],
    pagination: { page, page_size: 25, total: 0, total_pages: 0 },
    filters: { batches: [] },
  };

  let data = emptyData;
  let loadError = "";

  try {
    const response = await fetchBackend(
      `/projects/monitoring/college-faculty/dashboard?${query.toString()}`,
      token,
    );
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      loadError = body?.detail || "We couldn't load project monitoring records.";
    } else {
      data = await response.json();
    }
  } catch {
    loadError = "Unable to connect to the server. Please check that the backend is running.";
  }

  const firstName = currentUser.full_name.trim().split(" ")[0] || "there";
  const totalPages = data.pagination.total_pages || 1;
  const initial = currentUser.full_name.trim().charAt(0).toUpperCase();

  function pageUrl(nextPage: number) {
    const next = new URLSearchParams();
    if (batchId) next.set("batch_id", batchId);
    if (projectStatus) next.set("project_status", projectStatus);
    if (search) next.set("search", search);
    next.set("page", String(nextPage));
    return `/college-faculty/project-development?${next.toString()}`;
  }

  const stats = [
    { label: "Total Projects", value: String(data.summary.total_projects), tone: "bg-blue-50 text-blue-600", icon: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" },
    { label: "Students Involved", value: String(data.summary.total_students), tone: "bg-sky-50 text-sky-600", icon: "M2 9l10-5 10 5-10 5L2 9zM6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5" },
    { label: "Average Progress", value: `${safeProgress(data.summary.average_progress).toFixed(1)}%`, tone: "bg-indigo-50 text-indigo-600", icon: "M3 17l6-6 4 4 8-8M15 7h6v6" },
    { label: "Daily Submissions", value: String(data.summary.total_submissions), tone: "bg-amber-50 text-amber-600", icon: "M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9l-6-6zM14 3v6h6M8 13h8M8 17h5" },
    { label: "Faculty Reviews", value: String(data.summary.total_reviews), tone: "bg-emerald-50 text-emerald-600", icon: "M5 12.5l4.5 4.5L19 7.5" },
  ];

  const ico = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  const fieldClass =
    "min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  const progressBar = (value: number) =>
    value >= 80
      ? "from-emerald-500 to-emerald-400"
      : value >= 40
        ? "from-blue-600 to-sky-400"
        : "from-amber-500 to-amber-400";

  return (
    <main className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <style>{`
        @keyframes pd-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes pd-live { 0%,100% { box-shadow: 0 0 0 0 rgba(74,222,128,.55); } 50% { box-shadow: 0 0 0 6px rgba(74,222,128,0); } }
        .pd-rise { animation: pd-rise .55s cubic-bezier(.2,.7,.2,1) both; }
        .pd-live { animation: pd-live 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .pd-rise, .pd-live { animation: none !important; } }
      `}</style>

      <div className="flex min-h-screen">
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/project-development"
        />

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive <span className="mx-1 text-slate-300">/</span> College Faculty{" "}
                <span className="mx-1 text-slate-300">/</span>{" "}
                <span className="font-semibold text-blue-600">Project Development</span>
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">Project Development</h1>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-4 shadow-sm sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-sm font-bold text-white">
                  {initial}
                </span>
                <span className="max-w-[150px] truncate text-sm font-semibold text-slate-700">
                  {currentUser.full_name}
                </span>
              </div>

              <form action={logout}>
                <button
                  type="submit"
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-red-100 hover:bg-red-50 hover:text-red-600"
                >
                  Logout
                </button>
              </form>
            </div>
          </header>

          <div className="mx-auto max-w-[1600px] p-5 sm:p-8">
            {/* BANNER */}
            <section className="pd-rise relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2159] via-[#0f3a8f] to-blue-600 p-7 text-white shadow-xl shadow-blue-900/10 sm:p-10">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-[0.12]"
                style={{
                  backgroundImage: "radial-gradient(circle, #fff 1px, transparent 1.4px)",
                  backgroundSize: "22px 22px",
                }}
              />
              <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-sky-300/25 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl" />
              <div className="pointer-events-none absolute -right-14 -top-16 h-64 w-64 rounded-full border border-white/20" />
              <div className="pointer-events-none absolute -right-6 -top-8 h-64 w-64 rounded-full border border-white/10" />

              <div className="relative flex flex-wrap items-end justify-between gap-6">
                <div className="max-w-2xl">
                  <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-blue-100">
                    <span className="pd-live h-2 w-2 rounded-full bg-green-400" />
                    INSTITUTIONAL PROJECT MONITORING
                  </p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                    Student Project Overview
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    Hello <span className="font-semibold text-white">{firstName}</span>,
                    monitor project progress, assigned guides and student
                    participation for your authorized batches. This module is
                    read-only.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    `${data.summary.total_projects} projects`,
                    `${safeProgress(data.summary.average_progress).toFixed(1)}% avg progress`,
                    "Read-only access",
                  ].map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-blue-50 backdrop-blur"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {loadError ? (
              <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                <svg {...ico} strokeWidth={2} className="mt-0.5 h-4 w-4 shrink-0">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v5M12 16.5v.01" />
                </svg>
                <div>
                  <p className="font-semibold">Unable to load Project Development</p>
                  <p className="mt-1">{loadError}</p>
                </div>
              </div>
            ) : null}

            {/* SUMMARY */}
            <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {stats.map((stat, i) => (
                <div
                  key={stat.label}
                  className="pd-rise group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-900/5"
                  style={{ animationDelay: `${80 + i * 60}ms` }}
                >
                  <div className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-blue-600 to-sky-400 transition-transform duration-500 group-hover:scale-x-100" />
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-slate-500">{stat.label}</p>
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${stat.tone}`}>
                      <svg {...ico} className="h-5 w-5">
                        <path d={stat.icon} />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{stat.value}</p>
                </div>
              ))}
            </div>

            {/* FILTERS */}
            <section
              className="pd-rise mb-7 rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm sm:p-6"
              style={{ animationDelay: "340ms" }}
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Filter Projects</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Only batches assigned to your College Faculty account are listed.
                    </p>
                  </div>
                </div>
                {batchId ? (
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/api/projects/exports/batches/${encodeURIComponent(batchId)}/combined`}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
                    >
                      <svg {...ico} strokeWidth={2} className="h-3.5 w-3.5">
                        <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
                      </svg>
                      Download Batch Excel
                    </a>
                    <a
                      href={`/api/projects/exports/batches/${encodeURIComponent(batchId)}/students-zip`}
                      className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                    >
                      <svg {...ico} strokeWidth={2} className="h-3.5 w-3.5">
                        <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
                      </svg>
                      Download Student Reports ZIP
                    </a>
                  </div>
                ) : null}
              </div>

              <form method="GET" className="grid gap-3 md:grid-cols-[1.2fr_1fr_1.4fr_auto]">
                <select name="batch_id" defaultValue={batchId} className={fieldClass}>
                  <option value="">All authorized batches</option>
                  {data.filters.batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.name}{batch.code ? ` (${batch.code})` : ""}
                    </option>
                  ))}
                </select>
                <select name="project_status" defaultValue={projectStatus} className={fieldClass}>
                  <option value="">All project statuses</option>
                  {["PROPOSED", "PENDING_APPROVAL", "ACTIVE", "ON_HOLD", "COMPLETED", "REJECTED", "ARCHIVED"].map((status) => (
                    <option key={status} value={status}>{status.replaceAll("_", " ")}</option>
                  ))}
                </select>
                <div className="relative">
                  <svg
                    {...ico}
                    strokeWidth={2}
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" />
                  </svg>
                  <input
                    name="search"
                    defaultValue={search}
                    placeholder="Search student, email, roll no. or project..."
                    className={`${fieldClass} pl-10`}
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
                >
                  Apply Filters
                </button>
              </form>
            </section>

            {/* TABLE */}
            <section
              className="pd-rise overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm"
              style={{ animationDelay: "400ms" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Student-wise Project Progress</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {data.pagination.total} student-project record(s) found
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  Read only
                </span>
              </div>

              {data.items.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-sky-100 text-blue-600">
                    <svg {...ico} strokeWidth={1.8} className="h-8 w-8">
                      <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
                    </svg>
                  </div>
                  <h4 className="mt-4 text-lg font-bold text-slate-900">No project records found</h4>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                    Project records will appear here when projects exist in your authorized batches.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1250px] text-left text-sm">
                    <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-4 font-bold">Student</th>
                        <th className="px-5 py-4 font-bold">Batch / Year</th>
                        <th className="px-5 py-4 font-bold">Project</th>
                        <th className="px-5 py-4 font-bold">Guide Faculty</th>
                        <th className="px-5 py-4 font-bold">Status</th>
                        <th className="px-5 py-4 font-bold">Progress</th>
                        <th className="px-5 py-4 font-bold">Timeline</th>
                        <th className="px-5 py-4 text-right font-bold">Report</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.items.map((item, index) => {
                        const progress = safeProgress(item.progress_percent);
                        return (
                          <tr key={`${item.project_id}-${item.student_id}-${index}`} className="align-top transition hover:bg-blue-50/40">
                            <td className="px-5 py-4">
                              <div className="flex items-start gap-3">
                                <UserAvatar
                                  src={item.student_profile_pic_url ?? item.profile_pic_url}
                                  name={item.student_name}
                                  sizeClass="h-10 w-10"
                                  fallbackClassName="bg-gradient-to-br from-blue-100 to-sky-100 text-sm font-bold text-blue-700 ring-1 ring-blue-200/60"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900">{item.student_name}</p>
                                  <p className="mt-1">
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                                      {item.student_code}
                                    </span>
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">Roll: {item.roll_number || "—"}</p>
                                  <p className="mt-1 text-xs text-slate-400">{item.student_email}</p>
                                  {item.is_project_lead ? (
                                    <span className="mt-2 inline-flex rounded-full bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                                      Project Lead
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-medium text-slate-800">{item.batch_name}</p>
                              <p className="mt-1 text-xs text-slate-500">{item.batch_code || "—"}</p>
                              <p className="mt-1 text-xs text-slate-500">{item.academic_year_name}</p>
                            </td>
                            <td className="max-w-[250px] px-5 py-4">
                              <Link
                                href={`/college-faculty/project-development/${encodeURIComponent(item.project_id)}`}
                                className="font-semibold text-blue-700 underline-offset-4 hover:text-blue-900 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                              >
                                {item.project_title}
                              </Link>
                              <p className="mt-1 text-xs text-slate-500">{item.project_type || "—"}</p>
                              <p className="mt-1 text-xs text-slate-500">Role: {item.member_role || "—"}</p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-medium text-slate-800">{item.guide_faculty_name || "Not assigned"}</p>
                            </td>
                            <td className="px-5 py-4">
                              <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${statusClass(item.project_status)}`}>
                                {item.project_status.replaceAll("_", " ")}
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              <span className="text-sm font-bold text-slate-800">{progress.toFixed(0)}%</span>
                              <div className="mt-2 h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full bg-gradient-to-r ${progressBar(progress)}`}
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                            </td>
                            <td className="px-5 py-4 text-xs text-slate-600">
                              <p>Start: {formatDate(item.start_date)}</p>
                              <p className="mt-2">Expected: {formatDate(item.expected_end_date)}</p>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <a
                                href={`/api/projects/${encodeURIComponent(item.project_id)}/exports/students/${encodeURIComponent(item.student_id)}`}
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                              >
                                <svg {...ico} strokeWidth={2} className="h-3.5 w-3.5">
                                  <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
                                </svg>
                                Download Excel
                              </a>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:px-6">
                <p className="text-sm text-slate-500">
                  <span className="rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-blue-700">
                    Page {data.pagination.page} of {Math.max(1, totalPages)}
                  </span>
                </p>
                <div className="flex gap-2">
                  {data.pagination.page > 1 ? (
                    <Link href={pageUrl(data.pagination.page - 1)} className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-700">← Previous</Link>
                  ) : null}
                  {data.pagination.page < totalPages ? (
                    <Link href={pageUrl(data.pagination.page + 1)} className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-700">Next →</Link>
                  ) : null}
                </div>
              </div>
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}