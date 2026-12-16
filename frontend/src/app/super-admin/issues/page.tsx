"use client";

import { useCallback, useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type IssueStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
type IssuePriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

type IssueMessage = {
  id: string;
  issue_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  sender_profile_pic_url?: string | null;
  message: string;
  created_at: string;
};

type Issue = {
  id: string;
  student_id: string;
  batch_id: string;
  student_name: string;
  student_profile_pic_url?: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  batch_name: string;
  faculty_name: string;
  category: string;
  subject: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  created_at: string;
  updated_at: string;
  messages?: IssueMessage[];
};

type Summary = {
  TOTAL: number;
  OPEN: number;
  IN_PROGRESS: number;
  RESOLVED: number;
  CLOSED: number;
};

const statuses: IssueStatus[] = [
  "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED",
];

const priorities: IssuePriority[] = [
  "LOW", "NORMAL", "HIGH", "URGENT",
];

const statusStyles: Record<string, string> = {
  OPEN: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  IN_PROGRESS: "bg-blue-50 text-blue-800 ring-1 ring-blue-200",
  RESOLVED: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200",
  CLOSED: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
};

const priorityStyles: Record<string, string> = {
  LOW: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
  NORMAL: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
  HIGH: "bg-orange-50 text-orange-700 ring-1 ring-orange-200",
  URGENT: "bg-red-50 text-red-700 ring-1 ring-red-200",
};

const priorityAccent: Record<string, string> = {
  LOW: "from-slate-300 to-slate-400",
  NORMAL: "from-blue-500 to-sky-400",
  HIGH: "from-orange-500 to-amber-400",
  URGENT: "from-red-500 to-rose-400",
};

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

export default function SuperAdminIssuesPage() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [summary, setSummary] = useState<Summary>({
    TOTAL: 0,
    OPEN: 0,
    IN_PROGRESS: 0,
    RESOLVED: 0,
    CLOSED: 0,
  });

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [reply, setReply] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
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
        err instanceof Error ? err.message : "Unable to load issues."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  const loadSummary = useCallback(async () => {
    try {
      const response = await fetch("/api/student-issues/summary", {
        cache: "no-store",
      });

      const data = await readResponse<Summary>(response);
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load issue summary."
      );
    }
  }, []);

  const refreshData = async () => {
    setLoading(true);
    await Promise.all([loadIssues(), loadSummary()]);
  };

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

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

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
      setSuccess("Response sent successfully.");

      await openIssue(selectedIssue.id);
      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send response."
      );
    } finally {
      setSending(false);
    }
  };

  const updateStatus = async (newStatus: IssueStatus) => {
    if (!selectedIssue || selectedIssue.status === newStatus) return;

    setUpdating(true);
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

      setSuccess(`Status updated to ${newStatus.replace("_", " ")}.`);

      await openIssue(selectedIssue.id);
      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update status."
      );
    } finally {
      setUpdating(false);
    }
  };

  const updatePriority = async (newPriority: IssuePriority) => {
    if (!selectedIssue || selectedIssue.priority === newPriority) return;

    setUpdating(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/student-issues/${encodeURIComponent(selectedIssue.id)}/priority`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ priority: newPriority }),
        }
      );

      await readResponse<Issue>(response);

      setSuccess(`Priority updated to ${newPriority}.`);

      await openIssue(selectedIssue.id);
      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update priority."
      );
    } finally {
      setUpdating(false);
    }
  };

  const categories = Array.from(
    new Set(issues.map((issue) => issue.category))
  );

  const filteredIssues =
    categoryFilter === "ALL"
      ? issues
      : issues.filter((issue) => issue.category === categoryFilter);

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] px-4 py-8 text-[#17243a] antialiased sm:px-6">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>
      <div className="mx-auto max-w-7xl">

        <div className="k-rise relative mb-7 flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]"
          />

          <div className="relative max-w-2xl">
            <Link
              href="/super-admin/dashboard"
              className="mb-3 inline-flex text-sm font-semibold text-sky-100/90 transition hover:text-white"
            >
              ← Back to Dashboard
            </Link>

            <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">
              Issue Monitoring
            </h1>

            <p className="mt-2 text-sm leading-6 text-blue-100/90">
              Monitor student concerns across all batches, manage priorities,
              review conversations and track resolution.
            </p>
          </div>

          <div className="relative rounded-2xl border border-white/15 bg-white/10 px-6 py-4 text-center backdrop-blur-sm">
            <div className="text-3xl font-bold tracking-[-0.04em]">
              {loading ? "—" : summary.OPEN}
            </div>
            <div className="mt-0.5 text-[10px] font-semibold tracking-[0.14em] text-sky-100/80">
              OPEN ISSUES
            </div>
          </div>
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

        <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            {
              label: "Total Issues",
              value: summary.TOTAL,
              bar: "from-slate-500 to-slate-700",
              chip: "bg-slate-100 text-slate-600 ring-slate-200",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1Z" /></svg>),
            },
            {
              label: "Open",
              value: summary.OPEN,
              bar: "from-amber-400 to-amber-500",
              chip: "bg-amber-50 text-amber-600 ring-amber-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></svg>),
            },
            {
              label: "In Progress",
              value: summary.IN_PROGRESS,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>),
            },
            {
              label: "Resolved",
              value: summary.RESOLVED,
              bar: "from-emerald-400 to-emerald-600",
              chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></svg>),
            },
            {
              label: "Closed",
              value: summary.CLOSED,
              bar: "from-slate-300 to-slate-500",
              chip: "bg-slate-100 text-slate-500 ring-slate-200",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>),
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
                <p className="text-[13px] font-semibold text-slate-500">{item.label}</p>
                <div className={`grid h-10 w-10 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${item.chip}`}>
                  {item.icon}
                </div>
              </div>

              <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">
                {loading ? "—" : item.value}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">

          <section className="k-rise p-5 lg:col-span-2 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">All Student Issues</h2>

              <button
                onClick={refreshData}
                disabled={loading}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-blue-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 disabled:opacity-50"
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold tracking-[0.12em] text-slate-500">
                  STATUS
                </label>

                <select
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
                    setSelectedIssue(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                >
                  <option value="ALL">All Statuses</option>
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold tracking-[0.12em] text-slate-500">
                  CATEGORY
                </label>

                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Loading issues...
              </p>
            ) : filteredIssues.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                <p className="font-semibold">No issues found</p>
                <p className="mt-2 text-sm text-slate-500">
                  Student issues will appear here.
                </p>
              </div>
            ) : (
              <div className="max-h-[750px] space-y-3 overflow-y-auto">
                {filteredIssues.map((issue) => (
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
                      className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${priorityAccent[issue.priority] ?? priorityAccent.NORMAL}`}
                    />
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                        {issue.category}
                      </span>

                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyles[issue.status]}`}
                      >
                        {issue.status.replace("_", " ")}
                      </span>
                    </div>

                    <p className="font-semibold">{issue.subject}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-1 text-[10px] font-bold ${priorityStyles[issue.priority]}`}
                      >
                        {issue.priority}
                      </span>

                      <UserAvatar
                        src={issue.student_profile_pic_url ?? issue.profile_pic_url ?? issue.profile_photo_url}
                        name={issue.student_name || "Student"}
                        sizeClass="h-5 w-5 text-[10px]"
                        fallbackClassName="bg-gradient-to-br from-emerald-500 to-teal-600 font-bold text-white"
                      />

                      <span className="text-xs text-slate-500">
                        {issue.student_name || "Unknown Student"}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-500">
                      Submitted {formatDate(issue.created_at)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="k-rise min-w-0 p-5 lg:col-span-3 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
            {!selectedIssue ? (
              <div className="flex min-h-[350px] flex-col items-center justify-center text-center">
                <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/25 ring-4 ring-blue-100">
                  <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" />
                  </svg>
                </div>

                <h2 className="text-lg font-bold tracking-tight text-slate-900">Issue Details</h2>

                <p className="mt-2 max-w-sm text-sm text-slate-500">
                  Select an issue to review student information, manage
                  priority and status, and respond.
                </p>
              </div>
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <button
                      onClick={() => setSelectedIssue(null)}
                      className="mb-3 text-sm font-semibold text-blue-700 hover:underline"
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
                    className={`rounded-full px-3 py-1.5 text-xs font-bold ${statusStyles[selectedIssue.status]}`}
                  >
                    {selectedIssue.status.replace("_", " ")}
                  </span>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                    <UserAvatar
                      src={selectedIssue.student_profile_pic_url ?? selectedIssue.profile_pic_url ?? selectedIssue.profile_photo_url}
                      name={selectedIssue.student_name || "Student"}
                      size="md"
                      fallbackClassName="bg-gradient-to-br from-emerald-500 to-teal-600 font-bold text-white"
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Student Name
                      </p>
                      <p className="mt-1 break-words text-sm font-semibold">
                        {selectedIssue.student_name || "Unknown Student"}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Batch Name
                    </p>
                    <p className="mt-2 break-words text-sm font-semibold">
                      {selectedIssue.batch_name || "Unknown Batch"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Assigned Faculty
                    </p>
                    <p className="mt-2 break-words text-sm font-semibold">
                      {selectedIssue.faculty_name || "Not Assigned"}
                    </p>
                  </div>
                </div>

                <div className="mb-5 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Student Description
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {selectedIssue.description}
                  </p>
                </div>

                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <label className="mb-2 block text-sm font-bold">
                      Update Status
                    </label>

                    <select
                      value={selectedIssue.status}
                      disabled={updating}
                      onChange={(event) =>
                        updateStatus(event.target.value as IssueStatus)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:opacity-60"
                    >
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {status.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <label className="mb-2 block text-sm font-bold">
                      Manage Priority
                    </label>

                    <select
                      value={selectedIssue.priority}
                      disabled={updating}
                      onChange={(event) =>
                        updatePriority(event.target.value as IssuePriority)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:opacity-60"
                    >
                      {priorities.map((priority) => (
                        <option key={priority} value={priority}>
                          {priority}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {updating && (
                  <p className="mb-4 text-xs text-slate-500">
                    Saving changes...
                  </p>
                )}

                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-bold">Conversation</h3>
                  <span className="text-xs text-slate-500">
                    {selectedIssue.messages?.length || 0} messages
                  </span>
                </div>

                <div className="mb-5 max-h-[350px] space-y-3 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                  {!selectedIssue.messages?.length ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No messages yet.
                    </p>
                  ) : (
                    selectedIssue.messages.map((message) => (
                      <div
                        key={message.id}
                        className={`rounded-xl border p-4 shadow-sm ${
                          message.sender_role?.toUpperCase() === "STUDENT"
                            ? "border-slate-200 bg-white"
                            : "border-blue-100 bg-blue-50/60"
                        }`}
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              src={
                                message.sender_profile_pic_url ??
                                (message.sender_role?.toUpperCase() === "STUDENT"
                                  ? selectedIssue.student_profile_pic_url ??
                                    selectedIssue.profile_pic_url ??
                                    selectedIssue.profile_photo_url
                                  : null)
                              }
                              name={message.sender_name || "U"}
                              size="sm"
                              className="shadow-sm ring-2 ring-white"
                              fallbackClassName="bg-gradient-to-br from-blue-500 to-blue-700 font-bold text-white shadow-sm ring-2 ring-white"
                            />
                            <div>
                            <p className="text-xs font-bold text-slate-800">
                              {message.sender_name || "Unknown User"}
                            </p>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                              {message.sender_role || "User"}
                            </p>
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {formatDate(message.created_at)}
                          </p>
                        </div>

                        <p className="whitespace-pre-wrap text-sm leading-6">
                          {message.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {selectedIssue.status !== "CLOSED" &&
                selectedIssue.status !== "RESOLVED" ? (
                  <form onSubmit={sendReply} className="space-y-3">
                    <label className="block text-sm font-semibold">
                      Reply to Student
                    </label>

                    <textarea
                      required
                      maxLength={5000}
                      rows={4}
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder="Write your response to the student..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 resize-y"
                    />

                    <button
                      type="submit"
                      disabled={sending || !reply.trim()}
                      className="rounded-xl px-5 py-3 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30"
                    >
                      {sending ? "Sending..." : "Send Response"}
                    </button>
                  </form>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-600">
                    This issue is {selectedIssue.status.toLowerCase()}.
                    New messages are unavailable.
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