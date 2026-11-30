"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

interface StudyMaterial {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  topic?: string | null;
  category: string;
  status: string;
  original_filename: string;
  file_extension: string;
  file_size: number;
  download_count: number;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  published_at?: string | null;
  batch_ids: string[];
  batch_names?: string[];
  uploader_name?: string | null;
}

interface ApiResponse {
  items: StudyMaterial[];
  total: number;
  page: number;
  page_size: number;
}

interface FacultySummary {
  name: string;
  total: number;
  published: number;
  drafts: number;
  archived: number;
  downloads: number;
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

const STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"];

function formatDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatSize(bytes: number) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function statusClass(status: string) {
  switch (status) {
    case "PUBLISHED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-200/70";
    case "DRAFT":
      return "bg-amber-50 text-amber-700 ring-amber-200/70";
    case "ARCHIVED":
      return "bg-zinc-100 text-zinc-600 ring-zinc-200";
    default:
      return "bg-gray-100 text-gray-700 ring-gray-200";
  }
}

const CATEGORY_CHIP: Record<string, string> = {
  NOTES: "bg-blue-50 text-blue-700 ring-blue-200/70",
  ASSIGNMENTS: "bg-violet-50 text-violet-700 ring-violet-200/70",
  PRESENTATIONS: "bg-orange-50 text-orange-700 ring-orange-200/70",
  PRACTICALS: "bg-sky-50 text-sky-700 ring-sky-200/70",
  REFERENCE: "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
  QUESTION_PAPERS: "bg-rose-50 text-rose-700 ring-rose-200/70",
  OTHER: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

const CATEGORY_BAR: Record<string, string> = {
  NOTES: "bg-blue-500",
  ASSIGNMENTS: "bg-violet-500",
  PRESENTATIONS: "bg-orange-500",
  PRACTICALS: "bg-sky-500",
  REFERENCE: "bg-indigo-500",
  QUESTION_PAPERS: "bg-rose-500",
  OTHER: "bg-zinc-400",
};

const AVATAR_COLORS = [
  "from-blue-500 to-sky-400",
  "from-orange-500 to-rose-500",
  "from-sky-500 to-indigo-500",
  "from-amber-500 to-orange-400",
  "from-rose-500 to-pink-400",
  "from-indigo-500 to-violet-400",
];
function fileTileClass(extension: string) {
  const ext = (extension || "").replace(".", "").toLowerCase();

  if (ext === "pdf") return "bg-rose-50 text-rose-600 ring-rose-200/70";
  if (["doc", "docx", "txt", "rtf"].includes(ext))
    return "bg-blue-50 text-blue-600 ring-blue-200/70";
  if (["ppt", "pptx"].includes(ext))
    return "bg-orange-50 text-orange-600 ring-orange-200/70";
  if (["xls", "xlsx", "csv"].includes(ext))
    return "bg-emerald-50 text-emerald-600 ring-emerald-200/70";
  if (["zip", "rar", "7z"].includes(ext))
    return "bg-violet-50 text-violet-600 ring-violet-200/70";
  return "bg-zinc-100 text-zinc-600 ring-zinc-200";
}

function statusDot(status: string) {
  switch (status) {
    case "PUBLISHED":
      return "bg-emerald-500";
    case "DRAFT":
      return "bg-amber-500";
    default:
      return "bg-zinc-400";
  }
}

type IconName =
  | "library"
  | "publish"
  | "draft"
  | "archive"
  | "download"
  | "users"
  | "search"
  | "refresh"
  | "dashboard"
  | "alert"
  | "calendar"
  | "batch"
  | "close"
  | "chart"
  | "star";

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}) {
  const paths: Record<IconName, ReactNode> = {
    library: (
      <>
        <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
        <path d="M4 19a2 2 0 0 1 2-2h13" />
      </>
    ),
    publish: (
      <>
        <path d="m21 3-9.5 9.5" />
        <path d="m21 3-6.5 18-3-8-8-3L21 3Z" />
      </>
    ),
    draft: (
      <>
        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
        <path d="m13.5 6.5 4 4" />
      </>
    ),
    archive: (
      <>
        <rect x="3" y="4" width="18" height="5" rx="1.5" />
        <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
      </>
    ),
    download: (
      <>
        <path d="M12 4v12M7 11l5 5 5-5" />
        <path d="M4 18v1a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
        <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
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
    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16.5v.01" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    batch: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </>
    ),
    close: <path d="M6 6l12 12M18 6 6 18" />,
    chart: (
      <>
        <path d="M4 19V5M4 19h16" />
        <path d="M8 15v-4M12 15V8M16 15v-6" />
      </>
    ),
    star: (
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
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
      {paths[name]}
    </svg>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${statusClass(status)}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${statusDot(status)}`} />
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

function Avatar({
  name,
  index = 0,
  size = "h-9 w-9 text-sm",
}: {
  name: string;
  index?: number;
  size?: string;
}) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-semibold uppercase text-white shadow-md ${size} ${
        AVATAR_COLORS[index % AVATAR_COLORS.length]
      }`}
    >
      {name.charAt(0)}
    </span>
  );
}

function Donut({
  segments,
  total,
  loading,
}: {
  segments: { value: number; color: string }[];
  total: number;
  loading: boolean;
}) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="#f4f4f5"
          strokeWidth="12"
        />
        {!loading &&
          total > 0 &&
          segments.map((segment) => {
            const length = (segment.value / total) * circumference;
            const circle = (
              <circle
                key={segment.color}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth="12"
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={-offset}
              />
            );
            offset += length;
            return circle;
          })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-2xl font-semibold tabular-nums leading-none text-zinc-900">
            {loading ? "–" : total}
          </p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Loaded
          </p>
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminStudyMaterialsPage() {
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [facultyFilter, setFacultyFilter] = useState("");

  const loadMaterials = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: "1",
        page_size: "100",
      });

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

      const result: ApiResponse = data;

      setMaterials(Array.isArray(result.items) ? result.items : []);
      setTotal(result.total ?? 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load study materials."
      );
      setMaterials([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const facultySummaries = useMemo(() => {
    const grouped = new Map<string, FacultySummary>();

    materials.forEach((material) => {
      const name = material.uploader_name || "Unknown Faculty";

      if (!grouped.has(name)) {
        grouped.set(name, {
          name,
          total: 0,
          published: 0,
          drafts: 0,
          archived: 0,
          downloads: 0,
        });
      }

      const faculty = grouped.get(name)!;

      faculty.total += 1;
      faculty.downloads += material.download_count || 0;

      if (material.status === "PUBLISHED") faculty.published += 1;
      if (material.status === "DRAFT") faculty.drafts += 1;
      if (material.status === "ARCHIVED") faculty.archived += 1;
    });

    return Array.from(grouped.values()).sort(
      (a, b) => b.total - a.total
    );
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    const query = search.trim().toLowerCase();

    return materials.filter((material) => {
      const matchesSearch =
        !query ||
        material.title.toLowerCase().includes(query) ||
        (material.subject || "").toLowerCase().includes(query) ||
        (material.topic || "").toLowerCase().includes(query) ||
        material.original_filename.toLowerCase().includes(query) ||
        (material.uploader_name || "").toLowerCase().includes(query);

      const matchesCategory =
        !category || material.category === category;

      const matchesStatus =
        !status || material.status === status;

      const matchesFaculty =
        !facultyFilter ||
        (material.uploader_name || "Unknown Faculty") === facultyFilter;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus &&
        matchesFaculty
      );
    });
  }, [materials, search, category, status, facultyFilter]);

  const publishedCount = materials.filter(
    (item) => item.status === "PUBLISHED"
  ).length;

  const draftCount = materials.filter(
    (item) => item.status === "DRAFT"
  ).length;

  const archivedCount = materials.filter(
    (item) => item.status === "ARCHIVED"
  ).length;

  const totalDownloads = materials.reduce(
    (sum, item) => sum + (item.download_count || 0),
    0
  );

  const hasFilters = Boolean(search || category || status || facultyFilter);

  function clearFilters() {
    setSearch("");
    setCategory("");
    setStatus("");
    setFacultyFilter("");
  }

  const share = (value: number) =>
    materials.length ? Math.round((value / materials.length) * 100) : 0;

  const downloadedShare = share(
    materials.filter((m) => (m.download_count || 0) > 0).length
  );

  const maxFacultyTotal = Math.max(1, ...facultySummaries.map((f) => f.total));

  const categoryCounts = CATEGORIES.map((item) => ({
    key: item,
    count: materials.filter((m) => m.category === item).length,
  }));
  const maxCategory = Math.max(1, ...categoryCounts.map((c) => c.count));

  const topMaterial = materials.reduce<StudyMaterial | null>(
    (best, item) =>
      !best || (item.download_count || 0) > (best.download_count || 0)
        ? item
        : best,
    null
  );

  const metrics = [
    {
      label: "Total materials",
      value: total,
      note: "All faculty uploads",
      icon: "library" as IconName,
      grad: "from-indigo-500 to-blue-500",
      glow: "shadow-indigo-500/30",
      progress: materials.length ? 100 : 0,
    },
    {
      label: "Published",
      value: publishedCount,
      note: `${share(publishedCount)}% live for students`,
      icon: "publish" as IconName,
      grad: "from-emerald-500 to-blue-400",
      glow: "shadow-emerald-500/30",
      progress: share(publishedCount),
    },
    {
      label: "Drafts",
      value: draftCount,
      note: `${share(draftCount)}% awaiting publish`,
      icon: "draft" as IconName,
      grad: "from-amber-500 to-orange-400",
      glow: "shadow-amber-500/30",
      progress: share(draftCount),
    },
    {
      label: "Archived",
      value: archivedCount,
      note: `${share(archivedCount)}% retired`,
      icon: "archive" as IconName,
      grad: "from-slate-500 to-zinc-400",
      glow: "shadow-slate-500/30",
      progress: share(archivedCount),
    },
    {
      label: "Total downloads",
      value: totalDownloads,
      note: `${downloadedShare}% downloaded at least once`,
      icon: "download" as IconName,
      grad: "from-violet-500 to-fuchsia-500",
      glow: "shadow-violet-500/30",
      progress: downloadedShare,
    },
  ];

  const statusTabs = [
    { label: "All", value: "", count: materials.length },
    { label: "Published", value: "PUBLISHED", count: publishedCount },
    { label: "Drafts", value: "DRAFT", count: draftCount },
    { label: "Archived", value: "ARCHIVED", count: archivedCount },
  ];

  const RANK_BADGE = [
    "bg-amber-100 text-amber-700 ring-amber-200",
    "bg-zinc-100 text-zinc-600 ring-zinc-200",
    "bg-orange-100 text-orange-700 ring-orange-200",
  ];

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] px-4 py-6 font-[family-name:var(--font-body)] text-[#17243a] antialiased sm:px-8">
      <style>{`
        @keyframes sa-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
        .sa-rise { animation: sa-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
        @media (prefers-reduced-motion: reduce) { .sa-rise { animation: none; } }
      `}</style>

      <div className="mx-auto max-w-[1500px] space-y-6">
        {/* HEADER ROW */}
        <div className="sa-rise flex flex-wrap items-end justify-between gap-4">
          <div>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-slate-500"
            >
              <Icon name="library" className="h-4 w-4 text-blue-600" />
              <span>Knowletive</span>
              <span className="text-slate-300">/</span>
              <span>Super Admin</span>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-800">Monitoring</span>
            </nav>

            <h1 className="mt-2 font-[family-name:var(--font-brand)] text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              <span className="bg-gradient-to-r from-[#0e2a6b] via-[#1d4ed8] to-[#38bdf8] bg-clip-text text-transparent">
                Study Materials
              </span>{" "}
              <span className="text-slate-900">Monitoring</span>
            </h1>

            <p className="mt-1.5 text-sm text-slate-500">
              Monitor faculty contributions and learning resources shared with
              students.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadMaterials}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:text-blue-700 disabled:opacity-60"
            >
              <Icon
                name="refresh"
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            <Link
              href="/super-admin/dashboard"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-500/30 transition hover:-translate-y-0.5"
            >
              <Icon name="dashboard" className="h-4 w-4" />
              Back to dashboard
            </Link>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 shadow-lg"
          >
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* KPI BAND */}
        <section
          className="sa-rise relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)]"
          style={{ animationDelay: "0.08s" }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-10 bottom-0 h-48 w-48 rounded-full bg-violet-400/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-56 w-56 rounded-full bg-sky-300/30 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]"
          />
          <div className="relative grid sm:grid-cols-2 xl:grid-cols-5 xl:divide-x xl:divide-white/15">
            {metrics.map((metric) => (
              <article key={metric.label} className="relative p-5 sm:p-6">
                <div className="flex items-center gap-2 text-sky-100">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15">
                    <Icon name={metric.icon} className="h-4 w-4" />
                  </span>
                  <p className="text-xs font-semibold">{metric.label}</p>
                </div>

                <p className="mt-4 font-[family-name:var(--font-brand)] text-4xl font-extrabold tabular-nums leading-none tracking-[-0.05em]">
                  {loading ? (
                    <span className="inline-block h-9 w-16 animate-pulse rounded bg-white/20" />
                  ) : (
                    metric.value.toLocaleString()
                  )}
                </p>
                <p className="mt-2 text-[11px] text-sky-100/80">
                  {metric.note}
                </p>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-sky-200 transition-all duration-700"
                    style={{ width: `${loading ? 0 : metric.progress}%` }}
                  />
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* SIDE PANEL */}
          <aside className="space-y-6 lg:sticky lg:top-6">
            {/* STATUS DONUT */}
            <section className="rounded-3xl bg-white p-5 shadow-[0_20px_40px_-24px_rgba(15,23,60,0.3)] ring-1 ring-zinc-200/60">
              <h2 className="font-semibold tracking-tight">Publication status</h2>
              <p className="text-xs text-zinc-500">
                How loaded materials are distributed.
              </p>

              <div className="mt-4 flex items-center gap-5">
                <Donut
                  loading={loading}
                  total={materials.length}
                  segments={[
                    { value: publishedCount, color: "#10b981" },
                    { value: draftCount, color: "#f59e0b" },
                    { value: archivedCount, color: "#a1a1aa" },
                  ]}
                />

                <ul className="flex-1 space-y-2.5 text-sm">
                  {[
                    { label: "Published", value: publishedCount, dot: "bg-emerald-500" },
                    { label: "Drafts", value: draftCount, dot: "bg-amber-500" },
                    { label: "Archived", value: archivedCount, dot: "bg-zinc-400" },
                  ].map((row) => (
                    <li key={row.label} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-zinc-600">
                        <span className={`h-2.5 w-2.5 rounded-full ${row.dot}`} />
                        {row.label}
                      </span>
                      <span className="font-semibold tabular-nums text-zinc-900">
                        {loading ? "–" : row.value}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* CATEGORY MIX */}
            {!loading && materials.length > 0 && (
              <section className="sa-rise rounded-3xl bg-white p-5 shadow-[0_20px_40px_-24px_rgba(15,23,60,0.3)] ring-1 ring-zinc-200/60">
                <h2 className="font-semibold tracking-tight">Category mix</h2>
                <p className="text-xs text-zinc-500">
                  Loaded materials grouped by category.
                </p>

                <div className="mt-4 space-y-3.5">
                  {CATEGORIES.map((category) => {
                    const count = materials.filter(
                      (item) => item.category === category
                    ).length;

                    if (count === 0) return null;

                    return (
                      <div key={category}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 font-semibold capitalize text-slate-700">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${CATEGORY_BAR[category] ?? "bg-zinc-400"}`}
                            />
                            {category.replace(/_/g, " ").toLowerCase()}
                          </span>
                          <span className="font-bold tabular-nums text-slate-900">
                            {count}
                          </span>
                        </div>

                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${CATEGORY_BAR[category] ?? "bg-zinc-400"}`}
                            style={{ width: `${(count / materials.length) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* RECENTLY ADDED */}
            {!loading && materials.length > 0 && (
              <section className="sa-rise rounded-3xl bg-white p-5 shadow-[0_20px_40px_-24px_rgba(15,23,60,0.3)] ring-1 ring-zinc-200/60">
                <h2 className="font-semibold tracking-tight">Recently added</h2>
                <p className="text-xs text-zinc-500">
                  Newest uploads from faculty.
                </p>

                <ul className="mt-4 space-y-3">
                  {[...materials]
                    .sort(
                      (a, b) =>
                        new Date(b.created_at).getTime() -
                        new Date(a.created_at).getTime()
                    )
                    .slice(0, 4)
                    .map((item) => (
                      <li key={item.id} className="flex items-center gap-3">
                        <span
                          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[10px] font-bold uppercase ring-1 ${fileTileClass(item.file_extension)}`}
                        >
                          {(item.file_extension || "file").replace(".", "").slice(0, 4)}
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-zinc-500">
                            {item.uploader_name || "Unknown Faculty"} ·{" "}
                            {formatDate(item.created_at)}
                          </p>
                        </div>

                        <span
                          title={item.status}
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusDot(item.status)}`}
                        />
                      </li>
                    ))}
                </ul>
              </section>
            )}

            {/* FACULTY LEADERBOARD */}
            <section className="rounded-3xl bg-white p-5 shadow-[0_20px_40px_-24px_rgba(15,23,60,0.3)] ring-1 ring-zinc-200/60">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/30">
                  <Icon name="users" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-semibold tracking-tight">
                    Faculty Contribution Monitoring
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Select a faculty member to filter the list.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] font-medium text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Published
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Drafts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-zinc-300" />
                  Archived
                </span>
              </div>

              <div className="mt-3 space-y-1">
                {loading ? (
                  <div role="status" className="space-y-3 py-2">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex animate-pulse items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-zinc-100" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 w-1/2 rounded bg-zinc-100" />
                          <div className="h-2 w-full rounded bg-zinc-100" />
                        </div>
                      </div>
                    ))}
                    <span className="sr-only">Loading faculty contribution data...</span>
                  </div>
                ) : facultySummaries.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                    No faculty uploads are available yet.
                  </p>
                ) : (
                  facultySummaries.map((faculty, index) => {
                    const selected = facultyFilter === faculty.name;

                    return (
                      <button
                        type="button"
                        key={faculty.name}
                        aria-pressed={selected}
                        onClick={() =>
                          setFacultyFilter(selected ? "" : faculty.name)
                        }
                        className={`w-full rounded-2xl px-3 py-3 text-left transition ${
                          selected
                            ? "bg-blue-50 ring-1 ring-blue-200"
                            : "hover:bg-zinc-50"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold tabular-nums ${
                              index < 3
                                ? `ring-1 ${RANK_BADGE[index]}`
                                : "text-zinc-400"
                            }`}
                          >
                            {index + 1}
                          </span>
                          <Avatar name={faculty.name} index={index} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-zinc-900">
                              {faculty.name}
                            </p>
                            <p className="text-[11px] text-zinc-500">
                              {faculty.downloads.toLocaleString()} downloads
                            </p>
                          </div>
                          <p className="text-lg font-semibold tabular-nums text-zinc-900">
                            {faculty.total}
                          </p>
                        </div>

                        <div className="ml-9 mt-2.5 h-1.5 rounded-full bg-zinc-100">
                          <div
                            className="flex h-full overflow-hidden rounded-full"
                            style={{
                              width: `${(faculty.total / maxFacultyTotal) * 100}%`,
                            }}
                          >
                            <div
                              className="bg-emerald-500"
                              style={{
                                width: `${(faculty.published / faculty.total) * 100}%`,
                              }}
                            />
                            <div
                              className="bg-amber-400"
                              style={{
                                width: `${(faculty.drafts / faculty.total) * 100}%`,
                              }}
                            />
                            <div
                              className="bg-zinc-300"
                              style={{
                                width: `${(faculty.archived / faculty.total) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* CATEGORY BREAKDOWN */}
            <section className="rounded-3xl bg-white p-5 shadow-[0_20px_40px_-24px_rgba(15,23,60,0.3)] ring-1 ring-zinc-200/60">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/30">
                  <Icon name="chart" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-semibold tracking-tight">By category</h2>
                  <p className="text-xs text-zinc-500">
                    Select a category to filter the list.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-1">
                {categoryCounts.map((item) => {
                  const selected = category === item.key;

                  return (
                    <button
                      type="button"
                      key={item.key}
                      aria-pressed={selected}
                      disabled={loading}
                      onClick={() => setCategory(selected ? "" : item.key)}
                      className={`w-full rounded-xl px-3 py-2 text-left transition ${
                        selected
                          ? "bg-orange-50 ring-1 ring-orange-200"
                          : "hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-700">
                          {item.key.replaceAll("_", " ")}
                        </span>
                        <span className="font-semibold tabular-nums text-zinc-900">
                          {item.count}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-zinc-100">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${CATEGORY_BAR[item.key] ?? "bg-zinc-400"}`}
                          style={{
                            width: `${loading ? 0 : (item.count / maxCategory) * 100}%`,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* MOST DOWNLOADED */}
            {!loading && topMaterial && topMaterial.download_count > 0 && (
              <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1e3a8a] via-blue-600 to-sky-400 p-6 text-white shadow-[0_24px_48px_-20px_rgba(29,78,216,0.6)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:linear-gradient(to_bottom_left,black,transparent_70%)]"
                />
                <p className="relative flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-100">
                  <Icon name="star" className="h-3.5 w-3.5" />
                  Most downloaded
                </p>
                <p className="relative mt-3 text-xl font-semibold leading-snug">
                  {topMaterial.title}
                </p>
                <p className="relative mt-1 text-xs text-blue-100/80">
                  {topMaterial.uploader_name || "Unknown Faculty"}
                </p>
                <p className="relative mt-5 text-4xl font-semibold tabular-nums">
                  {topMaterial.download_count.toLocaleString()}
                  <span className="ml-2 text-sm font-medium text-blue-100/80">
                    downloads
                  </span>
                </p>
              </section>
            )}
          </aside>
          {/* MATERIALS PANEL */}
          <section className="min-w-0 overflow-hidden rounded-3xl bg-white shadow-[0_20px_40px_-24px_rgba(15,23,60,0.3)] ring-1 ring-zinc-200/60">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">
                  All Faculty Study Materials
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Inspect uploaded resources, publication status and student
                  download activity.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Filter by status"
                className="inline-flex rounded-lg bg-zinc-100 p-1"
              >
                {statusTabs.map((tab) => (
                  <button
                    key={tab.label}
                    type="button"
                    role="tab"
                    aria-selected={status === tab.value}
                    onClick={() => setStatus(tab.value)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      status === tab.value
                        ? "bg-white text-zinc-900 shadow-sm"
                        : "text-zinc-500 hover:text-zinc-800"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                        status === tab.value
                          ? "bg-blue-50 text-blue-700"
                          : "bg-zinc-200/70 text-zinc-500"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* FILTERS */}
            <div className="grid gap-3 border-b border-zinc-100 bg-zinc-50/60 px-5 py-3.5 sm:grid-cols-2 xl:grid-cols-[1.6fr_1fr_1fr_auto]">
              <div className="relative">
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search title, subject or faculty..."
                  aria-label="Search study materials"
                  className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>

              <select
                value={facultyFilter}
                onChange={(event) => setFacultyFilter(event.target.value)}
                aria-label="Filter by faculty"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              >
                <option value="">All Faculty</option>
                {facultySummaries.map((faculty) => (
                  <option key={faculty.name} value={faculty.name}>
                    {faculty.name}
                  </option>
                ))}
              </select>

              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-label="Filter by category"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              >
                <option value="">All Categories</option>
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item.replaceAll("_", " ")}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasFilters}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>

            {/* TABLE */}
            {loading ? (
              <div role="status" className="divide-y divide-zinc-100">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-4 px-5 py-4">
                    <div className="h-10 w-10 rounded-lg bg-zinc-100" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-1/3 rounded bg-zinc-100" />
                      <div className="h-3 w-1/5 rounded bg-zinc-100" />
                    </div>
                    <div className="h-6 w-20 rounded-full bg-zinc-100" />
                  </div>
                ))}
                <span className="sr-only">Loading study materials...</span>
              </div>
            ) : filteredMaterials.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-zinc-100 text-zinc-500">
                  <Icon name="search" className="h-6 w-6" />
                </div>
                <h3 className="mt-4 font-semibold">No matching materials found</h3>
                <p className="mt-1.5 text-sm text-zinc-500">
                  Try changing the search or filters.
                </p>
              </div>
            ) : (
              <div className="max-h-[720px] overflow-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead>
                    <tr className="text-[11px] uppercase tracking-wider text-zinc-500">
                      {[
                        "Material",
                        "Faculty",
                        "Category",
                        "Batches",
                        "Status",
                        "Uploaded",
                        "Downloads",
                        "",
                      ].map((heading, i) => (
                        <th
                          key={`${heading}-${i}`}
                          className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50/95 px-4 py-3 font-semibold backdrop-blur first:pl-5 last:pr-5"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-zinc-100">
                    {filteredMaterials.map((material) => {
                      const uploader =
                        material.uploader_name || "Unknown Faculty";
                      const facultyIndex = facultySummaries.findIndex(
                        (f) => f.name === uploader
                      );
                      const batches = material.batch_names ?? [];
                      const ext = (material.file_extension || "")
                        .replace(".", "")
                        .toUpperCase()
                        .slice(0, 4);

                      return (
                        <tr
                          key={material.id}
                          className="align-top transition hover:bg-blue-50/40"
                        >
                          <td className="max-w-[300px] py-4 pl-5 pr-4">
                            <div className="flex items-start gap-3">
                              <span
                                className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[10px] font-bold ring-1 ${fileTileClass(material.file_extension)}`}
                              >
                                {ext || "FILE"}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold leading-snug text-zinc-900">
                                  {material.title}
                                </p>
                                <p className="mt-0.5 break-all text-xs text-zinc-500">
                                  {material.original_filename}
                                </p>
                                {(material.subject || material.topic) && (
                                  <p className="mt-1.5 text-xs text-zinc-500">
                                    {material.subject && (
                                      <span>
                                        <span className="text-zinc-400">Subject:</span>{" "}
                                        {material.subject}
                                      </span>
                                    )}
                                    {material.subject && material.topic && (
                                      <span className="mx-1.5 text-zinc-300">•</span>
                                    )}
                                    {material.topic && (
                                      <span>
                                        <span className="text-zinc-400">Topic:</span>{" "}
                                        {material.topic}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                name={uploader}
                                index={Math.max(facultyIndex, 0)}
                                size="h-8 w-8 text-xs"
                              />
                              <span className="font-medium text-zinc-800">
                                {uploader}
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex whitespace-nowrap rounded-md px-2 py-1 text-[10px] font-bold tracking-wide ring-1 ${
                                CATEGORY_CHIP[material.category] ??
                                CATEGORY_CHIP.OTHER
                              }`}
                            >
                              {material.category.replaceAll("_", " ")}
                            </span>
                          </td>

                          <td className="px-4 py-4">
                            {batches.length > 0 ? (
                              <div className="flex max-w-[180px] flex-wrap gap-1.5">
                                {batches.slice(0, 2).map((name, index) => (
                                  <span
                                    key={`${material.batch_ids[index] || name}-${index}`}
                                    className="rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-700"
                                  >
                                    {name}
                                  </span>
                                ))}
                                {batches.length > 2 && (
                                  <span
                                    title={batches.slice(2).join(", ")}
                                    className="rounded-md bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700"
                                  >
                                    +{batches.length - 2}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs italic text-zinc-400">
                                No batch assigned
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4">
                            <StatusPill status={material.status} />
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-xs text-zinc-500">
                            {formatDate(material.created_at)}
                          </td>

                          <td className="px-4 py-4">
                            <p className="font-semibold tabular-nums text-zinc-900">
                              {material.download_count}
                            </p>
                            <p className="mt-0.5 text-[11px] text-zinc-400">
                              {formatSize(material.file_size)}
                            </p>
                          </td>

                          <td className="py-4 pl-4 pr-5">
                            <a
                              href={`/api/study-materials/${encodeURIComponent(material.id)}/download`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 transition hover:border-blue-600 hover:bg-blue-600 hover:text-white"
                            >
                              <Icon name="download" className="h-3.5 w-3.5" />
                              Download
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 border-t border-zinc-100 bg-zinc-50/60 px-5 py-3 text-xs text-zinc-500">
              <span>
                Showing {filteredMaterials.length} of {materials.length} loaded
                records
              </span>
              <span>
                API total: {total} materials · First 100 records loaded
              </span>
            </div>
          </section>

        </div>

        <footer className="border-t border-zinc-200 pb-2 pt-5 text-center text-xs text-zinc-400">
          © 2026 Knowletive. Student Development & Management System.
        </footer>
      </div>
    </main>
  );
}