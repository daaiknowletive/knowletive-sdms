"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type StudyMaterialNotificationItem = {
  id: string;
  material_id: string;
  submission_id?: string | null;
  category: string;
  event_type: string;
  title: string;
  message: string;
  material_title: string;
  subject?: string | null;
  topic?: string | null;
  batch_id?: string | null;
  is_read: boolean;
  created_at: string;
  read_at?: string | null;
};

type NotificationSummaryResponse = {
  counts: Record<string, number>;
  total_unread: number;
};

type NotificationListResponse = {
  items: StudyMaterialNotificationItem[];
  counts: Record<string, number>;
  total_unread: number;
};

const EMPTY_COUNTS: Record<string, number> = {
  NOTES: 0,
  ASSIGNMENTS: 0,
  PRESENTATIONS: 0,
  PRACTICALS: 0,
  REFERENCE: 0,
  QUESTION_PAPERS: 0,
  OTHER: 0,
};

export function formatBadgeCount(count: number): string {
  if (count > 99) return "99+";
  return String(count);
}

export function CategoryUnreadBadge({
  count,
  className = "",
}: {
  count: number;
  className?: string;
}) {
  if (!count || count <= 0) return null;
  return (
    <span
      aria-label={`${count} unread notifications`}
      className={`inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold leading-none text-white shadow-md ring-2 ring-white ${className}`}
    >
      {formatBadgeCount(count)}
    </span>
  );
}

export function useStudyMaterialNotifications(pollIntervalMs = 10000) {
  const [counts, setCounts] = useState<Record<string, number>>(EMPTY_COUNTS);
  const [totalUnread, setTotalUnread] = useState(0);
  const [notifications, setNotifications] = useState<
    StudyMaterialNotificationItem[]
  >([]);
  const [loadingList, setLoadingList] = useState(false);

  const refreshSummary = useCallback(async () => {
    try {
      const response = await fetch("/api/study-materials/notifications/summary", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as NotificationSummaryResponse;
      if (data && data.counts) {
        setCounts({ ...EMPTY_COUNTS, ...data.counts });
        setTotalUnread(data.total_unread ?? 0);
      }
    } catch {
      // Keep previous counts on transient network error
    }
  }, []);

  const loadNotifications = useCallback(
    async (category?: string) => {
      setLoadingList(true);
      try {
        const params = new URLSearchParams({ limit: "50" });
        if (category) params.set("category", category);
        const response = await fetch(
          `/api/study-materials/notifications?${params.toString()}`,
          { cache: "no-store" }
        );
        if (!response.ok) return;
        const data = (await response.json()) as NotificationListResponse;
        setNotifications(Array.isArray(data.items) ? data.items : []);
        if (data.counts) {
          setCounts({ ...EMPTY_COUNTS, ...data.counts });
          setTotalUnread(data.total_unread ?? 0);
        }
      } catch {
        // Ignore transient failure
      } finally {
        setLoadingList(false);
      }
    },
    []
  );

  const markRead = useCallback(
    async (payload: {
      notification_id?: string;
      material_id?: string;
      category?: string;
      mark_all?: boolean;
    }) => {
      try {
        const response = await fetch(
          "/api/study-materials/notifications/mark-read",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        if (!response.ok) return;
        const data = (await response.json()) as NotificationSummaryResponse;
        if (data && data.counts) {
          setCounts({ ...EMPTY_COUNTS, ...data.counts });
          setTotalUnread(data.total_unread ?? 0);
        }
        const nowIso = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((item) => {
            const match =
              Boolean(payload.mark_all) ||
              (payload.notification_id && item.id === payload.notification_id) ||
              (payload.material_id && item.material_id === payload.material_id) ||
              (payload.category && item.category === payload.category);
            return match && !item.is_read
              ? { ...item, is_read: true, read_at: nowIso }
              : item;
          })
        );
      } catch {
        // Ignore transient failure
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/study-materials/notifications/summary", {
          cache: "no-store",
        });
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as NotificationSummaryResponse;
        if (!cancelled && data && data.counts) {
          setCounts({ ...EMPTY_COUNTS, ...data.counts });
          setTotalUnread(data.total_unread ?? 0);
        }
      } catch {
        // Ignore transient network error
      }
    })();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshSummary();
      }
    }, pollIntervalMs);

    const handleActive = () => {
      if (document.visibilityState === "visible") {
        void refreshSummary();
      }
    };

    document.addEventListener("visibilitychange", handleActive);
    window.addEventListener("focus", handleActive);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleActive);
      window.removeEventListener("focus", handleActive);
    };
  }, [pollIntervalMs, refreshSummary]);

  return {
    counts,
    totalUnread,
    notifications,
    loadingList,
    refreshSummary,
    loadNotifications,
    markRead,
  };
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

type BellProps = {
  totalUnread: number;
  notifications: StudyMaterialNotificationItem[];
  loadingList: boolean;
  onOpenPanel: () => void;
  onSelectNotification: (item: StudyMaterialNotificationItem) => void;
  onMarkSingleRead: (id: string) => void;
  onMarkAllRead: () => void;
  accent?: "teal" | "blue";
};

export function StudyMaterialNotificationBell({
  totalUnread,
  notifications,
  loadingList,
  onOpenPanel,
  onSelectNotification,
  onMarkSingleRead,
  onMarkAllRead,
  accent = "teal",
}: BellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const accentBorder =
    accent === "blue"
      ? "hover:border-blue-300 hover:text-blue-700"
      : "hover:border-teal-300 hover:text-teal-700";

  const badgeButtonText =
    accent === "blue"
      ? "text-blue-700 hover:text-blue-800"
      : "text-teal-700 hover:text-teal-800";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) {
            onOpenPanel();
          }
        }}
        aria-label="Study material notifications"
        aria-expanded={open}
        className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:-translate-y-0.5 ${accentBorder}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        {totalUnread > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold text-white shadow ring-2 ring-white">
            {formatBadgeCount(totalUnread)}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Study Materials Notifications"
          className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[400px]"
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Notifications
              </h3>
              <p className="text-[11px] font-medium text-slate-500">
                {totalUnread > 0
                  ? `${totalUnread} unread update${totalUnread === 1 ? "" : "s"}`
                  : "All caught up"}
              </p>
            </div>
            {totalUnread > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className={`text-xs font-bold ${badgeButtonText}`}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[400px] divide-y divide-slate-100 overflow-y-auto">
            {loadingList && notifications.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                No notifications yet in Study Materials.
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 transition ${
                    item.is_read
                      ? "bg-white hover:bg-slate-50"
                      : "bg-red-50/35 hover:bg-red-50/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onSelectNotification(item);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!item.is_read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
                        )}
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                          {item.category.replaceAll("_", " ")}
                        </span>
                        <span className="text-[10px] font-medium text-slate-400">
                          {formatTime(item.created_at)}
                        </span>
                      </div>

                      <p className="mt-1 text-xs font-bold text-slate-900">
                        {item.title}
                      </p>

                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                        {item.message}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {item.material_title}
                        </span>
                        {item.subject && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                            {item.subject}
                          </span>
                        )}
                        {item.topic && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                            {item.topic}
                          </span>
                        )}
                      </div>
                    </button>

                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={() => onMarkSingleRead(item.id)}
                        className="shrink-0 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
