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

interface Batch {
  id: string;
  name: string;
  code?: string;
}

interface ScoringPeriod {
  id: string;
  name: string;
  batch_id: string;
  start_date: string;
  end_date: string;
  status: string;
}

interface ScoreDetail {
  id: string;
  awarded_points: number | string;
  feedback: string | null;
  category?: {
    name: string;
    max_points: number | string;
    weight: number | string;
  };
}

interface Score {
  id: string;
  student_id: string;
  total_score: number | string;
  remarks: string | null;
  status: string;
  evaluated_at: string | null;
  period?: ScoringPeriod;
  details: ScoreDetail[];
  student?: {
    student_code: string;
    roll_number: string | null;
    profile_photo_url?: string | null;
    profile_pic_url?: string | null;
    user?: { full_name: string };
  };
  evaluator?: {
    employee_code: string;
    user?: { full_name: string };
  };
}

interface ListResponse<T> {
  items: T[];
  pagination?: {
    total?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
  };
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

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function scoreBar(value: number) {
  if (value >= 80) return "from-emerald-500 to-emerald-400";
  if (value >= 60) return "from-blue-600 to-sky-400";
  if (value >= 40) return "from-amber-500 to-amber-400";
  return "from-red-500 to-red-400";
}

function scoreColor(value: number) {
  if (value >= 80) return "text-emerald-600";
  if (value >= 60) return "text-blue-600";
  if (value >= 40) return "text-amber-600";
  return "text-red-600";
}

export default async function ScoringActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<{
    batch_id?: string;
    period_id?: string;
    page?: string;
  }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) redirect("/");

  let currentUser: CollegeFacultyUser;

  try {
    const response = await fetchBackend("/auth/me", token);
    if (!response.ok) redirect("/");

    currentUser = await response.json();

    if (
      currentUser.role !== "COLLEGE_FACULTY" ||
      !currentUser.is_active
    ) {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  const params = await searchParams;
  const selectedBatch = params.batch_id ?? "";
  const selectedPeriod = params.period_id ?? "";
  const pageNumber = Math.max(1, Number(params.page ?? "1") || 1);

  let batches: Batch[] = [];
  let periods: ScoringPeriod[] = [];
  let scores: Score[] = [];
  let total = 0;
  let loadError = "";

  try {
    const batchResponse = await fetchBackend(
      "/scoring/college-faculty/batches",
      token
    );

    if (!batchResponse.ok) {
      throw new Error("Unable to load your authorized batches.");
    }

    const batchData = await batchResponse.json();
    batches = batchData.items ?? [];

    if (selectedBatch && !batches.some((b) => b.id === selectedBatch)) {
      throw new Error("You do not have access to this batch.");
    }

    const query = new URLSearchParams({
      page: String(pageNumber),
      page_size: "20",
    });

    if (selectedBatch) query.set("batch_id", selectedBatch);
    if (selectedPeriod) query.set("period_id", selectedPeriod);

    const [periodResponse, scoreResponse] = await Promise.all([
      fetchBackend(`/scoring/periods?${query.toString()}`, token),
      fetchBackend(`/scoring/scores?${query.toString()}&status=PUBLISHED`, token),
    ]);

    if (!periodResponse.ok) {
      throw new Error("Unable to load scoring periods.");
    }

    const periodData = await periodResponse.json();
    periods = periodData.items ?? [];

    if (!scoreResponse.ok) {
      throw new Error("Unable to load published student scores.");
    }

    const scoreData: ListResponse<Score> = await scoreResponse.json();
    scores = scoreData.items ?? [];
    total = scoreData.pagination?.total ?? scores.length;
  } catch (error) {
    loadError =
      error instanceof Error
        ? error.message
        : "Unable to load scoring information.";
  }

  const average =
    scores.length > 0
      ? scores.reduce((sum, item) => sum + Number(item.total_score || 0), 0) /
        scores.length
      : 0;

  const excellent = scores.filter(
    (item) => Number(item.total_score) >= 80
  ).length;

  const firstName = currentUser.full_name.split(" ")[0];
  const initial = currentUser.full_name.charAt(0).toUpperCase();

  const bands = [
    { label: "80% and above", count: scores.filter((s) => Number(s.total_score) >= 80).length, bar: "from-emerald-500 to-emerald-400" },
    { label: "60% to 79%", count: scores.filter((s) => Number(s.total_score) >= 60 && Number(s.total_score) < 80).length, bar: "from-blue-600 to-sky-400" },
    { label: "40% to 59%", count: scores.filter((s) => Number(s.total_score) >= 40 && Number(s.total_score) < 60).length, bar: "from-amber-500 to-amber-400" },
    { label: "Below 40%", count: scores.filter((s) => Number(s.total_score) < 40).length, bar: "from-red-500 to-red-400" },
  ];

  const stats = [
    { label: "Authorized Batches", value: String(batches.length), note: "Batches available to you", tone: "bg-blue-50 text-blue-600", icon: "M3 20h18M5 20V8l7-4 7 4v12M9 20v-6h6v6" },
    { label: "Scoring Periods", value: String(periods.length), note: "Periods in the current view", tone: "bg-sky-50 text-sky-600", icon: "M4 6h16v14H4zM8 3v4M16 3v4M4 11h16" },
    { label: "Published Evaluations", value: String(total), note: "Published scores only", tone: "bg-indigo-50 text-indigo-600", icon: "M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z" },
    { label: "Average Score", value: `${average.toFixed(1)}%`, note: "Across scores on this page", tone: "bg-emerald-50 text-emerald-600", icon: "M3 17l6-6 4 4 8-8M15 7h6v6" },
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
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  return (
    <main className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <style>{`
        @keyframes sc-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes sc-live { 0%,100% { box-shadow: 0 0 0 0 rgba(74,222,128,.55); } 50% { box-shadow: 0 0 0 6px rgba(74,222,128,0); } }
        .sc-rise { animation: sc-rise .55s cubic-bezier(.2,.7,.2,1) both; }
        .sc-live { animation: sc-live 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .sc-rise, .sc-live { animation: none !important; } }
      `}</style>

      <div className="flex min-h-screen">
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/scoring-activities"
        />

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive <span className="mx-1 text-slate-300">/</span> College Faculty{" "}
                <span className="mx-1 text-slate-300">/</span>{" "}
                <span className="font-semibold text-blue-600">Scoring & Activities</span>
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">
                Scoring & Activities
              </h1>
            </div>

            <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-4 shadow-sm">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-sm font-bold text-white">
                {initial}
              </span>
              <span className="text-sm font-semibold text-slate-700">
                Welcome, {firstName}
              </span>
            </div>
          </header>

          <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
            {/* BANNER */}
            <section className="sc-rise relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2159] via-[#0f3a8f] to-blue-600 p-7 text-white shadow-xl shadow-blue-900/10 sm:p-10">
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
                    <span className="sc-live h-2 w-2 rounded-full bg-green-400" />
                    PERFORMANCE MONITORING
                  </p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                    Academic Performance
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    Review published student scores, scoring periods and faculty
                    feedback.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[`${total} evaluations`, `${average.toFixed(1)}% average`, "Read-only access"].map((t) => (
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
              <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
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
                  className="sc-rise group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-900/5"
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

            {/* FILTERS */}
            <form
              className="sc-rise mb-7 flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm sm:p-6"
              style={{ animationDelay: "300ms" }}
            >
              <div className="min-w-[220px] flex-1">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Select Batch
                </label>
                <select name="batch_id" defaultValue={selectedBatch} className={selectClass}>
                  <option value="">All Authorized Batches</option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.name} {batch.code ? `(${batch.code})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-[220px] flex-1">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Scoring Period
                </label>
                <select name="period_id" defaultValue={selectedPeriod} className={selectClass}>
                  <option value="">All Periods</option>
                  {periods.map((period) => (
                    <option key={period.id} value={period.id}>
                      {period.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
              >
                Apply Filters
              </button>

              <Link
                href="/college-faculty/scoring-activities"
                className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Reset
              </Link>
            </form>

            {/* RECORDS */}
            <section
              className="sc-rise mb-7 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm"
              style={{ animationDelay: "360ms" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Student Score Records</h3>
                    <p className="mt-0.5 text-sm text-slate-500">Published evaluations only</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/college-faculty/scoring-activities/report?batch_id=${encodeURIComponent(selectedBatch)}&period_id=${encodeURIComponent(selectedPeriod)}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
                  >
                    <svg {...ico} strokeWidth={2} className="h-3.5 w-3.5">
                      <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
                    </svg>
                    Download Overall PDF
                  </Link>
                  <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                    Read only
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] text-left text-sm">
                  <thead className="bg-slate-50/80">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-4">Student</th>
                      <th className="px-3 py-4">Scoring Period</th>
                      <th className="px-3 py-4">Overall Score</th>
                      <th className="px-3 py-4">Category-wise Marks</th>
                      <th className="px-3 py-4">Evaluated By</th>
                      <th className="px-3 py-4">Evaluation Date</th>
                      <th className="px-3 py-4">Status</th>
                      <th className="px-3 py-4">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scores.map((score) => {
                      const studentName =
                        score.student?.user?.full_name ??
                        score.student?.student_code ??
                        score.student_id;
                      const value = Number(score.total_score);
                      return (
                        <tr key={score.id} className="align-top transition hover:bg-blue-50/40">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <UserAvatar
                                src={score.student?.profile_pic_url ?? score.student?.profile_photo_url}
                                name={String(studentName)}
                                sizeClass="h-10 w-10"
                                fallbackClassName="bg-gradient-to-br from-blue-100 to-sky-100 text-sm font-bold text-blue-700 ring-1 ring-blue-200/60"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800">{studentName}</p>
                                {score.student?.student_code ? (
                                  <p className="mt-1">
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                                      {score.student.student_code}
                                    </span>
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-4 text-slate-700">{score.period?.name ?? "—"}</td>
                          <td className="min-w-[150px] px-3 py-4">
                            <p className={`text-base font-bold ${scoreColor(value)}`}>
                              {value.toFixed(2)}%
                            </p>
                            <div className="mt-2 h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full bg-gradient-to-r ${scoreBar(value)}`}
                                style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-4">
                            {score.details?.length ? (
                              <details className="min-w-[230px]">
                                <summary className="cursor-pointer select-none font-semibold text-blue-600 hover:text-blue-800">
                                  View {score.details.length} category marks
                                </summary>
                                <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                                  {score.details.map((detail) => (
                                    <div
                                      key={detail.id}
                                      className="flex items-start justify-between gap-4 border-b border-slate-200 pb-2 last:border-0 last:pb-0"
                                    >
                                      <div>
                                        <p className="font-semibold text-slate-700">
                                          {detail.category?.name ?? "Scoring category"}
                                        </p>
                                        {detail.feedback && (
                                          <p className="mt-1 max-w-[220px] text-xs text-slate-500">
                                            {detail.feedback}
                                          </p>
                                        )}
                                      </div>
                                      <div className="shrink-0 text-right">
                                        <p className="font-bold text-slate-800">
                                          {Number(detail.awarded_points).toFixed(2)}
                                          <span className="font-normal text-slate-400">
                                            {" "}/ {Number(detail.category?.max_points ?? 100).toFixed(2)}
                                          </span>
                                        </p>
                                        {detail.category?.weight !== undefined && (
                                          <p className="text-[11px] text-slate-400">
                                            Weight: {Number(detail.category.weight).toFixed(2)}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </details>
                            ) : (
                              <span className="text-slate-400">No category details</span>
                            )}
                          </td>
                          <td className="px-3 py-4">
                            <p className="font-medium text-slate-700">
                              {score.evaluator?.user?.full_name ??
                                score.evaluator?.employee_code ??
                                "—"}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                            {formatDate(score.evaluated_at)}
                          </td>
                          <td className="px-3 py-4">
                            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                              {score.status}
                            </span>
                          </td>
                          <td className="max-w-[240px] px-3 py-4 text-slate-600">
                            <p>{score.remarks || "—"}</p>
                            <Link
                              href={`/college-faculty/scoring-activities/report?batch_id=${encodeURIComponent(selectedBatch)}&period_id=${encodeURIComponent(selectedPeriod)}&student_id=${encodeURIComponent(score.student_id)}`}
                              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                            >
                              <svg {...ico} strokeWidth={2} className="h-3 w-3">
                                <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
                              </svg>
                              Download student PDF
                            </Link>
                          </td>
                        </tr>
                      );
                    })}

                    {scores.length === 0 && !loadError && (
                      <tr>
                        <td colSpan={8} className="px-3 py-14 text-center">
                          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-sky-100 text-blue-600">
                            <svg {...ico} strokeWidth={1.8} className="h-7 w-7">
                              <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z" />
                            </svg>
                          </div>
                          <p className="mt-3 text-slate-500">
                            No published scoring records found.
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-5 py-4 text-sm text-slate-500 sm:px-6">
                <span>
                  <span className="font-semibold text-slate-800">{total}</span> published evaluations
                </span>
                <span className="rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-blue-700">
                  Page {pageNumber}
                </span>
              </div>
            </section>

            {/* PERFORMANCE OVERVIEW */}
            <section
              className="sc-rise rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm sm:p-6"
              style={{ animationDelay: "420ms" }}
            >
              <div className="flex items-center gap-3">
                <span className="h-7 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                <h3 className="text-lg font-bold text-slate-900">Performance Overview</h3>
              </div>

              <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                  <div className="rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-4">
                    <p className="text-sm text-emerald-700">Students scoring 80% or above</p>
                    <p className="mt-2 text-3xl font-bold text-emerald-800">{excellent}</p>
                  </div>
                  <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-4">
                    <p className="text-sm text-blue-700">Average published score</p>
                    <p className="mt-2 text-3xl font-bold text-blue-800">{average.toFixed(2)}%</p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-5">
                  <p className="text-sm font-semibold text-slate-700">
                    Score distribution (scores on this page)
                  </p>
                  <div className="mt-4 space-y-3.5">
                    {bands.map((band) => {
                      const pct = scores.length ? Math.round((band.count / scores.length) * 100) : 0;
                      return (
                        <div key={band.label}>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-600">{band.label}</span>
                            <span className="font-semibold text-slate-800">
                              {band.count} <span className="font-normal text-slate-400">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-white ring-1 ring-slate-200/70">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${band.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}