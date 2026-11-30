
import Link from "next/link";

interface CollegeFacultySidebarProps {
  fullName: string;
  activePath: string;
}

const menuItems = [
  {
    title: "Dashboard",
    href: "/college-faculty/dashboard",
    icon: "▦",
  },
  {
    title: "Students",
    href: "/college-faculty/students",
    icon: "🎓",
  },
  {
    title: "Batch Monitoring",
    href: "/college-faculty/faculty",
    icon: "📊",
  },
  {
    title: "Attendance",
    href: "/college-faculty/attendance",
    icon: "📅",
  },
  {
    title: "Progress Trackers",
    href: "/college-faculty/progress-trackers",
    icon: "📈",
  },
  {
    title: "Scoring & Activities",
    href: "/college-faculty/scoring-activities",
    icon: "🏆",
  },
  {
    title: "Domains & Requirements",
    href: "/college-faculty/domains-requirements",
    icon: "📚",
  },
  {
    title: "Expert Sessions",
    href: "/college-faculty/expert-sessions",
    icon: "🎤",
  },
  {
    title: "PEP & Visits",
    href: "/college-faculty/pep-visits",
    icon: "🏢",
  },
  {
    title: "Daily Reports",
    href: "/college-faculty/daily-reports",
    icon: "📋",
  },
  {
    title: "Project Development",
    href: "/college-faculty/project-development",
    icon: "💻",
  },
  {
    title: "Placements",
    href: "/college-faculty/placements",
    icon: "💼",
  },
  {
    title: "Reports & Analytics",
    href: "/college-faculty/reports-analytics",
    icon: "📊",
  },
  {
    title: "Suggestions",
    href: "/college-faculty/suggestions",
    icon: "💡",
  },
];

export default function CollegeFacultySidebar({
  fullName,
  activePath,
}: CollegeFacultySidebarProps) {
  const initial = fullName?.charAt(0)?.toUpperCase() || "C";

  return (
    <aside className="hidden min-h-screen w-[270px] shrink-0 flex-col bg-gradient-to-b from-[#0b1f3f] via-[#0f2a52] to-[#0a1a35] text-white lg:flex">
      {/* BRAND */}
      <div className="border-b border-white/10 px-6 py-7">
        <div className="text-2xl font-bold tracking-tight">
          know<span className="text-sky-300">letive</span>
        </div>

        <p className="mt-2 text-[10px] font-bold tracking-[0.2em] text-blue-200">
          STUDENT DEVELOPMENT SYSTEM
        </p>
      </div>

      {/* NAVIGATION */}
      <div className="flex-1 overflow-y-auto px-4 py-7">
        <p className="mb-4 px-3 text-[10px] font-bold tracking-[0.2em] text-blue-200/70">
          COLLEGE FACULTY PORTAL
        </p>

        <nav className="space-y-2">
          {menuItems.map((item) => {
            const isActive = activePath === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition ${
                  isActive
                    ? "bg-blue-600 font-semibold text-white shadow-lg shadow-blue-950/20"
                    : "font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="w-5 text-center">{item.icon}</span>
                <span>{item.title}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* USER PROFILE */}
      <div className="border-t border-white/10 bg-black/10 p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-600 font-bold">
            {initial}
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {fullName || "College Faculty"}
            </p>

            <p className="mt-1 text-[10px] font-bold tracking-wider text-sky-300">
              COLLEGE FACULTY
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
