"use client";

import { useCallback, useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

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
  batch_id: string;
  student_name?: string;
  student_profile_pic_url?: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  batch_name?: string;
  faculty_name?: string;
  category: string;
  subject: string;
  description: string;
  status: IssueStatus;
  priority: string;
  created_at: string;
  updated_at: string;
  messages?: IssueMessage[];
};

const statuses: IssueStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
];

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

const STATUS_DOT: Record<string, string> = {
  OPEN: "bg-amber-500",
  IN_PROGRESS: "bg-blue-500",
  RESOLVED: "bg-emerald-500",
  CLOSED: "bg-slate-400",
};

const STATUS_ACTIVE: Record<string, string> = {
  OPEN: "border-amber-500 bg-amber-50 text-amber-800 ring-4 ring-amber-100",
  IN_PROGRESS: "border-blue-500 bg-blue-50 text-blue-800 ring-4 ring-blue-100",
  RESOLVED: "border-emerald-500 bg-emerald-50 text-emerald-800 ring-4 ring-emerald-100",
  CLOSED: "border-slate-500 bg-slate-100 text-slate-800 ring-4 ring-slate-200",
};

const CATEGORY_TILE: Record<string, string> = {
  ACADEMIC: "bg-blue-50 text-blue-600 ring-blue-100",
  ATTENDANCE: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  ASSIGNMENT: "bg-violet-50 text-violet-600 ring-violet-100",
  TECHNICAL: "bg-amber-50 text-amber-600 ring-amber-100",
  FACULTY: "bg-indigo-50 text-indigo-600 ring-indigo-100",
  OTHER: "bg-slate-100 text-slate-600 ring-slate-200",
};

function CategoryIcon({
  category,
  className = "h-4 w-4",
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

function getRoleLabel(role?: string) {
  if (!role) return "USER";

  return role
    .replaceAll("_", " ")
    .toUpperCase();
}

function getRoleBadgeStyle(role?: string) {
  const normalizedRole = (role || "").toUpperCase();

  if (normalizedRole.includes("STUDENT")) {
    return "text-slate-500";
  }

  if (normalizedRole.includes("SUPER_ADMIN")) {
    return "text-blue-700";
  }

  if (normalizedRole.includes("ADMIN")) {
    return "text-purple-700";
  }

  if (normalizedRole.includes("FACULTY")) {
    return "text-blue-700";
  }

  return "text-slate-500";
}

export default function FacultyIssuesPage() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [reply, setReply] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadIssues = useCallback(async () => {
    try {
      setError("");

      const query = new URLSearchParams({
        page: "1",
        page_size: "100",
      });

      if (statusFilter !== "ALL") {
        query.set("status", statusFilter);
      }

      const response = await fetch(
        `/api/student-issues?${query.toString()}`,
        { cache: "no-store" }
      );

      const data = await readResponse<{
        items: Issue[];
        total: number;
      }>(response);

      setIssues(data.items || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load student issues."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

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

  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedIssue || !reply.trim()) return;

    setSending(true);
    setError("");
    setSuccess("");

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
      setSuccess("Your response has been sent to the student.");

      await openIssue(selectedIssue.id);
      await loadIssues();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send response."
      );
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async (newStatus: IssueStatus) => {
    if (!selectedIssue || selectedIssue.status === newStatus) return;

    setUpdatingStatus(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/student-issues/${encodeURIComponent(selectedIssue.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      await readResponse<Issue>(response);

      setSuccess(`Issue status updated to ${newStatus.replace("_", " ")}.`);

      await openIssue(selectedIssue.id);
      await loadIssues();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update issue status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const counts = {
    OPEN: issues.filter((issue) => issue.status === "OPEN").length,
    IN_PROGRESS: issues.filter((issue) => issue.status === "IN_PROGRESS").length,
    RESOLVED: issues.filter((issue) => issue.status === "RESOLVED").length,
    CLOSED: issues.filter((issue) => issue.status === "CLOSED").length,
  };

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
              href="/faculty/dashboard"
              className="text-xs font-semibold text-sky-100/90 transition hover:text-white"
            >
              ← Back to Dashboard
            </Link>

            <span className="mt-4 flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10.5px] font-bold tracking-[0.18em] text-sky-100 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
              SUPPORT DESK
            </span>

            <h1 className="mt-4 text-3xl font-bold tracking-[-0.04em] sm:text-5xl">
              Faculty Issue Centre
            </h1>

            <p className="mt-3 text-sm leading-6 text-blue-100/90">
              Review student concerns, respond to queries and manage issue progress.
            </p>
          </div>

          <button
            onClick={loadIssues}
            className="relative rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
          >
            ↻ Refresh
          </button>
        </header>

        {/* STATS (overlap the hero) */}
        <div className="relative z-10 -mt-14 mb-6 grid grid-cols-2 gap-4 px-2 sm:px-6 lg:grid-cols-4">
          {[
            {
              label: "Open",
              value: counts.OPEN,
              bar: "from-amber-400 to-amber-500",
              chip: "bg-amber-50 text-amber-600 ring-amber-100",
              icon: <><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></>,
            },
            {
              label: "In Progress",
              value: counts.IN_PROGRESS,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
            },
            {
              label: "Resolved",
              value: counts.RESOLVED,
              bar: "from-emerald-400 to-emerald-600",
              chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
              icon: <><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>,
            },
            {
              label: "Closed",
              value: counts.CLOSED,
              bar: "from-slate-300 to-slate-500",
              chip: "bg-slate-100 text-slate-500 ring-slate-200",
              icon: <><rect x="4" y="11" width="16" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
            },
          ].map((item, i) => (
            <div
              key={item.label}
              style={{ animationDelay: `${i * 70}ms` }}
              className="k-rise group relative overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]"
            >
              <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${item.bar}`} />
              <div aria-hidden="true" className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${item.bar}`} />

              <div className="relative flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-slate-500">{item.label} Issues</p>
                <div className={`grid h-10 w-10 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${item.chip}`}>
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
          <div className="space-y-6 lg:col-span-2">
            {/* STUDENT ISSUES */}
            <section className={`k-rise p-5 ${CARD_CLASS}`}>
              <div className="mb-4">
                <h2 className="text-lg font-bold tracking-tight text-slate-900">Student Issues</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Issues from your assigned batches.
                </p>
              </div>

              <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1">
                {[["ALL", "All"], ...statuses.map((s) => [s, s.replace("_", " ")])].map(
                  ([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setStatusFilter(value);
                        setSelectedIssue(null);
                      }}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        statusFilter === value
                          ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25"
                          : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700"
                      }`}
                    >
                      {label.toLowerCase()}
                    </button>
                  )
                )}
              </div>

              {loading ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Loading student issues...
                </p>
              ) : issues.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-500">
                    <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>
                  </div>
                  <p className="mt-3 font-semibold text-slate-800">No issues found</p>
                  <p className="mt-2 text-sm text-slate-500">
                    Issues from your assigned batches will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {issues.map((issue) => (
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

                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                          <span
                            className={`grid h-7 w-7 place-items-center rounded-lg ring-1 ${CATEGORY_TILE[issue.category] ?? CATEGORY_TILE.OTHER}`}
                          >
                            <CategoryIcon category={issue.category} className="h-3.5 w-3.5" />
                          </span>
                          {issue.category}
                        </span>

                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            statusStyles[issue.status]
                          }`}
                        >
                          {issue.status.replace("_", " ")}
                        </span>
                      </div>

                      <p className="font-semibold text-slate-900">{issue.subject}</p>

                      <div className="mt-3 flex items-center gap-2.5">
                        <UserAvatar
                          src={issue.student_profile_pic_url ?? issue.profile_pic_url ?? issue.profile_photo_url}
                          name={issue.student_name || "?"}
                          size="xs"
                          className="shadow-sm ring-2 ring-white"
                          fallbackClassName="bg-gradient-to-br from-emerald-500 to-teal-600 text-[11px] font-bold text-white shadow-sm ring-2 ring-white"
                        />
                        <div className="min-w-0 text-xs">
                          <p className="truncate font-semibold text-slate-800">
                            {issue.student_name || "Unknown Student"}
                          </p>
                          <p className="truncate text-slate-500">
                            {issue.batch_name || "Unknown Batch"}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2 text-[11px] text-slate-400">
                        Submitted {formatDate(issue.created_at)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* RESPONSE GUIDE */}
            <section className="k-rise relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-5 text-white shadow-[0_20px_40px_-24px_rgba(29,78,216,0.7)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border border-white/15 shadow-[0_0_0_24px_rgba(255,255,255,0.05)]"
              />
              <h3 className="relative font-bold tracking-tight">
                Response guide
              </h3>

              <ul className="relative mt-3 space-y-2.5 text-xs leading-5 text-blue-100/90">
                {[
                  "Reply promptly, even to acknowledge the concern.",
                  "Set the status to In Progress while you work on it.",
                  "Mark it Resolved once the student confirms.",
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

          {/* ISSUE DETAILS */}
          <section className={`k-rise min-w-0 p-5 sm:p-7 lg:col-span-3 ${CARD_CLASS}`}>
            {!selectedIssue ? (
              <div className="flex min-h-[350px] flex-col items-center justify-center text-center">
                <div className="mb-5 grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-xl shadow-blue-600/25 ring-8 ring-blue-50">
                  <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>
                </div>

                <h2 className="text-lg font-bold tracking-tight text-slate-900">Issue Details</h2>

                <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                  Select a student issue from the list to review its details,
                  respond and update its status.
                </p>
              </div>
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <button
                      onClick={() => setSelectedIssue(null)}
                      className="mb-3 text-sm font-semibold text-blue-700 transition hover:text-blue-900"
                    >
                      ← Back to issue list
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
                      statusStyles[selectedIssue.status]
                    }`}
                  >
                    {selectedIssue.status.replace("_", " ")}
                  </span>
                </div>

                {/* progress tracker */}
                <div className="mb-5 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
                  <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Progress
                  </p>

                  <div className="flex items-start">
                    {statuses.map((step, i) => {
                      const current = statuses.indexOf(selectedIssue.status);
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

                          {i < statuses.length - 1 && (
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

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition hover:border-blue-100 hover:bg-blue-50/40">
                    <UserAvatar
                      src={selectedIssue.student_profile_pic_url ?? selectedIssue.profile_pic_url ?? selectedIssue.profile_photo_url}
                      name={selectedIssue.student_name || "?"}
                      sizeClass="h-11 w-11"
                      className="shadow-md ring-2 ring-white"
                      fallbackClassName="bg-gradient-to-br from-emerald-500 to-teal-600 text-sm font-bold text-white shadow-md ring-2 ring-white"
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Student Name
                      </p>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-800">
                        {selectedIssue.student_name || "Unknown Student"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition hover:border-blue-100 hover:bg-blue-50/40">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
                        <path d="m3 13 9 5 9-5" />
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Batch Name
                      </p>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-800">
                        {selectedIssue.batch_name || "Unknown Batch"}
                      </p>
                    </div>
                  </div>

                  {selectedIssue.faculty_name && (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition hover:border-blue-100 hover:bg-blue-50/40 sm:col-span-2">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-sm font-bold text-white shadow-md ring-2 ring-white">
                        {selectedIssue.faculty_name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                          Assigned Faculty
                        </p>
                        <p className="mt-1 truncate text-sm font-semibold text-slate-800">
                          {selectedIssue.faculty_name}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mb-5 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Student Description
                  </p>

                  <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {selectedIssue.description}
                  </p>
                </div>

                {/* status update buttons */}
                <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <p className="mb-3 text-sm font-bold tracking-tight text-slate-900">
                    Update Issue Status
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {statuses.map((status) => {
                      const active = selectedIssue.status === status;

                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => {
                            if (!active) changeStatus(status);
                          }}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                            active
                              ? STATUS_ACTIVE[status]
                              : "border-slate-200 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
                          {status.replace("_", " ")}
                        </button>
                      );
                    })}
                  </div>

                  <p className="mt-3 text-xs text-slate-500">
                    {updatingStatus ? "Updating status..." : "Changes are saved immediately."}
                  </p>
                </div>

                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-bold tracking-tight text-slate-900">Conversation</h3>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                    {selectedIssue.messages?.length || 0} messages
                  </span>
                </div>

                <div className="mb-5 max-h-[380px] space-y-4 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 bg-[radial-gradient(#dbe4f3_1px,transparent_1px)] [background-size:20px_20px] p-4">
                  {!selectedIssue.messages?.length ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No messages yet. Send the first response to the student.
                    </p>
                  ) : (
                    selectedIssue.messages.map((message) => {
                      const senderName = message.sender_name || "Unknown User";
                      const senderRole = message.sender_role || "USER";
                      const fromStudent = message.sender_role
                        ? senderRole.toUpperCase().includes("STUDENT")
                        : message.sender_id === selectedIssue.student_id;

                      return (
                        <div
                          key={message.id}
                          className={`flex items-end gap-2.5 ${fromStudent ? "flex-row" : "flex-row-reverse"}`}
                        >
                          <UserAvatar
                            src={
                              message.sender_profile_pic_url ??
                              (fromStudent
                                ? selectedIssue.student_profile_pic_url ??
                                  selectedIssue.profile_pic_url ??
                                  selectedIssue.profile_photo_url
                                : null)
                            }
                            name={senderName}
                            size="md"
                            className="shadow-md ring-2 ring-white"
                            fallbackClassName={`font-bold text-white shadow-md ring-2 ring-white ${
                              fromStudent
                                ? "bg-gradient-to-br from-emerald-500 to-teal-600"
                                : "bg-gradient-to-br from-blue-500 to-blue-700"
                            }`}
                          />

                          <div
                            className={`max-w-[85%] rounded-2xl p-3.5 shadow-sm sm:max-w-[75%] ${
                              fromStudent
                                ? "rounded-bl-md border border-slate-200 bg-white"
                                : "rounded-br-md bg-gradient-to-br from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-600/20"
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold">
                                {senderName}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                  fromStudent
                                    ? `bg-slate-100 ${getRoleBadgeStyle(senderRole)}`
                                    : "bg-white/20 text-white"
                                }`}
                              >
                                {getRoleLabel(senderRole)}
                              </span>
                            </div>

                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                              {message.message}
                            </p>

                            <p
                              className={`mt-2 text-right text-[11px] ${
                                fromStudent ? "text-slate-400" : "text-blue-100"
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
                      Reply to Student
                    </label>

                    <textarea
                      required
                      maxLength={5000}
                      rows={4}
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder="Write your response to the student..."
                      className={`${INPUT_CLASS} resize-y`}
                    />

                    <button
                      type="submit"
                      disabled={sending || !reply.trim()}
                      className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                    >
                      {sending ? "Sending..." : "Send Response"}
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