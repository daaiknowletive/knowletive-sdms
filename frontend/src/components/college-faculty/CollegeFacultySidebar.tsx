import Link from "next/link";
import type { ReactNode } from "react";

type CollegeFacultySidebarProps = {
  fullName: string;
  activePath?: string;
};

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
};

const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: "h-[18px] w-[18px]",
  "aria-hidden": true,
};

// Only these 8 modules are allowed in the College Faculty sidebar.
const navigationItems: NavItem[] = [
  {
    href: "/college-faculty/dashboard",
    label: "Dashboard",
    icon: (
      <svg {...svgProps}>
        <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
        <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
        <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
        <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/students",
    label: "Students",
    icon: (
      <svg {...svgProps}>
        <path d="M2 9l10-5 10 5-10 5L2 9z" />
        <path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5" />
        <path d="M22 9v6" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/faculty",
    label: "Batch Monitoring",
    icon: (
      <svg {...svgProps}>
        <path d="M4 20V10" />
        <path d="M10 20V4" />
        <path d="M16 20v-8" />
        <path d="M22 20H2" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/attendance",
    label: "Attendance",
    icon: (
      <svg {...svgProps}>
        <rect x="3" y="5" width="18" height="16" rx="2.5" />
        <path d="M8 3v4M16 3v4M3 10h18" />
        <path d="M9 15.5l2 2 4-4" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/progress-trackers",
    label: "Progress Trackers",
    icon: (
      <svg {...svgProps}>
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/scoring-activities",
    label: "Scoring & Activities",
    icon: (
      <svg {...svgProps}>
        <path d="M4 19V5M4 19h16" />
        <path d="m7 15 4-4 3 2 5-6" />
        <path d="M16 7h3v3" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/leaderboard",
    label: "Student Leaderboard",
    icon: (
      <svg {...svgProps}>
        <path d="M8 21h8M12 17v4" />
        <path d="M7 4h10v5a5 5 0 01-10 0V4z" />
        <path d="M7 6H4v1a3 3 0 003 3M17 6h3v1a3 3 0 01-3 3" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/project-development",
    label: "Project Development",
    icon: (
      <svg {...svgProps}>
        <path d="M8 8l-4 4 4 4" />
        <path d="M16 8l4 4-4 4" />
        <path d="M13.5 5l-3 14" />
      </svg>
    ),
  },
  {
    href: "/college-faculty/suggestions",
    label: "Suggestions",
    icon: (
      <svg {...svgProps}>
        <path d="M9 18h6M10 21h4" />
        <path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z" />
      </svg>
    ),
  },
];

export default function CollegeFacultySidebar({
  fullName,
  activePath = "",
}: CollegeFacultySidebarProps) {
  const initial =
    fullName?.trim().charAt(0).toUpperCase() || "C";

  return (
    <aside className="sticky top-0 hidden h-screen w-[270px] shrink-0 self-start flex-col overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#0b1f3f] via-[#0f2a52] to-[#0a1a35] text-white lg:flex">
      {/* soft decorative glows */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-blue-500/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-sky-400/10 blur-3xl"
      />

      {/* BRAND */}
      <div className="relative px-6 pb-6 pt-7">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg shadow-blue-900/40 ring-1 ring-white/20">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
              aria-hidden
            >
              <path d="M7 4v16" />
              <path d="M17 5l-10 7 10 7" />
            </svg>
          </div>

          <div>
            <div className="font-[family-name:var(--font-brand)] text-[22px] font-bold leading-none tracking-tight">
              know<span className="text-sky-300">letive</span>
            </div>
            <p className="mt-1.5 text-[9px] font-bold tracking-[0.2em] text-blue-200/80">
              STUDENT DEVELOPMENT
            </p>
          </div>
        </div>

        <div className="mt-6 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      </div>

      {/* NAVIGATION */}
      <div className="relative flex-1 px-3 pb-5">
        <p className="mb-3 flex items-center gap-2 px-3 text-[10px] font-bold tracking-[0.2em] text-blue-200/70">
          <span className="h-1 w-1 rounded-full bg-sky-300" />
          COLLEGE FACULTY PORTAL
        </p>

        <nav className="space-y-1">
          {navigationItems.map((item) => {
            const isActive = activePath === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-all duration-200 ${
                  isActive
                    ? "bg-gradient-to-r from-blue-600 to-blue-500 font-semibold text-white shadow-lg shadow-blue-950/30"
                    : "font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden
                    className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-sky-300"
                  />
                )}

                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-white/[0.06] text-blue-200 group-hover:bg-white/15 group-hover:text-white"
                  }`}
                >
                  {item.icon}
                </span>

                <span className="flex-1 truncate">{item.label}</span>

                {isActive ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-70"
                    aria-hidden
                  >
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* USER PROFILE */}
      <div className="relative p-4">
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur">
          <div className="relative shrink-0">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 font-bold ring-2 ring-white/20">
              {initial}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#0f2a52]" />
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {fullName}
            </p>

            <p className="mt-0.5 text-[10px] font-bold tracking-wider text-sky-300">
              COLLEGE FACULTY
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}