"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import StudentAssignmentModal from "@/components/study-materials/StudentAssignmentModal";
import {
  CategoryUnreadBadge,
  StudyMaterialNotificationBell,
  type StudyMaterialNotificationItem,
  useStudyMaterialNotifications,
} from "@/components/study-materials/StudyMaterialNotificationBell";

interface StudentSubmissionSummary {
  submission_id: string;
  attempt_number: number;
  submission_status: string;
  display_status: string;
  submitted_at: string;
  is_late: boolean;
  marks_obtained?: number | null;
  faculty_feedback?: string | null;
  evaluated_at?: string | null;
  resubmission_requested: boolean;
  can_submit: boolean;
  total_attempts: number;
}

interface StudyMaterial {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  topic?: string | null;
  category: string;
  status: string;
  original_filename: string;
  content_type?: string | null;
  file_extension: string;
  file_size: number;
  download_count: number;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  published_at?: string | null;
  batch_ids: string[];
  uploader_name?: string | null;
  submission_deadline?: string | null;
  max_marks?: number | null;
  allowed_file_types?: string[];
  max_submission_file_size_mb?: number | null;
  allow_late_submission?: boolean;
  allow_resubmission?: boolean;
  student_submission?: StudentSubmissionSummary | null;
  can_submit?: boolean | null;
  submission_block_reason?: string | null;
}

interface StudyMaterialResponse {
  items: StudyMaterial[];
  total: number;
  page: number;
  page_size: number;
}

const CATEGORIES = [
  "NOTES",
  "ASSIGNMENTS",
  "PRESENTATIONS",
  "PRACTICALS",
  "REFERENCE",
  "QUESTION_PAPERS",
  "OTHER",
];

type IconName =
  | "book"
  | "search"
  | "refresh"
  | "dashboard"
  | "download"
  | "calendar"
  | "alert"
  | "close"
  | "check"
  | "folder"
  | "clipboard"
  | "monitor"
  | "flask"
  | "bookmark"
  | "filetext"
  | "cap"
  | "sparkles"
  | "bolt"
  | "star";

const ICON_PATHS: Record<IconName, ReactNode> = {
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
      <path d="M4 19a2 2 0 0 1 2-2h13" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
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
  dashboard: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v12M7 11l5 5 5-5" />
      <path d="M4 18v1a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5v.01" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </>
  ),
  folder: (
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4h6v3H9zM9 12h6M9 16h4" />
    </>
  ),
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  flask: (
    <>
      <path d="M9 3h6M10 3v6L4.5 18a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9V3" />
      <path d="M7.5 14h9" />
    </>
  ),
  bookmark: <path d="M6 3h12v18l-6-4-6 4V3Z" />,
  filetext: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  cap: (
    <>
      <path d="m2 9 10-5 10 5-10 5L2 9Z" />
      <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6" />
    </>
  ),
  sparkles: (
    <>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </>
  ),
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  star: (
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
  ),
};

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}) {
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
      {ICON_PATHS[name]}
    </svg>
  );
}

const CATEGORY_META: Record<
  string,
  { icon: IconName; grad: string; chip: string; shadow: string }
> = {
  NOTES: {
    icon: "book",
    grad: "from-blue-500 to-cyan-400",
    chip: "bg-blue-50 text-blue-700 ring-blue-200/70",
    shadow: "shadow-blue-500/30",
  },
  ASSIGNMENTS: {
    icon: "clipboard",
    grad: "from-violet-500 to-fuchsia-500",
    chip: "bg-violet-50 text-violet-700 ring-violet-200/70",
    shadow: "shadow-violet-500/30",
  },
  PRESENTATIONS: {
    icon: "monitor",
    grad: "from-orange-500 to-amber-400",
    chip: "bg-orange-50 text-orange-700 ring-orange-200/70",
    shadow: "shadow-orange-500/30",
  },
  PRACTICALS: {
    icon: "flask",
    grad: "from-teal-500 to-emerald-400",
    chip: "bg-teal-50 text-teal-700 ring-teal-200/70",
    shadow: "shadow-teal-500/30",
  },
  REFERENCE: {
    icon: "bookmark",
    grad: "from-indigo-500 to-blue-500",
    chip: "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
    shadow: "shadow-indigo-500/30",
  },
  QUESTION_PAPERS: {
    icon: "filetext",
    grad: "from-rose-500 to-pink-400",
    chip: "bg-rose-50 text-rose-700 ring-rose-200/70",
    shadow: "shadow-rose-500/30",
  },
  OTHER: {
    icon: "folder",
    grad: "from-slate-500 to-zinc-400",
    chip: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    shadow: "shadow-slate-500/30",
  },
};

function categoryMeta(key: string) {
  return CATEGORY_META[key] ?? CATEGORY_META.OTHER;
}

const AVATAR_COLORS = [
  "from-indigo-500 to-violet-500",
  "from-teal-500 to-emerald-400",
  "from-rose-500 to-orange-400",
  "from-amber-500 to-yellow-400",
  "from-violet-500 to-fuchsia-500",
  "from-sky-500 to-cyan-400",
];

function avatarColor(name: string) {
  const sum = Array.from(name).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function fileGradient(extension: string) {
  const ext = (extension || "").replace(".", "").toLowerCase();

  if (ext === "pdf") return "from-rose-500 via-red-500 to-orange-500";
  if (["doc", "docx", "txt", "rtf"].includes(ext))
    return "from-blue-600 via-blue-500 to-sky-400";
  if (["ppt", "pptx"].includes(ext))
    return "from-orange-500 via-amber-500 to-yellow-400";
  if (["xls", "xlsx", "csv"].includes(ext))
    return "from-emerald-600 via-emerald-500 to-teal-400";
  if (["zip", "rar", "7z"].includes(ext))
    return "from-violet-600 via-purple-500 to-fuchsia-500";
  if (["jpg", "jpeg", "png", "webp"].includes(ext))
    return "from-pink-500 via-rose-500 to-orange-400";
  return "from-slate-600 via-slate-500 to-zinc-400";
}

function CountUp({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const duration = 900;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{display.toLocaleString()}</>;
}

const ANIMATION_CSS = `
@keyframes sm-floaty {
  0%, 100% { transform: translateY(0) rotate(var(--r, 0deg)); }
  50% { transform: translateY(-16px) rotate(var(--r, 0deg)); }
}
@keyframes sm-fade-up {
  from { opacity: 0; transform: translateY(22px); }
  to { opacity: 1; transform: none; }
}
@keyframes sm-shine {
  from { transform: translateX(-120%) skewX(-20deg); }
  to { transform: translateX(260%) skewX(-20deg); }
}
.sm-float { animation: sm-floaty 6s ease-in-out infinite; }
.sm-fade { animation: sm-fade-up 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
.sm-shine-btn:hover .sm-shine { animation: sm-shine 0.9s ease; }
@media (prefers-reduced-motion: reduce) {
  .sm-float, .sm-fade, .sm-shine-btn:hover .sm-shine { animation: none; }
}
`;

export default function StudentStudyMaterialsPage() {
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);

  const loadMaterials = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: "1",
        page_size: "100",
      });

      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }

      if (category) {
        params.set("category", category);
      }

      const response = await fetch(
        `/api/study-materials?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load study materials."
        );
      }

      const result: StudyMaterialResponse = data;

      setMaterials(
        Array.isArray(result.items) ? result.items : []
      );

      setTotal(result.total ?? 0);
    } catch (err) {
      setMaterials([]);
      setTotal(0);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load study materials."
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, category]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const formatDate = (value?: string | null) => {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Not available";
    }

    return date.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes <= 0) return "Unknown size";

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getFileIcon = (extension: string) => {
    const ext = extension.replace(".", "").toUpperCase();

    if (["JPG", "JPEG", "PNG", "WEBP"].includes(ext)) {
      return "IMG";
    }

    if (["DOC", "DOCX"].includes(ext)) {
      return "DOC";
    }

    if (["XLS", "XLSX", "CSV"].includes(ext)) {
      return "XLS";
    }

    if (["PPT", "PPTX"].includes(ext)) {
      return "PPT";
    }

    if (["ZIP", "RAR"].includes(ext)) {
      return "ZIP";
    }

    if (ext === "PDF") {
      return "PDF";
    }

    return ext || "FILE";
  };

  const publishedMaterials = useMemo(
    () =>
      materials.filter(
        (material) => material.status === "PUBLISHED"
      ),
    [materials]
  );

  // Read the current time only on the client, after mount, so the page can
  // still be prerendered (Next.js rejects Date.now() during render).
  const [now, setNow] = useState<number | null>(null);
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(
    null
  );

  const {
    counts: notifCounts,
    totalUnread,
    notifications,
    loadingList: loadingNotifications,
    refreshSummary: refreshNotificationSummary,
    loadNotifications,
    markRead,
  } = useStudyMaterialNotifications(10000);

  const handleCategorySelect = (selectedCategory: string) => {
    setCategory(selectedCategory);
    if (selectedCategory && (notifCounts[selectedCategory] || 0) > 0) {
      void loadNotifications(selectedCategory);
    }
  };

  const handleNotificationSelect = (item: StudyMaterialNotificationItem) => {
    setCategory(item.category || "");
    if (!item.is_read) {
      void markRead({ notification_id: item.id });
    }
    if (item.category === "ASSIGNMENTS") {
      setActiveAssignmentId(item.material_id);
    } else {
      const el = document.getElementById(`student-material-${item.material_id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const activeCategoryUnread = useMemo(() => {
    if (!category) return [];
    return notifications.filter(
      (item) => !item.is_read && item.category === category
    );
  }, [category, notifications]);

  useEffect(() => {
    const id = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(id);
  }, []);

  const hasFilters = Boolean(search || category);

  const totalDownloads = publishedMaterials.reduce(
    (sum, item) => sum + (item.download_count || 0),
    0
  );

  const subjectCount = new Set(
    publishedMaterials
      .map((item) => (item.subject || "").trim().toLowerCase())
      .filter(Boolean)
  ).size;

  const topDownloads = publishedMaterials.reduce(
    (max, item) => Math.max(max, item.download_count || 0),
    0
  );

  const heroStats = [
    {
      label: "Published materials",
      value: total,
      icon: "book" as IconName,
      grad: "from-teal-700 to-emerald-500",
      glow: "shadow-teal-700/40",
    },
    {
      label: "Materials displayed",
      value: publishedMaterials.length,
      icon: "check" as IconName,
      grad: "from-emerald-500 to-teal-400",
      glow: "shadow-emerald-500/40",
    },
    {
      label: "Subjects",
      value: subjectCount,
      icon: "folder" as IconName,
      grad: "from-amber-500 to-orange-400",
      glow: "shadow-amber-500/40",
    },
    {
      label: "Total downloads",
      value: totalDownloads,
      icon: "download" as IconName,
      grad: "from-rose-500 to-orange-400",
      glow: "shadow-rose-500/40",
    },
  ];

  const categoryTiles = [
    { key: "", label: "All", icon: "sparkles" as IconName, grad: "from-teal-700 to-emerald-500" },
    ...CATEGORIES.map((item) => ({
      key: item,
      label: item.replaceAll("_", " "),
      icon: categoryMeta(item).icon,
      grad: categoryMeta(item).grad,
    })),
  ];

  const spotlight = publishedMaterials.reduce<StudyMaterial | null>(
    (best, item) =>
      !best || (item.download_count || 0) > (best.download_count || 0)
        ? item
        : best,
    null
  );

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f4f9f7] px-4 py-5 font-[family-name:var(--font-body)] text-[#10282a] sm:px-8">
      <style>{ANIMATION_CSS}</style>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-teal-300/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-orange-200/30 blur-3xl"
      />

      <div className="relative mx-auto max-w-[1280px] space-y-8">
        {/* TOP BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-500 shadow-sm"
          >
            <Icon name="book" className="h-4 w-4 text-teal-600" />
            <span>Knowletive</span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-800">Student Portal</span>
          </nav>

          <div className="flex items-center gap-2.5">
            <StudyMaterialNotificationBell
              totalUnread={totalUnread}
              notifications={notifications}
              loadingList={loadingNotifications}
              onOpenPanel={() => void loadNotifications()}
              onSelectNotification={handleNotificationSelect}
              onMarkSingleRead={(id) => void markRead({ notification_id: id })}
              onMarkAllRead={() => void markRead({ mark_all: true })}
              accent="teal"
            />

            <Link
              href="/student/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:text-teal-700"
            >
              <Icon name="dashboard" className="h-4 w-4" />
              Back to dashboard
            </Link>
          </div>
        </div>

        {/* HERO */}
        <header className="sm-fade relative overflow-hidden rounded-[2rem] border border-white bg-white bg-[radial-gradient(60%_90%_at_0%_0%,#ccfbf1_0%,transparent_60%),radial-gradient(50%_80%_at_100%_100%,#d1fae5_0%,transparent_65%),radial-gradient(35%_60%_at_85%_0%,#ffedd5_0%,transparent_70%)] p-6 shadow-[0_30px_70px_-40px_rgba(15,118,110,0.45)] sm:p-10">
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-teal-700 ring-1 ring-teal-100">
                <Icon name="sparkles" className="h-3.5 w-3.5" />
                YOUR LEARNING LIBRARY
              </span>

              <h1 className="mt-5 font-[family-name:var(--font-brand)] text-4xl font-extrabold leading-[1.05] tracking-[-0.05em] sm:text-6xl">
                <span className="bg-gradient-to-r from-[#053f3c] via-[#0f766e] to-[#2dd4bf] bg-clip-text text-transparent">
                  Study
                </span>
                <br />
                <span className="text-slate-900">Materials</span>
              </h1>

              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-600">
                Access notes, assignments, presentations and other learning
                resources shared by your faculty.
              </p>

              {/* SEARCH */}
              <div className="mt-8 max-w-xl">
                <div className="rounded-2xl bg-gradient-to-r from-teal-400 via-emerald-300 to-orange-300 p-[2px] shadow-xl shadow-teal-900/10">
                  <div className="relative rounded-[14px] bg-white">
                    <label htmlFor="material-search" className="sr-only">
                      Search
                    </label>
                    <Icon
                      name="search"
                      className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-teal-600"
                    />
                    <input
                      id="material-search"
                      type="text"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search title or subject..."
                      className="w-full rounded-[14px] bg-transparent py-4 pr-12 text-base text-zinc-900 outline-none placeholder:text-zinc-400"
                      style={{ paddingLeft: "3.25rem" }}
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        aria-label="Clear search"
                        className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
                      >
                        <Icon name="close" className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-slate-500">Popular:</span>
                  {["NOTES", "ASSIGNMENTS", "PRESENTATIONS", "QUESTION_PAPERS"].map(
                    (item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCategory(category === item ? "" : item)}
                        className={`rounded-full px-3.5 py-1.5 font-semibold capitalize transition hover:-translate-y-0.5 ${
                          category === item
                            ? "bg-gradient-to-r from-teal-700 to-emerald-500 text-white shadow-md shadow-teal-700/25"
                            : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-teal-700 hover:ring-teal-300"
                        }`}
                      >
                        {item.replaceAll("_", " ").toLowerCase()}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* SPOTLIGHT */}
            <div className="flex justify-center lg:justify-end">
              {spotlight && !loading ? (
                <div
                  style={{ ["--r" as string]: "2deg" }}
                  className="sm-float relative w-full max-w-sm overflow-hidden rounded-3xl bg-gradient-to-br from-[#053f3c] via-[#0f766e] to-[#2dd4bf] p-6 text-white shadow-[0_30px_60px_-25px_rgba(15,118,110,0.8)]"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-white/20 shadow-[0_0_0_26px_rgba(255,255,255,0.05)]"
                  />

                  <span className="relative inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-[10px] font-extrabold tracking-wider text-amber-950">
                    <Icon name="star" className="h-3.5 w-3.5" />
                    {(spotlight.download_count || 0) > 0
                      ? "MOST DOWNLOADED"
                      : "FEATURED"}
                  </span>

                  <div className="relative mt-5 flex items-start gap-4">
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/95 text-sm font-extrabold tracking-wide text-zinc-800 shadow-xl">
                      {getFileIcon(spotlight.file_extension)}
                    </span>
                    <div className="min-w-0">
                      <p className="break-words font-[family-name:var(--font-brand)] text-xl font-bold leading-snug tracking-[-0.02em]">
                        {spotlight.title}
                      </p>
                      <p className="mt-1 text-xs text-emerald-50/90">
                        {[spotlight.subject, spotlight.uploader_name || "Faculty"]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>

                  <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold ring-1 ring-white/20">
                      <Icon name="download" className="h-3.5 w-3.5" />
                      {spotlight.download_count} downloads ·{" "}
                      {formatFileSize(spotlight.file_size)}
                    </span>

                    <a
                      href={`/api/study-materials/${encodeURIComponent(
                        spotlight.id
                      )}/download`}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-teal-800 shadow-lg shadow-black/15 transition hover:-translate-y-0.5"
                    >
                      <Icon name="download" className="h-4 w-4" />
                      Download
                    </a>
                  </div>
                </div>
              ) : (
                <div
                  style={{ ["--r" as string]: "2deg" }}
                  className="sm-float relative w-full max-w-sm overflow-hidden rounded-3xl bg-gradient-to-br from-[#053f3c] via-[#0f766e] to-[#2dd4bf] p-8 text-center text-white shadow-[0_30px_60px_-25px_rgba(15,118,110,0.8)]"
                >
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                    <Icon name="cap" className="h-9 w-9" />
                  </span>
                  <p className="mt-4 font-[family-name:var(--font-brand)] text-xl font-bold tracking-[-0.02em]">
                    Learn at your own pace
                  </p>
                  <p className="mt-2 text-sm text-emerald-50/90">
                    Featured resources from your faculty will appear here.
                  </p>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* SUMMARY */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {heroStats.map((stat, index) => (
            <article
              key={stat.label}
              style={{ animationDelay: `${index * 80}ms` }}
              className={`sm-fade group relative overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-2xl transition duration-300 hover:-translate-y-1.5 ${stat.grad} ${stat.glow}`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 right-6 h-20 w-20 rounded-full bg-white/10"
              />

              <span className="relative grid h-11 w-11 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur transition duration-300 group-hover:scale-110 group-hover:rotate-6">
                <Icon name={stat.icon} />
              </span>

              <p className="relative mt-5 text-4xl font-extrabold tabular-nums leading-none tracking-tight">
                {loading ? (
                  <span className="inline-block h-9 w-14 animate-pulse rounded bg-white/30" />
                ) : (
                  <CountUp value={stat.value} />
                )}
              </p>
              <p className="relative mt-2 text-xs font-semibold text-white/85">
                {stat.label}
              </p>
            </article>
          ))}
        </section>

        {/* ERROR */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700"
          >
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* CATEGORY TILES */}
        <section aria-label="Filter by category">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight">
                Browse by category
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Pick a category to narrow down your learning resources.
              </p>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategory("");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-600 shadow-sm transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>

          <div
            role="tablist"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8"
          >
            {categoryTiles.map((tile) => {
              const active = category === tile.key;
              const unreadCount = tile.key ? notifCounts[tile.key] || 0 : 0;

              return (
                <button
                  key={tile.key || "all"}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleCategorySelect(tile.key)}
                  className={`relative group flex flex-col items-center gap-2.5 rounded-2xl p-3.5 text-center transition duration-300 hover:-translate-y-1 ${
                    active
                      ? "bg-white shadow-xl shadow-teal-500/20 ring-2 ring-teal-500"
                      : "bg-white/80 shadow-sm ring-1 ring-zinc-200/70 hover:bg-white hover:shadow-lg"
                  }`}
                >
                  <CategoryUnreadBadge
                    count={unreadCount}
                    className="absolute right-2 top-2 z-10"
                  />
                  <span
                    className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg transition duration-300 group-hover:scale-110 group-hover:rotate-6 ${tile.grad}`}
                  >
                    <Icon name={tile.icon} className="h-6 w-6" />
                  </span>
                  <span
                    className={`text-[11px] font-bold capitalize leading-tight ${
                      active ? "text-teal-700" : "text-zinc-600"
                    }`}
                  >
                    {tile.label.toLowerCase()}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* CATEGORY UNREAD UPDATES STRIP */}
        {category && (notifCounts[category] || 0) > 0 && (
          <section
            aria-label="Category unread notifications"
            className="rounded-2xl border border-red-200/80 bg-red-50/50 px-4 py-3.5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-red-800">
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold text-white">
                  {(notifCounts[category] || 0) > 99
                    ? "99+"
                    : notifCounts[category]}
                </span>
                <span>
                  Unread updates in {category.replaceAll("_", " ").toLowerCase()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void markRead({ category })}
                className="text-xs font-bold text-red-700 hover:text-red-900"
              >
                Mark category read
              </button>
            </div>

            {activeCategoryUnread.length > 0 && (
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {activeCategoryUnread.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationSelect(item)}
                    className="flex items-start justify-between gap-2 rounded-xl border border-red-100 bg-white px-3 py-2 text-left text-xs transition hover:border-red-300"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-zinc-900">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {item.message}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold text-teal-700">
                      View
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* MATERIAL LIST */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight">
                Available Learning Resources
              </h2>

              <p className="mt-1 text-xs text-zinc-500">
                Only materials published for your enrolled batches are
                displayed.
              </p>
            </div>

            <button
              type="button"
              onClick={loadMaterials}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 shadow-sm transition hover:bg-zinc-50 disabled:opacity-50"
            >
              <Icon
                name="refresh"
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {/* LOADING */}
          {loading ? (
            <div role="status" className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="animate-pulse overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-zinc-100"
                >
                  <div className="h-28 bg-zinc-100" />
                  <div className="space-y-3 p-5">
                    <div className="h-4 w-2/3 rounded bg-zinc-100" />
                    <div className="h-3 w-1/3 rounded bg-zinc-100" />
                    <div className="h-3 w-full rounded bg-zinc-100" />
                    <div className="h-10 w-full rounded-xl bg-zinc-100" />
                  </div>
                </div>
              ))}
              <span className="sr-only">Loading study materials...</span>
            </div>
          ) : error ? (
            <div className="rounded-3xl border-2 border-dashed border-red-200 bg-red-50/60 px-6 py-14 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-red-100 text-red-600">
                <Icon name="alert" className="h-8 w-8" />
              </div>
              <p className="mt-4 font-semibold text-red-700">
                Unable to load materials
              </p>

              <button
                type="button"
                onClick={loadMaterials}
                className="mt-4 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-teal-500/30 transition hover:-translate-y-0.5"
              >
                Try again
              </button>
            </div>
          ) : publishedMaterials.length === 0 ? (
            <div className="relative overflow-hidden rounded-3xl border-2 border-dashed border-teal-200 bg-white px-6 py-16 text-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-teal-100 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 -right-10 h-40 w-40 rounded-full bg-orange-100 blur-2xl"
              />
              <div className="relative mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-2xl shadow-teal-500/40 sm-float">
                <Icon name="book" className="h-10 w-10" />
              </div>

              <h3 className="relative mt-6 text-xl font-bold">
                No study materials available
              </h3>

              <p className="relative mx-auto mt-2 max-w-sm text-sm text-zinc-500">
                Your faculty&apos;s published learning resources will appear
                here.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {publishedMaterials.map((material, index) => {
                const gradient = fileGradient(material.file_extension);
                const meta = categoryMeta(material.category);
                const faculty = material.uploader_name || "Faculty";
                const ext = getFileIcon(material.file_extension);

                const publishedTime = material.published_at
                  ? new Date(material.published_at).getTime()
                  : NaN;
                const isNew =
                  now !== null &&
                  !Number.isNaN(publishedTime) &&
                  now - publishedTime < 7 * 24 * 60 * 60 * 1000;
                const isPopular =
                  topDownloads > 0 &&
                  (material.download_count || 0) === topDownloads;

                return (
                  <article
                    key={material.id}
                    id={`student-material-${material.id}`}
                    style={{ animationDelay: `${Math.min(index, 9) * 70}ms` }}
                    className="sm-fade group relative flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_16px_36px_-26px_rgba(15,23,60,0.45)] ring-1 ring-zinc-200/70 transition duration-300 hover:-translate-y-2 hover:shadow-[0_32px_56px_-24px_rgba(15,118,110,0.45)] hover:ring-teal-200"
                  >
                    {/* BANNER */}
                    <div
                      className={`relative h-32 overflow-hidden bg-gradient-to-br ${gradient}`}
                    >
                      <div
                        aria-hidden="true"
                        className="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/15 transition duration-500 group-hover:scale-125"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute -bottom-12 left-10 h-32 w-32 rounded-full bg-black/10"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_bottom_left,black,transparent_70%)]"
                      />
                      {material.category !== "ASSIGNMENTS" && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -bottom-3 right-4 select-none text-7xl font-black tracking-tighter text-white/20"
                        >
                          {ext}
                        </span>
                      )}

                      <div className="relative flex h-full items-start justify-between p-4">
                        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/95 text-sm font-extrabold tracking-wide text-zinc-800 shadow-xl transition duration-300 group-hover:rotate-6 group-hover:scale-105">
                          {material.category === "ASSIGNMENTS" ? (
                            <Icon
                              name="clipboard"
                              className="h-6 w-6 text-purple-700"
                            />
                          ) : (
                            ext
                          )}
                        </span>

                        {material.category !== "ASSIGNMENTS" && (
                          <div className="flex flex-col items-end gap-1.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-emerald-700 shadow">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              PUBLISHED
                            </span>
                            {isNew && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-1 text-[10px] font-extrabold text-amber-950 shadow">
                                <Icon name="bolt" className="h-3 w-3" />
                                NEW
                              </span>
                            )}
                            {isPopular && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-1 text-[10px] font-extrabold text-white shadow">
                                <Icon name="star" className="h-3 w-3" />
                                POPULAR
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* BODY */}
                    <div className="flex flex-1 flex-col p-5">
                      <span
                        className={`inline-flex w-fit items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-bold tracking-wide ring-1 ${meta.chip}`}
                      >
                        <Icon name={meta.icon} className="h-3 w-3" />
                        {material.category.replaceAll("_", " ")}
                      </span>

                      <h3 className="mt-3 break-words text-lg font-bold leading-snug tracking-tight">
                        {material.title}
                      </h3>

                      <p className="mt-1 break-all text-xs text-zinc-400">
                        {material.original_filename}
                      </p>

                      {(material.subject || material.topic) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {material.subject && (
                            <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600">
                              Subject: {material.subject}
                            </span>
                          )}
                          {material.topic && (
                            <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600">
                              Topic: {material.topic}
                            </span>
                          )}
                        </div>
                      )}

                      {material.description && (
                        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-zinc-600">
                          {material.description}
                        </p>
                      )}

                      {material.category === "ASSIGNMENTS" && (
                        <div className="mt-3 space-y-2 rounded-2xl border border-purple-100 bg-purple-50/50 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                                !material.student_submission
                                  ? "bg-zinc-100 text-zinc-700 ring-zinc-200"
                                  : material.student_submission.submission_status === "EVALUATED"
                                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                    : material.student_submission.submission_status === "RESUBMISSION_REQUIRED"
                                      ? "bg-rose-50 text-rose-700 ring-rose-200"
                                      : material.student_submission.submission_status === "UNDER_REVIEW"
                                        ? "bg-amber-50 text-amber-700 ring-amber-200"
                                        : material.student_submission.is_late
                                          ? "bg-orange-50 text-orange-700 ring-orange-200"
                                          : "bg-blue-50 text-blue-700 ring-blue-200"
                              }`}
                            >
                              {!material.student_submission
                                ? "Not Submitted"
                                : material.student_submission.submission_status === "EVALUATED"
                                  ? "Checked"
                                  : material.student_submission.display_status}
                            </span>

                            {material.max_marks != null && (
                              <span className="font-bold text-purple-900">
                                {material.student_submission?.marks_obtained != null
                                  ? `Score: ${material.student_submission.marks_obtained} / ${material.max_marks}`
                                  : `Max Marks: ${material.max_marks}`}
                              </span>
                            )}
                          </div>

                          {material.submission_deadline && (
                            <p className="text-[11px] font-medium text-zinc-600">
                              Due: {formatDate(material.submission_deadline)}
                            </p>
                          )}

                          {material.student_submission?.submitted_at && (
                            <p className="text-[11px] font-medium text-emerald-700">
                              Submitted: {formatDate(material.student_submission.submitted_at)}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="mb-5 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br text-[11px] font-bold uppercase text-white shadow-md ${avatarColor(faculty)}`}
                          >
                            {faculty.charAt(0)}
                          </span>
                          <span className="font-semibold text-zinc-700">
                            {faculty}
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1.5">
                          <Icon
                            name="calendar"
                            className="h-3.5 w-3.5 text-teal-500"
                          />
                          {formatDate(material.published_at)}
                        </span>
                      </div>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2.5 border-t border-dashed border-zinc-200 pt-4">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="rounded-lg bg-zinc-100 px-2.5 py-1.5 font-semibold text-zinc-600">
                            {formatFileSize(material.file_size)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1.5 font-semibold text-orange-700 ring-1 ring-orange-100">
                            <Icon name="download" className="h-3.5 w-3.5" />
                            {material.download_count}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {material.category === "ASSIGNMENTS" && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveAssignmentId(material.id);
                                void markRead({ material_id: material.id });
                              }}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-purple-600/25 transition hover:-translate-y-0.5"
                            >
                              {material.student_submission
                                ? material.can_submit
                                  ? "Resubmit"
                                  : "View Submission"
                                : material.can_submit === false
                                  ? "Submission Closed"
                                  : "Submit Assignment"}
                            </button>
                          )}

                          <a
                            href={`/api/study-materials/${encodeURIComponent(
                              material.id
                            )}/download`}
                            onClick={() => {
                              void markRead({ material_id: material.id });
                            }}
                            className={`sm-shine-btn relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r px-4 py-2.5 text-xs font-bold text-white shadow-lg transition hover:-translate-y-0.5 ${meta.grad} ${meta.shadow}`}
                          >
                            <span
                              aria-hidden="true"
                              className="sm-shine pointer-events-none absolute inset-y-0 -left-full w-1/3 bg-white/40"
                            />
                            <Icon name="download" className="relative h-4 w-4" />
                            <span className="relative">Download</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="border-t border-zinc-200 pb-2 pt-5 text-center text-xs text-zinc-400">
          © 2026 Knowletive. Student Development & Management System.
        </footer>
      </div>

      <StudentAssignmentModal
        key={activeAssignmentId ?? "closed"}
        materialId={activeAssignmentId}
        onClose={() => setActiveAssignmentId(null)}
        onSubmitted={() => {
          void loadMaterials();
          void refreshNotificationSummary();
        }}
      />
    </main>
  );
}