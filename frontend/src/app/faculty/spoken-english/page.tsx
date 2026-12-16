"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";


type Lesson = {
  id: string;
  title: string;
  description?: string | null;
  content?: string | null;
  lesson_type: string;
  difficulty: string;
  status: string;
  batch_id?: string | null;
  created_at: string;
};

type Vocabulary = {
  id: string;
  word: string;
  meaning: string;
  pronunciation?: string | null;
  example_sentence?: string | null;
  synonyms?: string | null;
  difficulty: string;
  is_word_of_the_day: boolean;
  is_active: boolean;
};

type Assignment = {
  id: string;
  title: string;
  description?: string | null;
  assignment_type: string;
  status: string;
  due_at?: string | null;
  max_marks: number;
  batch_id: string;
};

type Batch = {
  batch_id: string;
  batch_name: string;
  batch_code?: string | null;
};

type PageData<T> = {
  items?: T[];
  pagination?: { total?: number };
};

const API = "/api/spoken-english";

/* ---------- Styling helpers ---------- */

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

const CARD =
  "rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_10px_30px_-18px_rgba(30,64,140,0.18)]";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none";

const toggleRow =
  "flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition hover:border-blue-300";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}/${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("The server is taking too long to respond. Please refresh and check the backend.");
    }
    throw error;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Request failed. Please try again."
    );
  }

  return data as T;
}

/* ---------- Icons ---------- */

type IconName =
  | "book"
  | "mic"
  | "vocab"
  | "clipboard"
  | "plus"
  | "close"
  | "refresh"
  | "dashboard"
  | "alert"
  | "check"
  | "star"
  | "calendar"
  | "upload"
  | "publish"
  | "archive"
  | "marks"
  | "batch";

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
    book: (
      <>
        <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
        <path d="M4 19a2 2 0 0 1 2-2h13" />
      </>
    ),
    mic: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
      </>
    ),
    vocab: (
      <>
        <path d="M3 18 8 6l5 12M5 14h6" />
        <path d="M15 10a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm3 0v6" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4h6v3H9zM9 12h6M9 16h4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
    refresh: (
      <>
        <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
        <path d="M4 4v4h4" />
        <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
        <path d="M20 20v-4h-4" />
      </>
    ),
    dashboard: (
      <>
        <rect x="3" y="3" width="8" height="8" rx="1.5" />
        <rect x="13" y="3" width="8" height="5" rx="1.5" />
        <rect x="13" y="10" width="8" height="11" rx="1.5" />
        <rect x="3" y="13" width="8" height="8" rx="1.5" />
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
    star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />,
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V4M7 9l5-5 5 5" />
        <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
      </>
    ),
    publish: (
      <>
        <path d="m21 3-9.5 9.5" />
        <path d="m21 3-6.5 18-3-8-8-3L21 3Z" />
      </>
    ),
    archive: (
      <>
        <rect x="3" y="4" width="18" height="5" rx="1.5" />
        <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
      </>
    ),
    marks: (
      <>
        <path d="M4 19V5M4 19h16" />
        <path d="m7 15 4-4 3 2 5-6" />
      </>
    ),
    batch: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </>
    ),
  };

  return <svg {...common}>{paths[name]}</svg>;
}

type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  student_name?: string | null;
  student_profile_pic_url?: string | null;
  profile_pic_url?: string | null;
  submission_text?: string | null;
  original_filename?: string | null;
  content_type?: string | null;
  file_size?: number | null;
  attempt_number: number;
  status: string;
  submitted_at: string;
  marks_obtained?: number | string | null;
  feedback?: string | null;
};

type Tab = "lessons" | "vocabulary" | "assignments" | "submissions";

export default function FacultySpokenEnglishPage() {
  const [tab, setTab] = useState<Tab>("lessons");

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [words, setWords] = useState<Vocabulary[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [evaluationForm, setEvaluationForm] = useState({
    marks_obtained: "",
    pronunciation_feedback: "",
    grammar_feedback: "",
    fluency_feedback: "",
    overall_feedback: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showLessonForm, setShowLessonForm] = useState(false);
  const [showWordForm, setShowWordForm] = useState(false);
  const [showAssignmentForm, setShowAssignmentForm] = useState(false);

  const [lessonForm, setLessonForm] = useState({
    title: "",
    description: "",
    content: "",
    lesson_type: "GENERAL",
    difficulty: "BEGINNER",
    status: "DRAFT",
  });

  const [wordForm, setWordForm] = useState({
    word: "",
    meaning: "",
    pronunciation: "",
    example_sentence: "",
    synonyms: "",
    difficulty: "BEGINNER",
    is_word_of_the_day: false,
  });

  const [assignmentForm, setAssignmentForm] = useState({
    batch_id: "",
    lesson_id: "",
    title: "",
    description: "",
    instructions: "",
    assignment_type: "SPEAKING",
    due_at: "",
    max_marks: "100",
    allow_resubmissions: true,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadingBatches(true);
    setError("");

    const results = await Promise.allSettled([
      request<PageData<Lesson>>("lessons?page=1&page_size=100"),
      request<PageData<Vocabulary>>("vocabulary?page=1&page_size=100"),
      request<PageData<Assignment>>("assignments?page=1&page_size=100"),
      fetch("/api/faculty/me/assignments", {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }),
    ] as const);

    const errors: string[] = [];

    if (results[0].status === "fulfilled") {
      setLessons(results[0].value.items ?? []);
    } else {
      errors.push(`Lessons: ${results[0].reason instanceof Error ? results[0].reason.message : "Unable to load"}`);
    }

    if (results[1].status === "fulfilled") {
      setWords(results[1].value.items ?? []);
    } else {
      errors.push(`Vocabulary: ${results[1].reason instanceof Error ? results[1].reason.message : "Unable to load"}`);
    }

    if (results[2].status === "fulfilled") {
      setAssignments(results[2].value.items ?? []);
    } else {
      errors.push(`Assignments: ${results[2].reason instanceof Error ? results[2].reason.message : "Unable to load"}`);
    }

    if (results[3].status === "fulfilled") {
      try {
        const batchResponse = results[3].value;
        const batchData = await batchResponse.json().catch(() => []);
        if (!batchResponse.ok) {
          throw new Error(typeof batchData?.detail === "string" ? batchData.detail : "Unable to load assigned batches.");
        }
        setBatches(Array.isArray(batchData) ? batchData : []);
      } catch (e) {
        errors.push(`Batches: ${e instanceof Error ? e.message : "Unable to load"}`);
      }
    } else {
      errors.push(`Batches: ${results[3].reason instanceof Error ? results[3].reason.message : "Unable to load"}`);
    }

    if (errors.length) setError(errors.join(" | "));
    setLoading(false);
    setLoadingBatches(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadSubmissions = useCallback(async () => {
    setLoadingSubmissions(true);
    setError("");
    try {
      // Query each assignment separately. The backend checks that the logged-in
      // faculty member is assigned to that assignment's batch before returning submissions.
      const results = await Promise.all(
        assignments.map(async (assignment) => {
          try {
            const data = await request<PageData<Submission>>(
              `submissions?assignment_id=${encodeURIComponent(assignment.id)}&page=1&page_size=100`
            );
            return data.items ?? [];
          } catch {
            // Ignore assignments belonging to batches this faculty member cannot access.
            return [];
          }
        })
      );
      const unique = new Map<string, Submission>();
      results.flat().forEach((item) => unique.set(item.id, item));
      setSubmissions(
        Array.from(unique.values()).sort(
          (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load student submissions.");
    } finally {
      setLoadingSubmissions(false);
    }
  }, [assignments]);

  async function downloadSubmission(submission: Submission) {
    try {
      setError("");
      const response = await fetch(
        `${API}/submissions/${encodeURIComponent(submission.id)}/download`,
        { cache: "no-store" }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.detail || "Unable to download student file.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = submission.original_filename || "student-submission";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to download student file.");
    }
  }

  async function evaluateSubmission(event: FormEvent<HTMLFormElement>, submission: Submission) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await request(`submissions/${submission.id}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marks_obtained: Number(evaluationForm.marks_obtained),
          pronunciation_feedback: evaluationForm.pronunciation_feedback || null,
          grammar_feedback: evaluationForm.grammar_feedback || null,
          fluency_feedback: evaluationForm.fluency_feedback || null,
          overall_feedback: evaluationForm.overall_feedback || null,
        }),
      });
      setSuccess("Student submission evaluated successfully.");
      setEvaluatingId(null);
      setEvaluationForm({
        marks_obtained: "",
        pronunciation_feedback: "",
        grammar_feedback: "",
        fluency_feedback: "",
        overall_feedback: "",
      });
      await loadSubmissions();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to evaluate submission.");
    } finally {
      setSaving(false);
    }
  }

  const publishedLessons = useMemo(
    () => lessons.filter((x) => x.status === "PUBLISHED").length,
    [lessons]
  );

  const activeWords = useMemo(
    () => words.filter((x) => x.is_active).length,
    [words]
  );

  async function createLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await request<Lesson>("lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lessonForm),
      });

      setLessonForm({
        title: "",
        description: "",
        content: "",
        lesson_type: "GENERAL",
        difficulty: "BEGINNER",
        status: "DRAFT",
      });

      setShowLessonForm(false);
      setSuccess("Lesson created.");
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create lesson.");
    } finally {
      setSaving(false);
    }
  }

  async function createWord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await request<Vocabulary>("vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(wordForm),
      });

      setWordForm({
        word: "",
        meaning: "",
        pronunciation: "",
        example_sentence: "",
        synonyms: "",
        difficulty: "BEGINNER",
        is_word_of_the_day: false,
      });

      setShowWordForm(false);
      setSuccess("Vocabulary entry created.");
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create vocabulary.");
    } finally {
      setSaving(false);
    }
  }

  async function changeLessonStatus(lesson: Lesson, status: string) {
    setError("");
    setSuccess("");

    try {
      await request<Lesson>(`lessons/${lesson.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      setSuccess(`Lesson ${status.toLowerCase()}.`);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update lesson.");
    }
  }

  async function createAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...assignmentForm,
        lesson_id: assignmentForm.lesson_id || null,
        due_at: assignmentForm.due_at
          ? new Date(assignmentForm.due_at).toISOString()
          : null,
        max_marks: Number(assignmentForm.max_marks),
        status: "DRAFT",
      };

      await request<Assignment>("assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      setShowAssignmentForm(false);
      setSuccess("Assignment created as draft.");
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create assignment.");
    } finally {
      setSaving(false);
    }
  }

  async function changeAssignmentStatus(item: Assignment, status: string) {
    setError("");
    setSuccess("");

    try {
      await request<Assignment>(`assignments/${item.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      setSuccess(`Assignment ${status.toLowerCase()}.`);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update assignment.");
    }
  }

  async function addMaterial(
    event: FormEvent<HTMLFormElement>,
    lessonId: string
  ) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`${API}/lessons/${lessonId}/materials`, {
        method: "POST",
        body: data,
        cache: "no-store",
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(body?.detail || "Unable to upload material.");
      }

      form.reset();
      setSuccess("Learning material added.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to add material.");
    } finally {
      setSaving(false);
    }
  }

  const publishedAssignments = assignments.filter(
    (x) => x.status === "PUBLISHED"
  ).length;

  const tabs: { key: Tab; label: string; icon: IconName; count: number }[] = [
    { key: "lessons", label: "Lessons", icon: "book", count: lessons.length },
    { key: "vocabulary", label: "Vocabulary", icon: "vocab", count: words.length },
    {
      key: "assignments",
      label: "Assignments",
      icon: "clipboard",
      count: assignments.length,
    },
    {
      key: "submissions",
      label: "Student Submissions",
      icon: "clipboard",
      count: submissions.length,
    },
  ];

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f3f6fc] px-4 py-6 font-[family-name:var(--font-body)] text-[#17243a] sm:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-blue-300/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl"
      />

      <div className="relative mx-auto max-w-[1450px] space-y-6">
        {/* HEADER */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-300/20 blur-3xl"
          />

          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
                <Icon name="mic" className="h-7 w-7" />
              </div>

              <div>
                <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-sky-100">
                  <span className="h-0.5 w-5 rounded bg-sky-200" />
                  FACULTY PORTAL / LEARNING
                </p>

                <h1
                  className={`${BRAND_FONT} mt-2 text-2xl font-bold tracking-[-0.045em] sm:text-4xl`}
                >
                  Spoken English
                </h1>

                <p className="mt-2 text-sm text-blue-100/90">
                  Manage lessons, vocabulary and speaking practice assignments.
                </p>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={() => void loadAll()}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/20"
              >
                <Icon
                  name="refresh"
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>

              <Link
                href="/faculty/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <Icon name="dashboard" className="h-4 w-4" />
                Dashboard
              </Link>
            </div>
          </div>
        </section>

        {/* ALERTS */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700"
          >
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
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

        {/* STATISTICS */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat
            title="Total lessons"
            value={lessons.length}
            note={`${publishedLessons} published`}
            icon="book"
            chip="bg-blue-50 text-blue-600 ring-blue-100"
          />

          <Stat
            title="Vocabulary entries"
            value={words.length}
            note={`${activeWords} active`}
            icon="vocab"
            chip="bg-violet-50 text-violet-600 ring-violet-100"
          />

          <Stat
            title="Practice assignments"
            value={assignments.length}
            note={`${publishedAssignments} published`}
            icon="clipboard"
            chip="bg-emerald-50 text-emerald-600 ring-emerald-100"
          />
        </div>

        {/* MAIN MODULE */}
        <section className={`${CARD} p-4 sm:p-6`}>
          {/* TABS */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              className="inline-flex flex-wrap gap-1 rounded-2xl bg-slate-100/80 p-1.5"
            >
              {tabs.map((item) => (
                <button
                  key={item.key}
                  role="tab"
                  aria-selected={tab === item.key}
                  onClick={() => {
                    setTab(item.key);
                    if (item.key === "submissions") void loadSubmissions();
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                    tab === item.key
                      ? "bg-white text-blue-700 shadow-[0_4px_12px_-4px_rgba(30,64,140,0.35)]"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Icon name={item.icon} className="h-4 w-4" />
                  {item.label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      tab === item.key
                        ? "bg-blue-50 text-blue-700"
                        : "bg-slate-200/70 text-slate-500"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              ))}
            </div>

            {tab === "lessons" ? (
              <button
                className={buttonClass}
                onClick={() => setShowLessonForm((v) => !v)}
              >
                <Icon
                  name={showLessonForm ? "close" : "plus"}
                  className="h-4 w-4"
                />
                {showLessonForm ? "Close form" : "Create lesson"}
              </button>
            ) : tab === "vocabulary" ? (
              <button
                className={buttonClass}
                onClick={() => setShowWordForm((v) => !v)}
              >
                <Icon
                  name={showWordForm ? "close" : "plus"}
                  className="h-4 w-4"
                />
                {showWordForm ? "Close form" : "Add word"}
              </button>
            ) : tab === "assignments" ? (
              <button
                className={buttonClass}
                onClick={() => setShowAssignmentForm((v) => !v)}
              >
                <Icon
                  name={showAssignmentForm ? "close" : "plus"}
                  className="h-4 w-4"
                />
                {showAssignmentForm ? "Close form" : "Create assignment"}
              </button>
            ) : (
              <button className={buttonClass} onClick={() => void loadSubmissions()} disabled={loadingSubmissions}>
                <Icon name="refresh" className="h-4 w-4" />
                {loadingSubmissions ? "Refreshing..." : "Refresh submissions"}
              </button>
            )}
          </div>

          {/* LESSON FORM */}
          {tab === "lessons" && showLessonForm && (
            <form
              onSubmit={createLesson}
              className="mt-6 overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/60 to-white"
            >
              <FormHeader
                icon="book"
                title="Create a lesson"
                text="Add a new Spoken English lesson. You can attach materials after saving."
              />

              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
                <Field label="Lesson title *">
                  <input
                    className={inputClass}
                    required
                    minLength={2}
                    value={lessonForm.title}
                    onChange={(e) =>
                      setLessonForm({ ...lessonForm, title: e.target.value })
                    }
                  />
                </Field>

                <Field label="Lesson type">
                  <select
                    className={inputClass}
                    value={lessonForm.lesson_type}
                    onChange={(e) =>
                      setLessonForm({
                        ...lessonForm,
                        lesson_type: e.target.value,
                      })
                    }
                  >
                    {[
                      "GENERAL",
                      "GRAMMAR",
                      "SPEAKING",
                      "LISTENING",
                      "PRONUNCIATION",
                      "VOCABULARY",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>

                <Field label="Difficulty">
                  <select
                    className={inputClass}
                    value={lessonForm.difficulty}
                    onChange={(e) =>
                      setLessonForm({
                        ...lessonForm,
                        difficulty: e.target.value,
                      })
                    }
                  >
                    {["BEGINNER", "INTERMEDIATE", "ADVANCED"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>

                <Field label="Initial status">
                  <select
                    className={inputClass}
                    value={lessonForm.status}
                    onChange={(e) =>
                      setLessonForm({ ...lessonForm, status: e.target.value })
                    }
                  >
                    <option value="DRAFT">Draft</option>
                    <option value="PUBLISHED">Published</option>
                  </select>
                </Field>

                <Field label="Description">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={lessonForm.description}
                    onChange={(e) =>
                      setLessonForm({
                        ...lessonForm,
                        description: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label="Lesson content">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={lessonForm.content}
                    onChange={(e) =>
                      setLessonForm({ ...lessonForm, content: e.target.value })
                    }
                  />
                </Field>

                <div className="flex justify-end sm:col-span-2">
                  <button disabled={saving} className={buttonClass}>
                    {saving ? "Saving..." : "Save lesson"}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* VOCABULARY FORM */}
          {tab === "vocabulary" && showWordForm && (
            <form
              onSubmit={createWord}
              className="mt-6 overflow-hidden rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50/60 to-white"
            >
              <FormHeader
                icon="vocab"
                title="Add a vocabulary word"
                text="Build your learners' word bank with meanings and examples."
                tone="violet"
              />

              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
                <Field label="Word *">
                  <input
                    className={inputClass}
                    required
                    value={wordForm.word}
                    onChange={(e) =>
                      setWordForm({ ...wordForm, word: e.target.value })
                    }
                  />
                </Field>

                <Field label="Meaning *">
                  <input
                    className={inputClass}
                    required
                    value={wordForm.meaning}
                    onChange={(e) =>
                      setWordForm({ ...wordForm, meaning: e.target.value })
                    }
                  />
                </Field>

                <Field label="Pronunciation">
                  <input
                    className={inputClass}
                    value={wordForm.pronunciation}
                    onChange={(e) =>
                      setWordForm({
                        ...wordForm,
                        pronunciation: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label="Difficulty">
                  <select
                    className={inputClass}
                    value={wordForm.difficulty}
                    onChange={(e) =>
                      setWordForm({ ...wordForm, difficulty: e.target.value })
                    }
                  >
                    {["BEGINNER", "INTERMEDIATE", "ADVANCED"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>

                <Field label="Example sentence">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={wordForm.example_sentence}
                    onChange={(e) =>
                      setWordForm({
                        ...wordForm,
                        example_sentence: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label="Synonyms">
                  <input
                    className={inputClass}
                    value={wordForm.synonyms}
                    onChange={(e) =>
                      setWordForm({ ...wordForm, synonyms: e.target.value })
                    }
                  />
                </Field>

                <label className={toggleRow}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-blue-600"
                    checked={wordForm.is_word_of_the_day}
                    onChange={(e) =>
                      setWordForm({
                        ...wordForm,
                        is_word_of_the_day: e.target.checked,
                      })
                    }
                  />
                  <Icon name="star" className="h-4 w-4 text-amber-500" />
                  Word of the day
                </label>

                <div className="flex justify-end sm:col-span-2">
                  <button disabled={saving} className={buttonClass}>
                    {saving ? "Saving..." : "Save vocabulary"}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* ASSIGNMENT FORM */}
          {tab === "assignments" && showAssignmentForm && (
            <form
              onSubmit={createAssignment}
              className="mt-6 overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/50 to-white"
            >
              <FormHeader
                icon="clipboard"
                title="Create a practice assignment"
                text="New assignments are saved as drafts until you publish them."
                tone="emerald"
              />

              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
                <Field label="Assigned Batch *">
                  <select
                    className={inputClass}
                    required
                    value={assignmentForm.batch_id}
                    disabled={loadingBatches || batches.length === 0}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        batch_id: e.target.value,
                      })
                    }
                  >
                    <option value="">
                      {loadingBatches ? "Loading your batches..." : "Select your batch"}
                    </option>
                    {batches.map((batch) => (
                      <option key={batch.batch_id} value={batch.batch_id}>
                        {batch.batch_name}{batch.batch_code ? ` (${batch.batch_code})` : ""}
                      </option>
                    ))}
                  </select>
                  {!loadingBatches && batches.length === 0 && (
                    <p className="mt-1 text-xs text-amber-700">
                      No assigned batches were found for your faculty account.
                    </p>
                  )}
                </Field>

                <Field label="Linked lesson (optional)">
                  <select
                    className={inputClass}
                    value={assignmentForm.lesson_id}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        lesson_id: e.target.value,
                      })
                    }
                  >
                    <option value="">No linked lesson</option>
                    {lessons.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Assignment title *">
                  <input
                    className={inputClass}
                    required
                    minLength={2}
                    value={assignmentForm.title}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        title: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label="Type">
                  <select
                    className={inputClass}
                    value={assignmentForm.assignment_type}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        assignment_type: e.target.value,
                      })
                    }
                  >
                    {["SPEAKING", "WRITING", "LISTENING", "GRAMMAR"].map(
                      (x) => (
                        <option key={x}>{x}</option>
                      )
                    )}
                  </select>
                </Field>

                <Field label="Description">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={assignmentForm.description}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        description: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label="Instructions">
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={assignmentForm.instructions}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        instructions: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label="Due date">
                  <input
                    type="datetime-local"
                    className={inputClass}
                    value={assignmentForm.due_at}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        due_at: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field label="Maximum marks">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    className={inputClass}
                    value={assignmentForm.max_marks}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        max_marks: e.target.value,
                      })
                    }
                  />
                </Field>

                <label className={toggleRow}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-blue-600"
                    checked={assignmentForm.allow_resubmissions}
                    onChange={(e) =>
                      setAssignmentForm({
                        ...assignmentForm,
                        allow_resubmissions: e.target.checked,
                      })
                    }
                  />
                  Allow resubmissions
                </label>

                <div className="flex justify-end sm:col-span-2">
                  <button disabled={saving} className={buttonClass}>
                    {saving ? "Saving..." : "Create draft assignment"}
                  </button>
                </div>

                <p className="flex items-start gap-2 rounded-xl bg-white/80 px-4 py-3 text-xs text-slate-500 ring-1 ring-slate-100 sm:col-span-2">
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  Assignments require a batch assigned to your faculty account.
                  The batch ID is required by the backend.
                </p>
              </div>
            </form>
          )}

          {/* DATA LISTS */}
          {loading ? (
            <div
              role="status"
              className="flex flex-col items-center gap-4 py-20 text-center text-sm text-slate-500"
            >
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
              Loading Spoken English data...
            </div>
          ) : (
            <>
              {/* LESSONS */}
              {tab === "lessons" && (
                <div className="mt-6 space-y-4">
                  {lessons.length === 0 ? (
                    <Empty
                      icon="book"
                      text="No lessons yet. Create your first Spoken English lesson."
                    />
                  ) : (
                    lessons.map((item) => (
                      <article
                        key={item.id}
                        className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 transition duration-300 hover:border-blue-200 hover:shadow-[0_20px_40px_-24px_rgba(30,64,140,0.4)]"
                      >
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-blue-500 to-sky-400"
                        />

                        <div className="flex flex-wrap items-start justify-between gap-3 pl-2">
                          <div className="flex min-w-0 items-start gap-4">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                              <Icon name="book" />
                            </span>

                            <div className="min-w-0">
                              <h3
                                className={`${BRAND_FONT} font-bold tracking-[-0.02em] text-slate-900`}
                              >
                                {item.title}
                              </h3>

                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold tracking-wide text-slate-600">
                                  {item.lesson_type}
                                </span>
                                <Status value={item.difficulty} />
                              </div>

                              {item.description && (
                                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                                  {item.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <Status value={item.status} />
                        </div>

                        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pl-2 pt-4">
                          {item.status === "DRAFT" && (
                            <button
                              onClick={() =>
                                void changeLessonStatus(item, "PUBLISHED")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
                            >
                              <Icon name="publish" className="h-3.5 w-3.5" />
                              Publish lesson
                            </button>
                          )}

                          {item.status === "PUBLISHED" && (
                            <button
                              onClick={() =>
                                void changeLessonStatus(item, "ARCHIVED")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-100"
                            >
                              <Icon name="archive" className="h-3.5 w-3.5" />
                              Archive lesson
                            </button>
                          )}

                          <form
                            onSubmit={(e) => void addMaterial(e, item.id)}
                            className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3"
                          >
                            <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
                              <Icon name="upload" className="h-4 w-4" />
                              Add material
                            </span>

                            <input
                              name="title"
                              required
                              minLength={2}
                              placeholder="Material title"
                              aria-label="Material title"
                              className="w-40 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />

                            <select
                              name="material_type"
                              aria-label="Material type"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            >
                              <option>PDF</option>
                              <option>PPT</option>
                              <option>AUDIO</option>
                              <option>VIDEO</option>
                              <option>LINK</option>
                              <option>OTHER</option>
                            </select>

                            <input
                              name="file"
                              type="file"
                              aria-label="Material file"
                              className="max-w-[190px] text-xs file:mr-2 file:rounded-md file:border-0 file:bg-blue-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                            />

                            <input
                              name="external_url"
                              type="url"
                              placeholder="External URL (optional)"
                              aria-label="External URL"
                              className="w-44 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />

                            <button
                              disabled={saving}
                              className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-900 disabled:opacity-60"
                            >
                              Add material
                            </button>
                          </form>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}

              {/* VOCABULARY */}
              {tab === "vocabulary" && (
                <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/80">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left text-sm">
                      <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3.5 font-bold">Word</th>
                          <th className="px-4 py-3.5 font-bold">Meaning</th>
                          <th className="px-4 py-3.5 font-bold">Difficulty</th>
                          <th className="px-4 py-3.5 font-bold">
                            Word of the day
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {words.map((x) => (
                          <tr
                            key={x.id}
                            className="transition hover:bg-blue-50/40"
                          >
                            <td className="px-5 py-4 align-top font-semibold text-slate-900">
                              {x.word}
                              {x.pronunciation && (
                                <p className="mt-0.5 text-xs font-normal italic text-slate-500">
                                  {x.pronunciation}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-4 align-top text-slate-700">
                              {x.meaning}
                              {x.example_sentence && (
                                <p className="mt-1 text-xs text-slate-500">
                                  &ldquo;{x.example_sentence}&rdquo;
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-4 align-top">
                              <Status value={x.difficulty} />
                            </td>

                            <td className="px-4 py-4 align-top">
                              {x.is_word_of_the_day ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">
                                  <Icon name="star" className="h-3.5 w-3.5" />
                                  Yes
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {words.length === 0 && (
                    <Empty icon="vocab" text="No vocabulary entries yet." bare />
                  )}
                </div>
              )}

              {/* ASSIGNMENTS */}
              {tab === "assignments" && (
                <div className="mt-6 space-y-4">
                  {assignments.length === 0 ? (
                    <Empty icon="clipboard" text="No practice assignments yet." />
                  ) : (
                    assignments.map((x) => (
                      <article
                        key={x.id}
                        className="group relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 transition duration-300 hover:border-blue-200 hover:shadow-[0_20px_40px_-24px_rgba(30,64,140,0.4)]"
                      >
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-emerald-400 to-sky-400"
                        />

                        <div className="flex min-w-0 items-start gap-4 pl-2">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                            <Icon name="clipboard" />
                          </span>

                          <div className="min-w-0">
                            <h3
                              className={`${BRAND_FONT} font-bold tracking-[-0.02em] text-slate-900`}
                            >
                              {x.title}
                            </h3>

                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                              <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold tracking-wide text-slate-600">
                                {x.assignment_type}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Icon name="marks" className="h-3.5 w-3.5" />
                                {x.max_marks} marks
                              </span>
                              <span className="inline-flex items-center gap-1.5 break-all">
                                <Icon name="batch" className="h-3.5 w-3.5 shrink-0" />
                                Batch {x.batch_id}
                              </span>
                            </div>

                            {x.due_at && (
                              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <Icon
                                  name="calendar"
                                  className="h-3.5 w-3.5 text-blue-500"
                                />
                                Due: {new Date(x.due_at).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <Status value={x.status} />

                          {x.status === "DRAFT" && (
                            <button
                              onClick={() =>
                                void changeAssignmentStatus(x, "PUBLISHED")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
                            >
                              <Icon name="publish" className="h-3.5 w-3.5" />
                              Publish
                            </button>
                          )}

                          {x.status === "PUBLISHED" && (
                            <button
                              onClick={() =>
                                void changeAssignmentStatus(x, "CLOSED")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-100"
                            >
                              <Icon name="archive" className="h-3.5 w-3.5" />
                              Close
                            </button>
                          )}
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}

              {/* STUDENT SUBMISSIONS */}
              {tab === "submissions" && (
                <div className="mt-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                    <div>
                      <h3 className="font-bold text-slate-900">Student practice submissions</h3>
                      <p className="mt-1 text-xs text-slate-600">Review responses and attachments submitted for your assigned batches.</p>
                    </div>
                    <button type="button" onClick={() => void loadSubmissions()} disabled={loadingSubmissions} className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-blue-700 ring-1 ring-blue-200 disabled:opacity-50">
                      {loadingSubmissions ? "Loading..." : "Load / Refresh"}
                    </button>
                  </div>

                  {loadingSubmissions ? (
                    <Empty icon="clipboard" text="Loading student submissions..." />
                  ) : submissions.length === 0 ? (
                    <Empty icon="clipboard" text="No student submissions found yet. Ask students to submit their published Spoken English assignments." />
                  ) : (
                    submissions.map((submission) => {
                      const assignment = assignments.find((item) => item.id === submission.assignment_id);
                      return (
                        <article key={submission.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <UserAvatar
                                src={submission.student_profile_pic_url ?? submission.profile_pic_url}
                                name={submission.student_name || "Student"}
                                size="md"
                                fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                              />
                              <div>
                                <h4 className="font-bold text-slate-900">{assignment?.title || "Spoken English assignment"}</h4>
                                <p className="mt-1 text-sm font-semibold text-slate-700">Student: {submission.student_name || "Name unavailable"}</p>
                                <p className="mt-1 text-xs text-slate-500">Submitted: {new Date(submission.submitted_at).toLocaleString()} · Attempt #{submission.attempt_number}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Status value={submission.status} />
                              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{submission.marks_obtained ?? "Not evaluated"}{submission.marks_obtained != null && assignment ? ` / ${assignment.max_marks}` : ""}</span>
                            </div>
                          </div>

                          {submission.submission_text && (
                            <div className="mt-4 rounded-xl bg-slate-50 p-4">
                              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Student response</p>
                              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{submission.submission_text}</p>
                            </div>
                          )}

                          {submission.original_filename && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-blue-200 bg-blue-50/40 p-3">
                              <div>
                                <p className="text-sm font-semibold text-slate-800">{submission.original_filename}</p>
                                <p className="text-xs text-slate-500">{submission.content_type || "Attached student file"}{submission.file_size ? ` · ${(submission.file_size / 1024).toFixed(1)} KB` : ""}</p>
                              </div>
                              <button type="button" onClick={() => void downloadSubmission(submission)} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700">Download file</button>
                            </div>
                          )}

                          {submission.feedback && (
                            <p className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-800"><strong>Previous feedback:</strong> {submission.feedback}</p>
                          )}

                          <div className="mt-4">
                            <button type="button" onClick={() => {
                              setEvaluatingId(evaluatingId === submission.id ? null : submission.id);
                              setEvaluationForm({
                                marks_obtained: submission.marks_obtained == null ? "" : String(submission.marks_obtained),
                                pronunciation_feedback: "",
                                grammar_feedback: "",
                                fluency_feedback: "",
                                overall_feedback: submission.feedback || "",
                              });
                            }} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                              {evaluatingId === submission.id ? "Close evaluation" : "Review / Evaluate"}
                            </button>
                          </div>

                          {evaluatingId === submission.id && (
                            <form onSubmit={(event) => void evaluateSubmission(event, submission)} className="mt-4 grid gap-3 rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 sm:grid-cols-2">
                              <Field label={`Marks (out of ${assignment?.max_marks ?? "maximum"}) *`}>
                                <input className={inputClass} type="number" min="0" max={assignment?.max_marks} step="0.01" required value={evaluationForm.marks_obtained} onChange={(event) => setEvaluationForm({ ...evaluationForm, marks_obtained: event.target.value })} />
                              </Field>
                              <Field label="Pronunciation feedback">
                                <input className={inputClass} value={evaluationForm.pronunciation_feedback} onChange={(event) => setEvaluationForm({ ...evaluationForm, pronunciation_feedback: event.target.value })} />
                              </Field>
                              <Field label="Grammar feedback">
                                <input className={inputClass} value={evaluationForm.grammar_feedback} onChange={(event) => setEvaluationForm({ ...evaluationForm, grammar_feedback: event.target.value })} />
                              </Field>
                              <Field label="Fluency feedback">
                                <input className={inputClass} value={evaluationForm.fluency_feedback} onChange={(event) => setEvaluationForm({ ...evaluationForm, fluency_feedback: event.target.value })} />
                              </Field>
                              <div className="sm:col-span-2">
                                <Field label="Overall feedback">
                                  <textarea className={inputClass} rows={3} value={evaluationForm.overall_feedback} onChange={(event) => setEvaluationForm({ ...evaluationForm, overall_feedback: event.target.value })} />
                                </Field>
                              </div>
                              <div className="flex justify-end sm:col-span-2">
                                <button type="submit" disabled={saving} className={buttonClass}>{saving ? "Saving evaluation..." : "Save evaluation"}</button>
                              </div>
                            </form>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              )}
            </>
          )}
        </section>

        <p className="pb-2 text-center text-xs font-medium text-slate-400">
          Knowletive SDMS · Spoken English Faculty Workspace
        </p>
      </div>
    </main>
  );
}

function Stat({
  title,
  value,
  note,
  icon,
  chip,
}: {
  title: string;
  value: number;
  note: string;
  icon: IconName;
  chip: string;
}) {
  return (
    <article
      className={`${CARD} flex items-center gap-4 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-blue-200`}
    >
      <div
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ring-1 ${chip}`}
      >
        <Icon name={icon} />
      </div>
      <div>
        <p className="text-xs font-semibold text-slate-500">{title}</p>
        <p
          className={`${BRAND_FONT} mt-1 text-3xl font-bold tracking-[-0.05em] text-slate-900`}
        >
          {value}
        </p>
        <p className="mt-0.5 text-xs text-slate-400">{note}</p>
      </div>
    </article>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-slate-700">
        {label}
      </span>
      {children}
    </label>
  );
}

function FormHeader({
  icon,
  title,
  text,
  tone = "blue",
}: {
  icon: IconName;
  title: string;
  text: string;
  tone?: "blue" | "violet" | "emerald";
}) {
  const tones = {
    blue: "from-blue-500 to-blue-700 shadow-blue-600/30",
    violet: "from-violet-500 to-violet-700 shadow-violet-600/30",
    emerald: "from-emerald-500 to-emerald-700 shadow-emerald-600/30",
  };

  return (
    <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
      <div
        className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md ${tones[tone]}`}
      >
        <Icon name={icon} className="h-5 w-5" />
      </div>
      <div>
        <h3
          className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
        >
          {title}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">{text}</p>
      </div>
    </div>
  );
}

function Empty({
  text,
  icon,
  bare = false,
}: {
  text: string;
  icon: IconName;
  bare?: boolean;
}) {
  return (
    <div
      className={`px-6 py-14 text-center ${
        bare
          ? ""
          : "rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/30"
      }`}
    >
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/30">
        <Icon name={icon} className="h-7 w-7" />
      </div>
      <p className="mx-auto mt-4 max-w-sm text-sm text-slate-500">{text}</p>
    </div>
  );
}

function Status({ value }: { value: string }) {
  const tone =
    value === "PUBLISHED" || value === "BEGINNER"
      ? { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" }
      : value === "DRAFT" || value === "INTERMEDIATE"
        ? { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" }
        : value === "ADVANCED"
          ? { pill: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" }
          : { pill: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${tone.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {value}
    </span>
  );
}