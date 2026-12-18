"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface EmailKPIs {
  total_emails: number;
  sent_emails: number;
  delivered_emails: number;
  opened_emails: number;
  failed_emails: number;
  pending_emails: number;
  attendance_notifications: number;
  notice_notifications: number;
  low_attendance_warnings: number;
  weekly_summary_notifications: number;
  daily_sent_today: number;
  daily_send_limit: number;
}

interface EmailLogItem {
  id: string;
  recipient_student_id: string | null;
  recipient_student_code: string | null;
  recipient_name: string;
  recipient_email: string;
  batch_id: string | null;
  batch_name: string | null;
  notification_type: string;
  subject: string;
  status: string;
  provider: string;
  provider_message_id: string | null;
  retry_count: number;
  max_retries: number;
  last_event: string | null;
  error_message: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  created_at: string;
}

interface EmailEvent {
  id: string;
  event_type: string;
  provider_message_id: string | null;
  reason: string | null;
  occurred_at: string;
}

interface EmailLogDetail extends EmailLogItem {
  html_body: string;
  text_body: string | null;
  reference_type: string | null;
  reference_id: string | null;
  events: EmailEvent[];
}

interface BatchOption {
  id: string;
  name: string;
  code: string | null;
}

interface HistoryResponse {
  kpis: EmailKPIs;
  items: EmailLogItem[];
  total: number;
  page: number;
  page_size: number;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.message;
    throw new Error(typeof detail === "string" ? detail : "Request failed.");
  }
  return data as T;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function typeBadge(type: string) {
  const map: Record<string, { label: string; cls: string }> = {
    ATTENDANCE_ABSENT: {
      label: "Absence Alert",
      cls: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
    },
    NOTICE: {
      label: "Notice",
      cls: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
    },
    LOW_ATTENDANCE: {
      label: "Low Attendance",
      cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
    },
    WEEKLY_SUMMARY: {
      label: "Weekly Summary",
      cls: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200",
    },
    TEST: {
      label: "Config Test",
      cls: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
    },
  };
  return map[type] || {
    label: type,
    cls: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
  };
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    DELIVERED: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    OPENED: "bg-teal-50 text-teal-700 ring-1 ring-teal-200",
    CLICKED: "bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200",
    SENT: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
    PENDING: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    RETRYING: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    QUEUED_QUOTA: "bg-violet-50 text-violet-700 ring-1 ring-violet-200",
    FAILED: "bg-red-50 text-red-700 ring-1 ring-red-200",
    BOUNCED: "bg-red-50 text-red-700 ring-1 ring-red-200",
    BLOCKED: "bg-red-50 text-red-700 ring-1 ring-red-200",
  };
  return map[status] || "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
}

export default function EmailNotificationsHistoryClient() {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingQueue, setProcessingQueue] = useState(false);
  const [sendingWeekly, setSendingWeekly] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [batchId, setBatchId] = useState("");
  const [notificationType, setNotificationType] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  const [detail, setDetail] = useState<EmailLogDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [weeklyBatchId, setWeeklyBatchId] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const buildHistoryUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("page_size", "20");
    if (search.trim()) params.set("search", search.trim());
    if (batchId) params.set("batch_id", batchId);
    if (notificationType) params.set("notification_type", notificationType);
    if (statusFilter) params.set("status", statusFilter);
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    return `/api/email/notifications?${params.toString()}`;
  }, [batchId, endDate, notificationType, page, search, startDate, statusFilter]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await requestJson<HistoryResponse>(buildHistoryUrl());
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load email history."
      );
    } finally {
      setLoading(false);
    }
  }, [buildHistoryUrl]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const opts = await requestJson<{ batches: BatchOption[] }>(
          "/api/email/notifications/filter-options"
        );
        if (active) setBatches(opts.batches || []);
      } catch {
        // Ignore secondary filter failure
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await requestJson<HistoryResponse>(buildHistoryUrl());
        if (active) {
          setData(res);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load email history."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [buildHistoryUrl]);

  async function handleRetry(id: string) {
    if (retryingId) return;
    setRetryingId(id);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/email/notifications/${id}/retry`, {
        method: "POST",
      });
      setNotice("Email retry processed.");
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retry failed.");
    } finally {
      setRetryingId(null);
    }
  }

  async function handleProcessQueue() {
    if (processingQueue) return;
    setProcessingQueue(true);
    setError("");
    setNotice("");
    try {
      const res = await requestJson<{ message: string }>("/api/email/queue/process", {
        method: "POST",
      });
      setNotice(res.message);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process queue.");
    } finally {
      setProcessingQueue(false);
    }
  }

  async function handleSendWeeklySummary() {
    if (sendingWeekly) return;
    const confirmed = window.confirm(
      weeklyBatchId
        ? "Queue and send Weekly Attendance Summary emails for students in the selected batch?"
        : "Queue and send Weekly Attendance Summary emails for students across ALL active batches?"
    );
    if (!confirmed) return;

    setSendingWeekly(true);
    setError("");
    setNotice("");
    try {
      const res = await requestJson<{ message: string; queued_count: number }>(
        "/api/email/weekly-summary/send",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batch_id: weeklyBatchId || null,
          }),
        }
      );
      setNotice(res.message);
      await loadHistory();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to queue weekly summaries."
      );
    } finally {
      setSendingWeekly(false);
    }
  }

  async function openDetail(id: string) {
    setDetailLoading(true);
    setError("");
    try {
      const item = await requestJson<EmailLogDetail>(
        `/api/email/notifications/${id}`
      );
      setDetail(item);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load email detail."
      );
    } finally {
      setDetailLoading(false);
    }
  }

  const kpis = data?.kpis;
  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / 20));
  const fieldClass =
    "rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white";

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {notice}
        </div>
      )}

      {/* KPI Summary Grid */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        {[
          { label: "Total Emails", value: kpis?.total_emails ?? 0, tone: "text-slate-900" },
          { label: "Sent", value: kpis?.sent_emails ?? 0, tone: "text-blue-700" },
          { label: "Delivered", value: kpis?.delivered_emails ?? 0, tone: "text-emerald-700" },
          { label: "Failed / Bounced", value: kpis?.failed_emails ?? 0, tone: "text-red-700" },
          { label: "Pending / Queued", value: kpis?.pending_emails ?? 0, tone: "text-amber-700" },
          { label: "Absence Alerts", value: kpis?.attendance_notifications ?? 0, tone: "text-rose-700" },
          { label: "Notices", value: kpis?.notice_notifications ?? 0, tone: "text-indigo-700" },
          { label: "Low Att Warnings", value: kpis?.low_attendance_warnings ?? 0, tone: "text-orange-700" },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {card.label}
            </p>
            <p className={`mt-2 text-2xl font-bold ${card.tone}`}>
              {card.value}
            </p>
          </div>
        ))}
      </section>

      {/* Quota + Weekly Summary Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Daily Brevo Quota Usage
            </p>
            <p className="mt-1 text-sm font-bold text-slate-800">
              {kpis?.daily_sent_today ?? 0} / {kpis?.daily_send_limit ?? 300} emails sent today
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleProcessQueue()}
            disabled={processingQueue}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700 disabled:opacity-50"
          >
            {processingQueue ? "Processing..." : "Process Pending Queue"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={weeklyBatchId}
            onChange={(e) => setWeeklyBatchId(e.target.value)}
            className={fieldClass}
            aria-label="Weekly summary batch target"
          >
            <option value="">All Active Batches</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleSendWeeklySummary()}
            disabled={sendingWeekly}
            className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
          >
            {sendingWeekly ? "Queuing..." : "Send Weekly Attendance Summary"}
          </button>

          <Link
            href="/super-admin/settings/email"
            className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
          >
            Brevo Settings
          </Link>
        </div>
      </section>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 md:grid-cols-6">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search student, email, subject..."
            className={fieldClass + " md:col-span-2"}
          />

          <select
            value={batchId}
            onChange={(e) => {
              setBatchId(e.target.value);
              setPage(1);
            }}
            className={fieldClass}
          >
            <option value="">All Batches</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={notificationType}
            onChange={(e) => {
              setNotificationType(e.target.value);
              setPage(1);
            }}
            className={fieldClass}
          >
            <option value="">All Types</option>
            <option value="ATTENDANCE_ABSENT">Absence Alert</option>
            <option value="NOTICE">Notice</option>
            <option value="LOW_ATTENDANCE">Low Attendance</option>
            <option value="WEEKLY_SUMMARY">Weekly Summary</option>
            <option value="TEST">Config Test</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={fieldClass}
          >
            <option value="">All Statuses</option>
            <option value="PENDING_ALL">Pending / Retrying / Quota</option>
            <option value="SENT">Sent (API Accepted)</option>
            <option value="DELIVERED">Delivered</option>
            <option value="OPENED">Opened</option>
            <option value="CLICKED">Clicked</option>
            <option value="FAILED_ALL">Failed / Bounced / Blocked</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className={fieldClass + " w-full min-w-0"}
              title="From date"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className={fieldClass + " w-full min-w-0"}
              title="To date"
            />
          </div>
        </div>
      </section>

      {/* Logs Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3.5">Recipient</th>
                <th className="px-4 py-3.5">Type</th>
                <th className="px-4 py-3.5">Subject</th>
                <th className="px-4 py-3.5">Batch</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5">Delivery Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Loading email notification history...
                  </td>
                </tr>
              ) : !data?.items?.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No email notification records match your filters yet.
                  </td>
                </tr>
              ) : (
                data.items.map((item) => {
                  const badge = typeBadge(item.notification_type);
                  const canRetry = !["SENT", "DELIVERED", "OPENED", "CLICKED"].includes(
                    item.status
                  );

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">
                          {item.recipient_name}
                          {item.recipient_student_code && (
                            <span className="ml-1.5 text-xs font-medium text-slate-400">
                              ({item.recipient_student_code})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.recipient_email}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="max-w-[280px] px-4 py-3.5">
                        <div className="truncate font-medium text-slate-800">
                          {item.subject}
                        </div>
                        {item.error_message && (
                          <div className="mt-0.5 truncate text-xs text-red-600">
                            {item.error_message}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs font-medium text-slate-600">
                        {item.batch_name || "—"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                        {formatDateTime(item.sent_at || item.created_at)}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadge(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                        {item.retry_count > 0 && (
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            retries: {item.retry_count}
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openDetail(item.id)}
                            disabled={detailLoading}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            View
                          </button>
                          {canRetry && (
                            <button
                              type="button"
                              onClick={() => void handleRetry(item.id)}
                              disabled={retryingId === item.id}
                              className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              {retryingId === item.id ? "..." : "Retry"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>
            Showing page {page} of {totalPages} ({data?.total ?? 0} total logs)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Email Detail Modal */}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {detail.subject}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  To: {detail.recipient_name} &lt;{detail.recipient_email}&gt; &bull; Status:{" "}
                  <strong>{detail.status}</strong>
                  {detail.provider_message_id && (
                    <> &bull; Brevo ID: {detail.provider_message_id}</>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            {detail.error_message && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                Error: {detail.error_message}
              </div>
            )}

            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Email Preview
              </p>
              <iframe
                title="Email HTML preview"
                sandbox=""
                srcDoc={detail.html_body}
                className="h-80 w-full rounded-xl border border-slate-200 bg-[#f3f6fc]"
              />
            </div>

            <div className="mt-5">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Delivery &amp; Webhook Timeline ({detail.events.length})
              </p>
              {detail.events.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No delivery events recorded yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detail.events.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800">
                          {ev.event_type}
                        </span>
                        {ev.reason && (
                          <span className="ml-2 text-slate-600">
                            — {ev.reason}
                          </span>
                        )}
                      </div>
                      <span className="whitespace-nowrap text-slate-400">
                        {formatDateTime(ev.occurred_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
