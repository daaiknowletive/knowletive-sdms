"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type Batch = {
  id: string;
  name: string;
  code: string | null;
  course_name: string;
  academic_year_name: string;
  start_date: string | null;
  end_date: string | null;
};

type EligibleStudent = {
  id: string;
  student_code: string;
  roll_number: string | null;
  full_name: string;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
};

type ProjectMember = {
  id: string;
  project_id: string;
  student_id: string;
  member_role: string;
  is_lead: boolean;
};

type Project = {
  id: string;
  batch_id: string;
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
  created_at: string;
  members: ProjectMember[];
};

type ProjectForm = {
  batch_id: string;
  title: string;
  description: string;
  objectives: string;
  expected_outcome: string;
  project_type: "INDIVIDUAL" | "GROUP";
  technology_stack: string;
  start_date: string;
  expected_end_date: string;
};

const initialForm: ProjectForm = {
  batch_id: "",
  title: "",
  description: "",
  objectives: "",
  expected_outcome: "",
  project_type: "INDIVIDUAL",
  technology_stack: "",
  start_date: new Date().toISOString().slice(0, 10),
  expected_end_date: "",
};

async function readError(response: Response): Promise<string> {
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
    case "ACTIVE":
      return { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" };
    case "PENDING_APPROVAL":
    case "PROPOSED":
      return { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" };
    case "COMPLETED":
      return { pill: "bg-blue-50 text-blue-700 ring-blue-200", dot: "bg-blue-500" };
    case "ON_HOLD":
      return { pill: "bg-orange-50 text-orange-700 ring-orange-200", dot: "bg-orange-500" };
    case "REJECTED":
      return { pill: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500" };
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
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-70";

const LABEL = "mb-2 block text-[13px] font-semibold text-slate-700";

/* ---------- Icons ---------- */

type IconName =
  | "back"
  | "plus"
  | "close"
  | "folder"
  | "user"
  | "users"
  | "rocket"
  | "alert"
  | "check"
  | "calendar"
  | "code"
  | "log"
  | "tasks"
  | "flag"
  | "bug"
  | "link"
  | "paperclip"
  | "feedback"
  | "pdf"
  | "pulse";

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
    folder: (
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    rocket: (
      <>
        <path d="M5 15c-1.5 1.3-2 4-2 6 2 0 4.7-.5 6-2" />
        <path d="M12 15 9 12c1-4 4-8 11-9 0 7-4.5 10-8 12Z" />
        <circle cx="15.5" cy="8.5" r="1.4" />
      </>
    ),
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
    code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
    log: (
      <>
        <path d="M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
        <path d="M15 3v5h5M9 13h6M9 17h4" />
      </>
    ),
    tasks: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="m8.5 12 2.5 2.5 4.5-5" />
      </>
    ),
    flag: (
      <>
        <path d="M5 21V4" />
        <path d="M5 4h12l-2 4 2 4H5" />
      </>
    ),
    bug: (
      <>
        <rect x="8" y="8" width="8" height="11" rx="4" />
        <path d="M9 8a3 3 0 0 1 6 0M4 13h4M16 13h4M5 7l3 2M19 7l-3 2M5 20l3-2M19 20l-3-2" />
      </>
    ),
    link: (
      <>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />
      </>
    ),
    paperclip: (
      <path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7" />
    ),
    feedback: (
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
    ),
    pdf: (
      <>
        <path d="M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
        <path d="M15 3v5h5M9 14h6M9 17.5h6" />
      </>
    ),
    pulse: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  };

  return <svg {...common}>{paths[name]}</svg>;
}

/* Numbered section heading for the form */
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

export default function StudentProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [eligibleStudents, setEligibleStudents] = useState<EligibleStudent[]>(
    []
  );
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);

  const [form, setForm] = useState<ProjectForm>(initialForm);
  const [showForm, setShowForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadProjects = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/projects?page=1&page_size=20", {
        cache: "no-store",
      });

      if (!response.ok) throw new Error(await readError(response));

      const data = await response.json();
      setProjects(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBatches = useCallback(async () => {
    try {
      setBatchesLoading(true);
      const response = await fetch("/api/projects/eligible-batches", {
        cache: "no-store",
      });

      if (!response.ok) throw new Error(await readError(response));

      const data = await response.json();
      setBatches(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load eligible batches."
      );
    } finally {
      setBatchesLoading(false);
    }
  }, []);

  const loadEligibleStudents = useCallback(async (batchId: string) => {
    if (!batchId) {
      setEligibleStudents([]);
      setSelectedMembers([]);
      return;
    }

    try {
      setStudentsLoading(true);
      setEligibleStudents([]);
      setSelectedMembers([]);

      const response = await fetch(
        `/api/projects/eligible-students/${encodeURIComponent(batchId)}`,
        { cache: "no-store" }
      );

      if (!response.ok) throw new Error(await readError(response));

      const data = await response.json();
      setEligibleStudents(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load group members."
      );
    } finally {
      setStudentsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
    loadBatches();
  }, [loadProjects, loadBatches]);

  function updateField<K extends keyof ProjectForm>(
    key: K,
    value: ProjectForm[K]
  ) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function handleBatchChange(batchId: string) {
    updateField("batch_id", batchId);
    setError("");
    loadEligibleStudents(batchId);
  }

  function toggleMember(studentId: string) {
    setSelectedMembers((previous) =>
      previous.includes(studentId)
        ? previous.filter((id) => id !== studentId)
        : [...previous, studentId]
    );
  }

  function resetForm() {
    setForm(initialForm);
    setSelectedMembers([]);
    setEligibleStudents([]);
    setShowForm(false);
  }

  async function handleCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.batch_id) {
      setError("Please select your batch.");
      return;
    }

    if (form.expected_end_date < form.start_date) {
      setError("Expected end date cannot be before the start date.");
      return;
    }

    if (form.project_type === "GROUP" && selectedMembers.length === 0) {
      setError(
        "Please select at least one additional student for a group project."
      );
      return;
    }

    const payload = {
      ...form,
      members:
        form.project_type === "GROUP"
          ? selectedMembers.map((student_id) => ({
              student_id,
              member_role: "MEMBER",
            }))
          : [],
    };

    try {
      setSubmitting(true);

      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error(await readError(response));

      setSuccess("Project created successfully.");
      resetForm();
      await loadProjects();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create project."
      );
    } finally {
      setSubmitting(false);
    }
  }

  /* Overview numbers (derived from the loaded projects) */
  const activeCount = projects.filter((p) => p.status === "ACTIVE").length;
  const completedCount = projects.filter(
    (p) => p.status === "COMPLETED"
  ).length;
  const groupCount = projects.filter((p) => p.project_type === "GROUP").length;

  const overview: {
    label: string;
    value: number;
    icon: IconName;
    chip: string;
  }[] = [
    {
      label: "Total Projects",
      value: projects.length,
      icon: "folder",
      chip: "bg-blue-50 text-blue-600 ring-blue-100",
    },
    {
      label: "Active",
      value: activeCount,
      icon: "pulse",
      chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    },
    {
      label: "Completed",
      value: completedCount,
      icon: "check",
      chip: "bg-sky-50 text-sky-600 ring-sky-100",
    },
    {
      label: "Group Projects",
      value: groupCount,
      icon: "users",
      chip: "bg-violet-50 text-violet-600 ring-violet-100",
    },
  ];

  const workspaceFeatures: { label: string; icon: IconName }[] = [
    { label: "Daily Work Log", icon: "log" },
    { label: "Tasks", icon: "tasks" },
    { label: "Milestones", icon: "flag" },
    { label: "Issues & Solutions", icon: "bug" },
    { label: "GitHub & Resources", icon: "link" },
    { label: "Attachments", icon: "paperclip" },
    { label: "Faculty Feedback", icon: "feedback" },
    { label: "PDF Report", icon: "pdf" },
  ];

  const projectTypes: {
    value: ProjectForm["project_type"];
    title: string;
    text: string;
    icon: IconName;
  }[] = [
    {
      value: "INDIVIDUAL",
      title: "Individual Project",
      text: "Build and document it on your own.",
      icon: "user",
    },
    {
      value: "GROUP",
      title: "Group Project",
      text: "Work together with your teammates.",
      icon: "users",
    },
  ];

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f3f6fc] px-4 py-6 font-[family-name:var(--font-body)] text-[#17243a] sm:px-6 lg:px-8">
      {/* soft background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-blue-300/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl space-y-7">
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
              href="/student/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-blue-50 transition hover:bg-white/20"
            >
              <Icon name="back" className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>

            <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
                  <Icon name="rocket" className="h-7 w-7" />
                </div>

                <div>
                  <h1
                    className={`${BRAND_FONT} text-2xl font-bold tracking-[-0.045em] sm:text-4xl`}
                  >
                    Project Development
                  </h1>
                  <p className="mt-2 text-sm text-blue-100/90">
                    Plan, build and document your project journey.
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setError("");
                  setSuccess("");
                  setShowForm((value) => !value);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <Icon name={showForm ? "close" : "plus"} className="h-4 w-4" />
                {showForm ? "Close Form" : "Create New Project"}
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

        {/* Overview */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {overview.map((item) => (
            <article
              key={item.label}
              className={`${CARD} flex items-center gap-4 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-blue-200`}
            >
              <div
                className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ring-1 ${item.chip}`}
              >
                <Icon name={item.icon} />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  {item.label}
                </p>
                <p
                  className={`${BRAND_FONT} mt-1 text-2xl font-bold tracking-[-0.04em] text-slate-900`}
                >
                  {loading ? "–" : item.value}
                </p>
              </div>
            </article>
          ))}
        </div>

        {/* Project creation form */}
        {showForm && (
          <section className={`${CARD} overflow-hidden`}>
            <div className="relative border-b border-slate-100 bg-gradient-to-r from-blue-50 via-white to-white px-5 py-5 sm:px-8">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/30">
                  <Icon name="plus" />
                </div>
                <div>
                  <h2
                    className={`${BRAND_FONT} text-lg font-bold tracking-[-0.03em] text-slate-900`}
                  >
                    Create Your Project
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Enter your project details. You can add daily work, tasks
                    and resources after creation.
                  </p>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleCreateProject}
              className="space-y-9 p-5 sm:p-8"
            >
              {/* Basic details */}
              <div>
                <SectionTitle step="01" title="Basic Information" />

                <div className="grid gap-5 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label htmlFor="project-title" className={LABEL}>
                      Project Title *
                    </label>
                    <input
                      id="project-title"
                      required
                      minLength={2}
                      maxLength={255}
                      value={form.title}
                      onChange={(e) => updateField("title", e.target.value)}
                      placeholder="e.g. Smart College Management System"
                      className={INPUT}
                    />
                  </div>

                  <div className="md:col-span-2">
                    <span className={LABEL} id="project-type-label">
                      Project Type *
                    </span>
                    <div
                      role="radiogroup"
                      aria-labelledby="project-type-label"
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      {projectTypes.map((type) => {
                        const selected = form.project_type === type.value;

                        return (
                          <button
                            key={type.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              updateField("project_type", type.value);
                              setSelectedMembers([]);
                            }}
                            className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition ${
                              selected
                                ? "border-blue-500 bg-blue-50/60 shadow-[0_0_0_4px_rgba(37,99,235,0.1)]"
                                : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                            }`}
                          >
                            <span
                              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition ${
                                selected
                                  ? "bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/30"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <Icon name={type.icon} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-slate-900">
                                {type.title}
                              </span>
                              <span className="mt-0.5 block text-xs text-slate-500">
                                {type.text}
                              </span>
                            </span>
                            <span
                              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition ${
                                selected
                                  ? "border-blue-600 bg-blue-600"
                                  : "border-slate-300"
                              }`}
                            >
                              {selected && (
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="project-batch" className={LABEL}>
                      Your Batch *
                    </label>
                    <select
                      id="project-batch"
                      required
                      value={form.batch_id}
                      onChange={(e) => handleBatchChange(e.target.value)}
                      disabled={batchesLoading}
                      className={INPUT}
                    >
                      <option value="">
                        {batchesLoading
                          ? "Loading batches..."
                          : "Select your batch"}
                      </option>
                      {batches.map((batch) => (
                        <option key={batch.id} value={batch.id}>
                          {batch.name} — {batch.course_name} (
                          {batch.academic_year_name})
                        </option>
                      ))}
                    </select>
                    {!batchesLoading && batches.length === 0 && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                        <Icon name="alert" className="h-3.5 w-3.5" />
                        No eligible active batch found for your account.
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="project-description" className={LABEL}>
                      Project Description
                    </label>
                    <textarea
                      id="project-description"
                      rows={3}
                      value={form.description}
                      onChange={(e) =>
                        updateField("description", e.target.value)
                      }
                      placeholder="Describe what your project is about..."
                      className={INPUT}
                    />
                  </div>
                </div>
              </div>

              {/* Group members */}
              {form.project_type === "GROUP" && (
                <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/70 to-white p-5">
                  <div className="flex items-start gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-600">
                      <Icon name="users" />
                    </div>
                    <div>
                      <h3
                        className={`${BRAND_FONT} font-bold tracking-[-0.02em] text-slate-900`}
                      >
                        Group Members
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Select your teammates from your selected batch. You will
                        automatically be the team lead.
                      </p>
                    </div>
                  </div>

                  {!form.batch_id && (
                    <p className="mt-4 flex items-center gap-1.5 text-sm font-medium text-amber-700">
                      <Icon name="alert" className="h-4 w-4" />
                      Select a batch first to see eligible students.
                    </p>
                  )}

                  {studentsLoading && (
                    <p className="mt-4 text-sm text-slate-500">
                      Loading students...
                    </p>
                  )}

                  {form.batch_id &&
                    !studentsLoading &&
                    eligibleStudents.length === 0 && (
                      <p className="mt-4 text-sm text-slate-500">
                        No additional eligible students found in this batch.
                      </p>
                    )}

                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    {eligibleStudents.map((student) => {
                      const selected = selectedMembers.includes(student.id);

                      return (
                        <label
                          key={student.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                            selected
                              ? "border-violet-400 bg-violet-50 shadow-[0_0_0_3px_rgba(139,92,246,0.12)]"
                              : "border-slate-200 bg-white hover:border-violet-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleMember(student.id)}
                            className="sr-only"
                          />
                          {selected ? (
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-600 text-sm font-bold text-white transition">
                              <Icon name="check" className="h-5 w-5" />
                            </span>
                          ) : (
                            <UserAvatar
                              src={student.profile_pic_url ?? student.profile_photo_url}
                              name={student.full_name}
                              sizeClass="h-10 w-10"
                              fallbackClassName="bg-slate-100 text-slate-600 font-bold"
                            />
                          )}
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-slate-800">
                              {student.full_name}
                            </span>
                            <span className="text-xs text-slate-500">
                              {student.student_code}
                              {student.roll_number
                                ? ` · Roll ${student.roll_number}`
                                : ""}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <p className="mt-4 inline-flex items-center rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">
                    {selectedMembers.length} teammate(s) selected · You will be
                    the lead.
                  </p>
                </div>
              )}

              {/* Project planning */}
              <div>
                <SectionTitle step="02" title="Project Planning" />

                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label htmlFor="project-objectives" className={LABEL}>
                      Project Objectives
                    </label>
                    <textarea
                      id="project-objectives"
                      rows={4}
                      value={form.objectives}
                      onChange={(e) =>
                        updateField("objectives", e.target.value)
                      }
                      placeholder="What do you want to achieve?"
                      className={INPUT}
                    />
                  </div>

                  <div>
                    <label htmlFor="project-outcome" className={LABEL}>
                      Expected Outcome
                    </label>
                    <textarea
                      id="project-outcome"
                      rows={4}
                      value={form.expected_outcome}
                      onChange={(e) =>
                        updateField("expected_outcome", e.target.value)
                      }
                      placeholder="What will be the final result?"
                      className={INPUT}
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="project-tech" className={LABEL}>
                      Technology Stack
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                        <Icon name="code" className="h-4 w-4" />
                      </span>
                      <input
                        id="project-tech"
                        value={form.technology_stack}
                        onChange={(e) =>
                          updateField("technology_stack", e.target.value)
                        }
                        placeholder="e.g. Python, FastAPI, React, PostgreSQL"
                        className={`${INPUT} pl-11`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Dates */}
              <div>
                <SectionTitle step="03" title="Project Timeline" />

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="project-start" className={LABEL}>
                      Start Date *
                    </label>
                    <input
                      id="project-start"
                      type="date"
                      required
                      value={form.start_date}
                      onChange={(e) =>
                        updateField("start_date", e.target.value)
                      }
                      className={INPUT}
                    />
                  </div>

                  <div>
                    <label htmlFor="project-end" className={LABEL}>
                      Expected Completion Date *
                    </label>
                    <input
                      id="project-end"
                      type="date"
                      required
                      min={form.start_date}
                      value={form.expected_end_date}
                      onChange={(e) =>
                        updateField("expected_end_date", e.target.value)
                      }
                      className={INPUT}
                    />
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting || batchesLoading || batches.length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
                >
                  {submitting ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                      />
                      Creating Project...
                    </>
                  ) : (
                    "Create Project"
                  )}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Project list */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-blue-600">
                <span className="h-0.5 w-5 rounded bg-blue-600" />
                YOUR WORKSPACE
              </p>
              <h2
                className={`${BRAND_FONT} mt-2 text-xl font-bold tracking-[-0.04em] text-slate-900`}
              >
                My Projects
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Your individual and group project workspace.
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-3.5 py-1.5 text-sm font-semibold text-blue-700 ring-1 ring-blue-100">
              {projects.length} Projects
            </span>
          </div>

          {loading ? (
            <div
              className={`${CARD} flex flex-col items-center gap-4 p-14 text-center text-sm text-slate-500`}
              role="status"
            >
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
              Loading your projects...
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-blue-200 bg-white/80 px-6 py-16 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/30">
                <Icon name="rocket" className="h-8 w-8" />
              </div>
              <h3
                className={`${BRAND_FONT} mt-5 text-lg font-bold tracking-[-0.03em] text-slate-900`}
              >
                Start your project journey
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                You haven&apos;t created any projects yet. Create an individual
                or group project to begin recording your development journey.
              </p>
              <button
                onClick={() => setShowForm(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-sky-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <Icon name="plus" className="h-4 w-4" />
                Create Your First Project
              </button>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {projects.map((project) => {
                const status = statusStyle(project.status);
                const progress = Math.min(
                  100,
                  Math.max(0, project.progress_percent)
                );
                const isGroup = project.project_type === "GROUP";

                return (
                  <article
                    key={project.id}
                    className={`${CARD} group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_44px_-22px_rgba(30,64,140,0.4)] sm:p-6`}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-500 via-sky-400 to-blue-600"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold tracking-wide ${
                          isGroup
                            ? "bg-violet-50 text-violet-700"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        <Icon
                          name={isGroup ? "users" : "user"}
                          className="h-3.5 w-3.5"
                        />
                        {isGroup ? "GROUP PROJECT" : "INDIVIDUAL PROJECT"}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${status.pill}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${status.dot}`}
                        />
                        {project.status.replaceAll("_", " ")}
                      </span>
                    </div>

                    <Link
                      href={`/student/projects/${project.id}`}
                      className={`${BRAND_FONT} mt-5 block text-lg font-bold tracking-[-0.03em] text-slate-900 transition hover:text-blue-700`}
                    >
                      {project.title}
                    </Link>

                    <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-relaxed text-slate-500">
                      {project.description || "No project description added."}
                    </p>

                    {project.technology_stack && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {project.technology_stack
                          .split(",")
                          .map((tech) => tech.trim())
                          .filter(Boolean)
                          .slice(0, 6)
                          .map((tech) => (
                            <span
                              key={tech}
                              className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600"
                            >
                              {tech}
                            </span>
                          ))}
                      </div>
                    )}

                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-600">
                          Overall Progress
                        </span>
                        <span className="font-bold text-blue-700">
                          {project.progress_percent}%
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-sky-400 transition-all duration-700"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-blue-600 shadow-sm">
                          <Icon name="calendar" className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-[11px] text-slate-500">
                            Start Date
                          </p>
                          <p className="text-[13px] font-semibold text-slate-800">
                            {formatDate(project.start_date)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-emerald-600 shadow-sm">
                          <Icon name="flag" className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-[11px] text-slate-500">
                            Expected End
                          </p>
                          <p className="text-[13px] font-semibold text-slate-800">
                            {formatDate(project.expected_end_date)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Icon name="users" className="h-4 w-4 text-slate-400" />
                        {project.members?.length || 0} registered member(s)
                      </span>
                      <span className="text-xs font-medium text-slate-400">
                        ID: {project.id.slice(0, 8)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Future workspace features */}
        <section className="relative overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-sky-50 p-6 sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full border border-blue-200/60 shadow-[0_0_0_28px_rgba(59,130,246,0.05)]"
          />

          <div className="relative">
            <h3
              className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
            >
              Your Project Workspace
            </h3>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
              The next stages will add daily work submissions, tasks,
              milestones, issue tracking, GitHub links, file uploads and
              faculty reviews.
            </p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {workspaceFeatures.map((feature) => (
                <span
                  key={feature.label}
                  className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:text-blue-700"
                >
                  <Icon name={feature.icon} className="h-4 w-4 text-blue-500" />
                  {feature.label}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}