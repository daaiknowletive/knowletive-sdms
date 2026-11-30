
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Notification {
  id: number;
  user_id: number;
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

export default function SuperAdminNotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Only College Faculty suggestion notifications
  const suggestionNotifications = notifications.filter(
    (notification) =>
      notification.title === "New Suggestion Received"
  );

  const total = suggestionNotifications.length;

  const unreadCount = suggestionNotifications.filter(
    (notification) => !notification.is_read
  ).length;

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

      // Filter out announcements, holidays and other notifications.
      const suggestions = (data.items || []).filter(
        (notification) =>
          notification.title === "New Suggestion Received"
      );

      setNotifications(suggestions);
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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    }
  };

  const markAllAsRead = async () => {
    try {
      // Mark only suggestion notifications as read.
      const unreadSuggestions = suggestionNotifications.filter(
        (notification) => !notification.is_read
      );

      await Promise.all(
        unreadSuggestions.map(async (notification) => {
          const response = await fetch(
            `/api/notifications/${notification.id}/read`,
            { method: "POST" }
          );

          if (!response.ok) {
            throw new Error(
              `Unable to mark notification ${notification.id} as read.`
            );
          }
        })
      );

      await fetchNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    }
  };

  const formatDate = (date: string) =>
    new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <main className="min-h-screen bg-[#f3f6fc] p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/super-admin/dashboard"
              className="mb-3 inline-flex text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              ← Back to Dashboard
            </Link>

            <p className="text-xs text-slate-400">
              Knowletive / Administration
            </p>

            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              College Faculty Suggestions
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Review suggestions submitted by College Faculty.
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              Mark all as read
            </button>
          )}
        </div>

        {/* SUMMARY CARDS */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Suggestions
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {total}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Unread</p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {unreadCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Read</p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {Math.max(total - unreadCount, 0)}
            </p>
          </div>
        </div>

        {/* ERROR MESSAGE */}
        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
            <button
              onClick={fetchNotifications}
              className="ml-2 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* SUGGESTION NOTIFICATIONS */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-900">
                College Faculty Suggestions
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Notifications about newly submitted suggestions
              </p>
            </div>

            <button
              onClick={fetchNotifications}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Loading suggestions...
            </div>
          ) : suggestionNotifications.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-blue-50 text-3xl">
                💡
              </div>

              <h3 className="font-semibold text-slate-800">
                No College Faculty suggestions yet
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                New suggestions submitted by College Faculty will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {suggestionNotifications.map((notification) => (
                <article
                  key={notification.id}
                  className={`flex flex-col justify-between gap-4 p-5 transition hover:bg-slate-50 sm:flex-row ${
                    !notification.is_read ? "bg-blue-50/50" : ""
                  }`}
                >
                  <div className="flex gap-3">
                    <div
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${
                        notification.is_read
                          ? "bg-slate-100 text-slate-500"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      💡
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-900">
                          {notification.title}
                        </h3>

                        {!notification.is_read && (
                          <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-700">
                            New
                          </span>
                        )}
                      </div>

                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                        {notification.message}
                      </p>

                      <p className="mt-2 text-xs text-slate-400">
                        {formatDate(notification.created_at)}
                      </p>
                    </div>
                  </div>

                  {!notification.is_read && (
                    <button
                      onClick={() => markAsRead(notification.id)}
                      className="self-start rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      Mark as read
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
