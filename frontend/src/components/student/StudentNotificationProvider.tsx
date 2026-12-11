"use client";

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

export type StudentSidebarModule =
  | "study-materials"
  | "spoken-english"
  | "academic-scoring"
  | "project-development"
  | "report-issue"
  | "faculty-communication"
  | "submissions"
  | "daily-work-submissions"
  | "announcements"
  | "community-feed";

export const STUDENT_SIDEBAR_MODULES: readonly StudentSidebarModule[] = [
  "study-materials",
  "spoken-english",
  "academic-scoring",
  "project-development",
  "report-issue",
  "faculty-communication",
  "submissions",
  "daily-work-submissions",
  "announcements",
  "community-feed",
] as const;

export const ROUTE_TO_MODULE: Record<string, StudentSidebarModule> = {
  "/student/study-materials": "study-materials",
  "/student/spoken-english": "spoken-english",
  "/student/scoring": "academic-scoring",
  "/student/projects": "project-development",
  "/student/issues": "report-issue",
  "/student/communication": "faculty-communication",
  "/student/submissions": "submissions",
  "/student/daily-work": "daily-work-submissions",
  "/student/notifications": "announcements",
  "/student/community": "community-feed",
};

export interface StudentNotificationItem {
  id: string;
  student_id?: string | null;
  module_slug?: string | null;
  notification_type?: string | null;
  title: string;
  message: string;
  reference_id?: string | null;
  reference_type?: string | null;
  is_read: boolean;
  created_at: string;
  read_at?: string | null;
}

export type ModuleCountsMap = Record<StudentSidebarModule, number>;

export const EMPTY_MODULE_COUNTS: ModuleCountsMap = {
  "study-materials": 0,
  "spoken-english": 0,
  "academic-scoring": 0,
  "project-development": 0,
  "report-issue": 0,
  "faculty-communication": 0,
  submissions: 0,
  "daily-work-submissions": 0,
  announcements: 0,
  "community-feed": 0,
};

interface SidebarBadgesApiResponse {
  success?: boolean;
  counts?: Partial<Record<StudentSidebarModule, number>>;
  total_unread?: number;
}

interface NotificationsApiResponse {
  success?: boolean;
  items?: StudentNotificationItem[];
  unread_count?: number;
  total?: number;
}

interface MarkModuleReadApiResponse {
  success?: boolean;
  module?: string;
  unread_count?: number;
  total_unread?: number;
}

export interface StudentNotificationContextValue {
  counts: ModuleCountsMap;
  pulsingModules: Partial<Record<StudentSidebarModule, boolean>>;
  totalUnread: number;
  notifications: StudentNotificationItem[];
  loading: boolean;
  error: string | null;
  lastSyncedAt: number | null;
  refreshNotifications: () => Promise<void>;
  markModuleAsRead: (moduleSlug: StudentSidebarModule) => Promise<void>;
  markNotificationRead: (notificationId: string | number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const POLL_INTERVAL_MS = 20000;
const PULSE_DURATION_MS = 1400;

const StudentNotificationContext =
  createContext<StudentNotificationContextValue | null>(null);

export function getModuleFromPathname(
  pathname: string | null
): StudentSidebarModule | null {
  if (!pathname) return null;

  for (const [routePrefix, moduleSlug] of Object.entries(ROUTE_TO_MODULE)) {
    if (pathname === routePrefix || pathname.startsWith(`${routePrefix}/`)) {
      return moduleSlug;
    }
  }
  return null;
}

function normalizeCounts(
  raw?: Partial<Record<StudentSidebarModule, number>>
): ModuleCountsMap {
  const next: ModuleCountsMap = { ...EMPTY_MODULE_COUNTS };
  if (!raw) return next;

  for (const mod of STUDENT_SIDEBAR_MODULES) {
    const val = raw[mod];
    next[mod] = typeof val === "number" && Number.isFinite(val) ? Math.max(0, val) : 0;
  }
  return next;
}

function sumCounts(counts: ModuleCountsMap): number {
  let total = 0;
  for (const mod of STUDENT_SIDEBAR_MODULES) {
    total += counts[mod] || 0;
  }
  return total;
}

function StudentRouteAutoClear({
  markModuleAsRead,
}: {
  markModuleAsRead: (moduleSlug: StudentSidebarModule) => Promise<void>;
}) {
  const pathname = usePathname();
  const lastClearedPathRef = useRef<string | null>(null);

  useEffect(() => {
    const activeModule = getModuleFromPathname(pathname);
    if (!activeModule) {
      lastClearedPathRef.current = null;
      return;
    }

    if (lastClearedPathRef.current === pathname) {
      return;
    }

    lastClearedPathRef.current = pathname;
    void markModuleAsRead(activeModule);
  }, [pathname, markModuleAsRead]);

  return null;
}

export function StudentNotificationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [counts, setCounts] = useState<ModuleCountsMap>({
    ...EMPTY_MODULE_COUNTS,
  });
  const [pulsingModules, setPulsingModules] = useState<
    Partial<Record<StudentSidebarModule, boolean>>
  >({});
  const [totalUnread, setTotalUnread] = useState<number>(0);
  const [notifications, setNotifications] = useState<StudentNotificationItem[]>(
    []
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const countsRef = useRef<ModuleCountsMap>({ ...EMPTY_MODULE_COUNTS });
  const hasHydratedRef = useRef<boolean>(false);
  const syncEpochRef = useRef<number>(0);
  const moduleMutationEpochRef = useRef<
    Partial<Record<StudentSidebarModule, number>>
  >({});
  const allReadEpochRef = useRef<number>(0);
  const pulseTimeoutsRef = useRef<Partial<Record<StudentSidebarModule, number>>>(
    {}
  );

  const triggerPulseForIncreases = useCallback((nextCounts: ModuleCountsMap) => {
    if (!hasHydratedRef.current) return;

    const increased: StudentSidebarModule[] = [];
    for (const mod of STUDENT_SIDEBAR_MODULES) {
      if (nextCounts[mod] > (countsRef.current[mod] || 0)) {
        increased.push(mod);
      }
    }

    if (increased.length === 0) return;

    setPulsingModules((prev) => {
      const updated = { ...prev };
      for (const mod of increased) updated[mod] = true;
      return updated;
    });

    for (const mod of increased) {
      const existingTimeout = pulseTimeoutsRef.current[mod];
      if (existingTimeout) window.clearTimeout(existingTimeout);

      pulseTimeoutsRef.current[mod] = window.setTimeout(() => {
        setPulsingModules((prev) => {
          if (!prev[mod]) return prev;
          const next = { ...prev };
          delete next[mod];
          return next;
        });
      }, PULSE_DURATION_MS);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    const requestEpoch = ++syncEpochRef.current;

    try {
      const [badgesRes, listRes] = await Promise.all([
        fetch("/api/student/sidebar-badges", { cache: "no-store" }),
        fetch("/api/student/notifications?page=1&page_size=50", {
          cache: "no-store",
        }),
      ]);

      if (!badgesRes.ok) {
        if (badgesRes.status !== 401 && badgesRes.status !== 403) {
          setError("Unable to sync notification badges.");
        }
        return;
      }

      const badgesData: SidebarBadgesApiResponse = await badgesRes.json();
      const rawCounts = normalizeCounts(badgesData.counts);

      // Preserve any local clears made after this GET request started so stale
      // in-flight responses never resurrect a cleared badge.
      const mergedCounts: ModuleCountsMap = { ...rawCounts };
      for (const mod of STUDENT_SIDEBAR_MODULES) {
        const modEpoch = moduleMutationEpochRef.current[mod] || 0;
        if (allReadEpochRef.current > requestEpoch || modEpoch > requestEpoch) {
          mergedCounts[mod] = countsRef.current[mod] || 0;
        }
      }
      const nextTotal = sumCounts(mergedCounts);

      triggerPulseForIncreases(mergedCounts);
      countsRef.current = mergedCounts;
      hasHydratedRef.current = true;

      setCounts(mergedCounts);
      setTotalUnread(nextTotal);
      setError(null);
      setLastSyncedAt(Date.now());

      if (listRes.ok && allReadEpochRef.current <= requestEpoch) {
        const listData: NotificationsApiResponse = await listRes.json();
        const rawItems = Array.isArray(listData.items) ? listData.items : [];
        const nowIso = new Date().toISOString();
        setNotifications(
          rawItems.map((item) => {
            const mod = item.module_slug as StudentSidebarModule | null | undefined;
            if (
              mod &&
              (moduleMutationEpochRef.current[mod] || 0) > requestEpoch &&
              !item.is_read
            ) {
              return { ...item, is_read: true, read_at: nowIso };
            }
            return item;
          })
        );
      }
    } catch {
      // Preserve existing counts gracefully on transient network failures.
      setError("Network error while syncing notifications.");
    } finally {
      setLoading(false);
    }
  }, [triggerPulseForIncreases]);

  const markModuleAsRead = useCallback(
    async (moduleSlug: StudentSidebarModule) => {
      const mutationEpoch = ++syncEpochRef.current;
      moduleMutationEpochRef.current[moduleSlug] = mutationEpoch;
      const previousCounts = { ...countsRef.current };
      const clearedCount = previousCounts[moduleSlug] || 0;

      // Optimistic update: zero out module badge immediately.
      if (clearedCount > 0) {
        const optimisticCounts: ModuleCountsMap = {
          ...previousCounts,
          [moduleSlug]: 0,
        };
        countsRef.current = optimisticCounts;
        setCounts(optimisticCounts);
        setTotalUnread(sumCounts(optimisticCounts));
      }

      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) =>
          item.module_slug === moduleSlug && !item.is_read
            ? { ...item, is_read: true, read_at: nowIso }
            : item
        )
      );

      try {
        const res = await fetch("/api/student/sidebar-badges/mark-read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ module: moduleSlug }),
        });

        if (!res.ok) {
          throw new Error("Failed to mark module notifications as read");
        }

        const data: MarkModuleReadApiResponse = await res.json();
        const confirmedCounts: ModuleCountsMap = {
          ...countsRef.current,
          [moduleSlug]:
            typeof data.unread_count === "number"
              ? Math.max(0, data.unread_count)
              : 0,
        };
        countsRef.current = confirmedCounts;
        setCounts(confirmedCounts);
        setTotalUnread(
          hasHydratedRef.current
            ? sumCounts(confirmedCounts)
            : typeof data.total_unread === "number"
              ? Math.max(0, data.total_unread)
              : sumCounts(confirmedCounts)
        );
        setError(null);
        setLastSyncedAt(Date.now());
      } catch {
        // Restore authoritative server counts if mark-read fails.
        delete moduleMutationEpochRef.current[moduleSlug];
        await refreshNotifications();
      }
    },
    [refreshNotifications]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string | number) => {
      const idStr = String(notificationId);
      const target = notifications.find((item) => String(item.id) === idStr);
      const targetModule = target?.module_slug as
        | StudentSidebarModule
        | undefined;
      const wasUnread = Boolean(target && !target.is_read);

      const mutationEpoch = ++syncEpochRef.current;
      if (targetModule && targetModule in countsRef.current) {
        moduleMutationEpochRef.current[targetModule] = mutationEpoch;
      }

      if (wasUnread) {
        const nowIso = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((item) =>
            String(item.id) === idStr
              ? { ...item, is_read: true, read_at: nowIso }
              : item
          )
        );

        if (targetModule && targetModule in countsRef.current) {
          const updatedCounts: ModuleCountsMap = {
            ...countsRef.current,
            [targetModule]: Math.max(
              0,
              (countsRef.current[targetModule] || 0) - 1
            ),
          };
          countsRef.current = updatedCounts;
          setCounts(updatedCounts);
          setTotalUnread(sumCounts(updatedCounts));
        } else {
          setTotalUnread((prev) => Math.max(0, prev - 1));
        }
      }

      try {
        const res = await fetch(
          `/api/student/notifications/${encodeURIComponent(idStr)}/mark-read`,
          { method: "POST" }
        );
        if (!res.ok) {
          throw new Error("Unable to mark notification as read");
        }
        await refreshNotifications();
      } catch {
        await refreshNotifications();
      }
    },
    [notifications, refreshNotifications]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const mutationEpoch = ++syncEpochRef.current;
    allReadEpochRef.current = mutationEpoch;
    const nowIso = new Date().toISOString();

    countsRef.current = { ...EMPTY_MODULE_COUNTS };
    setCounts({ ...EMPTY_MODULE_COUNTS });
    setTotalUnread(0);
    setNotifications((prev) =>
      prev.map((item) =>
        item.is_read ? item : { ...item, is_read: true, read_at: nowIso }
      )
    );

    try {
      const res = await fetch("/api/student/notifications/mark-all-read", {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error("Unable to mark all notifications as read");
      }
      setError(null);
      setLastSyncedAt(Date.now());
    } catch {
      allReadEpochRef.current = 0;
      await refreshNotifications();
    }
  }, [refreshNotifications]);

  // Initial sync + 20s polling + tab focus/visibility refresh
  useEffect(() => {
    refreshNotifications();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshNotifications();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        refreshNotifications();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);

      for (const timeoutId of Object.values(pulseTimeoutsRef.current)) {
        if (timeoutId) window.clearTimeout(timeoutId);
      }
    };
  }, [refreshNotifications]);

  const value = useMemo<StudentNotificationContextValue>(
    () => ({
      counts,
      pulsingModules,
      totalUnread,
      notifications,
      loading,
      error,
      lastSyncedAt,
      refreshNotifications,
      markModuleAsRead,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      counts,
      pulsingModules,
      totalUnread,
      notifications,
      loading,
      error,
      lastSyncedAt,
      refreshNotifications,
      markModuleAsRead,
      markNotificationRead,
      markAllNotificationsRead,
    ]
  );

  return (
    <StudentNotificationContext.Provider value={value}>
      <Suspense fallback={null}>
        <StudentRouteAutoClear markModuleAsRead={markModuleAsRead} />
      </Suspense>
      {children}
    </StudentNotificationContext.Provider>
  );
}

export function useStudentNotifications(): StudentNotificationContextValue {
  const ctx = useContext(StudentNotificationContext);
  if (!ctx) {
    throw new Error(
      "useStudentNotifications must be used inside StudentNotificationProvider"
    );
  }
  return ctx;
}

export function useStudentNotificationsOptional(): StudentNotificationContextValue | null {
  return useContext(StudentNotificationContext);
}
