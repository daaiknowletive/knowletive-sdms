"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Audience =
  | "ALL"
  | "FACULTY"
  | "STUDENTS"
  | "BATCH"
  | "COURSE"
  | "SELECTED_STUDENTS";
type Status = "DRAFT" | "PUBLISHED" | "ARCHIVED";
type NoticePriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

interface Announcement {
  id: string;
  title: string;
  message: string;
  audience: Audience;
  category?: string | null;
  priority?: NoticePriority;
  target_batch_id: string | null;
  target_course_id?: string | null;
  target_student_ids?: string[];
  status: Status;
  created_at: string;
  updated_at?: string;
  published_at: string | null;
}

interface Batch {
  id: string;
  name: string;
  code?: string;
  is_active?: boolean;
}

interface CourseOption {
  id: string;
  name: string;
  code?: string | null;
}

interface StudentOption {
  id: string;
  student_code: string;
  full_name: string;
  email: string;
}

interface ListResponse<T> {
  items?: T[];
  total?: number;
}

const initialForm = {
  title: "",
  message: "",
  audience: "ALL" as Audience,
  category: "GENERAL",
  priority: "NORMAL" as NoticePriority,
  target_batch_id: "",
  target_course_id: "",
  target_student_ids: [] as string[],
};

function getItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];

  if (data && typeof data === "object") {
    const value = data as ListResponse<T>;
    if (Array.isArray(value.items)) return value.items;
  }

  return [];
}

async function request(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data?.detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : JSON.stringify(detail || "Request failed")
    );
  }

  return data;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function audienceLabel(audience: Audience) {
  const labels: Record<Audience, string> = {
    ALL: "Everyone",
    FACULTY: "Faculty",
    STUDENTS: "Students",
    BATCH: "Specific Batch",
    COURSE: "Specific Course",
    SELECTED_STUDENTS: "Selected Students",
  };

  return labels[audience] || audience;
}

function statusClass(status: Status) {
  const styles: Record<Status, string> = {
    DRAFT: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    PUBLISHED: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    ARCHIVED: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  };

  return styles[status];
}

const statusAccent: Record<Status, string> = {
  DRAFT: "from-amber-400 to-orange-400",
  PUBLISHED: "from-emerald-400 to-teal-400",
  ARCHIVED: "from-slate-300 to-slate-400",
};

const audienceTone: Record<Audience, string> = {
  ALL: "bg-blue-50 text-blue-600 ring-blue-100",
  FACULTY: "bg-violet-50 text-violet-600 ring-violet-100",
  STUDENTS: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  BATCH: "bg-amber-50 text-amber-600 ring-amber-100",
  COURSE: "bg-cyan-50 text-cyan-600 ring-cyan-100",
  SELECTED_STUDENTS: "bg-rose-50 text-rose-600 ring-rose-100",
};

function AudienceIcon({ audience }: { audience: Audience }) {
  const paths: Record<Audience, React.ReactNode> = {
    ALL: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </>
    ),
    FACULTY: (
      <>
        <path d="m2 8 10-5 10 5-10 5L2 8Z" />
        <path d="M6 10v6c3.5 3 8.5 3 12 0v-6" />
      </>
    ),
    STUDENTS: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    BATCH: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </>
    ),
    COURSE: (
      <>
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
      </>
    ),
    SELECTED_STUDENTS: (
      <>
        <circle cx="9" cy="7" r="4" />
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <path d="m16 11 2 2 4-4" />
      </>
    ),
  };

  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[audience] ?? paths.ALL}
    </svg>
  );
}

function statusDot(status: Status) {
  const dots: Record<Status, string> = {
    DRAFT: "bg-amber-500",
    PUBLISHED: "bg-emerald-500",
    ARCHIVED: "bg-slate-400",
  };

  return dots[status];
}

export default function AnnouncementsPage() {
  const [filter, setFilter] = useState<"ALL" | Status>("ALL");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [form, setForm] = useState(initialForm);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [announcementData, batchData, filterOptsData] = await Promise.all([
        request("/api/notifications/announcements"),
        request("/api/admin/batches?page=1&page_size=100"),
        request("/api/email/notifications/filter-options").catch(() => ({
          courses: [],
          students: [],
        })),
      ]);

      setAnnouncements(getItems<Announcement>(announcementData));
      setBatches(
        getItems<Batch>(batchData).filter(
          (batch) => batch.is_active !== false
        )
      );
      setCourses(
        Array.isArray(filterOptsData?.courses) ? filterOptsData.courses : []
      );
      setStudents(
        Array.isArray(filterOptsData?.students) ? filterOptsData.students : []
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load announcements."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreateForm() {
    setEditingId(null);
    setForm(initialForm);
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function openEditForm(item: Announcement) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      message: item.message,
      audience: item.audience,
      category: item.category || "GENERAL",
      priority: item.priority || "NORMAL",
      target_batch_id: item.target_batch_id || "",
      target_course_id: item.target_course_id || "",
      target_student_ids: item.target_student_ids || [],
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(initialForm);
  }

  async function saveAnnouncement(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    if (form.audience === "BATCH" && !form.target_batch_id) {
      setError("Please select a batch.");
      return;
    }

    if (form.audience === "COURSE" && !form.target_course_id) {
      setError("Please select a course.");
      return;
    }

    if (
      form.audience === "SELECTED_STUDENTS" &&
      form.target_student_ids.length === 0
    ) {
      setError("Please select at least one student.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        title: form.title.trim(),
        message: form.message.trim(),
        audience: form.audience,
        category: form.category || "GENERAL",
        priority: form.priority || "NORMAL",
        target_batch_id:
          form.audience === "BATCH" ? form.target_batch_id : null,
        target_course_id:
          form.audience === "COURSE" ? form.target_course_id : null,
        target_student_ids:
          form.audience === "SELECTED_STUDENTS" ? form.target_student_ids : [],
      };

      await request(
        editingId
          ? `/api/notifications/announcements/${editingId}`
          : "/api/notifications/announcements",
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      setSuccess(
        editingId
          ? "Announcement updated successfully."
          : "Announcement saved as draft successfully."
      );

      closeForm();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save announcement."
      );
    } finally {
      setSaving(false);
    }
  }

  async function publishAnnouncement(item: Announcement) {
    if (actionId) return;

    const confirmed = window.confirm(
      `Publish "${item.title}"?\n\nThis will send notifications to all eligible recipients for the selected audience.`
    );

    if (!confirmed) return;

    setActionId(item.id);
    setError("");
    setSuccess("");

    try {
      const res = await request(
        `/api/notifications/announcements/${item.id}/publish`,
        { method: "POST" }
      );

      const emailCount = Number(res?.email_queued_count || 0);
      setSuccess(
        emailCount > 0
          ? `Announcement published, notifications created, and ${emailCount} email notifications queued.`
          : "Announcement published and notifications created."
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to publish announcement."
      );
    } finally {
      setActionId(null);
    }
  }

  async function archiveAnnouncement(item: Announcement) {
    if (actionId) return;

    const confirmed = window.confirm(
      `Are you sure you want to archive "${item.title}"?`
    );

    if (!confirmed) return;

    setActionId(item.id);
    setError("");
    setSuccess("");

    try {
      await request(
        `/api/notifications/announcements/${item.id}/archive`,
        { method: "POST" }
      );

      setSuccess("Announcement archived successfully.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to archive announcement."
      );
    } finally {
      setActionId(null);
    }
  }

  const totalDrafts = announcements.filter(
    (item) => item.status === "DRAFT"
  ).length;

  const totalPublished = announcements.filter(
    (item) => item.status === "PUBLISHED"
  ).length;

  const totalArchived = announcements.filter(
    (item) => item.status === "ARCHIVED"
  ).length;

  const visibleAnnouncements =
    filter === "ALL"
      ? announcements
      : announcements.filter((item) => item.status === filter);

  const fieldClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] px-4 py-7 text-[#17243a] antialiased sm:px-7">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>
      <div className="mx-auto max-w-7xl">
        <header className="k-rise relative flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 pb-24 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-10 sm:pb-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-10 bottom-0 h-56 w-56 rounded-full bg-violet-400/30 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-sky-300/30 blur-3xl"
          />
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-8 right-28 hidden h-64 w-64 -rotate-12 text-white/10 md:block"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={0.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" />
            <path d="M15 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
          </svg>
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
              className="text-xs font-semibold text-sky-100/90 transition hover:text-white"
            >
              ← Back to Dashboard
            </Link>

            <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10.5px] font-bold tracking-[0.18em] text-sky-100 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
              ANNOUNCEMENT CENTER
            </span>

            <h1 className="mt-4 text-4xl font-bold tracking-[-0.04em] sm:text-5xl">
              Announcements
            </h1>

            <p className="mt-2 text-sm leading-6 text-blue-100/90">
              Create and manage institution-wide announcements and notifications.
            </p>
          </div>

          <div className="relative flex flex-wrap gap-2">
            <button
              onClick={() => void loadData()}
              disabled={loading}
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 disabled:opacity-50"
            >
              Refresh
            </button>

            <button
              onClick={openCreateForm}
              className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:bg-blue-50"
            >
              + Create Announcement
            </button>
          </div>
        </header>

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

        <section className="relative z-10 -mt-14 mb-8 grid gap-4 px-2 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[
            {
              label: "Total Announcements",
              value: announcements.length,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" /><path d="M15 9a4 4 0 0 1 0 6" /></svg>),
            },
            {
              label: "Drafts",
              value: totalDrafts,
              bar: "from-amber-400 to-amber-500",
              chip: "bg-amber-50 text-amber-600 ring-amber-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>),
            },
            {
              label: "Published",
              value: totalPublished,
              bar: "from-emerald-400 to-emerald-600",
              chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></svg>),
            },
            {
              label: "Archived",
              value: totalArchived,
              bar: "from-slate-300 to-slate-500",
              chip: "bg-slate-100 text-slate-600 ring-slate-200",
              icon: (<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1.5" /><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" /></svg>),
            },
          ].map((stat, i) => (
            <article
              key={stat.label}
              style={{ animationDelay: `${i * 70}ms` }}
              className="k-rise group relative overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]"
            >
              <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.bar}`} />
              <div aria-hidden="true" className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${stat.bar}`} />

              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-500">{stat.label}</p>
                <div className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${stat.chip}`}>
                  {stat.icon}
                </div>
              </div>

              <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">
                {stat.value}
              </p>
            </article>
          ))}
        </section>

        {showForm && (
          <form
            onSubmit={saveAnnouncement}
            className="k-rise relative mb-7 overflow-hidden p-5 sm:p-7 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]"
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-500"
            />

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  {editingId ? "Edit Announcement" : "Create Announcement"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {editingId
                    ? "Update your draft announcement."
                    : "Your announcement will be saved as a draft first."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl px-3.5 py-2 text-sm font-semibold border border-slate-200 bg-white text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700 md:col-span-2">
                Announcement Title *
                <input
                  required
                  maxLength={255}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="Enter announcement title"
                  className={fieldClass}
                />
              </label>

              <label className="text-sm font-semibold text-slate-700 md:col-span-2">
                Message *
                <textarea
                  required
                  rows={5}
                  value={form.message}
                  onChange={(e) =>
                    setForm({ ...form, message: e.target.value })
                  }
                  placeholder="Write your announcement message..."
                  className={fieldClass + " resize-y"}
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Category
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  className={fieldClass}
                >
                  <option value="GENERAL">General</option>
                  <option value="ACADEMIC">Academic</option>
                  <option value="EXAM">Examination / Assessment</option>
                  <option value="PLACEMENT">Placement &amp; Drives</option>
                  <option value="EVENT">Event / Workshop</option>
                  <option value="URGENT">Urgent Update</option>
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Priority
                <select
                  value={form.priority}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      priority: e.target.value as NoticePriority,
                    })
                  }
                  className={fieldClass}
                >
                  <option value="LOW">Low</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-700">
                Target Audience *
                <select
                  value={form.audience}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      audience: e.target.value as Audience,
                      target_batch_id: "",
                      target_course_id: "",
                      target_student_ids: [],
                    })
                  }
                  className={fieldClass}
                >
                  <option value="ALL">Everyone</option>
                  <option value="FACULTY">Faculty</option>
                  <option value="STUDENTS">Students</option>
                  <option value="BATCH">Specific Batch</option>
                  <option value="COURSE">Specific Course</option>
                  <option value="SELECTED_STUDENTS">Selected Students</option>
                </select>
              </label>

              {form.audience === "BATCH" && (
                <label className="text-sm font-semibold text-slate-700">
                  Select Batch *
                  <select
                    required
                    value={form.target_batch_id}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        target_batch_id: e.target.value,
                      })
                    }
                    className={fieldClass}
                  >
                    <option value="">Select a batch</option>
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.name}
                        {batch.code ? ` (${batch.code})` : ""}
                      </option>
                    ))}
                  </select>

                  {batches.length === 0 && (
                    <span className="mt-2 block text-xs font-normal text-amber-600">
                      No active batches available.
                    </span>
                  )}
                </label>
              )}

              {form.audience === "COURSE" && (
                <label className="text-sm font-semibold text-slate-700">
                  Select Course *
                  <select
                    required
                    value={form.target_course_id}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        target_course_id: e.target.value,
                      })
                    }
                    className={fieldClass}
                  >
                    <option value="">Select a course</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.name}
                        {course.code ? ` (${course.code})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {form.audience === "SELECTED_STUDENTS" && (
                <div className="text-sm font-semibold text-slate-700 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Select Students * ({form.target_student_ids.length} selected)
                    </span>
                    <input
                      type="search"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Filter students by name, code, or email..."
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-normal text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                  <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2">
                    {students
                      .filter((s) => {
                        if (!studentSearch.trim()) return true;
                        const q = studentSearch.trim().toLowerCase();
                        return (
                          s.full_name.toLowerCase().includes(q) ||
                          s.student_code.toLowerCase().includes(q) ||
                          s.email.toLowerCase().includes(q)
                        );
                      })
                      .map((student) => {
                        const checked = form.target_student_ids.includes(
                          student.id
                        );
                        return (
                          <label
                            key={student.id}
                            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const next = checked
                                  ? form.target_student_ids.filter(
                                      (id) => id !== student.id
                                    )
                                  : [...form.target_student_ids, student.id];
                                setForm({
                                  ...form,
                                  target_student_ids: next,
                                });
                              }}
                            />
                            <span className="font-semibold text-slate-900">
                              {student.full_name}
                            </span>
                            <span className="text-slate-400">
                              ({student.student_code})
                            </span>
                            <span className="ml-auto text-slate-500">
                              {student.email}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={
                  saving ||
                  (form.audience === "BATCH" &&
                    (!form.target_batch_id || batches.length === 0)) ||
                  (form.audience === "COURSE" && !form.target_course_id) ||
                  (form.audience === "SELECTED_STUDENTS" &&
                    form.target_student_ids.length === 0)
                }
                className="rounded-xl px-6 py-3 text-sm font-bold transition duration-200 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Draft"
                    : "Save as Draft"}
              </button>

              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl px-6 py-3 text-sm font-semibold border border-slate-200 bg-white text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <section className="k-rise">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">All Announcements</h2>
              <p className="mt-1 text-xs text-slate-500">
                Manage drafts, published announcements, and archived records.
              </p>
            </div>

            <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
              {announcements.length} Records
            </span>
          </div>

          <div className="mb-5 inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/70 bg-white p-1.5 shadow-sm">
            {(
              [
                ["ALL", "All", announcements.length],
                ["DRAFT", "Drafts", totalDrafts],
                ["PUBLISHED", "Published", totalPublished],
                ["ARCHIVED", "Archived", totalArchived],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  filter === key
                    ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {label}
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    filter === key
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {count}
                </span>
              </button>
            ))}
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] p-10 text-center text-sm text-slate-500">
              Loading announcements...
            </div>
          ) : announcements.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] p-12 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/25 ring-4 ring-blue-100">
                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" />
                  <path d="M15 9a4 4 0 0 1 0 6" />
                </svg>
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-slate-900">No announcements yet</h3>
              <p className="mt-1 text-sm text-slate-500">
                Create your first announcement to notify users.
              </p>
              <button
                onClick={openCreateForm}
                className="mt-5 rounded-xl px-5 py-2.5 text-sm font-semibold transition duration-200 bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30"
              >
                Create Announcement
              </button>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {visibleAnnouncements.length === 0 && (
                <div className={`md:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] p-10 text-center text-sm text-slate-500`}>
                  No announcements in this view.
                </div>
              )}

              {visibleAnnouncements.map((item, index) => (
                <article
                  key={item.id}
                  style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
                  className="k-rise group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(30,64,140,0.4)]"
                >
                  <div
                    aria-hidden="true"
                    className={`h-1.5 bg-gradient-to-r ${statusAccent[item.status]}`}
                  />

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${audienceTone[item.audience] ?? audienceTone.ALL}`}
                      >
                        <AudienceIcon audience={item.audience} />
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${statusClass(item.status)}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDot(item.status)}`} />
                        {item.status}
                      </span>
                    </div>

                    <h3 className="mt-4 text-lg font-bold leading-snug tracking-tight text-slate-900">
                      {item.title}
                    </h3>

                    <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                      {item.message}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                        <span className="text-slate-400">To</span>
                        {audienceLabel(item.audience)}
                      </span>
                      {item.category && (
                        <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-100">
                          {item.category}
                        </span>
                      )}
                      {item.priority && item.priority !== "NORMAL" && (
                        <span className="inline-flex rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                          {item.priority}
                        </span>
                      )}
                    </div>

                    <div className="mt-auto pt-5">
                      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                            Created
                          </div>
                          <div className="mt-1 text-xs font-semibold text-slate-700">
                            {formatDate(item.created_at)}
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                            Published
                          </div>
                          <div className="mt-1 text-xs font-semibold text-slate-700">
                            {formatDate(item.published_at)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {item.status === "DRAFT" && (
                          <>
                            <button
                              onClick={() => openEditForm(item)}
                              disabled={!!actionId}
                              className="rounded-lg border border-blue-200 bg-blue-50/50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => void publishAnnouncement(item)}
                              disabled={!!actionId}
                              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {actionId === item.id
                                ? "Processing..."
                                : "Publish"}
                            </button>
                          </>
                        )}

                        {item.status === "PUBLISHED" && (
                          <button
                            onClick={() => void archiveAnnouncement(item)}
                            disabled={!!actionId}
                            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {actionId === item.id
                              ? "Processing..."
                              : "Archive"}
                          </button>
                        )}

                        {item.status === "ARCHIVED" && (
                          <span className="py-2 text-xs text-slate-400">
                            No actions available
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}