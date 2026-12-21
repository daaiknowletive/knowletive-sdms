"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";

type IconName =
  | "dashboard"
  | "users"
  | "students"
  | "faculty"
  | "academic"
  | "attendance"
  | "activity"
  | "scoring"
  | "reports"
  | "audit"
  | "backup"
  | "settings"
  | "menu"
  | "close"
  | "chevron"
  | "leaderboard"
  | "video";

type NavigationChild = {
  label: string;
  href: string;
};

type NavigationItem = {
  label: string;
  icon: IconName;
  href?: string;
  soon?: boolean;
  children?: NavigationChild[];
};

const mainNavigation: NavigationItem[] = [
  { label: "Dashboard", icon: "dashboard", href: "/super-admin/dashboard" },
  { label: "User Management", icon: "users", href: "/super-admin/users" },
  { label: "Student Management", icon: "students", href: "/super-admin/students" },
  { label: "Faculty Management", icon: "faculty", href: "/super-admin/faculty", },
  {
    label: "Academic Management",
    icon: "academic",
    children: [
      { label: "Courses", href: "/super-admin/courses" },
      { label: "Academic Years", href: "/super-admin/academic-years" },
      { label: "Batches", href: "/super-admin/batches" },
    ],
  },
  { label: "Attendance & Trackers", icon: "attendance", href: "/super-admin/attendance" },
  {
    label: "Student Activity Monitoring",
    icon: "activity",
    href: "/super-admin/student-activity",
  },
  {
    label: "Study Materials Monitoring",
    icon: "academic",
    href: "/super-admin/study-materials",
  },
  {
    label: "Video Resources",
    icon: "video",
    href: "/super-admin/video-resources",
  },
  {
    label: "Live Class Management",
    icon: "video",
    href: "/super-admin/live-class",
  },
  { label: "Scoring & Activities", icon: "scoring", href: "/super-admin/scoring"  },
  { label: "Student Leaderboard", icon: "leaderboard", href: "/super-admin/leaderboard" },
  { label: "Reports & Analytics", icon: "reports", soon: true },

  {
    label: "Community Feed",
    icon: "activity",
    href: "/super-admin/community",
  },
  {
    label: "Email Notifications",
    icon: "activity",
    href: "/super-admin/communication/email-notifications",
  },
];

const systemNavigation: NavigationItem[] = [
  { label: "Audit Logs", icon: "audit", soon: true },
  { label: "Backup Management", icon: "backup", soon: true },
  {
    label: "Email Settings",
    icon: "settings",
    href: "/super-admin/settings/email",
  },
];

function NavIcon({ name, className = "" }: { name: IconName; className?: string }) {
  const common = {
    className,
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="8" height="8" rx="1.5" />
          <rect x="13" y="3" width="8" height="5" rx="1.5" />
          <rect x="13" y="10" width="8" height="11" rx="1.5" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" />
        </svg>
      );
    case "users":
    case "students":
    case "faculty":
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "academic":
      return (
        <svg {...common}>
          <path d="m2 8 10-5 10 5-10 5L2 8Z" />
          <path d="M6 10v6c3.5 3 8.5 3 12 0v-6M22 8v7" />
        </svg>
      );
    case "attendance":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2M8 2v2M16 2v2" />
        </svg>
      );
    case "activity":
      return (
        <svg {...common}>
          <path d="M3 12h4l3-8 4 16 3-8h4" />
        </svg>
      );
    case "scoring":
      return (
        <svg {...common}>
          <path d="M4 19V5M4 19h16" />
          <path d="m7 15 4-4 3 2 5-6" />
          <path d="M16 7h3v3" />
        </svg>
      );
    case "leaderboard":
      return (
        <svg {...common}>
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" />
          <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
          <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
        </svg>
      );
    case "video":
      return (
        <svg {...common}>
          <rect x="2" y="5" width="15" height="14" rx="2.5" />
          <path d="m17 10 5-3v10l-5-3z" />
        </svg>
      );
    case "reports":
      return (
        <svg {...common}>
          <path d="M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
          <path d="M15 3v5h5M9 13h6M9 17h6" />
        </svg>
      );
    case "audit":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4M11 7v4l2.5 1.5" />
        </svg>
      );
    case "backup":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="m18 6-12 12M6 6l12 12" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...common}>
          <path d="m9 18 6-6-6-6" />
        </svg>
      );
    default:
      return null;
  }
}

export default function SuperAdminMobileNav() {
  const [isOpen, setIsOpen] = useState(false);
  const [isAcademicOpen, setIsAcademicOpen] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  useEffect(() => {
    if (
      pathname.startsWith("/super-admin/courses") ||
      pathname.startsWith("/super-admin/academic-years") ||
      pathname.startsWith("/super-admin/batches")
    ) {
      setIsAcademicOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const renderNavigationItem = (item: NavigationItem) => {
    const isActive = Boolean(item.href && pathname === item.href);
    const isAcademicActive = Boolean(
      item.children?.some((child) => pathname.startsWith(child.href))
    );

    const sharedClasses = [
      "group flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5",
      "text-left text-[13px] font-medium transition-all duration-200",
      isActive || isAcademicActive
        ? "bg-blue-600 text-white shadow-md shadow-blue-950/20"
        : item.soon
          ? "cursor-not-allowed text-slate-400"
          : "text-slate-300 hover:bg-white/[0.07] hover:text-white",
    ].join(" ");

    const content = (
      <>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
            isActive || isAcademicActive
              ? "bg-white/15 text-white"
              : "bg-white/[0.06] text-slate-400 group-hover:text-white"
          }`}
        >
          <NavIcon name={item.icon} />
        </span>
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {item.soon ? (
          <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
            Soon
          </span>
        ) : (
          <NavIcon
            name="chevron"
            className={`h-4 w-4 shrink-0 transition-transform ${
              isAcademicOpen && item.children ? "rotate-90" : ""
            }`}
          />
        )}
      </>
    );

    if (item.children) {
      return (
        <div key={item.label}>
          <button
            type="button"
            onClick={() => setIsAcademicOpen((open) => !open)}
            aria-expanded={isAcademicOpen}
            className={sharedClasses}
          >
            {content}
          </button>
          {isAcademicOpen && (
            <div className="ml-7 mt-1 space-y-1 border-l border-white/15 pl-4">
              {item.children.map((child) => {
                const childActive = pathname.startsWith(child.href);
                return (
                  <Link
                    key={child.href}
                    href={child.href}
                    onClick={() => setIsOpen(false)}
                    aria-current={childActive ? "page" : undefined}
                    className={`block rounded-lg px-3 py-2.5 text-xs font-medium transition ${
                      childActive
                        ? "bg-blue-500/20 text-white"
                        : "text-slate-300 hover:bg-white/[0.07] hover:text-white"
                    }`}
                  >
                    {child.label}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (item.href && !item.soon) {
      return (
        <Link
          key={item.label}
          href={item.href}
          onClick={() => setIsOpen(false)}
          aria-current={isActive ? "page" : undefined}
          className={sharedClasses}
        >
          {content}
        </Link>
      );
    }

    return (
      <div key={item.label} aria-disabled="true" className={sharedClasses}>
        {content}
      </div>
    );
  };

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Open navigation menu"
        aria-expanded={isOpen}
        aria-controls="super-admin-mobile-navigation"
        onClick={() => setIsOpen(true)}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
      >
        <NavIcon name="menu" />
      </button>

      {isOpen && portalRoot &&
        createPortal(
        <div className="fixed inset-0 z-[9999]">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
          />

          <aside
            id="super-admin-mobile-navigation"
            aria-label="Super admin navigation"
            className="fixed inset-y-0 left-0 z-[10000] flex h-[100dvh] w-[min(88vw,320px)] flex-col overflow-hidden border-r border-white/10 bg-[#102746] text-white shadow-2xl"
          >
            <div className="flex min-h-[88px] shrink-0 items-center justify-between border-b border-white/10 bg-[#0d203b] px-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-400 to-blue-600 text-xl font-extrabold shadow-lg shadow-blue-950/30 ring-1 ring-white/20">
                  K
                </div>
                <div className="min-w-0">
                  <div className="text-[17px] font-bold tracking-tight text-white">
                    knowletive
                  </div>
                  <div className="mt-1 max-w-[190px] text-[9px] font-semibold leading-4 tracking-[1.25px] text-blue-200">
                    STUDENT DEVELOPMENT
                    <br />
                    &amp; MANAGEMENT SYSTEM
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setIsOpen(false)}
                className="ml-2 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <NavIcon name="close" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-5">
              <div className="px-3 pb-3 pt-7 text-[10px] font-bold tracking-[1.7px] text-blue-200/80">
                MAIN MENU
              </div>
              <nav aria-label="Main menu" className="space-y-1">
                {mainNavigation.map(renderNavigationItem)}
              </nav>

              <div className="mx-3 my-6 h-px bg-white/10" />

              <div className="px-3 pb-3 text-[10px] font-bold tracking-[1.7px] text-blue-200/80">
                SYSTEM
              </div>
              <nav aria-label="System menu" className="space-y-1">
                {systemNavigation.map(renderNavigationItem)}
              </nav>
            </div>

            <div className="shrink-0 border-t border-white/10 bg-[#0d203b]/70 px-5 py-4">
              <div className="text-[10px] font-bold tracking-[1.5px] text-blue-200">
                KNOWLETIVE SDMS
              </div>
              <div className="mt-1.5 text-xs text-slate-400">
                Learn · Grow · Achieve
              </div>
            </div>
          </aside>
        </div>,
        portalRoot
      )}
    </div>
  );
}
