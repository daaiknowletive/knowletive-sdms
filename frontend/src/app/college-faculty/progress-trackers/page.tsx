import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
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

interface TrackerTask {
  id: string;
  title: string;
  description: string | null;
  status: "COMPLETED" | "PENDING";
}

interface Tracker {
  id: string;
  student_id: string;
  tracking_date: string;
  learning_hours: string | number;
  daily_summary: string | null;
  achievements: string | null;
  challenges: string | null;
  tomorrow_plan: string | null;
  status: "DRAFT" | "SUBMITTED" | "REVIEWED";
  submitted_at: string | null;
  faculty_feedback: string | null;
  reviewed_at: string | null;
  tasks: TrackerTask[];
}

interface TrackerStudent {
  id: string;
  student_code: string;
  roll_number: string | null;
  full_name: string;
  email: string;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
}

interface TrackerItem {
  tracker: Tracker;
  student: TrackerStudent;
}

interface TrackerListResponse {
  items: TrackerItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

async function fetchBackend(path: string, token: string) {
  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) throw new Error("Backend configuration is missing.");

  return fetch(`${backendUrl}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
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
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusStyle(status: string) {
  switch (status.toUpperCase()) {
    case "REVIEWED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    case "SUBMITTED":
      return "bg-blue-50 text-blue-700 ring-blue-600/20";
    default:
      return "bg-amber-50 text-amber-700 ring-amber-600/20";
  }
}

function makeUrl(page: number, search: string, status: string, batchId: string) {
  const params = new URLSearchParams({ page: String(page), page_size: "20" });
  if (search) params.set("search", search);
  if (status) params.set("status", status);
  if (batchId) params.set("batch_id", batchId);
  return `/college-faculty/progress-trackers?${params.toString()}`;
}

function makeExportUrl(search: string, status: string, batchId: string) {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (status) params.set("status", status);
  if (batchId) params.set("batch_id", batchId);
  return `/api/college-faculty/progress-trackers/export?${params.toString()}`;
}

export default async function CollegeFacultyProgressTrackersPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    search?: string;
    status?: string;
    batch_id?: string;
  }>;
}) {
  // This page depends on authenticated request data and must render at request time.
  // It also prevents request-time values used by imported components from being prerendered.
  await connection();

  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;
  if (!token) redirect("/");

  let currentUser: CollegeFacultyUser;
  try {
    const meResponse = await fetchBackend("/auth/me", token);
    if (!meResponse.ok) redirect("/");
    currentUser = await meResponse.json();
    if (currentUser.role !== "COLLEGE_FACULTY" || !currentUser.is_active) redirect("/");
  } catch {
    redirect("/");
  }

  const params = await searchParams;
  const search = (params.search ?? "").trim();
  const statusFilter = (params.status ?? "").toUpperCase();
  const batchId = (params.batch_id ?? "").trim();
  const parsedPage = Number(params.page ?? "1");
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? Math.floor(parsedPage) : 1;

  const query = new URLSearchParams({ page: String(page), page_size: "20" });
  if (search) query.set("search", search);
  if (statusFilter) query.set("status", statusFilter);
  if (batchId) query.set("batch_id", batchId);

  // Fetch batches and tracker list concurrently rather than sequentially.
  let batches: Array<{ id: string; name: string; code?: string }> = [];
  let data: TrackerListResponse = {
    items: [], total: 0, page, page_size: 20, total_pages: 0,
  };
  let loadError = "";

  const [batchResult, trackerResult] = await Promise.allSettled([
    fetchBackend("/student-tracker/college-faculty/batches", token),
    fetchBackend(`/student-tracker/college-faculty?${query.toString()}`, token),
  ]);

  try {
    if (batchResult.status === "fulfilled" && batchResult.value.ok) {
      const batchPayload = await batchResult.value.json();
      const batchRows = Array.isArray(batchPayload)
        ? batchPayload
        : (batchPayload.items ?? []);

      batches = batchRows
        .map((batch: any) => ({
          id: String(batch.id ?? batch.batch_id ?? ""),
          name: String(batch.name ?? batch.batch_name ?? "Unnamed batch"),
          code: batch.code ?? batch.batch_code ?? undefined,
        }))
        .filter((batch: { id: string; name: string }) => batch.id);
    }
  } catch {
    // Keep the page usable if the authorized batch list cannot be loaded.
  }

  try {
    if (trackerResult.status !== "fulfilled") {
      loadError = "Unable to connect to the progress tracker service.";
    } else if (!trackerResult.value.ok) {
      const body = await trackerResult.value.json().catch(() => null);
      loadError = body?.detail || "We couldn't load progress tracker records.";
    } else {
      data = await trackerResult.value.json();
    }
  } catch {
    loadError = "Unable to connect to the server. Please check that the backend is running.";
  }

  const submitted = data.items.filter((item) => item.tracker.status === "SUBMITTED").length;
  const reviewed = data.items.filter((item) => item.tracker.status === "REVIEWED").length;
  const totalHours = data.items.reduce(
    (sum, item) => sum + Number(item.tracker.learning_hours || 0), 0,
  );
  const completedTasks = data.items.reduce(
    (sum, item) => sum + item.tracker.tasks.filter((task) => task.status === "COMPLETED").length, 0,
  );
  const pendingTasks = data.items.reduce(
    (sum, item) => sum + item.tracker.tasks.filter((task) => task.status === "PENDING").length, 0,
  );
  const firstName = currentUser.full_name.split(" ")[0];
  const initial = currentUser.full_name.charAt(0).toUpperCase();

  const stats = [
    {
      label: "Tracker Records (this page)",
      value: String(data.items.length),
      note: `Of ${data.total} matching records`,
      tone: "bg-blue-50 text-blue-600",
      icon: "M3 17l6-6 4 4 8-8M15 7h6v6",
    },
    {
      label: "Submitted (this page)",
      value: String(submitted),
      note: "Awaiting faculty review or processing",
      tone: "bg-sky-50 text-sky-600",
      icon: "M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z",
    },
    {
      label: "Reviewed (this page)",
      value: String(reviewed),
      note: "Reviewed by assigned faculty",
      tone: "bg-emerald-50 text-emerald-600",
      icon: "M5 12.5l4.5 4.5L19 7.5",
    },
    {
      label: "Learning Hours (this page)",
      value: totalHours.toFixed(1),
      note: `${completedTasks} completed / ${pendingTasks} pending tasks`,
      tone: "bg-indigo-50 text-indigo-600",
      icon: "M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z",
    },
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

  const selectClass =
    "rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  return (
    <main className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <style>{`
        @keyframes pt-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes pt-live { 0%,100% { box-shadow: 0 0 0 0 rgba(74,222,128,.55); } 50% { box-shadow: 0 0 0 6px rgba(74,222,128,0); } }
        .pt-rise { animation: pt-rise .55s cubic-bezier(.2,.7,.2,1) both; }
        .pt-live { animation: pt-live 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .pt-rise, .pt-live { animation: none !important; } }
      `}</style>

      <div className="flex min-h-screen">
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/progress-trackers"
        />

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive <span className="mx-1 text-slate-300">/</span> College Faculty{" "}
                <span className="mx-1 text-slate-300">/</span>{" "}
                <span className="font-semibold text-blue-600">Progress Trackers</span>
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">Progress Trackers</h1>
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

          <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
            {/* BANNER */}
            <section className="pt-rise relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2159] via-[#0f3a8f] to-blue-600 p-7 text-white shadow-xl shadow-blue-900/10 sm:p-10">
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
                    <span className="pt-live h-2 w-2 rounded-full bg-green-400" />
                    INSTITUTIONAL MONITORING
                  </p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                    Student Progress Overview
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    Hello <span className="font-semibold text-white">{firstName}</span>,
                    review daily student learning records, achievements, tasks and
                    faculty feedback for your authorized batches. This module is
                    read-only.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[`${data.total} records`, "Read-only access"].map((t) => (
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

            {loadError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <svg {...ico} strokeWidth={2} className="mt-0.5 h-4 w-4 shrink-0">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v5M12 16.5v.01" />
                </svg>
                {loadError}
              </div>
            )}

            {/* SUMMARY */}
            <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat, i) => (
                <article
                  key={stat.label}
                  className="pt-rise group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-900/5"
                  style={{ animationDelay: `${80 + i * 70}ms` }}
                >
                  <div className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-blue-600 to-sky-400 transition-transform duration-500 group-hover:scale-x-100" />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-500">{stat.label}</p>
                      <p className="mt-2 truncate text-3xl font-bold tracking-tight text-slate-900">
                        {stat.value}
                      </p>
                    </div>
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${stat.tone}`}>
                      <svg {...ico} className="h-5 w-5">
                        <path d={stat.icon} />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{stat.note}</p>
                </article>
              ))}
            </div>

            {/* RECORDS */}
            <section
              className="pt-rise overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm"
              style={{ animationDelay: "320ms" }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Daily Tracker Records</h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                      Only students in batches explicitly authorized for your account are shown.
                    </p>
                  </div>
                </div>

                <div className="flex w-full flex-col gap-3 sm:w-auto">
                  <form
                    action="/college-faculty/progress-trackers"
                    method="GET"
                    className="flex w-full flex-col gap-2 sm:flex-row"
                  >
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
                        type="search"
                        name="search"
                        defaultValue={search}
                        placeholder="Search student, code, roll no..."
                        className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 sm:w-[250px]"
                      />
                    </div>
                    <select
                      name="batch_id"
                      defaultValue={batchId}
                      className={`${selectClass} sm:max-w-[220px]`}
                    >
                      <option value="">All authorized batches</option>
                      {batches.map((batch) => (
                        <option key={batch.id} value={batch.id}>
                          {batch.name}{batch.code ? ` (${batch.code})` : ""}
                        </option>
                      ))}
                    </select>
                    <select name="status" defaultValue={statusFilter} className={selectClass}>
                      <option value="">All statuses</option>
                      <option value="DRAFT">Draft</option>
                      <option value="SUBMITTED">Submitted</option>
                      <option value="REVIEWED">Reviewed</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
                    >
                      Apply
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="max-w-[360px] text-xs text-slate-500">
                      Excel includes all matching records, with a separate worksheet for each student.
                    </p>
                    <a
                      href={makeExportUrl(search, statusFilter, batchId)}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      <svg {...ico} strokeWidth={2} className="h-4 w-4">
                        <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
                      </svg>
                      Export Excel
                    </a>
                  </div>
                </div>
              </div>

              {data.items.length === 0 ? (
                <div className="p-14 text-center">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-sky-100 text-blue-600">
                    <svg {...ico} strokeWidth={1.8} className="h-8 w-8">
                      <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
                    </svg>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">No progress records found</h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                    {loadError
                      ? "Resolve the loading issue and refresh this page."
                      : "No tracker records match your current search or authorized batches."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1050px] text-left text-sm">
                    <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-4 font-bold">Student</th>
                        <th className="px-5 py-4 font-bold">Tracking Date</th>
                        <th className="px-5 py-4 font-bold">Hours</th>
                        <th className="px-5 py-4 font-bold">Tasks</th>
                        <th className="px-5 py-4 font-bold">Daily Summary</th>
                        <th className="px-5 py-4 font-bold">Achievements</th>
                        <th className="px-5 py-4 font-bold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.items.map(({ tracker, student }) => {
                        const done = tracker.tasks.filter((task) => task.status === "COMPLETED").length;
                        const taskTotal = tracker.tasks.length;
                        const pct = taskTotal === 0 ? 0 : Math.round((done / taskTotal) * 100);
                        return (
                          <tr key={tracker.id} className="align-top transition hover:bg-blue-50/40">
                            <td className="px-5 py-4">
                              <div className="flex items-start gap-3">
                                <UserAvatar
                                  src={student.profile_pic_url ?? student.profile_photo_url}
                                  name={student.full_name}
                                  sizeClass="h-10 w-10"
                                  fallbackClassName="bg-gradient-to-br from-blue-100 to-sky-100 text-sm font-bold text-blue-700 ring-1 ring-blue-200/60"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900">{student.full_name}</p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700">
                                      {student.student_code}
                                    </span>{" "}
                                    · Roll {student.roll_number || "—"}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-400">{student.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                              {formatDate(tracker.tracking_date)}
                            </td>
                            <td className="px-5 py-4">
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1 text-sm font-semibold text-indigo-700">
                                <svg {...ico} strokeWidth={2} className="h-3.5 w-3.5">
                                  <path d="M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z" />
                                </svg>
                                {Number(tracker.learning_hours || 0).toFixed(2)} h
                              </span>
                            </td>
                            <td className="min-w-[150px] px-5 py-4">
                              <p className="font-semibold text-slate-800">{done}/{taskTotal} completed</p>
                              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <p className="mt-1.5 text-xs text-slate-500">{taskTotal - done} pending</p>
                            </td>
                            <td className="max-w-[230px] px-5 py-4 text-slate-600">
                              <p className="line-clamp-3">{tracker.daily_summary || "—"}</p>
                              {tracker.challenges && (
                                <p className="mt-2 line-clamp-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-700">
                                  Challenge: {tracker.challenges}
                                </p>
                              )}
                            </td>
                            <td className="max-w-[200px] px-5 py-4 text-slate-600">
                              <p className="line-clamp-3">{tracker.achievements || "—"}</p>
                              {tracker.tomorrow_plan && (
                                <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                                  Next: {tracker.tomorrow_plan}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-4">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyle(tracker.status)}`}
                              >
                                {tracker.status}
                              </span>
                              {tracker.faculty_feedback && (
                                <p className="mt-2 max-w-[180px] text-xs text-slate-500">
                                  Feedback: {tracker.faculty_feedback}
                                </p>
                              )}
                              {tracker.reviewed_at && (
                                <p className="mt-1 text-[11px] text-slate-400">
                                  Reviewed {formatDate(tracker.reviewed_at)}
                                </p>
                              )}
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
                  <span className="font-semibold text-slate-800">{data.total}</span> total records
                </p>
                <div className="flex items-center gap-2">
                  <Link
                    aria-disabled={page <= 1}
                    className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${page <= 1 ? "pointer-events-none border-slate-100 bg-white text-slate-300" : "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:text-blue-700"}`}
                    href={makeUrl(Math.max(1, page - 1), search, statusFilter, batchId)}
                  >
                    ← Previous
                  </Link>
                  <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">
                    Page {data.page} of {Math.max(data.total_pages, 1)}
                  </span>
                  <Link
                    aria-disabled={page >= data.total_pages}
                    className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${page >= data.total_pages ? "pointer-events-none border-slate-100 bg-white text-slate-300" : "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:text-blue-700"}`}
                    href={makeUrl(Math.min(Math.max(data.total_pages, 1), page + 1), search, statusFilter, batchId)}
                  >
                    Next →
                  </Link>
                </div>
              </div>
            </section>

            <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-500">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Read-only access · Authorized batches only · No student records can be modified here
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}