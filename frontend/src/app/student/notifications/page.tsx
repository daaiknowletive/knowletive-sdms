"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useStudentNotificationsOptional } from "@/components/student/StudentNotificationProvider";

interface Notification {
  id: number;
  user_id: number;
  announcement_id: number;
  community_post_id?: number | string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  read_at: string | null;
}

interface NotificationListResponse {
  items: Notification[];
  total: number;
  unread_count: number;
}

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

type Tone = "blue" | "emerald" | "violet" | "amber" | "sky" | "rose";

const TONES: Record<Tone, { chip: string; bar: string }> = {
  blue: { chip: "bg-blue-50 text-blue-600 ring-blue-100", bar: "from-blue-500 to-blue-600" },
  emerald: { chip: "bg-emerald-50 text-emerald-600 ring-emerald-100", bar: "from-emerald-400 to-emerald-600" },
  violet: { chip: "bg-violet-50 text-violet-600 ring-violet-100", bar: "from-violet-400 to-violet-600" },
  amber: { chip: "bg-amber-50 text-amber-600 ring-amber-100", bar: "from-amber-400 to-amber-500" },
  sky: { chip: "bg-sky-50 text-sky-600 ring-sky-100", bar: "from-sky-400 to-sky-600" },
  rose: { chip: "bg-rose-50 text-rose-600 ring-rose-100", bar: "from-rose-400 to-rose-500" },
};

const CARD =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] ring-1 ring-white/60";

type IconName =
  | "bell"
  | "mail"
  | "check"
  | "checkall"
  | "refresh"
  | "alert"
  | "clock"
  | "back"
  | "dashboard"
  | "inbox"
  | "search"
  | "calendar"
  | "chevron"
  | "arrow";

const ICON_PATHS: Record<IconName, ReactNode> = {
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </>
  ),
  checkall: (
    <>
      <path d="m2 13 4 4L14 8" />
      <path d="m10 17 1 1L22 7" />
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
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5v.01" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  dashboard: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13 6.5 5h11L20 13v6H4v-6Z" />
      <path d="M4 13h5l1 2h4l1-2h5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

function ReadRing({
  percent,
  loading,
}: {
  percent: number;
  loading: boolean;
}) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const value = loading ? 0 : Math.max(0, Math.min(100, percent));

  return (
    <div
      className="relative hidden h-24 w-24 shrink-0 sm:block"
      role="img"
      aria-label={`${Math.round(value)} percent of notifications read`}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="8"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#7dd3fc"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-xl font-bold leading-none tabular-nums">
            {loading ? "–" : Math.round(value)}
            <span className="text-xs font-semibold">%</span>
          </div>
          <div className="mt-1 text-[9px] font-bold tracking-[0.16em] text-sky-100">
            READ
          </div>
        </div>
      </div>
    </div>
  );
}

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

export default function StudentNotificationsPage() {
  const studentNotifications = useStudentNotificationsOptional();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "unread" | "read">("all");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const toggleExpanded = (id: number) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "/api/notifications?page=1&page_size=100",
        { method: "GET", cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Unable to load notifications.");
      }

      const data: NotificationListResponse = await response.json();

      setNotifications(data.items || []);
      setTotal(data.total || 0);
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markAsRead = async (id: number) => {
    try {
      const response = await fetch(`/api/notifications/${id}/read`, {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Unable to mark notification as read.");
      }

      await fetchNotifications();
      await studentNotifications?.refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    }
  };

  const markAllAsRead = async () => {
    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Unable to mark all notifications as read.");
      }

      await fetchNotifications();
      await studentNotifications?.refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const readCount = Math.max(total - unreadCount, 0);

  const { query, visible, groups, unreadTabCount, readTabCount } = useMemo(() => {
    const query = search.trim().toLowerCase();
    let unread = 0;
    let read = 0;

    const filtered: Notification[] = [];
    for (const item of notifications) {
      if (item.is_read) read += 1;
      else unread += 1;

      const matchesFilter =
        filter === "unread"
          ? !item.is_read
          : filter === "read"
            ? item.is_read
            : true;

      if (!matchesFilter) continue;

      if (
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.message.toLowerCase().includes(query)
      ) {
        filtered.push(item);
      }
    }

    const grouped = filtered.reduce<{ label: string; items: Notification[] }[]>(
      (acc, item) => {
        const date = new Date(item.created_at);
        const label = Number.isNaN(date.getTime())
          ? "Earlier"
          : date.toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            });
        const last = acc[acc.length - 1];

        if (last && last.label === label) last.items.push(item);
        else acc.push({ label, items: [item] });

        return acc;
      },
      []
    );

    return {
      query,
      visible: filtered,
      groups: grouped,
      unreadTabCount: unread,
      readTabCount: read,
    };
  }, [notifications, filter, search]);

  const readPercent = total > 0 ? ((total - unreadCount) / total) * 100 : 0;

  const filterTabs: { key: "all" | "unread" | "read"; label: string; count: number }[] = [
    { key: "all", label: "All", count: notifications.length },
    {
      key: "unread",
      label: "Unread",
      count: unreadTabCount,
    },
    {
      key: "read",
      label: "Read",
      count: readTabCount,
    },
  ];

  const metrics: {
    title: string;
    value: number;
    description: string;
    icon: IconName;
    tone: Tone;
  }[] = [
    {
      title: "Total Notifications",
      value: total,
      description: "All announcements sent to you",
      icon: "bell",
      tone: "blue",
    },
    {
      title: "Unread",
      value: unreadCount,
      description: "Waiting for your attention",
      icon: "mail",
      tone: "amber",
    },
    {
      title: "Read",
      value: readCount,
      description: "Already reviewed",
      icon: "check",
      tone: "emerald",
    },
  ];

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] font-[family-name:var(--font-body)] text-[#17243a] antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        @media (prefers-reduced-motion:reduce){.k-rise{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px;border-radius:12px}
      `}</style>

      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
        {/* HEADER BANNER */}
        <section className="k-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-300/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]"
          />

          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="flex min-w-0 items-center gap-4">
              <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
                <Icon name="bell" className="h-7 w-7" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#1d4ed8]">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.18em] text-sky-100">
                  <span>KNOWLETIVE</span>
                  <span aria-hidden="true">/</span>
                  <span>STUDENT PORTAL</span>
                </div>

                <h1
                  className={`${BRAND_FONT} mt-2 text-2xl font-bold tracking-[-0.045em] sm:text-4xl`}
                >
                  Notifications
                </h1>

                <p className="mt-2 text-sm text-blue-100/90">
                  Stay updated with announcements and important information.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <ReadRing percent={readPercent} loading={loading} />

              <div className="flex flex-wrap gap-2.5">
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/20"
                >
                  <Icon name="checkall" className="h-4 w-4" />
                  Mark all as read
                </button>
              )}

              <Link
                href="/student/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <Icon name="back" className="h-4 w-4" />
                Back to Dashboard
              </Link>
              </div>
            </div>
          </div>
        </section>

        {/* STATISTICS */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {metrics.map((metric, i) => (
            <article
              key={metric.title}
              style={{ animationDelay: `${i * 70}ms` }}
              className={`${CARD} k-rise group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]`}
            >
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${TONES[metric.tone].bar}`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${TONES[metric.tone].bar}`}
              />
              <Icon
                name={metric.icon}
                className="pointer-events-none absolute -bottom-6 -right-4 h-28 w-28 -rotate-12 text-slate-900 opacity-[0.035] transition duration-500 group-hover:rotate-0 group-hover:opacity-[0.07]"
              />

              <div className="relative flex items-center justify-between gap-3">
                <div className="text-[13px] font-semibold text-slate-500">
                  {metric.title}
                </div>

                <div
                  className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${TONES[metric.tone].chip}`}
                >
                  <Icon name={metric.icon} />
                </div>
              </div>

              <div
                className={`${BRAND_FONT} mt-5 text-3xl font-bold tracking-[-0.04em] text-slate-900`}
              >
                {loading ? (
                  <span className="inline-block h-8 w-14 animate-pulse rounded bg-slate-100" />
                ) : (
                  metric.value.toLocaleString()
                )}
              </div>

              <div className="mt-2 text-xs text-slate-400">
                {metric.description}
              </div>
            </article>
          ))}
        </div>

        {/* ERROR */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <Icon name="alert" className="h-5 w-5 shrink-0" />
            <span className="flex-1">{error}</span>
            <button
              onClick={fetchNotifications}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100"
            >
              Retry
            </button>
          </div>
        )}

        {/* NOTIFICATION LIST */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <h2
                className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
              >
                All Notifications
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Latest announcements from your institution
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label="Filter notifications"
                className="inline-flex rounded-xl bg-slate-100 p-1"
              >
                {filterTabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.key}
                    onClick={() => setFilter(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      filter === tab.key
                        ? "bg-white text-blue-700 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                        filter === tab.key
                          ? "bg-blue-50 text-blue-700"
                          : "bg-slate-200/70 text-slate-500"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              <button
                onClick={fetchNotifications}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <Icon
                  name="refresh"
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
          </div>

          <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-3 sm:px-6">
            <div className="relative max-w-md">
              <label htmlFor="notification-search" className="sr-only">
                Search notifications
              </label>
              <Icon
                name="search"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                id="notification-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search notifications..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </div>
          </div>

          {loading ? (
            <div role="status" className="divide-y divide-slate-100">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex animate-pulse gap-4 p-5 sm:px-6">
                  <div className="h-11 w-11 shrink-0 rounded-xl bg-slate-100" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-1/3 rounded bg-slate-100" />
                    <div className="h-3 w-4/5 rounded bg-slate-100" />
                    <div className="h-3 w-1/5 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
              <span className="sr-only">Loading notifications...</span>
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                <Icon name="bell" className="h-8 w-8" />
              </div>
              <h3
                className={`${BRAND_FONT} mt-5 text-lg font-bold tracking-[-0.03em] text-slate-900`}
              >
                No notifications yet
              </h3>
              <p className="mt-1.5 text-sm text-slate-500">
                New announcements will appear here.
              </p>
            </div>
          ) : visible.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500">
                <Icon name="inbox" className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-semibold text-slate-800">
                Nothing to show here
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {query
                  ? "No notifications match your search."
                  : `No ${filter} notifications right now.`}
              </p>
            </div>
          ) : (
            <div className="space-y-8 p-5 sm:p-7">
              {groups.map((group, groupIndex) => (
                <div key={group.label}>
                  <div className="mb-4 flex items-center gap-3">
                    <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-[11px] font-bold tracking-wide text-blue-700 ring-1 ring-blue-100">
                      <Icon name="calendar" className="h-3.5 w-3.5" />
                      {group.label}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      {group.items.length} notification
                      {group.items.length === 1 ? "" : "s"}
                    </span>
                    <span className="h-px flex-1 bg-gradient-to-r from-slate-200 to-transparent" />
                  </div>

                  <div className="space-y-3">
                    {group.items.map((notification, index) => {
                      const long = notification.message.length > 180;
                      const open = expanded.has(notification.id);
                      const postHref = notification.community_post_id
                        ? `/student/community?post=${encodeURIComponent(
                            String(notification.community_post_id)
                          )}`
                        : null;

                      return (
                        <article
                          key={notification.id}
                          style={{
                            animationDelay: `${Math.min(groupIndex * 3 + index, 8) * 45}ms`,
                          }}
                          className={`k-rise group relative flex flex-col gap-4 rounded-2xl border p-5 transition duration-300 hover:-translate-y-0.5 sm:flex-row sm:items-start sm:justify-between ${
                            !notification.is_read
                              ? "border-blue-200 bg-gradient-to-r from-blue-50/80 to-white shadow-[0_14px_30px_-20px_rgba(37,99,235,0.55)] hover:shadow-[0_18px_36px_-18px_rgba(37,99,235,0.6)]"
                              : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-md"
                          }`}
                        >
                          {!notification.is_read && (
                            <span className="absolute right-4 top-4 flex h-2.5 w-2.5">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-60" />
                              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-blue-500" />
                            </span>
                          )}

                          <div className="flex min-w-0 gap-4">
                            <div
                              className={`mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 transition duration-300 group-hover:scale-105 ${
                                notification.is_read
                                  ? "bg-slate-100 text-slate-400 ring-slate-200"
                                  : "bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/25 ring-blue-400/30"
                              }`}
                            >
                              <Icon name="bell" className="h-5 w-5" />
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 pr-6">
                                {postHref ? (
                                  <Link
                                    href={postHref}
                                    onClick={() => {
                                      if (!notification.is_read) {
                                        void markAsRead(notification.id);
                                      }
                                    }}
                                    className={`font-semibold tracking-tight transition hover:text-blue-700 hover:underline ${
                                      notification.is_read
                                        ? "text-slate-700"
                                        : "text-slate-900"
                                    }`}
                                  >
                                    {notification.title}
                                  </Link>
                                ) : (
                                  <h3
                                    className={`font-semibold tracking-tight ${
                                      notification.is_read
                                        ? "text-slate-700"
                                        : "text-slate-900"
                                    }`}
                                  >
                                    {notification.title}
                                  </h3>
                                )}

                                {!notification.is_read && (
                                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-blue-700 ring-1 ring-blue-200">
                                    NEW
                                  </span>
                                )}
                              </div>

                              <p
                                className={`mt-1.5 whitespace-pre-wrap text-sm leading-6 text-slate-600 ${
                                  long && !open ? "line-clamp-3" : ""
                                }`}
                              >
                                {notification.message}
                              </p>

                              {long && (
                                <button
                                  type="button"
                                  onClick={() => toggleExpanded(notification.id)}
                                  aria-expanded={open}
                                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 transition hover:text-blue-800"
                                >
                                  {open ? "Show less" : "Show more"}
                                  <Icon
                                    name="chevron"
                                    className={`h-3.5 w-3.5 transition ${
                                      open ? "rotate-180" : ""
                                    }`}
                                  />
                                </button>
                              )}

                              {postHref && (
                                <div>
                                  <Link
                                    href={postHref}
                                    onClick={() => {
                                      if (!notification.is_read) {
                                        void markAsRead(notification.id);
                                      }
                                    }}
                                    className="group/link mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-100 transition hover:bg-blue-100"
                                  >
                                    View community post
                                    <Icon
                                      name="arrow"
                                      className="h-3.5 w-3.5 transition group-hover/link:translate-x-0.5"
                                    />
                                  </Link>
                                </div>
                              )}

                              <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-slate-400">
                                <Icon name="clock" className="h-3.5 w-3.5" />
                                {formatDate(notification.created_at)}
                              </p>
                            </div>
                          </div>

                          {!notification.is_read ? (
                            <button
                              onClick={() => markAsRead(notification.id)}
                              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:-translate-y-0.5 hover:bg-blue-50 sm:mt-5"
                            >
                              <Icon name="check" className="h-3.5 w-3.5" />
                              Mark as read
                            </button>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100 sm:mt-1">
                              <Icon name="check" className="h-3.5 w-3.5" />
                              Read
                            </span>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="pb-2 pt-2 text-center text-xs text-slate-400">
          © 2026 Knowletive. Student Development &amp; Management System.
        </footer>
      </div>
    </main>
  );
}