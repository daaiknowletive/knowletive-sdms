"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

type Lesson = {
  id: string;
  title: string;
  description?: string | null;
  content?: string | null;
  lesson_type?: string;
  difficulty?: string;
  batch_id?: string | null;
  created_at?: string;
};

type Material = {
  id: string;
  lesson_id: string;
  title: string;
  material_type: string;
  original_filename?: string | null;
  content_type?: string | null;
  file_size?: number | null;
  external_url?: string | null;
  created_at?: string;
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
};

type Assignment = {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  assignment_type: string;
  due_at?: string | null;
  max_marks: number | string;
  lesson_id?: string | null;
};

type Tab = "lessons" | "vocabulary" | "assignments";

/* ---------- Helpers ---------- */

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/spoken-english${path}`, {
    ...options,
    cache: "no-store",
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      message = data.detail || data.message || message;
    } catch {
      // Keep the HTTP status message.
    }
    throw new Error(message);
  }

  return response.json();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getItems<T>(data: any): T[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

function formatDate(value?: string | null) {
  if (!value) return "No due date";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      });
}

function dueInfo(value?: string | null) {
  if (!value) {
    return {
      label: "No deadline",
      tone: "bg-slate-100 text-slate-600 ring-slate-200",
      day: "—",
      month: "",
    };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return {
      label: value,
      tone: "bg-slate-100 text-slate-600 ring-slate-200",
      day: "—",
      month: "",
    };
  }

  const diff = date.getTime() - Date.now();
  const days = Math.ceil(diff / 86400000);

  let label = `Due in ${days} days`;
  let tone = "bg-emerald-50 text-emerald-700 ring-emerald-200";

  if (diff < 0) {
    label = "Overdue";
    tone = "bg-red-50 text-red-700 ring-red-200";
  } else if (days <= 1) {
    label = "Due today / tomorrow";
    tone = "bg-amber-50 text-amber-700 ring-amber-200";
  } else if (days <= 3) {
    label = `Due in ${days} days`;
    tone = "bg-amber-50 text-amber-700 ring-amber-200";
  }

  return {
    label,
    tone,
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleString("en-IN", { month: "short" }).toUpperCase(),
  };
}

/* ---------- Icons ---------- */

type IconName =
  | "book"
  | "mic"
  | "vocab"
  | "clipboard"
  | "refresh"
  | "back"
  | "alert"
  | "check"
  | "star"
  | "clock"
  | "download"
  | "link"
  | "file"
  | "chevron"
  | "send"
  | "marks"
  | "paperclip"
  | "search"
  | "flip";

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
    refresh: (
      <>
        <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
        <path d="M4 4v4h4" />
        <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
        <path d="M20 20v-4h-4" />
      </>
    ),
    back: <path d="M15 5 8 12l7 7" />,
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
    star: (
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    download: (
      <>
        <path d="M12 4v12M7 11l5 5 5-5" />
        <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
      </>
    ),
    link: (
      <>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </>
    ),
    file: (
      <>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
        <path d="M14 3v5h5" />
      </>
    ),
    chevron: <path d="m6 9 6 6 6-6" />,
    send: (
      <>
        <path d="m21 3-9.5 9.5" />
        <path d="m21 3-6.5 18-3-8-8-3L21 3Z" />
      </>
    ),
    marks: (
      <>
        <path d="M4 19V5M4 19h16" />
        <path d="m7 15 4-4 3 2 5-6" />
      </>
    ),
    paperclip: (
      <path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7" />
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    flip: (
      <>
        <path d="M4 9a8 8 0 0 1 14-3l2 2" />
        <path d="M20 4v4h-4" />
        <path d="M20 15a8 8 0 0 1-14 3l-2-2" />
        <path d="M4 20v-4h4" />
      </>
    ),
  };

  return <svg {...common}>{paths[name]}</svg>;
}

export default function StudentSpokenEnglishPage() {
  const [tab, setTab] = useState<Tab>("lessons");
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [vocabulary, setVocabulary] = useState<Vocabulary[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [materials, setMaterials] = useState<Record<string, Material[]>>({});
  const [expandedLesson, setExpandedLesson] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyMaterial, setBusyMaterial] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [submissionText, setSubmissionText] = useState<Record<string, string>>(
    {}
  );
  const [submissionFiles, setSubmissionFiles] = useState<
    Record<string, File | null>
  >({});
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [lessonData, vocabularyData, assignmentData] = await Promise.all([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        api<any>("/lessons?page=1&page_size=100"),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        api<any>("/vocabulary?page=1&page_size=100"),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        api<any>("/assignments?page=1&page_size=100"),
      ]);
      setLessons(getItems<Lesson>(lessonData));
      setVocabulary(getItems<Vocabulary>(vocabularyData));
      setAssignments(getItems<Assignment>(assignmentData));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Spoken English."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleLesson = async (lessonId: string) => {
    if (expandedLesson === lessonId) {
      setExpandedLesson(null);
      return;
    }
    setExpandedLesson(lessonId);
    if (materials[lessonId]) return;

    try {
      const data = await api<Material[]>(`/lessons/${lessonId}/materials`);
      setMaterials((current) => ({
        ...current,
        [lessonId]: getItems<Material>(data),
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load lesson notes."
      );
    }
  };

  const downloadMaterial = async (material: Material) => {
    setBusyMaterial(material.id);
    setError("");
    try {
      const response = await fetch(
        `/api/spoken-english/materials/${material.id}/download`,
        { cache: "no-store" }
      );
      if (!response.ok) {
        let message = `Download failed (${response.status})`;
        try {
          const data = await response.json();
          message = data.detail || message;
        } catch {}
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        material.original_filename || material.title || "learning-material";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to download this material."
      );
    } finally {
      setBusyMaterial(null);
    }
  };

  const submitAssignment = async (assignmentId: string) => {
    const text = submissionText[assignmentId]?.trim() || "";
    const file = submissionFiles[assignmentId] || null;
    if (!text && !file) {
      setError("Enter your response or attach a file before submitting.");
      return;
    }

    setSubmitting(assignmentId);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      if (text) form.append("submission_text", text);
      if (file) form.append("file", file);

      await api(`/assignments/${assignmentId}/submit`, {
        method: "POST",
        body: form,
      });
      setNotice("Your Spoken English assignment was submitted successfully.");
      setSubmissionText((current) => ({ ...current, [assignmentId]: "" }));
      setSubmissionFiles((current) => ({ ...current, [assignmentId]: null }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit assignment."
      );
    } finally {
      setSubmitting(null);
    }
  };

  /* ---------- Derived data ---------- */

  const wordOfTheDay = vocabulary.find((x) => x.is_word_of_the_day);

  const q = query.trim().toLowerCase();
  const matches = (values: (string | null | undefined)[]) =>
    values.some((v) => v?.toLowerCase().includes(q));

  const shownLessons = q
    ? lessons.filter((x) => matches([x.title, x.description, x.lesson_type]))
    : lessons;
  const shownVocabulary = q
    ? vocabulary.filter((x) => matches([x.word, x.meaning, x.synonyms]))
    : vocabulary;
  const shownAssignments = q
    ? assignments.filter((x) =>
        matches([x.title, x.description, x.assignment_type])
      )
    : assignments;

  const nav: {
    key: Tab;
    label: string;
    hint: string;
    icon: IconName;
    count: number;
    tone: string;
  }[] = [
    {
      key: "lessons",
      label: "Lessons & Notes",
      hint: "Learn from faculty",
      icon: "book",
      count: lessons.length,
      tone: "from-teal-500 to-teal-700",
    },
    {
      key: "vocabulary",
      label: "Vocabulary",
      hint: "Flip & revise words",
      icon: "vocab",
      count: vocabulary.length,
      tone: "from-orange-500 to-orange-700",
    },
    {
      key: "assignments",
      label: "Assignments",
      hint: "Practice & submit",
      icon: "clipboard",
      count: assignments.length,
      tone: "from-rose-500 to-rose-700",
    },
  ];

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f4f9f7] px-4 py-5 font-[family-name:var(--font-body)] text-[#10282a] sm:px-8">
      <style>{`
        @keyframes se-rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
        @keyframes se-float{0%,100%{transform:rotate(3deg) translateY(0)}50%{transform:rotate(3deg) translateY(-10px)}}
        .se-rise{animation:se-rise .6s cubic-bezier(.2,.7,.2,1) both}
        .se-float{animation:se-float 6s ease-in-out infinite}
        .se-scene{perspective:1100px}
        .se-inner{position:relative;width:100%;height:100%;transition:transform .6s cubic-bezier(.2,.7,.2,1);transform-style:preserve-3d}
        .se-flip .se-inner{transform:rotateY(180deg)}
        .se-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
        .se-back{transform:rotateY(180deg)}
        @media (prefers-reduced-motion:reduce){.se-rise,.se-float{animation:none}.se-inner{transition:none}}
      `}</style>

      <div className="mx-auto max-w-[1280px]">
        {/* TOP BAR */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/student/dashboard"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:text-teal-700"
          >
            <Icon name="back" className="h-4 w-4" />
            Back to dashboard
          </Link>

          <button
            onClick={() => void loadData()}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:text-teal-700"
          >
            <Icon
              name="refresh"
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        {/* HERO */}
        <section className="se-rise relative overflow-hidden rounded-[2rem] border border-white bg-white bg-[radial-gradient(60%_90%_at_0%_0%,#ccfbf1_0%,transparent_60%),radial-gradient(50%_80%_at_100%_100%,#d1fae5_0%,transparent_65%),radial-gradient(35%_60%_at_85%_0%,#ffedd5_0%,transparent_70%)] p-6 shadow-[0_30px_70px_-40px_rgba(15,118,110,0.45)] sm:p-10">
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-teal-700 ring-1 ring-teal-100">
                <Icon name="mic" className="h-3.5 w-3.5" />
                STUDENT PORTAL · LEARNING
              </span>

              <h1
                className={`${BRAND_FONT} mt-5 text-4xl font-extrabold leading-[1.05] tracking-[-0.05em] sm:text-6xl`}
              >
                <span className="bg-gradient-to-r from-[#053f3c] via-[#0f766e] to-[#2dd4bf] bg-clip-text text-transparent">
                  Spoken
                </span>
                <br />
                <span className="text-slate-900">English</span>
              </h1>

              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-600">
                Learn from faculty notes, grow your vocabulary and complete
                speaking practice &mdash; all in one place.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5">
                {[
                  ["Lessons", lessons.length],
                  ["Words", vocabulary.length],
                  ["Assignments", assignments.length],
                ].map(([label, count], i) => (
                  <div key={label} className="flex items-center gap-8">
                    {i > 0 && (
                      <span className="hidden h-10 w-px bg-slate-300/70 sm:block" />
                    )}
                    <div>
                      <p
                        className={`${BRAND_FONT} text-4xl font-extrabold tracking-[-0.05em] text-slate-900`}
                      >
                        {count}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {label}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Word of the day card */}
            <div className="flex justify-center lg:justify-end">
              <div className="se-float relative w-full max-w-sm rounded-3xl bg-gradient-to-br from-[#053f3c] via-[#0f766e] to-[#2dd4bf] p-6 text-white shadow-[0_30px_60px_-25px_rgba(15,118,110,0.8)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-white/20 shadow-[0_0_0_26px_rgba(255,255,255,0.05)]"
                />
                <span className="relative inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-[10px] font-extrabold tracking-wider text-amber-950">
                  <Icon name="star" className="h-3.5 w-3.5" />
                  {wordOfTheDay ? "WORD OF THE DAY" : "TODAY'S TIP"}
                </span>

                {wordOfTheDay ? (
                  <>
                    <p
                      className={`${BRAND_FONT} relative mt-5 text-3xl font-bold tracking-[-0.04em]`}
                    >
                      {wordOfTheDay.word}
                    </p>
                    {wordOfTheDay.pronunciation && (
                      <p className="relative mt-1 text-sm italic text-teal-100/80">
                        {wordOfTheDay.pronunciation}
                      </p>
                    )}
                    <p className="relative mt-3 text-sm leading-relaxed text-teal-50">
                      {wordOfTheDay.meaning}
                    </p>
                    {wordOfTheDay.example_sentence && (
                      <p className="relative mt-4 rounded-xl bg-white/10 p-3 text-xs italic leading-relaxed text-teal-50 ring-1 ring-white/15">
                        &ldquo;{wordOfTheDay.example_sentence}&rdquo;
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p
                      className={`${BRAND_FONT} relative mt-5 text-2xl font-bold leading-tight tracking-[-0.03em]`}
                    >
                      Speak for five minutes every day.
                    </p>
                    <p className="relative mt-3 text-sm leading-relaxed text-teal-50">
                      Small, steady practice builds fluency faster than long,
                      occasional sessions.
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ALERTS */}
        <div className="mt-5 space-y-3">
          {notice && (
            <div
              role="status"
              className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-700"
            >
              <Icon name="check" className="h-5 w-5 shrink-0" />
              {notice}
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700"
            >
              <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* BODY: side menu + content */}
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[270px_1fr]">
          {/* SIDE MENU */}
          <aside
            className="se-rise space-y-4 lg:sticky lg:top-6"
            style={{ animationDelay: "0.1s" }}
          >
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search..."
                aria-label="Search"
                className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm font-medium text-slate-800 shadow-sm outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
              />
            </div>

            <nav
              role="tablist"
              className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
            >
              {nav.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.key)}
                    className={`group flex min-w-[210px] shrink-0 items-center gap-3 rounded-2xl border p-3 text-left transition lg:min-w-0 ${
                      active
                        ? "border-teal-200 bg-white shadow-[0_14px_30px_-18px_rgba(15,118,110,0.5)]"
                        : "border-transparent bg-white/60 hover:border-slate-200 hover:bg-white"
                    }`}
                  >
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow-md transition ${
                        active
                          ? `bg-gradient-to-br ${item.tone}`
                          : "bg-slate-300 group-hover:bg-slate-400"
                      }`}
                    >
                      <Icon name={item.icon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-sm font-bold ${
                          active ? "text-slate-900" : "text-slate-600"
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="block truncate text-xs text-slate-400">
                        {item.hint}
                      </span>
                    </span>
                    <span
                      className={`${BRAND_FONT} text-lg font-bold ${
                        active ? "text-teal-700" : "text-slate-400"
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* CONTENT */}
          <section
            className="se-rise min-w-0"
            style={{ animationDelay: "0.18s" }}
          >
            {loading ? (
              <div
                role="status"
                className="flex flex-col items-center gap-4 rounded-3xl border border-slate-200/70 bg-white py-24 text-center text-sm text-slate-500"
              >
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-teal-100 border-t-teal-600" />
                Loading Spoken English content...
              </div>
            ) : (
              <>
                {/* LESSONS — timeline */}
                {tab === "lessons" && (
                  <div className="relative space-y-5">
                    {shownLessons.length === 0 ? (
                      <Empty
                        icon="book"
                        text={
                          q
                            ? "No lessons match your search."
                            : "No published lessons or notes are available for your batch yet."
                        }
                      />
                    ) : (
                      <>
                        <div
                          aria-hidden="true"
                          className="absolute bottom-6 left-5 top-6 hidden w-px bg-gradient-to-b from-teal-300 via-emerald-200 to-transparent sm:block"
                        />

                        {shownLessons.map((lesson, index) => {
                          const open = expandedLesson === lesson.id;
                          const items = materials[lesson.id] || [];

                          return (
                            <div
                              key={lesson.id}
                              className="relative sm:pl-16"
                            >
                              <span
                                className={`${BRAND_FONT} absolute left-0 top-5 z-10 hidden h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-teal-500 to-teal-700 text-sm font-bold text-white shadow-lg shadow-teal-700/30 ring-4 ring-[#f4f9f7] sm:grid`}
                              >
                                {index + 1}
                              </span>

                              <article
                                className={`overflow-hidden rounded-3xl border bg-white transition duration-300 ${
                                  open
                                    ? "border-teal-200 shadow-[0_24px_50px_-28px_rgba(15,118,110,0.5)]"
                                    : "border-slate-200/70 hover:border-teal-200 hover:shadow-[0_18px_40px_-28px_rgba(15,118,110,0.4)]"
                                }`}
                              >
                                <button
                                  onClick={() => void toggleLesson(lesson.id)}
                                  aria-expanded={open}
                                  className="flex w-full items-start justify-between gap-4 p-5 text-left sm:p-6"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      {lesson.lesson_type && (
                                        <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-bold tracking-wide text-teal-700">
                                          {lesson.lesson_type}
                                        </span>
                                      )}
                                      {lesson.difficulty && (
                                        <Level value={lesson.difficulty} />
                                      )}
                                    </div>

                                    <h2
                                      className={`${BRAND_FONT} mt-3 text-lg font-bold tracking-[-0.02em] text-slate-900`}
                                    >
                                      {lesson.title}
                                    </h2>

                                    {lesson.description && (
                                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                        {lesson.description}
                                      </p>
                                    )}
                                  </div>

                                  <span
                                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition ${
                                      open
                                        ? "bg-teal-600 text-white"
                                        : "bg-slate-100 text-slate-500"
                                    }`}
                                  >
                                    <Icon
                                      name="chevron"
                                      className={`h-4 w-4 transition-transform ${
                                        open ? "rotate-180" : ""
                                      }`}
                                    />
                                  </span>
                                </button>

                                {open && (
                                  <div className="border-t border-slate-100 bg-slate-50/70 p-5 sm:p-6">
                                    {lesson.content && (
                                      <div className="mb-5 whitespace-pre-wrap rounded-2xl border border-slate-100 bg-white p-5 text-sm leading-7 text-slate-700">
                                        {lesson.content}
                                      </div>
                                    )}

                                    <h3
                                      className={`${BRAND_FONT} mb-3 flex items-center gap-2 text-sm font-bold text-slate-800`}
                                    >
                                      <Icon
                                        name="paperclip"
                                        className="h-4 w-4 text-teal-500"
                                      />
                                      Shared learning materials
                                    </h3>

                                    {items.length === 0 ? (
                                      <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-5 text-center text-sm text-slate-500">
                                        No files or links have been added to
                                        this lesson.
                                      </p>
                                    ) : (
                                      <div className="grid gap-2.5 md:grid-cols-2">
                                        {items.map((material) => (
                                          <div
                                            key={material.id}
                                            className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-teal-200"
                                          >
                                            <div className="flex min-w-0 items-center gap-3">
                                              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-orange-100">
                                                <Icon
                                                  name={
                                                    material.external_url
                                                      ? "link"
                                                      : "file"
                                                  }
                                                  className="h-5 w-5"
                                                />
                                              </span>
                                              <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900">
                                                  {material.title}
                                                </p>
                                                <p className="mt-0.5 truncate text-xs text-slate-500">
                                                  {material.material_type}
                                                  {material.original_filename
                                                    ? ` · ${material.original_filename}`
                                                    : ""}
                                                </p>
                                              </div>
                                            </div>

                                            {material.external_url ? (
                                              <a
                                                href={material.external_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
                                              >
                                                <Icon
                                                  name="link"
                                                  className="h-3.5 w-3.5"
                                                />
                                                Open link
                                              </a>
                                            ) : (
                                              <button
                                                onClick={() =>
                                                  void downloadMaterial(
                                                    material
                                                  )
                                                }
                                                disabled={
                                                  busyMaterial === material.id
                                                }
                                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-700 disabled:opacity-50"
                                              >
                                                <Icon
                                                  name="download"
                                                  className="h-3.5 w-3.5"
                                                />
                                                {busyMaterial === material.id
                                                  ? "Downloading..."
                                                  : "Download"}
                                              </button>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </article>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                )}

                {/* VOCABULARY — flip cards */}
                {tab === "vocabulary" && (
                  <>
                    {shownVocabulary.length === 0 ? (
                      <Empty
                        icon="vocab"
                        text={
                          q
                            ? "No words match your search."
                            : "No active vocabulary entries are available yet."
                        }
                      />
                    ) : (
                      <>
                        <p className="mb-4 flex items-center gap-2 text-xs font-semibold text-slate-500">
                          <Icon name="flip" className="h-4 w-4 text-orange-500" />
                          Tap a card to see the meaning, example and synonyms.
                        </p>

                        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                          {shownVocabulary.map((item) => (
                            <div
                              key={item.id}
                              className={`se-scene h-64 ${
                                flipped[item.id] ? "se-flip" : ""
                              }`}
                            >
                              <div className="se-inner">
                                {/* Front */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFlipped((c) => ({
                                      ...c,
                                      [item.id]: !c[item.id],
                                    }))
                                  }
                                  aria-label={`Show meaning of ${item.word}`}
                                  className="se-face flex flex-col justify-between overflow-hidden rounded-3xl border border-orange-100 bg-gradient-to-br from-white via-orange-50/50 to-teal-50 p-6 text-left shadow-[0_18px_40px_-26px_rgba(234,88,12,0.45)]"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <Level value={item.difficulty} />
                                    {item.is_word_of_the_day && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                                        <Icon
                                          name="star"
                                          className="h-3 w-3"
                                        />
                                        WORD OF THE DAY
                                      </span>
                                    )}
                                  </div>

                                  <div>
                                    <h2
                                      className={`${BRAND_FONT} break-words text-3xl font-extrabold tracking-[-0.04em] text-slate-900`}
                                    >
                                      {item.word}
                                    </h2>
                                    {item.pronunciation && (
                                      <p className="mt-1 text-sm italic text-slate-500">
                                        {item.pronunciation}
                                      </p>
                                    )}
                                  </div>

                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600">
                                    <Icon name="flip" className="h-4 w-4" />
                                    Tap to flip
                                  </span>
                                </button>

                                {/* Back */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFlipped((c) => ({
                                      ...c,
                                      [item.id]: !c[item.id],
                                    }))
                                  }
                                  aria-label={`Show word ${item.word}`}
                                  className="se-face se-back flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-[#053f3c] via-[#0f766e] to-[#2dd4bf] p-6 text-left text-white shadow-[0_22px_44px_-24px_rgba(15,118,110,0.8)]"
                                >
                                  <p className="text-[10px] font-bold tracking-[0.18em] text-emerald-200">
                                    MEANING
                                  </p>
                                  <div className="mt-2 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                                    <p className="text-sm leading-relaxed">
                                      {item.meaning}
                                    </p>
                                    {item.example_sentence && (
                                      <p className="rounded-xl bg-white/10 p-3 text-xs italic leading-relaxed ring-1 ring-white/15">
                                        <strong className="not-italic">
                                          Example:
                                        </strong>{" "}
                                        {item.example_sentence}
                                      </p>
                                    )}
                                    {item.synonyms && (
                                      <p className="text-xs text-teal-100">
                                        <strong className="text-white">
                                          Synonyms:
                                        </strong>{" "}
                                        {item.synonyms}
                                      </p>
                                    )}
                                  </div>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}

                {/* ASSIGNMENTS — deadline cards */}
                {tab === "assignments" && (
                  <div className="space-y-5">
                    {shownAssignments.length === 0 ? (
                      <Empty
                        icon="clipboard"
                        text={
                          q
                            ? "No assignments match your search."
                            : "No published practice assignments are available for your batch."
                        }
                      />
                    ) : (
                      shownAssignments.map((assignment) => {
                        const file = submissionFiles[assignment.id];
                        const due = dueInfo(assignment.due_at);

                        return (
                          <article
                            key={assignment.id}
                            className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_18px_40px_-30px_rgba(15,118,110,0.4)] transition duration-300 hover:border-teal-200"
                          >
                            <div className="grid sm:grid-cols-[120px_1fr]">
                              {/* Date block */}
                              <div className="flex items-center gap-4 bg-gradient-to-br from-[#053f3c] via-[#0f766e] to-[#2dd4bf] p-5 text-white sm:flex-col sm:justify-center sm:gap-1 sm:text-center">
                                <p className="text-[10px] font-bold tracking-[0.18em] text-emerald-200">
                                  DEADLINE
                                </p>
                                <p
                                  className={`${BRAND_FONT} text-4xl font-extrabold leading-none tracking-[-0.05em]`}
                                >
                                  {due.day}
                                </p>
                                <p className="text-sm font-bold tracking-widest text-teal-100">
                                  {due.month}
                                </p>
                              </div>

                              <div className="p-5 sm:p-6">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold tracking-wide text-rose-700 ring-1 ring-rose-100">
                                        {assignment.assignment_type}
                                      </span>
                                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                                        <Icon
                                          name="marks"
                                          className="h-3.5 w-3.5"
                                        />
                                        {assignment.max_marks} marks
                                      </span>
                                    </div>
                                    <h2
                                      className={`${BRAND_FONT} mt-2.5 text-lg font-bold tracking-[-0.02em] text-slate-900`}
                                    >
                                      {assignment.title}
                                    </h2>
                                  </div>

                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 ${due.tone}`}
                                  >
                                    <Icon name="clock" className="h-3.5 w-3.5" />
                                    {due.label}
                                  </span>
                                </div>

                                <p className="mt-2 text-xs text-slate-400">
                                  DUE: {formatDate(assignment.due_at)}
                                </p>

                                {assignment.description && (
                                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                                    {assignment.description}
                                  </p>
                                )}

                                {assignment.instructions && (
                                  <div className="mt-4 rounded-2xl border border-amber-100 bg-amber-50/60 p-4 text-sm text-slate-700">
                                    <strong className="text-slate-900">
                                      Instructions
                                    </strong>
                                    <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">
                                      {assignment.instructions}
                                    </p>
                                  </div>
                                )}

                                {/* Submission */}
                                <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4">
                                  <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-slate-500">
                                    <Icon
                                      name="send"
                                      className="h-4 w-4 text-emerald-600"
                                    />
                                    YOUR SUBMISSION
                                  </p>

                                  <textarea
                                    value={submissionText[assignment.id] || ""}
                                    onChange={(event) =>
                                      setSubmissionText((current) => ({
                                        ...current,
                                        [assignment.id]: event.target.value,
                                      }))
                                    }
                                    rows={3}
                                    placeholder="Write your answer or speaking-practice details..."
                                    className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
                                  />

                                  <label className="flex cursor-pointer flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm text-slate-600 transition hover:border-teal-400 hover:bg-teal-50/30">
                                    <Icon
                                      name="paperclip"
                                      className="h-4 w-4 text-teal-500"
                                    />
                                    <span className="font-semibold text-slate-700">
                                      {file
                                        ? file.name
                                        : "Attach a file (optional)"}
                                    </span>
                                    <span className="text-xs text-slate-400">
                                      PDF, DOC, PPT, audio or video
                                    </span>
                                    <input
                                      type="file"
                                      accept=".pdf,.ppt,.pptx,.doc,.docx,.txt,.mp3,.wav,.m4a,.ogg,.webm,.mp4"
                                      onChange={(event) =>
                                        setSubmissionFiles((current) => ({
                                          ...current,
                                          [assignment.id]:
                                            event.target.files?.[0] || null,
                                        }))
                                      }
                                      className="sr-only"
                                    />
                                  </label>

                                  <div>
                                    <button
                                      onClick={() =>
                                        void submitAssignment(assignment.id)
                                      }
                                      disabled={submitting === assignment.id}
                                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-500/30 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
                                    >
                                      <Icon name="send" className="h-4 w-4" />
                                      {submitting === assignment.id
                                        ? "Submitting..."
                                        : "Submit assignment"}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <p className="pb-2 pt-8 text-center text-xs font-medium text-slate-400">
          Knowletive · Student Spoken English Learning
        </p>
      </div>
    </main>
  );
}

function Empty({ text, icon }: { text: string; icon: IconName }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-teal-200 bg-white/70 px-6 py-16 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-lg shadow-teal-700/30">
        <Icon name={icon} className="h-7 w-7" />
      </div>
      <p className="mx-auto mt-4 max-w-sm text-sm text-slate-500">{text}</p>
    </div>
  );
}

function Level({ value }: { value: string }) {
  const tone =
    value === "BEGINNER"
      ? { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" }
      : value === "INTERMEDIATE"
        ? { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" }
        : value === "ADVANCED"
          ? { pill: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" }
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