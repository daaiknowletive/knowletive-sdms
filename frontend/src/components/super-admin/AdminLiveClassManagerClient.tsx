"use client";

import { useCallback, useEffect, useState } from "react";

interface BatchOption {
  id: string;
  name: string;
  code: string | null;
}

interface LiveClassMeeting {
  id: string;
  batch_id: string | null;
  batch_name: string | null;
  batch_code: string | null;
  title: string | null;
  description: string | null;
  meeting_url: string;
  scheduled_at: string | null;
  is_active: boolean;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

interface ManageResponse {
  items: LiveClassMeeting[];
  batches: BatchOption[];
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function validateMeetUrl(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return "Google Meet URL is required.";
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:") {
      return "Google Meet URL must start with https://.";
    }
    if (parsed.hostname.toLowerCase() !== "meet.google.com") {
      return "Enter a valid Google Meet link (for example, https://meet.google.com/abc-defg-hij).";
    }
    if (!parsed.pathname || parsed.pathname === "/") {
      return "Enter a complete Google Meet room link (for example, https://meet.google.com/abc-defg-hij).";
    }
  } catch {
    return "Enter a valid Google Meet URL.";
  }
  return null;
}

async function reqJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail;
    if (Array.isArray(detail)) {
      throw new Error(
        detail
          .map((d: { msg?: string }) => d?.msg || "")
          .filter(Boolean)
          .join(" ") || "Request failed."
      );
    }
    throw new Error(
      typeof detail === "string" ? detail : "Request failed."
    );
  }
  return data as T;
}

export default function AdminLiveClassManagerClient() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [items, setItems] = useState<LiveClassMeeting[]>([]);
  const [batches, setBatches] = useState<BatchOption[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [batchId, setBatchId] = useState("");
  const [title, setTitle] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [filterBatchId, setFilterBatchId] = useState("");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [search, setSearch] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const buildManageUrl = useCallback(() => {
    const params = new URLSearchParams();
    if (filterBatchId) params.set("batch_id", filterBatchId);
    if (filterStatus !== "ALL") params.set("status", filterStatus);
    if (search.trim()) params.set("search", search.trim());
    const qs = params.toString();
    return `/api/live-classes/manage${qs ? `?${qs}` : ""}`;
  }, [filterBatchId, filterStatus, search]);

  const refreshList = useCallback(async () => {
    const data = await reqJson<ManageResponse>(buildManageUrl());
    setItems(data.items || []);
    setBatches(data.batches || []);
  }, [buildManageUrl]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await reqJson<ManageResponse>(buildManageUrl());
        if (!active) return;
        setItems(data.items || []);
        setBatches(data.batches || []);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load Google Meet configurations."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [buildManageUrl]);

  function resetForm() {
    setEditingId(null);
    setBatchId("");
    setTitle("");
    setMeetingUrl("");
    setDescription("");
    setScheduledAt("");
    setIsActive(true);
  }

  function startEdit(item: LiveClassMeeting) {
    setEditingId(item.id);
    setBatchId(item.batch_id || "");
    setTitle(item.title || "");
    setMeetingUrl(item.meeting_url);
    setDescription(item.description || "");
    setScheduledAt(toDatetimeLocalValue(item.scheduled_at));
    setIsActive(Boolean(item.is_active));
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (!batchId) {
      setError("Please select a batch for this Google Meet link.");
      setSuccess("");
      return;
    }

    const urlErr = validateMeetUrl(meetingUrl);
    if (urlErr) {
      setError(urlErr);
      setSuccess("");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        batch_id: batchId,
        title: title.trim() || null,
        meeting_url: meetingUrl.trim(),
        description: description.trim() || null,
        scheduled_at: scheduledAt
          ? new Date(scheduledAt).toISOString()
          : null,
        is_active: isActive,
      };

      await reqJson<LiveClassMeeting>(
        editingId ? `/api/live-classes/${editingId}` : "/api/live-classes",
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      await refreshList();
      setSuccess(
        editingId
          ? "Batch Google Meet configuration updated successfully."
          : "New batch Google Meet link saved successfully."
      );
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save meeting."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(item: LiveClassMeeting) {
    if (busyId) return;
    setBusyId(item.id);
    setError("");
    setSuccess("");
    try {
      const nextState = !item.is_active;
      await reqJson(`/api/live-classes/${item.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextState }),
      });
      await refreshList();
      setSuccess(
        nextState
          ? `Meeting activated for ${item.batch_name || "batch"}.`
          : `Meeting deactivated for ${item.batch_name || "batch"}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update meeting status."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: LiveClassMeeting) {
    if (busyId) return;
    const confirmed = window.confirm(
      `Delete Google Meet link for ${item.batch_name || "this batch"}?\n\n${item.meeting_url}`
    );
    if (!confirmed) return;

    setBusyId(item.id);
    setError("");
    setSuccess("");
    try {
      await reqJson(`/api/live-classes/${item.id}`, {
        method: "DELETE",
      });
      if (editingId === item.id) resetForm();
      await refreshList();
      setSuccess("Meeting configuration deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete meeting."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopy(item: LiveClassMeeting) {
    try {
      await navigator.clipboard.writeText(item.meeting_url);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          {success}
        </div>
      )}

      {/* Create / Edit Batch Meeting Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingId
                ? "Edit Batch Google Meet Link"
                : "Add Batch Google Meet Link"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Each batch receives its own meeting link. Only students enrolled in that batch can see and join it.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            Select Batch *
            <select
              required
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className={inputClass}
            >
              <option value="">Choose a batch...</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.code ? ` (${b.code})` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Live Class Title
            <input
              type="text"
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Python Full Stack — Live Class"
              className={inputClass}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700 md:col-span-2">
            Google Meet URL *
            <input
              type="url"
              required
              value={meetingUrl}
              onChange={(e) => setMeetingUrl(e.target.value)}
              placeholder="https://meet.google.com/abc-defg-hij"
              className={inputClass}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Scheduled Date &amp; Time (Optional)
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className={inputClass}
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-slate-800">Active Status</p>
              <p className="text-xs text-slate-500">
                Activating replaces any prior active link for this batch only
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                isActive ? "bg-blue-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  isActive ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <label className="text-sm font-semibold text-slate-700 md:col-span-2">
            Class Description (Optional)
            <textarea
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda, topic, or session notes..."
              className={inputClass + " resize-y"}
            />
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-blue-600/25 transition hover:-translate-y-0.5 hover:bg-blue-700 disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : editingId
                ? "Update Meeting"
                : "Save Meeting"}
          </button>
        </div>
      </form>

      {/* Filters & Existing Batch Configurations */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Batch-Wise Google Meet Links ({items.length})
            </h2>
            <p className="text-xs text-slate-500">
              Manage active and inactive live class links across all batches.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search batch, title, URL..."
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white"
            />
            <select
              value={filterBatchId}
              onChange={(e) => setFilterBatchId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3.5">Batch</th>
                <th className="px-4 py-3.5">Title &amp; Meet Link</th>
                <th className="px-4 py-3.5">Scheduled</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Updated</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    Loading batch Google Meet links...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    No Google Meet links configured for this filter yet.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">
                        {item.batch_name || "Unassigned"}
                      </p>
                      {item.batch_code && (
                        <p className="text-xs text-slate-400">{item.batch_code}</p>
                      )}
                    </td>
                    <td className="max-w-[300px] px-4 py-3.5">
                      <p className="font-semibold text-slate-800">
                        {item.title || "Live Class Session"}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <a
                          href={item.meeting_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate text-xs font-medium text-blue-600 hover:underline"
                        >
                          {item.meeting_url}
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopy(item)}
                          className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          {copiedId === item.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                      {formatDateTime(item.scheduled_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          item.is_active
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-slate-100 text-slate-600 ring-1 ring-slate-200"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.is_active ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {item.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                      <p>{formatDateTime(item.updated_at)}</p>
                      {item.created_by_name && (
                        <p className="text-[11px] text-slate-400">
                          {item.created_by_name}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleToggleStatus(item)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                            item.is_active
                              ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {item.is_active ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleDelete(item)}
                          className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
