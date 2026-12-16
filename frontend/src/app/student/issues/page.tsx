"use client";

import { useCallback, useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useStudentProfile } from "@/components/student/StudentProfileContext";

type IssueStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";

type IssueMessage = {
  id: string;
  issue_id: string;
  sender_id: string;
  sender_name?: string;
  sender_role?: string;
  sender_profile_pic_url?: string | null;
  message: string;
  created_at: string;
};

type Issue = {
  id: string;
  student_id: string;
  student_profile_pic_url?: string | null;
  batch_id: string;
  category: string;
  subject: string;
  description: string;
  status: IssueStatus;
  priority: string;
  created_at: string;
  updated_at: string;
  messages?: IssueMessage[];
};

const categories = [
  "ACADEMIC",
  "ATTENDANCE",
  "ASSIGNMENT",
  "TECHNICAL",
  "FACULTY",
  "OTHER",
];

const STEPS: IssueStatus[] = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

const CATEGORY_META: Record<string, { tile: string; active: string }> = {
  ACADEMIC: {
    tile: "bg-blue-50 text-blue-600 ring-blue-100",
    active: "border-blue-500 bg-blue-50/70 ring-4 ring-blue-100",
  },
  ATTENDANCE: {
    tile: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    active: "border-emerald-500 bg-emerald-50/70 ring-4 ring-emerald-100",
  },
  ASSIGNMENT: {
    tile: "bg-violet-50 text-violet-600 ring-violet-100",
    active: "border-violet-500 bg-violet-50/70 ring-4 ring-violet-100",
  },
  TECHNICAL: {
    tile: "bg-amber-50 text-amber-600 ring-amber-100",
    active: "border-amber-500 bg-amber-50/70 ring-4 ring-amber-100",
  },
  FACULTY: {
    tile: "bg-indigo-50 text-indigo-600 ring-indigo-100",
    active: "border-indigo-500 bg-indigo-50/70 ring-4 ring-indigo-100",
  },
  OTHER: {
    tile: "bg-slate-100 text-slate-600 ring-slate-200",
    active: "border-slate-500 bg-slate-50 ring-4 ring-slate-200",
  },
};

function CategoryIcon({
  category,
  className = "h-5 w-5",
}: {
  category: string;
  className?: string;
}) {
  const paths: Record<string, React.ReactNode> = {
    ACADEMIC: (
      <>
        <path d="m2 8 10-5 10 5-10 5L2 8Z" />
        <path d="M6 10v6c3.5 3 8.5 3 12 0v-6" />
      </>
    ),
    ATTENDANCE: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18M9 15l2 2 4-4" />
      </>
    ),
    ASSIGNMENT: (
      <>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
        <path d="M14 3v5h5M9 13h6M9 17h6" />
      </>
    ),
    TECHNICAL: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
    FACULTY: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
      </>
    ),
    OTHER: (
      <>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </>
    ),
  };

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[category] ?? paths.OTHER}
    </svg>
  );
}

const statusStyles: Record<string, string> = {
  OPEN: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  IN_PROGRESS: "bg-blue-50 text-blue-800 ring-1 ring-blue-200",
  RESOLVED: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200",
  CLOSED: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
};

const statusAccent: Record<string, string> = {
  OPEN: "from-amber-400 to-orange-400",
  IN_PROGRESS: "from-blue-500 to-sky-400",
  RESOLVED: "from-emerald-400 to-teal-400",
  CLOSED: "from-slate-300 to-slate-400",
};

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

const CARD_CLASS =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]";

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || "Something went wrong.");
  }

  return data as T;
}

export default function StudentIssuesPage() {
  const studentProfile = useStudentProfile();
  const profilePhotoUrl = studentProfile?.profilePhotoUrl ?? null;
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [category, setCategory] = useState("ACADEMIC");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [reply, setReply] = useState("");
  const [filter, setFilter] = useState<"ALL" | IssueStatus>("ALL");

  const loadIssues = useCallback(async () => {
    try {
      setError("");

      const response = await fetch(
        "/api/student-issues?page=1&page_size=100",
        { cache: "no-store" }
      );

      const data = await readResponse<{
        items: Issue[];
        total: number;
      }>(response);

      setIssues(data.items || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load issues."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const openIssue = async (issueId: string) => {
    try {
      setError("");

      const response = await fetch(
        `/api/student-issues/${encodeURIComponent(issueId)}`,
        { cache: "no-store" }
      );

      const data = await readResponse<Issue>(response);
      setSelectedIssue(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to open issue."
      );
    }
  };

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const submitIssue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/student-issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subject,
          description,
        }),
      });

      const created = await readResponse<Issue>(response);

      setSubject("");
      setDescription("");
      setSuccess("Your issue has been submitted successfully.");

      await loadIssues();
      await openIssue(created.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit issue."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedIssue || !reply.trim()) return;

    setSendingMessage(true);
    setError("");

    try {
      const response = await fetch(
        `/api/student-issues/${encodeURIComponent(selectedIssue.id)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: reply.trim() }),
        }
      );

      await readResponse<IssueMessage>(response);
      setReply("");
      await openIssue(selectedIssue.id);
      await loadIssues();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setSendingMessage(false);
    }
  };

  const statusCounts = {
    OPEN: issues.filter((issue) => issue.status === "OPEN").length,
    IN_PROGRESS: issues.filter((issue) => issue.status === "IN_PROGRESS").length,
    RESOLVED: issues.filter((issue) => issue.status === "RESOLVED").length,
  };

  const closedCount = issues.filter((issue) => issue.status === "CLOSED").length;

  const visibleIssues =
    filter === "ALL"
      ? issues
      : issues.filter((issue) => issue.status === filter);

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] px-4 py-6 text-[#17243a] antialiased sm:px-6">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>

      <div className="mx-auto max-w-7xl">
        {/* HERO */}
        <header className="k-rise relative flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 pb-24 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-10 sm:pb-28">
          <div aria-hidden="true" className="pointer-events-none absolute -left-10 bottom-0 h-56 w-56 rounded-full bg-violet-400/30 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-sky-300/30 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]" />
          <svg className="pointer-events-none absolute -bottom-8 right-28 hidden h-64 w-64 -rotate-6 text-white/10 md:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={0.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>

          <div className="relative max-w-2xl">
            <Link
              href="/student/dashboard"
              className="text-xs font-semibold text-sky-100/90 transition hover:text-white"
            >
              ← Back to Dashboard
            </Link>

            <span className="mt-4 flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10.5px] font-bold tracking-[0.18em] text-sky-100 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
              SUPPORT CENTRE
            </span>

            <h1 className="mt-4 text-3xl font-bold tracking-[-0.04em] sm:text-5xl">
              Student Issue Centre
            </h1>

            <p className="mt-3 text-sm leading-6 text-blue-100/90">
              Submit concerns, track progress and communicate with faculty.
            </p>
          </div>

          <button
            onClick={() => {
              setSelectedIssue(null);
              setSuccess("");
              setError("");
            }}
            className="relative rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:bg-blue-50"
          >
            + Report New Issue
          </button>
        </header>

        {/* STATS (overlap the hero) */}
        <div className="relative z-10 -mt-14 mb-6 grid grid-cols-1 gap-4 px-2 sm:grid-cols-3 sm:px-6">
          {[
            {
              label: "Open Issues",
              value: statusCounts.OPEN,
              bar: "from-amber-400 to-amber-500",
              chip: "bg-amber-50 text-amber-600 ring-amber-100",
              icon: <><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></>,
            },
            {
              label: "In Progress",
              value: statusCounts.IN_PROGRESS,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
            },
            {
              label: "Resolved",
              value: statusCounts.RESOLVED,
              bar: "from-emerald-400 to-emerald-600",
              chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
              icon: <><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>,
            },
          ].map((item, i) => (
            <div
              key={item.label}
              style={{ animationDelay: `${i * 70}ms` }}
              className="k-rise group relative overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]"
            >
              <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${item.bar}`} />
              <div aria-hidden="true" className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${item.bar}`} />

              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-500">{item.label}</p>
                <div className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${item.chip}`}>
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {item.icon}
                  </svg>
                </div>
              </div>

              <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">
                {loading ? "—" : item.value}
              </p>
            </div>
          ))}
        </div>

        {error && (
          <div className="k-fade mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700 shadow-sm">
            {error}
          </div>
        )}

        {success && (
          <div className="k-fade mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700 shadow-sm">
            {success}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* MY ISSUES */}
          <div className="space-y-6 lg:col-span-2">
          <section className={`k-rise p-5 ${CARD_CLASS}`}>
            <div className="mb-5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">My Issues</h2>
                <p className="mt-0.5 text-xs text-slate-500">Select one to view the conversation.</p>
              </div>
              <button
                onClick={loadIssues}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-blue-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50"
              >
                ↻ Refresh
              </button>
            </div>

            <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {(
                [
                  ["ALL", "All", issues.length],
                  ["OPEN", "Open", statusCounts.OPEN],
                  ["IN_PROGRESS", "In progress", statusCounts.IN_PROGRESS],
                  ["RESOLVED", "Resolved", statusCounts.RESOLVED],
                  ["CLOSED", "Closed", closedCount],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    filter === key
                      ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700"
                  }`}
                >
                  {label}
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-bold ${
                      filter === key
                        ? "bg-white/25 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Loading your issues...
              </p>
            ) : issues.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-500">
                  <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>
                </div>
                <p className="mt-3 font-semibold text-slate-800">No issues reported yet</p>
                <p className="mt-2 text-sm text-slate-500">
                  Use Report New Issue to submit your first concern.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleIssues.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-sm text-slate-500">
                    No issues in this view.
                  </p>
                )}

                {visibleIssues.map((issue) => (
                  <button
                    key={issue.id}
                    onClick={() => openIssue(issue.id)}
                    className={`relative w-full overflow-hidden rounded-xl border p-4 pl-5 text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/40 hover:shadow-md ${
                      selectedIssue?.id === issue.id
                        ? "border-blue-500 bg-blue-50 shadow-md"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${statusAccent[issue.status] ?? statusAccent.CLOSED}`}
                    />

                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                        <span
                          className={`grid h-7 w-7 place-items-center rounded-lg ring-1 ${(CATEGORY_META[issue.category] ?? CATEGORY_META.OTHER).tile}`}
                        >
                          <CategoryIcon category={issue.category} className="h-3.5 w-3.5" />
                        </span>
                        {issue.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          statusStyles[issue.status] || "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
                        }`}
                      >
                        {issue.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="font-semibold text-slate-900">{issue.subject}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      Submitted {formatDate(issue.created_at)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* TIPS */}
          <section className="k-rise relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-5 text-white shadow-[0_20px_40px_-24px_rgba(29,78,216,0.7)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border border-white/15 shadow-[0_0_0_24px_rgba(255,255,255,0.05)]"
            />
            <h3 className="relative font-bold tracking-tight">
              Tips for a quick resolution
            </h3>

            <ul className="relative mt-3 space-y-2.5 text-xs leading-5 text-blue-100/90">
              {[
                "Pick the category that best matches your concern.",
                "Write a short, clear subject line.",
                "Explain what happened, when, and what you expected.",
              ].map((tip) => (
                <li key={tip} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white/20 text-[9px] font-bold">
                    ✓
                  </span>
                  {tip}
                </li>
              ))}
            </ul>
          </section>
          </div>

          {/* FORM / CONVERSATION */}
          <section className={`k-rise min-w-0 p-5 sm:p-7 lg:col-span-3 ${CARD_CLASS}`}>
            {!selectedIssue ? (
              <>
                <div className="mb-6 flex items-start gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/25 ring-4 ring-blue-100">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">Report an Issue</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Describe your concern clearly so the faculty team can assist you.
                    </p>
                  </div>
                </div>

                <form onSubmit={submitIssue} className="space-y-5">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Issue Category
                    </label>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {categories.map((item) => {
                        const meta = CATEGORY_META[item] ?? CATEGORY_META.OTHER;
                        const active = category === item;

                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setCategory(item)}
                            aria-pressed={active}
                            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                              active
                                ? meta.active
                                : "border-slate-200 bg-white hover:border-slate-300"
                            }`}
                          >
                            <span
                              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ring-1 ${meta.tile}`}
                            >
                              <CategoryIcon category={item} />
                            </span>
                            <span className="text-sm font-semibold text-slate-800">
                              {item.charAt(0) + item.slice(1).toLowerCase()}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Subject
                    </label>
                    <input
                      required
                      minLength={3}
                      maxLength={255}
                      value={subject}
                      onChange={(event) => setSubject(event.target.value)}
                      placeholder="Enter a short title for your issue"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Description
                    </label>
                    <textarea
                      required
                      minLength={10}
                      maxLength={5000}
                      rows={6}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="Explain your issue in detail..."
                      className={`${INPUT_CLASS} resize-y`}
                    />
                    <p className="mt-2 text-right text-xs text-slate-400">
                      {description.length}/5000
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-3 font-semibold text-white shadow-md shadow-blue-600/25 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 sm:w-auto"
                  >
                    {submitting ? "Submitting..." : "Submit Issue"}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <button
                      onClick={() => setSelectedIssue(null)}
                      className="mb-3 text-sm font-semibold text-blue-700 transition hover:text-blue-900"
                    >
                      ← Back to issue form
                    </button>
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">
                      {selectedIssue.subject}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedIssue.category} · {formatDate(selectedIssue.created_at)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                      statusStyles[selectedIssue.status] || "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
                    }`}
                  >
                    {selectedIssue.status.replace("_", " ")}
                  </span>
                </div>

                <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
                  <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Progress
                  </p>

                  <div className="flex items-start">
                    {STEPS.map((step, i) => {
                      const current = STEPS.indexOf(selectedIssue.status);
                      const done = i < current;
                      const active = i === current;

                      return (
                        <div
                          key={step}
                          className="flex flex-1 items-start last:flex-none"
                        >
                          <div className="flex flex-col items-center">
                            <span
                              className={`grid h-9 w-9 place-items-center rounded-full text-xs font-bold transition ${
                                done
                                  ? "bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/25"
                                  : active
                                    ? "border-2 border-blue-600 bg-white text-blue-700 ring-4 ring-blue-100"
                                    : "bg-slate-100 text-slate-400"
                              }`}
                            >
                              {done ? "✓" : i + 1}
                            </span>
                            <span
                              className={`mt-2 text-center text-[10px] font-bold uppercase tracking-wide ${
                                active
                                  ? "text-blue-700"
                                  : done
                                    ? "text-slate-700"
                                    : "text-slate-400"
                              }`}
                            >
                              {step.replace("_", " ")}
                            </span>
                          </div>

                          {i < STEPS.length - 1 && (
                            <div
                              className={`mx-2 mt-[17px] h-0.5 flex-1 rounded-full ${
                                i < current ? "bg-blue-500" : "bg-slate-200"
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mb-6 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Original Description
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {selectedIssue.description}
                  </p>
                </div>

                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-bold tracking-tight text-slate-900">Conversation</h3>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                    {selectedIssue.messages?.length || 0} messages
                  </span>
                </div>

                <div className="mb-5 max-h-[400px] space-y-4 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 bg-[radial-gradient(#dbe4f3_1px,transparent_1px)] [background-size:20px_20px] p-4">
                  {!selectedIssue.messages?.length ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No replies yet. Faculty responses will appear here.
                    </p>
                  ) : (
                    selectedIssue.messages.map((message) => {
                      const mine = message.sender_id === selectedIssue.student_id;
                      const senderName = message.sender_name || (mine ? "You" : "Faculty");
                      const senderRole = (message.sender_role || (mine ? "STUDENT" : "FACULTY"))
                        .replaceAll("_", " ")
                        .toUpperCase();
                      const senderAvatarSrc =
                        message.sender_profile_pic_url ?? (mine ? profilePhotoUrl : null);

                      return (
                        <div
                          key={message.id}
                          className={`flex items-end gap-2.5 ${mine ? "flex-row-reverse" : "flex-row"}`}
                        >
                          <UserAvatar
                            src={senderAvatarSrc}
                            name={senderName}
                            sizeClass="h-9 w-9 text-xs"
                            title={senderName}
                            className="shadow-sm ring-1 ring-slate-200/80"
                            fallbackClassName={`font-bold text-white shadow-sm ${
                              mine
                                ? "bg-gradient-to-br from-blue-600 to-blue-700"
                                : "bg-gradient-to-br from-violet-500 to-indigo-600"
                            }`}
                          />

                          <div
                            className={`max-w-[88%] rounded-2xl p-3.5 shadow-sm sm:max-w-[78%] ${
                              mine
                                ? "rounded-br-md bg-gradient-to-br from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-600/20"
                                : "rounded-bl-md border border-slate-200 bg-white"
                            }`}
                          >
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                              <div>
                                <p className={`text-xs font-bold ${
                                  mine ? "text-white" : "text-slate-800"
                                }`}>
                                  {senderName}
                                </p>
                                <p className={`mt-0.5 text-[9px] font-bold uppercase tracking-[0.12em] ${
                                  mine ? "text-blue-100" : "text-violet-600"
                                }`}>
                                  {senderRole}
                                </p>
                              </div>
                            </div>

                            <p className="whitespace-pre-wrap text-sm leading-6">
                              {message.message}
                            </p>
                            <p
                              className={`mt-2 text-right text-[11px] ${
                                mine ? "text-blue-100" : "text-slate-400"
                              }`}
                            >
                              {formatDate(message.created_at)}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {selectedIssue.status !== "CLOSED" &&
                selectedIssue.status !== "RESOLVED" ? (
                  <form onSubmit={sendReply} className="space-y-3">
                    <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                      Send a Message
                    </label>
                    <textarea
                      required
                      maxLength={5000}
                      rows={3}
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder="Write your reply..."
                      className={`${INPUT_CLASS} resize-y`}
                    />
                    <button
                      type="submit"
                      disabled={sendingMessage || !reply.trim()}
                      className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                    >
                      {sendingMessage ? "Sending..." : "Send Message"}
                    </button>
                  </form>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-600">
                    This issue is {selectedIssue.status.toLowerCase()}. New messages are unavailable.
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}