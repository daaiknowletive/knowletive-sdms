
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStudentNotificationsOptional } from "@/components/student/StudentNotificationProvider";

interface Notification {
  id: number | string;
  title: string;
  message?: string;
  is_read: boolean;
  created_at?: string;
}

interface NotificationResponse {
  items: Notification[];
  unread_count: number;
}

interface NotificationBellProps {
  href: string;
  filterTitle?: string;
}

export default function NotificationBell({
  href,
  filterTitle,
}: NotificationBellProps) {
  const router = useRouter();
  const studentContext = useStudentNotificationsOptional();
  const useCentralStudentState = Boolean(studentContext && !filterTitle);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [openingId, setOpeningId] = useState<string | number | null>(null);

  const fetchLegacyNotifications = useCallback(async () => {
    try {
      const response = await fetch(
        "/api/notifications?page=1&page_size=100",
        { cache: "no-store" }
      );

      if (!response.ok) return;

      const data: NotificationResponse = await response.json();

      const allItems = data.items || [];

      const filtered = filterTitle
        ? allItems.filter(
            (notification) => notification.title === filterTitle
          )
        : allItems;

      setNotifications(filtered);

      setUnreadCount(
        filtered.filter((notification) => !notification.is_read).length
      );
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    }
  }, [filterTitle]);

  const fetchNotifications = useCallback(async () => {
    if (useCentralStudentState && studentContext) {
      setLoading(true);
      try {
        await studentContext.refreshNotifications();
      } finally {
        setLoading(false);
      }
      return;
    }

    await fetchLegacyNotifications();
  }, [fetchLegacyNotifications, studentContext, useCentralStudentState]);

  useEffect(() => {
    if (useCentralStudentState) return;

    let cancelled = false;
    const syncInitial = async () => {
      await Promise.resolve();
      if (!cancelled) {
        await fetchLegacyNotifications();
      }
    };
    void syncInitial();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchLegacyNotifications();
      }
    }, 15000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchLegacyNotifications();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchLegacyNotifications, useCentralStudentState]);

  const activeNotifications: Notification[] =
    useCentralStudentState && studentContext
      ? studentContext.notifications
      : notifications;
  const activeUnreadCount =
    useCentralStudentState && studentContext
      ? studentContext.totalUnread
      : unreadCount;

  const handleNotificationClick = async (
    notification: Notification
  ) => {
    if (openingId !== null) return;

    setOpeningId(notification.id);

    try {
      if (useCentralStudentState && studentContext) {
        if (!notification.is_read) {
          await studentContext.markNotificationRead(notification.id);
        }
      } else if (!notification.is_read) {
        // Mark the selected notification as read.
        const response = await fetch(
          `/api/notifications/${encodeURIComponent(
            String(notification.id)
          )}/read`,
          {
            method: "POST",
          }
        );

        if (response.ok) {
          setNotifications((previous) =>
            previous.map((item) =>
              item.id === notification.id
                ? { ...item, is_read: true }
                : item
            )
          );

          setUnreadCount((previous) => Math.max(0, previous - 1));
        }
      }
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
    } finally {
      setIsOpen(false);
      setOpeningId(null);

      // Open the configured destination after selecting the message.
      router.push(href);
    }
  };

  const formatDate = (date?: string) => {
    if (!date) return "";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return "";

    return parsed.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="relative">
      {/* BELL BUTTON */}
      <button
        type="button"
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label={`Notifications, ${activeUnreadCount} unread`}
        aria-expanded={isOpen}
        className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:bg-blue-50 hover:text-blue-700"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-5 w-5"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M10 21h4"
          />
        </svg>

        {activeUnreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white shadow-sm ring-2 ring-white"
          >
            {activeUnreadCount > 99 ? "99+" : activeUnreadCount}
          </span>
        )}
      </button>

      {/* NOTIFICATION DROPDOWN */}
      {isOpen && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />

          <div className="absolute right-0 top-12 z-50 w-[340px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-[390px]">
            {/* HEADER */}
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Notifications
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {activeUnreadCount} unread notification
                  {activeUnreadCount !== 1 ? "s" : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={fetchNotifications}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50"
              >
                ↻ Refresh
              </button>
            </div>

            {/* NOTIFICATION LIST */}
            <div className="max-h-[420px] overflow-y-auto">
              {loading ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  Loading notifications...
                </p>
              ) : activeNotifications.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <div className="mb-3 text-3xl">🔔</div>
                  <p className="text-sm font-semibold text-slate-700">
                    No notifications
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    New notifications will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {activeNotifications.map((notification) => (
                    <button
                      type="button"
                      key={notification.id}
                      disabled={openingId !== null}
                      onClick={() =>
                        handleNotificationClick(notification)
                      }
                      className={`block w-full px-4 py-4 text-left transition hover:bg-blue-50/70 disabled:opacity-60 ${
                        !notification.is_read ? "bg-blue-50/40" : "bg-white"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4 w-4"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M12 20h9"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"
                            />
                          </svg>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-slate-800">
                              {notification.title}
                            </p>

                            {!notification.is_read && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                            )}
                          </div>

                          <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                            {notification.message ||
                              "Click to view this notification."}
                          </p>

                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-[10px] text-slate-400">
                              {formatDate(notification.created_at)}
                            </span>

                            <span className="text-[10px] font-bold text-blue-600">
                              {openingId === notification.id
                                ? "Opening..."
                                : "Open notification →"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* FOOTER */}
            <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
              <p className="text-center text-[11px] text-slate-500">
                Click a notification to open its destination.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
