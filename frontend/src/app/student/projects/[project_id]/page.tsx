"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Project = {
  id: string;
  title: string;
  description: string | null;
  objectives: string | null;
  expected_outcome: string | null;
  project_type: string;
  technology_stack: string | null;
  start_date: string;
  expected_end_date: string;
  progress_percent: number;
  status: string;
  members: {
    id: string;
    student_id: string;
    member_role: string;
    is_lead: boolean;
  }[];
};

type Review = {
  id: string;
  project_id: string;
  session_id: string | null;
  reviewer_user_id: string;
  revision_number: number;
  marks_obtained: number | string | null;
  max_marks: number | string | null;
  feedback: string | null;
  decision: string;
  reviewed_at: string;
};

type Session = {
  id: string;
  project_id: string;
  submitted_by_student_id: string;
  session_date: string;
  revision_number: number;
  title: string;
  work_done: string;
  prompt_or_task: string | null;
  response_or_result: string | null;
  progress_percent: number;
  issues_faced: string | null;
  solutions_applied: string | null;
  next_day_plan: string | null;
  status: string;
  submitted_at: string;
  reviews: Review[];
};

type WorkForm = {
  session_date: string;
  title: string;
  work_done: string;
  prompt_or_task: string;
  response_or_result: string;
  progress_percent: number;
  issues_faced: string;
  solutions_applied: string;
  next_day_plan: string;
};

function localDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const emptyForm = (): WorkForm => ({
  session_date: localDate(),
  title: "",
  work_done: "",
  prompt_or_task: "",
  response_or_result: "",
  progress_percent: 0,
  issues_faced: "",
  solutions_applied: "",
  next_day_plan: "",
});

async function getError(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((item: { msg?: string }) => item.msg || "Invalid input")
        .join(", ");
    }
    return data.message || "Something went wrong.";
  } catch {
    return "Something went wrong. Please try again.";
  }
}

function statusStyle(status: string) {
  switch (status) {
    case "APPROVED":
    case "ACTIVE":
      return { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" };
    case "NEEDS_CHANGES":
    case "REJECTED":
      return { pill: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500" };
    case "UNDER_REVIEW":
    case "COMPLETED":
      return { pill: "bg-blue-50 text-blue-700 ring-blue-200", dot: "bg-blue-500" };
    case "SUBMITTED":
    case "PROPOSED":
    case "PENDING_APPROVAL":
      return { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" };
    case "ON_HOLD":
      return { pill: "bg-orange-50 text-orange-700 ring-orange-200", dot: "bg-orange-500" };
    default:
      return { pill: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-400" };
  }
}

/* Format "YYYY-MM-DD" without timezone shifts. */
function formatDate(value: string | null) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* ---------- Styling helpers ---------- */

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

const CARD =
  "rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_10px_30px_-18px_rgba(30,64,140,0.18)]";

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

const LABEL = "mb-2 block text-[13px] font-semibold text-slate-700";

/* ---------- Icons ---------- */

type IconName =
  | "back"
  | "plus"
  | "close"
  | "alert"
  | "check"
  | "calendar"
  | "flag"
  | "code"
  | "users"
  | "target"
  | "trophy"
  | "log"
  | "bug"
  | "bulb"
  | "next"
  | "pulse"
  | "task"
  | "result";

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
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

  const paths: Record<IconName, ReactNode> = {
    back: <path d="M19 12H5M11 18l-6-6 6-6" />,
    plus: <path d="M12 5v14M5 12h14" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16.5v.01" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12.5 2.5 2.5 4.5-5" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    flag: (
      <>
        <path d="M5 21V4" />
        <path d="M5 4h12l-2 4 2 4H5" />
      </>
    ),
    code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1.2" />
      </>
    ),
    trophy: (
      <>
        <path d="M8 21h8M12 17v4" />
        <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
        <path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" />
      </>
    ),
    log: (
      <>
        <path d="M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
        <path d="M15 3v5h5M9 13h6M9 17h4" />
      </>
    ),
    bug: (
      <>
        <rect x="8" y="8" width="8" height="11" rx="4" />
        <path d="M9 8a3 3 0 0 1 6 0M4 13h4M16 13h4M5 7l3 2M19 7l-3 2M5 20l3-2M19 20l-3-2" />
      </>
    ),
    bulb: (
      <>
        <path d="M9 18h6M10 21h4" />
        <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
      </>
    ),
    next: <path d="M5 12h14M13 6l6 6-6 6" />,
    pulse: <path d="M3 12h4l3-8 4 16 3-8h4" />,
    task: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="M8 9h8M8 13h5" />
      </>
    ),
    result: (
      <>
        <path d="M4 19V5M4 19h16" />
        <path d="m7 15 4-4 3 2 5-6" />
      </>
    ),
  };

  return <svg {...common}>{paths[name]}</svg>;
}

/* Section heading used inside the form */
function SectionTitle({ step, title }: { step: string; title: string }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 text-xs font-bold text-white shadow-md shadow-blue-600/25">
        {step}
      </span>
      <h3
        className={`${BRAND_FONT} text-sm font-bold tracking-[-0.02em] text-slate-900`}
      >
        {title}
      </h3>
      <span className="h-px flex-1 bg-slate-100" />
    </div>
  );
}

/* Circular progress ring */
function ProgressRing({ value }: { value: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const safe = Math.min(100, Math.max(0, value));

  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="wsRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#e6eefb"
          strokeWidth="10"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="url(#wsRingGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - safe / 100)}
          className="transition-all duration-1000"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div
            className={`${BRAND_FONT} text-3xl font-bold tracking-[-0.05em] text-slate-900`}
          >
            {value}%
          </div>
          <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400">
            COMPLETE
          </div>
        </div>
      </div>
    </div>
  );
}

function PageShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f3f6fc] px-4 py-6 font-[family-name:var(--font-body)] text-[#17243a] sm:px-6 lg:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-blue-300/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl"
      />
      <div className="relative">{children}</div>
    </main>
  );
}

function LoadingCard() {
  return (
    <PageShell>
      <div
        role="status"
        className={`${CARD} mx-auto flex max-w-6xl flex-col items-center gap-4 p-14 text-center text-sm text-slate-500`}
      >
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
        Loading project workspace...
      </div>
    </PageShell>
  );
}

function ProjectWorkspaceContent() {
  const params = useParams<{ project_id: string }>();
  const projectId = params.project_id;

  const [project, setProject] = useState<Project | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [form, setForm] = useState<WorkForm>(emptyForm());

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadWorkspace = useCallback(async () => {
    if (!projectId) return;

    try {
      setLoading(true);
      setError("");

      const [projectResponse, sessionsResponse] = await Promise.all([
        fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
          cache: "no-store",
        }),
        fetch(
          `/api/projects/${encodeURIComponent(projectId)}/sessions?page=1&page_size=50`,
          { cache: "no-store" }
        ),
      ]);

      if (!projectResponse.ok) {
        throw new Error(await getError(projectResponse));
      }

      if (!sessionsResponse.ok) {
        throw new Error(await getError(sessionsResponse));
      }

      const projectData = await projectResponse.json();
      const sessionData = await sessionsResponse.json();

      setProject(projectData);
      setSessions(Array.isArray(sessionData.items) ? sessionData.items : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load project workspace."
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  function updateField<K extends keyof WorkForm>(key: K, value: WorkForm[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function submitDailyWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!project) return;

    if (form.progress_percent < project.progress_percent) {
      setError(
        `Progress cannot be lower than the current project progress of ${project.progress_percent}%.`
      );
      return;
    }

    try {
      setSubmitting(true);

      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/sessions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );

      if (!response.ok) {
        throw new Error(await getError(response));
      }

      setSuccess("Daily project work submitted successfully.");
      setForm(emptyForm());
      setShowForm(false);
      await loadWorkspace();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit daily work."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <LoadingCard />;
  }

  if (!project) {
    return (
      <PageShell>
        <div className={`${CARD} mx-auto max-w-3xl p-8`}>
          <div className="flex items-start gap-3 text-red-600">
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <p>{error || "Project not found."}</p>
          </div>
          <Link
            href="/student/projects"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline"
          >
            <Icon name="back" className="h-4 w-4" />
            Back to My Projects
          </Link>
        </div>
      </PageShell>
    );
  }

  const projectStatus = statusStyle(project.status);
  const canAddWork = ["PROPOSED", "ACTIVE"].includes(project.status);
  const isGroup = project.project_type === "GROUP";
  const techTags = (project.technology_stack || "")
    .split(",")
    .map((tech) => tech.trim())
    .filter(Boolean);

  function openWorkForm() {
    if (!project) return;
    setError("");
    setSuccess("");
    setForm((previous) => ({
      ...previous,
      progress_percent: project.progress_percent,
    }));
  }

  return (
    <PageShell>
      <div className="mx-auto max-w-7xl space-y-7">
        {/* Header banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-300/20 blur-3xl"
          />

          <div className="relative">
            <Link
              href="/student/projects"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-blue-50 transition hover:bg-white/20"
            >
              <Icon name="back" className="h-3.5 w-3.5" />
              Back to My Projects
            </Link>

            <div className="mt-6 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-wide text-white">
                    <Icon name={isGroup ? "users" : "target"} className="h-3.5 w-3.5" />
                    {project.project_type} PROJECT
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${projectStatus.pill}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${projectStatus.dot}`} />
                    {project.status.replaceAll("_", " ")}
                  </span>
                </div>

                <h1
                  className={`${BRAND_FONT} mt-4 text-2xl font-bold tracking-[-0.045em] sm:text-4xl`}
                >
                  {project.title}
                </h1>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-blue-100/90">
                  {project.description || "No project description added."}
                </p>
              </div>

              <button
                onClick={() => {
                  openWorkForm();
                  setShowForm((value) => !value);
                }}
                disabled={!canAddWork}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                <Icon name={showForm ? "close" : "plus"} className="h-4 w-4" />
                {showForm ? "Close Form" : "Add Today’s Work"}
              </button>
            </div>
          </div>
        </section>

        {/* Notifications */}
        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700"
          >
            <span className="flex items-start gap-3">
              <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{error}</span>
            </span>
            <button
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="rounded-lg p-1 text-red-500 transition hover:bg-red-100"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-700"
          >
            <Icon name="check" className="h-5 w-5 shrink-0" />
            {success}
          </div>
        )}

        {/* Project overview */}
        <section className="grid gap-5 lg:grid-cols-3">
          <div className={`${CARD} p-6 lg:col-span-2`}>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <ProgressRing value={project.progress_percent} />

              <div className="min-w-0 flex-1">
                <h2
                  className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
                >
                  Project Progress
                </h2>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-sky-400 transition-all duration-700"
                    style={{
                      width: `${Math.min(100, Math.max(0, project.progress_percent))}%`,
                    }}
                  />
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-blue-600 shadow-sm">
                      <Icon name="calendar" className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] text-slate-500">Start Date</p>
                      <p className="text-[13px] font-semibold text-slate-800">
                        {formatDate(project.start_date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-emerald-600 shadow-sm">
                      <Icon name="flag" className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Expected Completion
                      </p>
                      <p className="text-[13px] font-semibold text-slate-800">
                        {formatDate(project.expected_end_date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-violet-600 shadow-sm">
                      <Icon name="code" className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500">
                        Technology Stack
                      </p>
                      <p className="truncate text-[13px] font-semibold text-slate-800">
                        {techTags.length > 0
                          ? techTags.join(", ")
                          : "Not specified"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-amber-600 shadow-sm">
                      <Icon name="users" className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Registered Members
                      </p>
                      <p className="text-[13px] font-semibold text-slate-800">
                        {project.members?.length || 0}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className={`${CARD} relative overflow-hidden p-6`}>
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-500 via-sky-400 to-blue-600"
            />
            <h2
              className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
            >
              Work Summary
            </h2>

            <div className="mt-5 space-y-5">
              <div className="flex items-center gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                  <Icon name="log" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Daily Submissions
                  </p>
                  <p
                    className={`${BRAND_FONT} mt-1 text-2xl font-bold tracking-[-0.04em] text-slate-900`}
                  >
                    {sessions.length}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <Icon name="calendar" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Latest Submission
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {sessions[0]?.session_date
                      ? formatDate(sessions[0].session_date)
                      : "No submissions yet"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Objectives */}
        {(project.objectives || project.expected_outcome) && (
          <section className="grid gap-5 md:grid-cols-2">
            {project.objectives && (
              <div className={`${CARD} p-6`}>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                    <Icon name="target" />
                  </span>
                  <h2
                    className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
                  >
                    Project Objectives
                  </h2>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                  {project.objectives}
                </p>
              </div>
            )}
            {project.expected_outcome && (
              <div className={`${CARD} p-6`}>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                    <Icon name="trophy" />
                  </span>
                  <h2
                    className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
                  >
                    Expected Outcome
                  </h2>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                  {project.expected_outcome}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Daily work form */}
        {showForm && (
          <section className={`${CARD} overflow-hidden`}>
            <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50 via-white to-white px-5 py-5 sm:px-8">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/30">
                  <Icon name="log" />
                </div>
                <div>
                  <h2
                    className={`${BRAND_FONT} text-lg font-bold tracking-[-0.03em] text-slate-900`}
                  >
                    Submit Daily Project Work
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Record what you completed, what you learned and what you
                    plan to do next.
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={submitDailyWork} className="space-y-9 p-5 sm:p-8">
              {/* 01 Work details */}
              <div>
                <SectionTitle step="01" title="Today's Work" />

                <div className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="work-date" className={LABEL}>
                        Work Date *
                      </label>
                      <input
                        id="work-date"
                        type="date"
                        required
                        max={localDate()}
                        min={project.start_date}
                        value={form.session_date}
                        onChange={(e) =>
                          updateField("session_date", e.target.value)
                        }
                        className={INPUT}
                      />
                    </div>

                    <div>
                      <label htmlFor="work-title" className={LABEL}>
                        Work Title *
                      </label>
                      <input
                        id="work-title"
                        required
                        minLength={2}
                        maxLength={255}
                        value={form.title}
                        onChange={(e) => updateField("title", e.target.value)}
                        placeholder="e.g. Database design and setup"
                        className={INPUT}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="work-done" className={LABEL}>
                      Work Completed Today *
                    </label>
                    <textarea
                      id="work-done"
                      required
                      rows={4}
                      value={form.work_done}
                      onChange={(e) => updateField("work_done", e.target.value)}
                      placeholder="Explain the work you completed today..."
                      className={INPUT}
                    />
                  </div>

                  <div className="grid gap-5 md:grid-cols-2">
                    <div>
                      <label htmlFor="work-task" className={LABEL}>
                        Today&apos;s Task / Prompt
                      </label>
                      <textarea
                        id="work-task"
                        rows={3}
                        value={form.prompt_or_task}
                        onChange={(e) =>
                          updateField("prompt_or_task", e.target.value)
                        }
                        placeholder="What task or problem were you working on?"
                        className={INPUT}
                      />
                    </div>
                    <div>
                      <label htmlFor="work-result" className={LABEL}>
                        Response / Result
                      </label>
                      <textarea
                        id="work-result"
                        rows={3}
                        value={form.response_or_result}
                        onChange={(e) =>
                          updateField("response_or_result", e.target.value)
                        }
                        placeholder="What was the result?"
                        className={INPUT}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 02 Progress */}
              <div>
                <SectionTitle step="02" title="Progress Update" />

                <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/70 to-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="work-progress"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Overall Project Progress
                    </label>
                    <span
                      className={`${BRAND_FONT} rounded-xl bg-white px-3.5 py-1.5 text-xl font-bold tracking-[-0.04em] text-blue-700 shadow-sm ring-1 ring-blue-100`}
                    >
                      {form.progress_percent}%
                    </span>
                  </div>

                  <input
                    id="work-progress"
                    type="range"
                    min={project.progress_percent}
                    max={100}
                    step={1}
                    value={form.progress_percent}
                    onChange={(e) =>
                      updateField("progress_percent", Number(e.target.value))
                    }
                    className="mt-5 h-2 w-full cursor-pointer accent-blue-600"
                  />

                  <div className="mt-2 flex justify-between text-xs font-medium text-slate-500">
                    <span>Current: {project.progress_percent}%</span>
                    <span>100% Complete</span>
                  </div>
                </div>
              </div>

              {/* 03 Challenges */}
              <div>
                <SectionTitle step="03" title="Challenges & Next Steps" />

                <div className="space-y-5">
                  <div className="grid gap-5 md:grid-cols-2">
                    <div>
                      <label htmlFor="work-issues" className={LABEL}>
                        Issues / Problems Faced
                      </label>
                      <textarea
                        id="work-issues"
                        rows={3}
                        value={form.issues_faced}
                        onChange={(e) =>
                          updateField("issues_faced", e.target.value)
                        }
                        placeholder="Describe any challenges..."
                        className={INPUT}
                      />
                    </div>
                    <div>
                      <label htmlFor="work-solutions" className={LABEL}>
                        Solutions Applied
                      </label>
                      <textarea
                        id="work-solutions"
                        rows={3}
                        value={form.solutions_applied}
                        onChange={(e) =>
                          updateField("solutions_applied", e.target.value)
                        }
                        placeholder="How did you solve them?"
                        className={INPUT}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="work-next" className={LABEL}>
                      Next Day Plan
                    </label>
                    <textarea
                      id="work-next"
                      rows={3}
                      value={form.next_day_plan}
                      onChange={(e) =>
                        updateField("next_day_plan", e.target.value)
                      }
                      placeholder="What will you work on next?"
                      className={INPUT}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
                >
                  {submitting ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                      />
                      Submitting...
                    </>
                  ) : (
                    "Submit Daily Work"
                  )}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Daily work history */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-blue-600">
                <span className="h-0.5 w-5 rounded bg-blue-600" />
                TIMELINE
              </p>
              <h2
                className={`${BRAND_FONT} mt-2 text-xl font-bold tracking-[-0.04em] text-slate-900`}
              >
                Daily Work History
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Your submitted project development records.
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-3.5 py-1.5 text-sm font-semibold text-blue-700 ring-1 ring-blue-100">
              {sessions.length} Submissions
            </span>
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-blue-200 bg-white/80 px-6 py-16 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/30">
                <Icon name="log" className="h-8 w-8" />
              </div>
              <h3
                className={`${BRAND_FONT} mt-5 text-lg font-bold tracking-[-0.03em] text-slate-900`}
              >
                No daily work recorded
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                Start documenting your project progress by submitting your first
                daily work log.
              </p>
              <button
                onClick={() => {
                  openWorkForm();
                  setShowForm(true);
                }}
                disabled={!canAddWork}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-sky-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                <Icon name="plus" className="h-4 w-4" />
                Add Today&apos;s Work
              </button>
            </div>
          ) : (
            <div className="relative space-y-5 sm:pl-10">
              {/* timeline line */}
              <div
                aria-hidden="true"
                className="absolute bottom-4 left-[15px] top-4 hidden w-0.5 rounded bg-gradient-to-b from-blue-300 via-blue-200 to-transparent sm:block"
              />

              {sessions.map((session) => {
                const sessionStatus = statusStyle(session.status);

                return (
                  <article
                    key={session.id}
                    className={`${CARD} relative p-5 transition duration-300 hover:shadow-[0_24px_44px_-22px_rgba(30,64,140,0.35)] sm:p-6`}
                  >
                    {/* timeline dot */}
                    <span
                      aria-hidden="true"
                      className="absolute -left-10 top-6 hidden h-[18px] w-[18px] place-items-center rounded-full border-[3px] border-white bg-blue-600 shadow-md shadow-blue-600/40 ring-2 ring-blue-200 sm:grid"
                    />

                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2 py-1 text-blue-700">
                            <Icon name="calendar" className="h-3.5 w-3.5" />
                            {formatDate(session.session_date)}
                          </span>
                          <span>Revision {session.revision_number}</span>
                        </p>
                        <h3
                          className={`${BRAND_FONT} mt-2.5 text-base font-bold tracking-[-0.03em] text-slate-900`}
                        >
                          {session.title}
                        </h3>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${sessionStatus.pill}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${sessionStatus.dot}`}
                        />
                        {session.status.replaceAll("_", " ")}
                      </span>
                    </div>

                    <div className="mt-4">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Work Completed
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                        {session.work_done}
                      </p>
                    </div>

                    {(session.prompt_or_task || session.response_or_result) && (
                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        {session.prompt_or_task && (
                          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                            <p className="flex items-center gap-2 text-xs font-bold text-slate-600">
                              <Icon name="task" className="h-4 w-4 text-slate-400" />
                              Task / Prompt
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                              {session.prompt_or_task}
                            </p>
                          </div>
                        )}
                        {session.response_or_result && (
                          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                            <p className="flex items-center gap-2 text-xs font-bold text-slate-600">
                              <Icon name="result" className="h-4 w-4 text-slate-400" />
                              Result
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                              {session.response_or_result}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {(session.issues_faced || session.solutions_applied) && (
                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        {session.issues_faced && (
                          <div className="rounded-xl border border-red-100 bg-red-50/50 p-3.5">
                            <p className="flex items-center gap-2 text-xs font-bold text-red-700">
                              <Icon name="bug" className="h-4 w-4" />
                              Issues Faced
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                              {session.issues_faced}
                            </p>
                          </div>
                        )}
                        {session.solutions_applied && (
                          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3.5">
                            <p className="flex items-center gap-2 text-xs font-bold text-emerald-700">
                              <Icon name="bulb" className="h-4 w-4" />
                              Solutions Applied
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                              {session.solutions_applied}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {session.next_day_plan && (
                      <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5">
                        <p className="flex items-center gap-2 text-xs font-bold text-blue-800">
                          <Icon name="next" className="h-4 w-4" />
                          Next Day Plan
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                          {session.next_day_plan}
                        </p>
                      </div>
                    )}

                    {/* Faculty marks and feedback for this submission */}
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                          <Icon name="result" className="h-4 w-4 text-violet-600" />
                          Faculty Review & Feedback
                        </h4>
                        <span className="text-xs font-medium text-slate-500">
                          {(session.reviews ?? []).length} Review
                          {(session.reviews ?? []).length === 1 ? "" : "s"}
                        </span>
                      </div>

                      {(session.reviews ?? []).length > 0 ? (
                        <div className="space-y-3">
                          {[...(session.reviews ?? [])]
                            .sort(
                              (a, b) =>
                                new Date(b.reviewed_at).getTime() -
                                new Date(a.reviewed_at).getTime()
                            )
                            .map((review) => {
                              const reviewStatus = statusStyle(review.decision);
                              const hasMarks =
                                review.marks_obtained !== null &&
                                review.marks_obtained !== undefined &&
                                review.max_marks !== null &&
                                review.max_marks !== undefined;

                              return (
                                <div
                                  key={review.id}
                                  className="rounded-xl border border-violet-100 bg-violet-50/50 p-4"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${reviewStatus.pill}`}
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${reviewStatus.dot}`}
                                      />
                                      {review.decision.replaceAll("_", " ")}
                                    </span>

                                    <span className="text-xs text-slate-500">
                                      Reviewed {formatDate(review.reviewed_at)}
                                    </span>
                                  </div>

                                  {hasMarks && (
                                    <div className="mt-3 inline-flex items-baseline gap-1 rounded-lg bg-white px-3 py-2 ring-1 ring-violet-100">
                                      <span className="text-xs font-semibold text-slate-500">
                                        Marks:
                                      </span>
                                      <span className="text-lg font-bold text-violet-700">
                                        {review.marks_obtained}
                                      </span>
                                      <span className="text-sm font-medium text-slate-500">
                                        / {review.max_marks}
                                      </span>
                                    </div>
                                  )}

                                  {review.feedback?.trim() ? (
                                    <div className="mt-3">
                                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700">
                                        Faculty Feedback
                                      </p>
                                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                                        {review.feedback}
                                      </p>
                                    </div>
                                  ) : (
                                    <p className="mt-3 text-sm text-slate-500">
                                      No written feedback was added.
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/70 px-4 py-3">
                          <p className="text-sm font-semibold text-amber-800">
                            Awaiting faculty review
                          </p>
                          <p className="mt-1 text-xs leading-5 text-amber-700">
                            Marks and feedback will appear here after your faculty reviews this submission.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-500">
                          Progress at submission
                        </span>
                        <span className="text-sm font-bold text-blue-700">
                          {session.progress_percent}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-sky-400"
                          style={{
                            width: `${Math.min(100, Math.max(0, session.progress_percent))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}

export default function ProjectWorkspacePage() {
  return (
    <Suspense fallback={<LoadingCard />}>
      <ProjectWorkspaceContent />
    </Suspense>
  );
}