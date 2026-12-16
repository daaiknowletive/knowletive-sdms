"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import {
  useStudentNotifications,
  type StudentSidebarModule,
} from "@/components/student/StudentNotificationProvider";
import { UserAvatar } from "@/components/common/UserAvatar";

type SidebarIconName =
  | "dashboard"
  | "clock"
  | "book"
  | "graduationCap"
  | "code"
  | "analytics"
  | "chevronDown"
  | "externalLink"
  | "mic"
  | "chart"
  | "target"
  | "alert"
  | "message"
  | "filetext"
  | "clipboard"
  | "bell"
  | "community"
  | "trophy"
  | "arrow";

type SelfStudySubmoduleKey = "java_mastery" | "data_analysis_mastery";

interface SelfStudySubmodule {
  key: SelfStudySubmoduleKey;
  label: string;
  icon: SidebarIconName;
}

const SELF_STUDY_SUBMODULES: readonly SelfStudySubmodule[] = [
  { key: "java_mastery", label: "Java Mastery", icon: "code" },
  {
    key: "data_analysis_mastery",
    label: "Data Analysis Mastery",
    icon: "analytics",
  },
];

interface PortalStatus {
  configured: boolean;
  url: string | null;
}

type SelfStudyPortalsState = Record<SelfStudySubmoduleKey, PortalStatus>;

const DEFAULT_PORTALS_STATE: SelfStudyPortalsState = {
  java_mastery: { configured: false, url: null },
  data_analysis_mastery: { configured: false, url: null },
};

function validateClientHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function useSelfStudyMenu() {
  const [expanded, setExpanded] = useState(false);
  const [selectedSubmodule, setSelectedSubmodule] =
    useState<SelfStudySubmoduleKey | null>(null);
  const [portals, setPortals] =
    useState<SelfStudyPortalsState>(DEFAULT_PORTALS_STATE);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchPortals = useCallback(async () => {
    try {
      const response = await fetch("/api/student/self-study", {
        cache: "no-store",
      });
      if (!response.ok) return null;
      const data = (await response.json()) as Partial<SelfStudyPortalsState>;
      const next: SelfStudyPortalsState = {
        java_mastery: {
          configured: Boolean(
            validateClientHttpUrl(data.java_mastery?.url)
          ),
          url: validateClientHttpUrl(data.java_mastery?.url),
        },
        data_analysis_mastery: {
          configured: Boolean(
            validateClientHttpUrl(data.data_analysis_mastery?.url)
          ),
          url: validateClientHttpUrl(data.data_analysis_mastery?.url),
        },
      };
      setPortals(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/student/self-study", {
          cache: "no-store",
        });
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as Partial<SelfStudyPortalsState>;
        if (cancelled) return;
        setPortals({
          java_mastery: {
            configured: Boolean(
              validateClientHttpUrl(data.java_mastery?.url)
            ),
            url: validateClientHttpUrl(data.java_mastery?.url),
          },
          data_analysis_mastery: {
            configured: Boolean(
              validateClientHttpUrl(data.data_analysis_mastery?.url)
            ),
            url: validateClientHttpUrl(data.data_analysis_mastery?.url),
          },
        });
      } catch {
        // Ignore transient load error; unconfigured notice still guards clicks
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggle = useCallback(() => {
    setExpanded((prev) => !prev);
    setNotice(null);
  }, []);

  const handleSubmoduleClick = useCallback(
    async (sub: SelfStudySubmodule) => {
      setSelectedSubmodule(sub.key);
      setNotice(null);

      let targetUrl = validateClientHttpUrl(portals[sub.key]?.url);
      if (!targetUrl) {
        const refreshed = await fetchPortals();
        targetUrl = validateClientHttpUrl(refreshed?.[sub.key]?.url);
      }

      if (!targetUrl) {
        setNotice(
          `${sub.label} portal URL is not configured yet. Please contact your administrator.`
        );
        return;
      }

      window.open(targetUrl, "_blank", "noopener,noreferrer");
    },
    [fetchPortals, portals]
  );

  return {
    expanded,
    selectedSubmodule,
    portals,
    notice,
    clearNotice: () => setNotice(null),
    handleToggle,
    handleSubmoduleClick,
    setSelectedSubmodule,
  };
}

interface NavItem {
  label: string;
  href: string;
  icon: SidebarIconName;
  moduleSlug?: StudentSidebarModule;
}

const SIDEBAR_ITEMS: readonly NavItem[] = [
  { label: "Dashboard", href: "/student/dashboard", icon: "dashboard" },
  { label: "Daily Learning Tracker", href: "/student/tracker", icon: "clock" },
  {
    label: "Study Materials",
    href: "/student/study-materials",
    icon: "book",
    moduleSlug: "study-materials",
  },
  {
    label: "Spoken English",
    href: "/student/spoken-english",
    icon: "mic",
    moduleSlug: "spoken-english",
  },
  {
    label: "Academic Scoring",
    href: "/student/scoring",
    icon: "chart",
    moduleSlug: "academic-scoring",
  },
  {
    label: "Project Development",
    href: "/student/projects",
    icon: "target",
    moduleSlug: "project-development",
  },
  {
    label: "Report an Issue",
    href: "/student/issues",
    icon: "alert",
    moduleSlug: "report-issue",
  },
  {
    label: "Faculty Communication",
    href: "/student/communication",
    icon: "message",
    moduleSlug: "faculty-communication",
  },
  {
    label: "My Submissions & Feedback",
    href: "/student/submissions",
    icon: "filetext",
    moduleSlug: "submissions",
  },
  {
    label: "Daily Work Submissions",
    href: "/student/daily-work",
    icon: "clipboard",
    moduleSlug: "daily-work-submissions",
  },
  {
    label: "Notifications & Announcements",
    href: "/student/notifications",
    icon: "bell",
    moduleSlug: "announcements",
  },
  {
    label: "Community Feed",
    href: "/student/community",
    icon: "community",
    moduleSlug: "community-feed",
  },
  {
    label: "Leaderboard",
    href: "/student/leaderboard",
    icon: "trophy",
  },
];

const ICON_PATHS: Record<SidebarIconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
      <path d="M4 19a2 2 0 0 1 2-2h13" />
    </>
  ),
  graduationCap: (
    <>
      <path d="M22 10 12 5 2 10l10 5 10-5Z" />
      <path d="M6 12.5V17c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5" />
      <path d="M22 10v5" />
    </>
  ),
  code: (
    <>
      <path d="m8 9-3 3 3 3" />
      <path d="m16 9 3 3-3 3" />
      <path d="m13 7-2 10" />
    </>
  ),
  analytics: (
    <>
      <path d="M3 19h18" />
      <path d="M7 15v-4" />
      <path d="M12 15V7" />
      <path d="M17 15v-6" />
    </>
  ),
  chevronDown: <path d="m6 9 6 6 6-6" />,
  externalLink: (
    <>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19V5M4 19h16" />
      <path d="M8 15v-4M12 15V8M16 15v-6" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5v.01" />
    </>
  ),
  message: (
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12Z" />
  ),
  filetext: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4h6v3H9zM9 12h6M9 16h4" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  community: (
    <>
      <path d="M4 5h16v11H9l-5 4V5Z" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

function SidebarIcon({
  name,
  className = "h-5 w-5",
}: {
  name: SidebarIconName;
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

function SidebarBrandMark({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient
          id="kSidebarLogoBg"
          x1="6"
          y1="4"
          x2="44"
          y2="46"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#4f9bff" />
          <stop offset="55%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1736b8" />
        </linearGradient>
        <linearGradient id="kSidebarLogoGloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#kSidebarLogoBg)" />
      <rect width="48" height="26" rx="14" fill="url(#kSidebarLogoGloss)" />
      <path
        d="M17 12.5v23M32 13L18.5 24.5M23.5 21.5L33 35.5"
        fill="none"
        stroke="#fff"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35" cy="11.5" r="3.2" fill="#7dd3fc" />
    </svg>
  );
}

function formatBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

function isRouteActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function StudentSidebar({
  fullName,
  initial,
}: {
  fullName: string;
  initial: string;
  photoUrl?: string | null;
}) {
  const pathname = usePathname();
  const { counts, pulsingModules } = useStudentNotifications();
  const {
    expanded: selfStudyOpen,
    selectedSubmodule,
    portals,
    notice: selfStudyNotice,
    clearNotice: clearSelfStudyNotice,
    handleToggle: toggleSelfStudy,
    handleSubmoduleClick,
    setSelectedSubmodule,
  } = useSelfStudyMenu();

  return (
    <aside className="relative hidden w-[286px] shrink-0 flex-col self-start overflow-hidden bg-gradient-to-b from-[#0b1f3f] via-[#0f2a52] to-[#0a1a35] text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
      {/* soft glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-blue-500/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-24 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl"
      />

      {/* BRANDING */}
      <div className="relative flex min-h-[92px] shrink-0 items-center gap-3.5 border-b border-white/10 px-6">
        <div className="shrink-0 rounded-[14px] shadow-lg shadow-blue-950/40 ring-1 ring-white/20">
          <SidebarBrandMark />
        </div>

        <div className="min-w-0">
          <div
            className={`${BRAND_FONT} text-[22px] font-bold leading-none tracking-[-0.06em] text-white`}
          >
            know<span className="text-sky-300">letive</span>
          </div>

          <div className="mt-2 text-[8.5px] font-bold leading-[14px] tracking-[0.2em] text-blue-200/90">
            STUDENT DEVELOPMENT
            <br />
            &amp; MANAGEMENT SYSTEM
          </div>
        </div>
      </div>

      <div className="relative flex-1 overflow-y-auto pb-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.15)_transparent]">
        <div className="px-6 pb-3 pt-7 text-[10px] font-bold tracking-[0.2em] text-blue-200/70">
          STUDENT PORTAL
        </div>

        <nav aria-label="Main navigation" className="space-y-1 px-3">
          {SIDEBAR_ITEMS.map((item) => {
            const isActive = isRouteActive(pathname, item.href);
            const unreadCount = item.moduleSlug
              ? counts[item.moduleSlug] || 0
              : 0;
            const isPulsing = item.moduleSlug
              ? Boolean(pulsingModules[item.moduleSlug])
              : false;

            const badgeBaseClass = isActive
              ? "ml-auto inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-white text-blue-700 text-xs font-bold shrink-0"
              : "ml-auto inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-xs font-bold shrink-0";

            return (
              <div key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={[
                    "group relative flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 py-2",
                    "text-left text-[13px] font-medium transition-all duration-200",
                    isActive
                      ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-950/40 ring-1 ring-white/10 before:absolute before:-left-3 before:top-1/2 before:h-6 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-sky-300"
                      : "text-slate-300 hover:bg-white/[0.08] hover:text-white",
                  ].join(" ")}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-white/[0.06] text-slate-400 group-hover:bg-white/10 group-hover:text-white"
                    }`}
                  >
                    <SidebarIcon name={item.icon} />
                  </span>

                  <span className="min-w-0 flex-1 truncate">{item.label}</span>

                  {unreadCount > 0 ? (
                    <span
                      aria-label={`${unreadCount} unread notifications`}
                      className={`${badgeBaseClass} ${
                        isPulsing ? "k-badge-pulse" : "k-badge-in"
                      }`}
                    >
                      {formatBadgeCount(unreadCount)}
                    </span>
                  ) : isActive ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)]" />
                  ) : (
                    <SidebarIcon
                      name="arrow"
                      className="h-4 w-4 shrink-0 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-60"
                    />
                  )}
                </Link>

                {item.href === "/student/study-materials" && (
                  <div className="mt-1">
                    <button
                      type="button"
                      onClick={toggleSelfStudy}
                      aria-expanded={selfStudyOpen}
                      aria-controls="student-self-study-submenu"
                      className={[
                        "group relative flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 py-2",
                        "text-left text-[13px] font-medium transition-all duration-200",
                        selfStudyOpen
                          ? "bg-white/[0.08] text-white"
                          : "text-slate-300 hover:bg-white/[0.08] hover:text-white",
                      ].join(" ")}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                          selfStudyOpen
                            ? "bg-white/15 text-white"
                            : "bg-white/[0.06] text-slate-400 group-hover:bg-white/10 group-hover:text-white"
                        }`}
                      >
                        <SidebarIcon name="graduationCap" />
                      </span>

                      <span className="min-w-0 flex-1 truncate">
                        Self Study
                      </span>

                      <span className="ml-auto shrink-0 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
                        NEW
                      </span>

                      <SidebarIcon
                        name="chevronDown"
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:text-white ${
                          selfStudyOpen ? "rotate-180 text-sky-300" : ""
                        }`}
                      />
                    </button>

                    <div
                      id="student-self-study-submenu"
                      className={`grid transition-all duration-200 ease-out ${
                        selfStudyOpen
                          ? "grid-rows-[1fr] opacity-100 mt-1"
                          : "grid-rows-[0fr] opacity-0"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="ml-5 space-y-1 border-l border-white/15 pl-3 py-0.5">
                          {SELF_STUDY_SUBMODULES.map((sub) => {
                            const portalUrl = portals[sub.key]?.url;
                            const isSubSelected = selectedSubmodule === sub.key;
                            const commonClasses = [
                              "group/sub flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5",
                              "text-left text-[12.5px] font-medium transition-all duration-200",
                              isSubSelected
                                ? "bg-blue-500/25 text-white ring-1 ring-sky-300/35"
                                : "text-slate-300 hover:bg-white/[0.08] hover:text-white",
                            ].join(" ");

                            return portalUrl ? (
                              <a
                                key={sub.key}
                                href={portalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  setSelectedSubmodule(sub.key);
                                  clearSelfStudyNotice();
                                }}
                                className={commonClasses}
                              >
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-sky-300 transition-colors group-hover/sub:bg-white/15 group-hover/sub:text-white">
                                  <SidebarIcon
                                    name={sub.icon}
                                    className="h-3.5 w-3.5"
                                  />
                                </span>
                                <span className="min-w-0 flex-1 truncate">
                                  {sub.label}
                                </span>
                                <SidebarIcon
                                  name="externalLink"
                                  className="h-3.5 w-3.5 shrink-0 opacity-50 transition group-hover/sub:opacity-90"
                                />
                              </a>
                            ) : (
                              <button
                                key={sub.key}
                                type="button"
                                onClick={() => void handleSubmoduleClick(sub)}
                                className={commonClasses}
                              >
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-sky-300 transition-colors group-hover/sub:bg-white/15 group-hover/sub:text-white">
                                  <SidebarIcon
                                    name={sub.icon}
                                    className="h-3.5 w-3.5"
                                  />
                                </span>
                                <span className="min-w-0 flex-1 truncate">
                                  {sub.label}
                                </span>
                                <SidebarIcon
                                  name="externalLink"
                                  className="h-3.5 w-3.5 shrink-0 opacity-50 transition group-hover/sub:opacity-90"
                                />
                              </button>
                            );
                          })}

                          {selfStudyNotice && (
                            <div
                              role="status"
                              className="mt-1 rounded-xl border border-amber-300/30 bg-amber-500/15 px-2.5 py-2 text-[11px] leading-snug text-amber-100"
                            >
                              {selfStudyNotice}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* SIDEBAR FOOTER */}
      <div className="relative shrink-0 border-t border-white/10 bg-black/15 px-6 py-5">
        <Link
          href="/student/profile"
          title="Open My Profile"
          className="group -m-1 flex items-center gap-3 rounded-xl p-1 transition hover:bg-white/[0.08]"
        >
          <UserAvatar
            src={null}
            name={fullName || initial}
            sizeClass="h-9 w-9 text-xs"
            fallbackClassName="bg-white/15 text-white ring-1 ring-white/25"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold group-hover:text-sky-200">
              {fullName}
            </div>
            <div className="mt-0.5 text-[10px] font-bold tracking-[0.14em] text-sky-300">
              STUDENT · MY PROFILE
            </div>
          </div>
        </Link>

        <div className="mt-4 text-[10px] font-semibold tracking-[0.16em] text-blue-200/70">
          LEARN · GROW · ACHIEVE
        </div>
      </div>
    </aside>
  );
}

export function StudentMobileNav() {
  const pathname = usePathname();
  const { counts } = useStudentNotifications();
  const {
    expanded: selfStudyOpen,
    selectedSubmodule,
    portals,
    notice: selfStudyNotice,
    clearNotice: clearSelfStudyNotice,
    handleToggle: toggleSelfStudy,
    handleSubmoduleClick,
    setSelectedSubmodule,
  } = useSelfStudyMenu();

  return (
    <div className="border-t border-slate-100 lg:hidden">
      <nav
        aria-label="Student navigation"
        className="flex gap-2 overflow-x-auto px-4 py-2.5"
      >
        {SIDEBAR_ITEMS.map((item) => {
          const isActive = isRouteActive(pathname, item.href);
          const unreadCount = item.moduleSlug
            ? counts[item.moduleSlug] || 0
            : 0;

          return (
            <div key={item.href} className="contents">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                <SidebarIcon name={item.icon} className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {unreadCount > 0 ? (
                  <span
                    className={
                      isActive
                        ? "ml-0.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-white text-blue-700 text-[10px] font-bold"
                        : "ml-0.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold"
                    }
                  >
                    {formatBadgeCount(unreadCount)}
                  </span>
                ) : null}
              </Link>

              {item.href === "/student/study-materials" && (
                <button
                  type="button"
                  onClick={toggleSelfStudy}
                  aria-expanded={selfStudyOpen}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                    selfStudyOpen
                      ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  <SidebarIcon name="graduationCap" className="h-3.5 w-3.5" />
                  <span>Self Study</span>
                  <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                    NEW
                  </span>
                  <SidebarIcon
                    name="chevronDown"
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      selfStudyOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              )}
            </div>
          );
        })}
      </nav>

      {selfStudyOpen && (
        <div className="border-t border-slate-100 bg-slate-50/90 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {SELF_STUDY_SUBMODULES.map((sub) => {
              const portalUrl = portals[sub.key]?.url;
              const isSubSelected = selectedSubmodule === sub.key;
              const chipClass = `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                isSubSelected
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:border-blue-300 hover:text-blue-700"
              }`;

              return portalUrl ? (
                <a
                  key={sub.key}
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setSelectedSubmodule(sub.key);
                    clearSelfStudyNotice();
                  }}
                  className={chipClass}
                >
                  <SidebarIcon name={sub.icon} className="h-3.5 w-3.5" />
                  <span>{sub.label}</span>
                  <SidebarIcon
                    name="externalLink"
                    className="h-3 w-3 opacity-60"
                  />
                </a>
              ) : (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => void handleSubmoduleClick(sub)}
                  className={chipClass}
                >
                  <SidebarIcon name={sub.icon} className="h-3.5 w-3.5" />
                  <span>{sub.label}</span>
                  <SidebarIcon
                    name="externalLink"
                    className="h-3 w-3 opacity-60"
                  />
                </button>
              );
            })}
          </div>
          {selfStudyNotice && (
            <p
              role="status"
              className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800"
            >
              {selfStudyNotice}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
