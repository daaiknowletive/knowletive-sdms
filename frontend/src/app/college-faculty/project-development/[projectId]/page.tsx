import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";

export const instant = false;

interface CollegeFacultyUser {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

interface ProjectMember {
  id: string;
  student_id: string;
  member_role: string;
  is_lead: boolean;
  full_name: string | null;
  student_code: string | null;
  roll_number: string | null;
}

interface Project {
  id: string;
  batch_id: string;
  guide_faculty_id: string | null;
  title: string;
  description: string | null;
  objectives: string | null;
  expected_outcome: string | null;
  project_type: string;
  technology_stack: string | null;
  start_date: string;
  expected_end_date: string;
  actual_end_date: string | null;
  progress_percent: number;
  status: string;
  created_at: string;
  updated_at: string;
  members: ProjectMember[];
}

interface Review {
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
}

interface Session {
  id: string;
  project_id: string;
  submitted_by_student_id: string;
  full_name: string | null;
  student_code: string | null;
  roll_number: string | null;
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
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  completed_at: string | null;
}

interface Milestone {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  completed_at: string | null;
  status: string;
  display_order: number;
}

interface Issue {
  id: string;
  title: string;
  description: string;
  solution: string | null;
  status: string;
  resolved_at: string | null;
  created_at: string;
}

interface Resource {
  id: string;
  resource_type: string;
  title: string;
  url: string;
  description: string | null;
  created_at: string;
}

interface Attachment {
  id: string;
  session_id: string | null;
  original_filename: string;
  content_type: string | null;
  file_size: number;
  created_at: string;
}

interface ProjectDashboard {
  project: Project;
  sessions: Session[];
  tasks: Task[];
  milestones: Milestone[];
  issues: Issue[];
  resources: Resource[];
  attachments: Attachment[];
  reviews: Review[];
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

function formatDate(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function label(value: string | null | undefined) {
  return value ? value.replaceAll("_", " ") : "—";
}

function statusClass(value: string) {
  switch (value.toUpperCase()) {
    case "ACTIVE":
    case "COMPLETED":
    case "APPROVED":
    case "RESOLVED":
    case "CLOSED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    case "ON_HOLD":
    case "NEEDS_CHANGES":
    case "IN_PROGRESS":
      return "bg-amber-50 text-amber-700 ring-amber-600/20";
    case "REJECTED":
    case "ARCHIVED":
    case "BLOCKED":
      return "bg-rose-50 text-rose-700 ring-rose-600/20";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-500/20";
  }
}

function StatusPill({ value }: { value: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${statusClass(value)}`}>
      {label(value)}
    </span>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="font-bold text-slate-900">{title}</h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{count}</span>
      </div>
      {children}
    </section>
  );
}

export default async function CollegeFacultyProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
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

  let dashboard: ProjectDashboard | null = null;
  let loadError = "";

  try {
    const response = await fetchBackend(
      `/projects/${encodeURIComponent(projectId)}/dashboard`,
      token,
    );

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      loadError =
        typeof body?.detail === "string"
          ? body.detail
          : `Unable to load project details (HTTP ${response.status}).`;
    } else {
      dashboard = await response.json();
    }
  } catch {
    loadError = "Unable to connect to the server. Please check that the backend is running.";
  }

  const project = dashboard?.project;
  const progress = Math.min(100, Math.max(0, Number(project?.progress_percent ?? 0)));

  return (
    <main className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <div className="flex min-h-screen">
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/project-development"
        />

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div>
              <p className="text-xs text-slate-400">Knowletive / College Faculty / Project Development / Details</p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">Project Details</h1>
            </div>
            <Link
              href="/college-faculty/project-development"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Back to Projects
            </Link>
          </header>

          <div className="mx-auto max-w-[1500px] space-y-6 p-5 sm:p-8">
            {loadError ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                <p className="font-semibold">Unable to load project details</p>
                <p className="mt-1">{loadError}</p>
                <p className="mt-2 text-xs">If this is an access error, confirm that this project belongs to a batch authorized for your College Faculty account.</p>
              </div>
            ) : null}

            {dashboard && project ? (
              <>
                <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-blue-700 to-blue-500 p-7 text-white shadow-xl sm:p-9">
                  <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/20" />
                  <div className="relative">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-xs font-bold tracking-[0.18em] text-blue-100">PROJECT MONITORING</p>
                      <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{label(project.project_type)}</span>
                      <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{label(project.status)}</span>
                    </div>
                    <h2 className="mt-3 text-3xl font-bold">{project.title}</h2>
                    <p className="mt-3 max-w-3xl text-sm leading-6 text-blue-100">
                      Detailed project information, student work submissions and monitoring records. This page is read-only.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                      <a
                        href={`/api/projects/${encodeURIComponent(project.id)}/exports/project-report`}
                        className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-50"
                      >
                        Download Project Report
                      </a>
                      <span className="rounded-xl border border-white/30 px-4 py-2.5 text-sm font-semibold text-white">Read only</span>
                    </div>
                  </div>
                </section>

                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    { name: "Progress", value: `${progress}%` },
                    { name: "Students", value: project.members?.filter((member) => !member.member_role || member.member_role).length ?? 0 },
                    { name: "Daily Submissions", value: dashboard.sessions.length },
                    { name: "Faculty Reviews", value: dashboard.reviews.length },
                  ].map((item) => (
                    <div key={item.name} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <p className="text-sm font-medium text-slate-500">{item.name}</p>
                      <p className="mt-3 text-2xl font-bold text-slate-900">{item.value}</p>
                    </div>
                  ))}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-bold text-slate-900">Project Overview</h2>
                    <StatusPill value={project.status} />
                  </div>
                  <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Start Date</p>
                      <p className="mt-1 text-sm font-medium">{formatDate(project.start_date)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Expected Completion</p>
                      <p className="mt-1 text-sm font-medium">{formatDate(project.expected_end_date)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Actual Completion</p>
                      <p className="mt-1 text-sm font-medium">{formatDate(project.actual_end_date)}</p>
                    </div>
                    <div className="md:col-span-2 xl:col-span-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-slate-700">Project Progress</span>
                        <span className="font-bold text-blue-700">{progress}%</span>
                      </div>
                      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                    {[
                      ["Description", project.description],
                      ["Objectives", project.objectives],
                      ["Expected Outcome", project.expected_outcome],
                      ["Technology Stack", project.technology_stack],
                    ].map(([heading, value]) => (
                      <div key={heading} className="md:col-span-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{heading}</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{value || "—"}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <Section title="Project Members" count={project.members?.length ?? 0}>
                  {project.members?.length ? (
                    <div className="divide-y divide-slate-100">
                      {project.members.map((member) => (
                        <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                          <div>
                            <p className="font-semibold text-slate-900">{member.full_name || "Student name unavailable"}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {member.student_code || "—"} · Roll: {member.roll_number || "—"}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {member.is_lead ? <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">Project Lead</span> : null}
                            <span className="text-xs text-slate-500">{label(member.member_role)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : <p className="px-5 py-6 text-sm text-slate-500">No project members found.</p>}
                </Section>

                <Section title="Daily Work Submissions" count={dashboard.sessions.length}>
                  {dashboard.sessions.length ? (
                    <div className="divide-y divide-slate-100">
                      {dashboard.sessions.map((session) => (
                        <article key={session.id} className="space-y-3 px-5 py-5">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="font-semibold text-slate-900">{session.title}</h3>
                              <p className="mt-1 text-xs text-slate-500">
                                {session.full_name || "Student"} · {session.student_code || "—"} · {formatDate(session.session_date)} · Revision {session.revision_number}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-bold text-blue-700">{session.progress_percent}%</span>
                              <StatusPill value={session.status} />
                            </div>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Work Done</p>
                            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{session.work_done}</p>
                          </div>
                          {[
                            ["Task / Prompt", session.prompt_or_task],
                            ["Response / Result", session.response_or_result],
                            ["Issues Faced", session.issues_faced],
                            ["Solutions Applied", session.solutions_applied],
                            ["Next Day Plan", session.next_day_plan],
                          ].filter(([, value]) => value).map(([heading, value]) => (
                            <div key={heading as string}>
                              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{heading}</p>
                              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{value}</p>
                            </div>
                          ))}
                          <p className="text-[11px] text-slate-400">Submitted: {formatDateTime(session.submitted_at)}</p>
                          {session.reviews?.length ? (
                            <div className="rounded-xl bg-slate-50 p-4">
                              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Reviews for this submission</p>
                              {session.reviews.map((review) => (
                                <div key={review.id} className="border-t border-slate-200 py-2 first:border-0 first:pt-0 last:pb-0">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <StatusPill value={review.decision} />
                                    <span className="text-xs text-slate-500">{formatDateTime(review.reviewed_at)}</span>
                                  </div>
                                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{review.feedback || "No written feedback."}</p>
                                  {review.marks_obtained != null ? <p className="mt-1 text-xs font-semibold text-slate-600">Marks: {review.marks_obtained} / {review.max_marks ?? "—"}</p> : null}
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  ) : <p className="px-5 py-6 text-sm text-slate-500">No daily submissions are available.</p>}
                </Section>

                <div className="grid gap-6 xl:grid-cols-2">
                  <Section title="Tasks" count={dashboard.tasks.length}>
                    {dashboard.tasks.length ? (
                      <div className="divide-y divide-slate-100">
                        {dashboard.tasks.map((task) => (
                          <div key={task.id} className="px-5 py-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold text-slate-900">{task.title}</p>
                              <StatusPill value={task.status} />
                            </div>
                            {task.description ? <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{task.description}</p> : null}
                            <p className="mt-2 text-xs text-slate-500">Priority: {label(task.priority)} · Due: {formatDate(task.due_date)}</p>
                          </div>
                        ))}
                      </div>
                    ) : <p className="px-5 py-6 text-sm text-slate-500">No tasks recorded.</p>}
                  </Section>

                  <Section title="Milestones" count={dashboard.milestones.length}>
                    {dashboard.milestones.length ? (
                      <div className="divide-y divide-slate-100">
                        {dashboard.milestones.map((milestone) => (
                          <div key={milestone.id} className="px-5 py-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold text-slate-900">{milestone.title}</p>
                              <StatusPill value={milestone.status} />
                            </div>
                            {milestone.description ? <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{milestone.description}</p> : null}
                            <p className="mt-2 text-xs text-slate-500">Due: {formatDate(milestone.due_date)} · Completed: {formatDate(milestone.completed_at)}</p>
                          </div>
                        ))}
                      </div>
                    ) : <p className="px-5 py-6 text-sm text-slate-500">No milestones recorded.</p>}
                  </Section>

                  <Section title="Issues" count={dashboard.issues.length}>
                    {dashboard.issues.length ? (
                      <div className="divide-y divide-slate-100">
                        {dashboard.issues.map((issue) => (
                          <div key={issue.id} className="px-5 py-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold text-slate-900">{issue.title}</p>
                              <StatusPill value={issue.status} />
                            </div>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{issue.description}</p>
                            {issue.solution ? <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600"><span className="font-semibold">Solution:</span> {issue.solution}</p> : null}
                            <p className="mt-2 text-xs text-slate-500">Reported: {formatDateTime(issue.created_at)}</p>
                          </div>
                        ))}
                      </div>
                    ) : <p className="px-5 py-6 text-sm text-slate-500">No issues recorded.</p>}
                  </Section>

                  <Section title="Project Reviews" count={dashboard.reviews.length}>
                    {dashboard.reviews.length ? (
                      <div className="divide-y divide-slate-100">
                        {dashboard.reviews.map((review) => (
                          <div key={review.id} className="px-5 py-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <StatusPill value={review.decision} />
                              <span className="text-xs text-slate-500">{formatDateTime(review.reviewed_at)}</span>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{review.feedback || "No written feedback."}</p>
                            {review.marks_obtained != null ? <p className="mt-1 text-xs font-semibold text-slate-600">Marks: {review.marks_obtained} / {review.max_marks ?? "—"}</p> : null}
                          </div>
                        ))}
                      </div>
                    ) : <p className="px-5 py-6 text-sm text-slate-500">No reviews recorded.</p>}
                  </Section>

                  <Section title="Resources" count={dashboard.resources.length}>
                    {dashboard.resources.length ? (
                      <div className="divide-y divide-slate-100">
                        {dashboard.resources.map((resource) => (
                          <div key={resource.id} className="px-5 py-4">
                            <a href={resource.url} target="_blank" rel="noreferrer" className="font-semibold text-blue-700 hover:underline">{resource.title}</a>
                            <p className="mt-1 text-xs text-slate-500">{label(resource.resource_type)}</p>
                            {resource.description ? <p className="mt-2 text-sm text-slate-600">{resource.description}</p> : null}
                          </div>
                        ))}
                      </div>
                    ) : <p className="px-5 py-6 text-sm text-slate-500">No resources recorded.</p>}
                  </Section>

                  <Section title="Attachments" count={dashboard.attachments.length}>
                    {dashboard.attachments.length ? (
                      <div className="divide-y divide-slate-100">
                        {dashboard.attachments.map((attachment) => (
                          <div key={attachment.id} className="px-5 py-4">
                            <p className="font-semibold text-slate-900">{attachment.original_filename}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {attachment.content_type || "File"} · {(attachment.file_size / 1024).toFixed(1)} KB · {formatDateTime(attachment.created_at)}
                            </p>
                            <p className="mt-1 text-xs text-slate-400">Attachment metadata only; no download URL is provided by this dashboard response.</p>
                          </div>
                        ))}
                      </div>
                    ) : <p className="px-5 py-6 text-sm text-slate-500">No attachments recorded.</p>}
                  </Section>
                </div>
              </>
            ) : !loadError ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Project details are not available.
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}
