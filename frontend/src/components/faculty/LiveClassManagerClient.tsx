"use client";

import { useEffect, useState } from "react";

interface LiveClassMeeting {
  id: string;
  title: string | null;
  description: string | null;
  meeting_url: string;
  scheduled_at: string | null;
  is_active: boolean;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

interface ManageResponse {
  current: LiveClassMeeting | null;
  items: LiveClassMeeting[];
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
      return "Enter a valid Google Meet link (e.g. https://meet.google.com/abc-defg-hij).";
    }
    if (!parsed.pathname || parsed.pathname === "/") {
      return "Enter a complete Google Meet room link (e.g. https://meet.google.com/abc-defg-hij).";
    }
  } catch {
    return "Enter a valid Google Meet URL.";
  }
  return null;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail;
    if (Array.isArray(detail)) {
      const msg = detail
        .map((item: { msg?: string }) => item?.msg || "")
        .filter(Boolean)
        .join(" ");
      throw new Error(msg || "Request failed.");
    }
    throw new Error(
      typeof detail === "string" ? detail : "Unable to save live class settings."
    );
  }
  return data as T;
}

export default function LiveClassManagerClient() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [copied, setCopied] = useState(false);

  const [current, setCurrent] = useState<LiveClassMeeting | null>(null);
  const [history, setHistory] = useState<LiveClassMeeting[]>([]);

  const [meetingUrl, setMeetingUrl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await requestJson<ManageResponse>(
          "/api/live-classes/manage"
        );
        if (!active) return;
        setCurrent(data.current);
        setHistory(data.items || []);
        if (data.current) {
          setMeetingUrl(data.current.meeting_url || "");
          setTitle(data.current.title || "");
          setDescription(data.current.description || "");
          setScheduledAt(toDatetimeLocalValue(data.current.scheduled_at));
          setIsActive(Boolean(data.current.is_active));
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load live class configuration."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function refreshData() {
    const data = await requestJson<ManageResponse>("/api/live-classes/manage");
    setCurrent(data.current);
    setHistory(data.items || []);
    if (data.current) {
      setMeetingUrl(data.current.meeting_url || "");
      setTitle(data.current.title || "");
      setDescription(data.current.description || "");
      setScheduledAt(toDatetimeLocalValue(data.current.scheduled_at));
      setIsActive(Boolean(data.current.is_active));
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    const urlError = validateMeetUrl(meetingUrl);
    if (urlError) {
      setError(urlError);
      setSuccess("");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        meeting_url: meetingUrl.trim(),
        title: title.trim() || null,
        description: description.trim() || null,
        scheduled_at: scheduledAt
          ? new Date(scheduledAt).toISOString()
          : null,
        is_active: isActive,
      };

      await requestJson<LiveClassMeeting>(
        current ? `/api/live-classes/${current.id}` : "/api/live-classes",
        {
          method: current ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      await refreshData();
      setSuccess(
        isActive
          ? "Live class meeting saved and published to the Student Portal."
          : "Live class meeting saved (currently disabled and hidden from joining)."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save meeting."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive() {
    if (!current || toggling) return;
    setToggling(true);
    setError("");
    setSuccess("");

    const nextState = !current.is_active;
    try {
      await requestJson<LiveClassMeeting>(
        `/api/live-classes/${current.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_active: nextState }),
        }
      );
      await refreshData();
      setSuccess(
        nextState
          ? "Live class enabled. Students can now see and join this meeting."
          : "Live class disabled. Its details are saved, and students cannot join."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update live class status."
      );
    } finally {
      setToggling(false);
    }
  }

  async function handleCopy() {
    if (!current?.meeting_url) return;
    try {
      await navigator.clipboard.writeText(current.meeting_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
        Loading live class configuration...
      </div>
    );
  }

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

      {/* Current Active Status Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900">
                Current Live Class Status
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  current?.is_active
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                    : "bg-slate-100 text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    current?.is_active ? "bg-emerald-500" : "bg-slate-400"
                  }`}
                />
                {current
                  ? current.is_active
                    ? "Active & Visible to Students"
                    : "Disabled (Hidden from Joining)"
                  : "Not Configured"}
              </span>
            </div>

            {current ? (
              <div className="mt-2 space-y-1">
                <p className="break-all text-sm font-medium text-blue-700">
                  {current.meeting_url}
                </p>
                <p className="text-xs text-slate-500">
                  Last updated: {formatDateTime(current.updated_at)}
                  {current.created_by_name ? ` • By ${current.created_by_name}` : ""}
                </p>
              </div>
            ) : (
              <p className="mt-1.5 text-sm text-slate-500">
                No Google Meet link has been published yet. Paste a meeting URL below to get started.
              </p>
            )}
          </div>

          {current && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                {copied ? "Copied!" : "Copy Link"}
              </button>
              <a
                href={current.meeting_url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                Open Meet
              </a>
              <button
                type="button"
                onClick={() => void handleToggleActive()}
                disabled={toggling}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-50 ${
                  current.is_active
                    ? "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                {toggling
                  ? "Updating..."
                  : current.is_active
                    ? "Disable Live Class"
                    : "Enable Live Class"}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Manage Meeting Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">
            {current ? "Update Google Meet Link" : "Add Google Meet Link"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Paste an existing Google Meet URL (for example,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
              https://meet.google.com/abc-defg-hij
            </code>
            ). Students see updates automatically on their dashboard.
          </p>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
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
            Live Class Title (Optional)
            <input
              type="text"
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Python Full Stack — Live Doubt Session"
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

          <label className="text-sm font-semibold text-slate-700 md:col-span-2">
            Class Description (Optional)
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share agenda, prerequisites, or topics covered in this live session..."
              className={inputClass + " resize-y"}
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 md:col-span-2">
            <div>
              <p className="text-sm font-bold text-slate-800">
                Enable Live Class on Student Dashboard
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Disable temporarily to hide the Join Meeting link without deleting your saved details.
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
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-blue-600/25 transition hover:-translate-y-0.5 hover:bg-blue-700 disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : current
                ? "Save / Update Meeting"
                : "Publish Meeting"}
          </button>
        </div>
      </form>

      {/* Previous meetings summary */}
      {history.length > 1 && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">
            Recent Meeting Entries
          </h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {history.slice(1, 6).map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">
                    {item.title || "Untitled Live Class"}
                  </p>
                  <p className="truncate text-slate-500">{item.meeting_url}</p>
                </div>
                <span className="whitespace-nowrap text-slate-400">
                  {formatDateTime(item.updated_at)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
