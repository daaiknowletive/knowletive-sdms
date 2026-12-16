
"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { UserAvatar } from "@/components/common/UserAvatar";

type Project = {
  id: string;
  batch_id: string;
  title: string;
  description?: string | null;
  objectives?: string | null;
  expected_outcome?: string | null;
  project_type: string;
  technology_stack?: string | null;
  start_date?: string | null;
  expected_end_date?: string | null;
  progress_percent: number;
  status: string;
  members?: Array<{
    id: string;
    student_id: string;
    member_role: string;
    is_lead: boolean;
    full_name?: string | null;
    student_code?: string | null;
    roll_number?: string | null;
    profile_photo_url?: string | null;
    profile_pic_url?: string | null;
  }>;
};

type Session = {
  id: string;
  submitted_by_student_id: string;
  full_name?: string | null;
  student_code?: string | null;
  roll_number?: string | null;
  session_date: string;
  revision_number: number;
  title: string;
  work_done: string;
  prompt_or_task?: string | null;
  response_or_result?: string | null;
  progress_percent: number;
  issues_faced?: string | null;
  solutions_applied?: string | null;
  next_day_plan?: string | null;
  status: string;
};

type Review = {
  id: string;
  session_id?: string | null;
  feedback: string;
  decision: string;
  marks_obtained?: number | null;
  max_marks?: number | null;
  reviewed_at: string;
};

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

const panel =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

function FacultyProjectDetailContent() {
  const { project_id } = useParams<{ project_id: string }>();

  const [project, setProject] = useState<Project | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [target, setTarget] = useState("");
  const [decision, setDecision] = useState("COMMENTED");
  const [feedback, setFeedback] = useState("");
  const [marks, setMarks] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  // Excel export states
  const [exportingStudent, setExportingStudent] = useState("");
  const [exportError, setExportError] = useState("");
  const [exportingProject, setExportingProject] = useState(false);

  // =====================================================
  // LOAD PROJECT DETAILS
  // =====================================================

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [p, s, r] = await Promise.all([
        fetch(`/api/projects/${project_id}`, {
          cache: "no-store",
        }),
        fetch(
          `/api/projects/${project_id}/sessions?page=1&page_size=100`,
          { cache: "no-store" }
        ),
        fetch(`/api/projects/${project_id}/reviews`, {
          cache: "no-store",
        }),
      ]);

      const getError = async (res: Response) => {
        const data = await res.json().catch(() => null);
        return data?.detail || `Request failed (HTTP ${res.status}).`;
      };

      if (!p.ok) throw new Error(await getError(p));
      if (!s.ok) throw new Error(await getError(s));
      if (!r.ok) throw new Error(await getError(r));

      const pd = await p.json();
      const sd = await s.json();
      const rd = await r.json();

      setProject(pd);
      setSessions(Array.isArray(sd.items) ? sd.items : []);
      setReviews(
        Array.isArray(rd.items)
          ? rd.items
          : Array.isArray(rd)
            ? rd
            : []
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to load project."
      );
    } finally {
      setLoading(false);
    }
  }, [project_id]);

  useEffect(() => {
    void load();
  }, [load]);

  // =====================================================
  // GROUP SESSIONS BY STUDENT
  // =====================================================

  const sessionsByStudent = sessions.reduce<
    Record<string, Session[]>
  >((groups, session) => {
    const key = session.submitted_by_student_id;
    (groups[key] ??= []).push(session);
    return groups;
  }, {});

  // =====================================================
  // DOWNLOAD INDIVIDUAL STUDENT EXCEL
  // =====================================================

  async function exportStudentExcel(
    studentId: string,
    studentName: string
  ) {
    setExportingStudent(studentId);
    setExportError("");

    try {
      const res = await fetch(
        `/api/projects/${project_id}/exports/students/${studentId}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => null);

        throw new Error(
          data?.detail ||
            `Excel download failed (HTTP ${res.status}).`
        );
      }

      const blob = await res.blob();

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      const safeName =
        studentName.replace(/[^a-z0-9]/gi, "_") || "Student";

      link.href = url;
      link.download = `${safeName}_Project_Report.xlsx`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (e) {
      setExportError(
        e instanceof Error
          ? e.message
          : "Unable to download Excel."
      );
    } finally {
      setExportingStudent("");
    }
  }

  // =====================================================
// DOWNLOAD COMPLETE PROJECT REPORT EXCEL
// =====================================================

async function exportProjectReportExcel() {
  setExportingProject(true);
  setExportError("");

  try {
    const res = await fetch(
      `/api/projects/${project_id}/exports/project-report`,
      {
        method: "GET",
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const data = await res.json().catch(() => null);

      throw new Error(
        data?.detail ||
          `Project Excel download failed (HTTP ${res.status}).`
      );
    }

    const blob = await res.blob();

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");

    const safeName =
      project?.title.replace(/[^a-z0-9]/gi, "_") || "Project";

    link.href = url;
    link.download = `${safeName}_Complete_Project_Report.xlsx`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(url);
  } catch (e) {
    setExportError(
      e instanceof Error
        ? e.message
        : "Unable to download project report."
    );
  } finally {
    setExportingProject(false);
  }
}




  // =====================================================
  // SUBMIT FACULTY REVIEW
  // =====================================================

  async function submitReview(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    setMessage("");

    if (!feedback.trim()) {
      setMessage("Feedback is required.");
      return;
    }

    if (
      marks &&
      (!maxMarks || Number(marks) > Number(maxMarks))
    ) {
      setMessage(
        "Obtained marks cannot exceed maximum marks."
      );
      return;
    }

    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        feedback: feedback.trim(),
        decision,
      };

      if (target) {
        payload.session_id = target;
      }

      if (marks) {
        payload.marks_obtained = Number(marks);
        payload.max_marks = Number(maxMarks);
      }

      const res = await fetch(
        `/api/projects/${project_id}/reviews`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => null);

        throw new Error(
          data?.detail ||
            `Could not save review (HTTP ${res.status}).`
        );
      }

      setFeedback("");
      setMarks("");
      setMessage("Review saved successfully.");

      await load();
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : "Unable to save review."
      );
    } finally {
      setSaving(false);
    }
  }

  // =====================================================
  // LOADING STATE
  // =====================================================

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        Loading project details…
      </main>
    );
  }

  // =====================================================
  // ERROR STATE
  // =====================================================

  if (error || !project) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-5xl">
          <Link
            className="text-blue-700"
            href="/faculty/projects"
          >
            ← Back to projects
          </Link>

          <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            {error || "Project not found."}
          </p>

          <button
            onClick={() => void load()}
            className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-white"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  // =====================================================
  // MAIN PAGE
  // =====================================================

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">

        {/* HEADER */}

        
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/faculty/projects"
              className="text-sm font-medium text-blue-700 hover:underline"
            >
              ← Back to assigned projects
            </Link>

            <p className="mt-4 text-xs font-bold tracking-widest text-blue-700">
              FACULTY PROJECT REVIEW
            </p>

            <h1 className="mt-1 text-3xl font-bold">
              {project.title}
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Inspect project details, daily submissions and
              provide faculty feedback.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void exportProjectReportExcel()}
              disabled={exportingProject}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {exportingProject
                ? "Generating Report..."
                : "Download Project Report"}
            </button>

            <button
              type="button"
              onClick={() => void load()}
              className="rounded-xl border bg-white px-4 py-2 text-sm font-semibold"
            >
              Refresh
            </button>
          </div>
        </header>

        {/* PROJECT SUMMARY */}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Project type", project.project_type],
            [
              "Status",
              project.status.replaceAll("_", " "),
            ],
            [
              "Progress",
              `${Number(project.progress_percent || 0)}%`,
            ],
            ["Daily submissions", String(sessions.length)],
          ].map(([k, v]) => (
            <article className={panel} key={k}>
              <p className="text-xs text-slate-500">{k}</p>
              <p className="mt-2 text-xl font-bold">{v}</p>
            </article>
          ))}
        </section>

        {/* PROJECT INFORMATION */}

        <section className={panel}>
          <h2 className="text-lg font-bold">
            Project information
          </h2>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {(
              [
                ["Description", project.description],
                ["Technology stack", project.technology_stack],
                ["Objectives", project.objectives],
                ["Expected outcome", project.expected_outcome],
                ["Start date", project.start_date],
                ["Expected end date", project.expected_end_date],
                ["Batch ID", project.batch_id],
              ] as Array<
                [string, string | null | undefined]
              >
            ).map(([k, v]) => (
              <div key={k}>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  {k}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                  {v || "Not provided"}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* PROJECT MEMBERS */}

        <section className={panel}>
          <h2 className="text-lg font-bold">
            Project members
          </h2>

          {project.members?.length ? (
            <div className="mt-3 divide-y">
              {project.members.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      src={m.profile_pic_url ?? m.profile_photo_url}
                      name={m.full_name || "Student"}
                      size="md"
                      fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                    />
                    <div>
                      <p className="font-semibold">
                        {m.full_name ||
                          "Student name unavailable"}
                      </p>

                      <p className="text-xs text-slate-500">
                        Code: {m.student_code || "—"} · Roll
                        no.: {m.roll_number || "—"}
                      </p>
                    </div>
                  </div>

                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">
                    {m.is_lead
                      ? "PROJECT LEAD"
                      : m.member_role}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              No project members are available.
            </p>
          )}
        </section>

        {/* INDIVIDUAL STUDENT WORK HISTORIES */}

        <section className={panel}>
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="text-lg font-bold">
              Individual student work histories
            </h2>

            <span className="text-xs text-slate-500">
              {sessions.length} records ·{" "}
              {Object.keys(sessionsByStudent).length} students
            </span>
          </div>

          {/* EXPORT ERROR */}

          {exportError && (
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {exportError}
            </p>
          )}

          {!project.members?.length ? (
            <p className="mt-4 text-sm text-slate-500">
              No project members are available.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {project.members.map((member) => {
                const studentSessions =
                  sessionsByStudent[member.student_id] ?? [];

                return (
                  <details
                    key={member.student_id}
                    open
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          src={member.profile_pic_url ?? member.profile_photo_url}
                          name={member.full_name || "Student"}
                          size="md"
                          fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                        />
                        <div>
                          <h3 className="font-bold">
                            {member.full_name ||
                              "Student name unavailable"}
                          </h3>

                          <p className="text-xs text-slate-500">
                            {member.student_code ||
                              member.student_id}{" "}
                            · Roll no. {member.roll_number || "—"}
                          </p>
                        </div>
                      </div>

                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                        {studentSessions.length} submissions
                      </span>
                    </summary>

                    {/* DOWNLOAD STUDENT EXCEL */}

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          void exportStudentExcel(
                            member.student_id,
                            member.full_name || "Student"
                          )
                        }
                        disabled={
                          exportingStudent === member.student_id
                        }
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {exportingStudent === member.student_id
                          ? "Generating Excel..."
                          : "Download Student Excel"}
                      </button>
                    </div>

                    {/* STUDENT DAILY SUBMISSIONS */}

                    {!studentSessions.length ? (
                      <p className="mt-3 text-sm text-slate-500">
                        No daily work submitted by this student yet.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-3">
                        {studentSessions.map((s) => (
                          <article
                            key={s.id}
                            className="rounded-lg border bg-slate-50 p-4"
                          >
                            <div className="flex flex-wrap justify-between gap-2">
                              <div>
                                <h4 className="font-bold">
                                  {s.title}
                                </h4>

                                <p className="mt-1 text-xs text-slate-500">
                                  {s.session_date} · Revision{" "}
                                  {s.revision_number}
                                </p>
                              </div>

                              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700">
                                {s.status.replaceAll("_", " ")}
                              </span>
                            </div>

                            <div className="mt-3 grid gap-3 md:grid-cols-2">
                              {(
                                [
                                  ["Work completed", s.work_done],
                                  ["Prompt / task", s.prompt_or_task],
                                  ["Response / result", s.response_or_result],
                                  ["Progress", `${s.progress_percent}%`],
                                  ["Issues faced", s.issues_faced],
                                  ["Solutions applied", s.solutions_applied],
                                  ["Next-day plan", s.next_day_plan],
                                ] as Array<
                                  [string, string | null | undefined]
                                >
                              ).map(([k, v]) => (
                                <div key={k}>
                                  <p className="text-xs font-semibold text-slate-500">
                                    {k}
                                  </p>

                                  <p className="mt-1 whitespace-pre-wrap text-sm">
                                    {v || "—"}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </details>
                );
              })}
            </div>
          )}
        </section>

        {/* FACULTY REVIEW AND REVIEW HISTORY */}

        <section className="grid gap-5 lg:grid-cols-2">

          {/* FACULTY REVIEW FORM */}

          <form
            onSubmit={submitReview}
            className={panel}
          >
            <h2 className="text-lg font-bold">
              Faculty review
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Review the entire project or a specific daily submission.
            </p>

            <label className="mt-4 block text-xs font-semibold">
              Review target
            </label>

            <select
              className={`${field} mt-1`}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">Entire project</option>

              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name || s.student_code || "Student"} —{" "}
                  {s.session_date} — {s.title} (Rev{" "}
                  {s.revision_number})
                </option>
              ))}
            </select>

            <label className="mt-4 block text-xs font-semibold">
              Decision
            </label>

            <select
              className={`${field} mt-1`}
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
            >
              <option value="COMMENTED">Comment only</option>
              <option value="APPROVED">Approve</option>
              <option value="NEEDS_CHANGES">Request changes</option>
              <option value="REJECTED">Reject</option>
            </select>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold">
                  Marks obtained (optional)
                </label>

                <input
                  className={`${field} mt-1`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  placeholder="e.g. 8"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold">
                  Maximum marks
                </label>

                <input
                  className={`${field} mt-1`}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={maxMarks}
                  onChange={(e) =>
                    setMaxMarks(e.target.value)
                  }
                />
              </div>
            </div>

            <label className="mt-4 block text-xs font-semibold">
              Feedback *
            </label>

            <textarea
              className={`${field} mt-1 min-h-32`}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Technical suggestions, corrections or evaluation feedback..."
              required
            />

            {message && (
              <p
                className="mt-3 text-sm text-blue-700"
                role="status"
              >
                {message}
              </p>
            )}

            <button
              disabled={saving}
              className="mt-4 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving
                ? "Saving…"
                : "Submit faculty review"}
            </button>
          </form>

          {/* REVIEW HISTORY */}

          <section className={panel}>
            <h2 className="text-lg font-bold">
              Review history
            </h2>

            {!reviews.length ? (
              <p className="mt-4 text-sm text-slate-500">
                No faculty reviews recorded yet.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {reviews.map((r) => (
                  <article
                    key={r.id}
                    className="rounded-xl border p-3"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-xs font-bold text-blue-700">
                        {r.decision.replaceAll("_", " ")}
                      </span>

                      <span className="text-xs text-slate-500">
                        {new Date(
                          r.reviewed_at
                        ).toLocaleString()}
                      </span>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap text-sm">
                      {r.feedback}
                    </p>

                    {r.marks_obtained != null && (
                      <p className="mt-2 text-sm font-semibold">
                        Marks: {r.marks_obtained} / {r.max_marks}
                      </p>
                    )}

                    <p className="mt-1 break-all text-xs text-slate-400">
                      {r.session_id
                        ? `Session: ${r.session_id}`
                        : "Project-level review"}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}

// =====================================================
// PAGE EXPORT
// =====================================================

export default function FacultyProjectDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 p-8">
          Loading project details…
        </main>
      }
    >
      <FacultyProjectDetailContent />
    </Suspense>
  );
}
