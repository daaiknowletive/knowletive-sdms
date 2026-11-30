import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import Link from "next/link";
import NotificationBell from "@/components/notifications/NotificationBell";

export const instant = false;

interface StudentUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  is_verified: boolean;
}

async function fetchBackend(path: string, token: string) {
  const backendUrl = process.env.BACKEND_API_URL;

  if (!backendUrl) {
    throw new Error("Backend configuration is missing.");
  }

  return fetch(`${backendUrl}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
}

async function logout() {
  "use server";

  const cookieStore = await cookies();
  cookieStore.delete("knowletive_session");
  redirect("/");
}

type IconName =
  | "dashboard"
  | "clock"
  | "users"
  | "clipboard"
  | "book"
  | "community"
  | "mic"
  | "attendance"
  | "target"
  | "alert"
  | "message"
  | "bell"
  | "chart"
  | "arrow"
  | "logout"
  | "mail"
  | "shield"
  | "check"
  | "user"
  | "sparkles"
  | "filetext"
  | "cap";

const ICON_PATHS: Record<IconName, ReactNode> = {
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
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4h6v3H9zM9 12h6M9 16h4" />
    </>
  ),
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
      <path d="M4 19a2 2 0 0 1 2-2h13" />
    </>
  ),
  community: (
    <>
      <path d="M4 5h16v11H9l-5 4V5Z" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
    </>
  ),
  attendance: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M9 15l2 2 4-4" />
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
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19V5M4 19h16" />
      <path d="M8 15v-4M12 15V8M16 15v-6" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  logout: (
    <>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
      <path d="M16 17l5-5-5-5M21 12H9" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  filetext: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  cap: (
    <>
      <path d="m2 9 10-5 10 5-10 5L2 9Z" />
      <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6" />
    </>
  ),
  sparkles: (
    <>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </>
  ),
};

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

/* ---------- Fonts (loaded in layout.tsx) ---------- */

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

/* ---------- Tone styling (same palette as the Super Admin dashboard) ---------- */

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

/* ---------- Brand mark ---------- */

function BrandMark({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient
          id="kDashLogoBg"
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
        <linearGradient id="kDashLogoGloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#kDashLogoBg)" />
      <rect width="48" height="26" rx="14" fill="url(#kDashLogoGloss)" />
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

export default async function StudentDashboard() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    redirect("/");
  }

  let currentUser: StudentUser;

  try {
    const response = await fetchBackend("/auth/me", token);

    if (!response.ok) {
      redirect("/");
    }

    currentUser = await response.json();
  } catch {
    redirect("/");
  }

  // Allow only active student accounts.
  if (
    currentUser.role !== "STUDENT" ||
    !currentUser.is_active
  ) {
    redirect("/");
  }

  const firstName = currentUser.full_name.trim().split(" ")[0];

  type Module = {
    title: string;
    description: string;
    href: string;
    icon: IconName;
    tone: Tone;
    label: string;
  };

  const moduleGroups: { title: string; items: Module[] }[] = [
    {
      title: "MY LEARNING",
      items: [
        {
          title: "Daily Learning Tracker",
          description:
            "Record your daily learning hours, completed tasks, achievements and progress.",
          href: "/student/tracker",
          icon: "clock",
          tone: "blue",
          label: "OPEN TRACKER",
        },
        {
          title: "Daily Work Submissions",
          description:
            "Submit your daily assignments, practical work and learning activities.",
          href: "/student/daily-work",
          icon: "clipboard",
          tone: "emerald",
          label: "OPEN ASSIGNMENTS",
        },
        {
          title: "Study Materials",
          description:
            "Access and download notes, assignments, presentations, practicals and learning resources shared by your faculty.",
          href: "/student/study-materials",
          icon: "book",
          tone: "sky",
          label: "OPEN STUDY MATERIALS",
        },
        {
          title: "Spoken English",
          description:
            "Access faculty-shared English lessons, notes, vocabulary and speaking practice assignments.",
          href: "/student/spoken-english",
          icon: "mic",
          tone: "rose",
          label: "OPEN SPOKEN ENGLISH",
        },
        {
          title: "Academic Scoring",
          description:
            "View your published academic scores, category-wise marks and faculty feedback.",
          href: "/student/scoring",
          icon: "chart",
          tone: "violet",
          label: "VIEW MY SCORES",
        },
      ],
    },
    {
      title: "PROJECTS & SUBMISSIONS",
      items: [
        {
          title: "Project Development",
          description:
            "Create individual or group projects, record daily progress, manage tasks, milestones and issues, and receive faculty feedback.",
          href: "/student/projects",
          icon: "target",
          tone: "amber",
          label: "OPEN PROJECT WORKSPACE",
        },
        {
          title: "My Submissions & Feedback",
          description: "Track your submitted work and view faculty feedback.",
          href: "/student/submissions",
          icon: "filetext",
          tone: "blue",
          label: "VIEW SUBMISSIONS",
        },
      ],
    },
    {
      title: "SUPPORT & COMMUNITY",
      items: [
        {
          title: "Report an Issue",
          description:
            "Report academic, technical or other problems to the concerned faculty.",
          href: "/student/issues",
          icon: "alert",
          tone: "amber",
          label: "OPEN ISSUE CENTRE",
        },
        {
          title: "Faculty Communication",
          description:
            "Communicate with your assigned faculty and ask questions.",
          href: "/student/communication",
          icon: "message",
          tone: "sky",
          label: "OPEN COMMUNICATION",
        },
        {
          title: "Notifications & Announcements",
          description:
            "Stay updated with important academic announcements and notifications.",
          href: "/student/notifications",
          icon: "bell",
          tone: "rose",
          label: "VIEW NOTIFICATIONS",
        },
        {
          title: "Community Feed",
          description:
            "Explore job opportunities, internships, career guidance, learning resources and announcements shared by your faculty and administrators.",
          href: "/student/community",
          icon: "community",
          tone: "violet",
          label: "OPEN COMMUNITY FEED",
        },
      ],
    },
  ];

  const navigation: { label: string; href: string; icon: IconName }[] = [
    { label: "Dashboard", href: "/student/dashboard", icon: "dashboard" },
    { label: "Daily Learning Tracker", href: "/student/tracker", icon: "clock" },
    { label: "Study Materials", href: "/student/study-materials", icon: "book" },
    { label: "Spoken English", href: "/student/spoken-english", icon: "mic" },
    { label: "Academic Scoring", href: "/student/scoring", icon: "chart" },
    { label: "Project Development", href: "/student/projects", icon: "target" },
    { label: "Report an Issue", href: "/student/issues", icon: "alert" },
    { label: "Faculty Communication", href: "/student/communication", icon: "message" },
    { label: "My Submissions & Feedback", href: "/student/submissions", icon: "filetext" },
    { label: "Notifications & Announcements", href: "/student/notifications", icon: "bell" },
    { label: "Community Feed", href: "/student/community", icon: "community" },
  ];

  const metrics: {
    title: string;
    value: string;
    description: string;
    icon: IconName;
    tone: Tone;
  }[] = [
    {
      title: "Account Status",
      value: "Active",
      description: "Your student account is active",
      icon: "check",
      tone: "emerald",
    },
    {
      title: "Portal Access",
      value: "Student",
      description: "Your assigned system role",
      icon: "shield",
      tone: "blue",
    },
    {
      title: "Account Verification",
      value: currentUser.is_verified ? "Verified" : "Pending",
      description: "Your account verification status",
      icon: "user",
      tone: currentUser.is_verified ? "emerald" : "amber",
    },
  ];

  const initial = currentUser.full_name.charAt(0).toUpperCase();

  let cardIndex = 0;

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] font-[family-name:var(--font-body)] text-[#17243a] antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        @keyframes k-float{0%,100%{transform:translateY(0) rotate(var(--r,0deg))}50%{transform:translateY(-10px) rotate(var(--r,0deg))}}
        .k-float{animation:k-float 5s ease-in-out infinite}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-float{animation:none}}
        a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid #3b82f6;outline-offset:2px;border-radius:12px}
      `}</style>

      <div className="flex min-h-screen">
        {/* DESKTOP SIDEBAR */}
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
              <BrandMark />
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
              {navigation.map((item) => {
                const isActive = item.label === "Dashboard";

                return (
                  <Link
                    key={item.href}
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
                      <Icon name={item.icon} />
                    </span>

                    <span className="min-w-0 flex-1 truncate">{item.label}</span>

                    {isActive ? (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)]" />
                    ) : (
                      <Icon
                        name="arrow"
                        className="h-4 w-4 shrink-0 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-60"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* SIDEBAR FOOTER */}
          <div className="relative shrink-0 border-t border-white/10 bg-black/15 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-400 to-blue-600 text-sm font-bold ring-2 ring-white/20">
                {initial}
              </div>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold">
                  {currentUser.full_name}
                </div>
                <div className="mt-0.5 text-[10px] font-bold tracking-[0.14em] text-sky-300">
                  STUDENT
                </div>
              </div>
            </div>

            <div className="mt-4 text-[10px] font-semibold tracking-[0.16em] text-blue-200/70">
              LEARN · GROW · ACHIEVE
            </div>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <section className="min-w-0 flex-1">
          {/* HEADER */}
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
            <div className="flex min-h-[78px] items-center justify-between gap-3 px-4 sm:gap-4 sm:px-8">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>Knowletive</span>
                  <span aria-hidden="true">/</span>
                  <span>Student Portal</span>
                </div>

                <h1
                  className={`${BRAND_FONT} mt-1 truncate text-base font-bold tracking-[-0.03em] text-slate-900 sm:text-xl`}
                >
                  Student Dashboard
                </h1>
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <NotificationBell href="/student/notifications" />

                <div className="hidden text-right sm:block">
                  <div className="text-sm font-semibold text-slate-900">
                    {currentUser.full_name}
                  </div>

                  <div className="mt-0.5 text-[10px] font-bold tracking-[0.14em] text-blue-600">
                    STUDENT
                  </div>
                </div>

                <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 font-bold text-white shadow-md shadow-blue-600/30 ring-2 ring-blue-100">
                  {initial}
                </div>

                <form action={logout}>
                  <button
                    type="submit"
                    aria-label="Logout"
                    className="inline-flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-100 sm:px-4 sm:text-sm"
                  >
                    <Icon name="logout" className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </form>
              </div>
            </div>

            {/* MOBILE NAV */}
            <nav
              aria-label="Student navigation"
              className="flex gap-2 overflow-x-auto border-t border-slate-100 px-4 py-2.5 lg:hidden"
            >
              {navigation.map((item) => {
                const isActive = item.label === "Dashboard";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                      isActive
                        ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    <Icon name={item.icon} className="h-3.5 w-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </header>

          {/* DASHBOARD BODY */}
          <div className="mx-auto max-w-[1500px] p-4 sm:p-8">
            {/* WELCOME BANNER */}
            <section className="k-rise relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-9">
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

              <div className="relative flex flex-wrap items-center justify-between gap-8">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10.5px] font-bold tracking-[0.18em] text-sky-100">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
                    STUDENT LEARNING WORKSPACE
                  </span>

                  <h2
                    className={`${BRAND_FONT} mt-4 text-2xl font-bold tracking-[-0.045em] sm:text-4xl`}
                  >
                    Welcome back, {firstName}!
                  </h2>

                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-blue-100/90">
                    Manage your daily learning activities, track your progress,
                    submit your work and stay connected with your faculty
                    throughout your learning journey.
                  </p>

                  <div className="mt-7 flex flex-wrap gap-3">
                    <Link
                      href="/student/tracker"
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-xl"
                    >
                      Open Daily Tracker
                      <Icon name="arrow" className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/student/study-materials"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/20"
                    >
                      Study Materials
                    </Link>
                  </div>

                  <div className="mt-7 grid max-w-xl grid-cols-3 gap-3">
                    {metrics.map((m) => (
                      <div
                        key={m.title}
                        className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-sm"
                      >
                        <div className="truncate text-[10px] font-semibold text-blue-100/80">
                          {m.title}
                        </div>
                        <div
                          className={`${BRAND_FONT} mt-1 truncate text-lg font-bold tracking-[-0.03em]`}
                        >
                          {m.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* LEARNING PLAN ILLUSTRATION */}
                <div className="relative hidden w-[22rem] shrink-0 lg:block">
                  {/* depth layers */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-6 -bottom-3 top-6 rotate-3 rounded-3xl border border-white/15 bg-white/[0.07]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-1.5 top-3 -rotate-2 rounded-3xl border border-white/20 bg-white/10"
                  />

                  {/* floating student icons */}
                  <div
                    aria-hidden="true"
                    style={{ ["--r" as string]: "10deg" }}
                    className="k-float absolute -right-5 -top-9 z-10 grid h-16 w-16 place-items-center rounded-2xl border border-white/30 bg-gradient-to-br from-amber-300 to-orange-400 text-white shadow-xl shadow-orange-900/30"
                  >
                    <Icon name="cap" className="h-8 w-8" />
                  </div>
                  <div
                    aria-hidden="true"
                    style={{ ["--r" as string]: "-8deg", animationDelay: "1.4s" }}
                    className="k-float absolute -bottom-7 -left-7 z-10 grid h-14 w-14 place-items-center rounded-2xl border border-white/30 bg-gradient-to-br from-emerald-300 to-teal-500 text-white shadow-xl shadow-emerald-900/30"
                  >
                    <Icon name="target" className="h-7 w-7" />
                  </div>
                  <div
                    aria-hidden="true"
                    style={{ ["--r" as string]: "6deg", animationDelay: "2.6s" }}
                    className="k-float absolute -right-8 bottom-10 z-10 grid h-11 w-11 place-items-center rounded-full border border-white/30 bg-gradient-to-br from-pink-300 to-fuchsia-500 text-white shadow-xl shadow-fuchsia-900/30"
                  >
                    <Icon name="sparkles" className="h-5 w-5" />
                  </div>

                  {/* plan card */}
                  <div className="relative rounded-3xl border border-white/30 bg-gradient-to-br from-white/30 to-white/10 p-4 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center gap-3 px-1 pb-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/25 ring-1 ring-white/30">
                        <Icon name="book" className="h-5 w-5" />
                      </span>
                      <div>
                        <div
                          className={`${BRAND_FONT} text-sm font-bold tracking-[-0.02em]`}
                        >
                          Today&apos;s learning plan
                        </div>
                        <div className="text-[11px] text-blue-100/80">
                          Pick up where you left off
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {[
                        {
                          title: "Daily Learning Tracker",
                          hint: "Log your hours & tasks",
                          href: "/student/tracker",
                          icon: "clock" as IconName,
                          grad: "from-sky-300 to-blue-500",
                        },
                        {
                          title: "Study Materials",
                          hint: "Notes & resources",
                          href: "/student/study-materials",
                          icon: "book" as IconName,
                          grad: "from-violet-300 to-indigo-500",
                        },
                        {
                          title: "Daily Work Submissions",
                          hint: "Submit your assignments",
                          href: "/student/daily-work",
                          icon: "clipboard" as IconName,
                          grad: "from-emerald-300 to-teal-500",
                        },
                      ].map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="group flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/10 transition hover:bg-white/20 hover:ring-white/25"
                        >
                          <span
                            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md ${item.grad}`}
                          >
                            <Icon name={item.icon} className="h-[18px] w-[18px]" />
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold">
                              {item.title}
                            </span>
                            <span className="block truncate text-[11px] text-blue-100/75">
                              {item.hint}
                            </span>
                          </span>

                          <Icon
                            name="arrow"
                            className="h-4 w-4 shrink-0 -translate-x-1 opacity-50 transition group-hover:translate-x-0 group-hover:opacity-100"
                          />
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* STATISTICS */}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {metrics.map((metric, i) => (
                <article
                  key={metric.title}
                  style={{ animationDelay: `${i * 70}ms` }}
                  className={`${CARD} k-rise group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)] ${
                    i === 2 ? "sm:col-span-2 xl:col-span-1" : ""
                  }`}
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
                    className={`${BRAND_FONT} mt-5 break-words text-2xl font-bold tracking-[-0.04em] text-slate-900`}
                  >
                    {metric.value}
                  </div>

                  <div className="mt-2 text-xs text-slate-400">
                    {metric.description}
                  </div>
                </article>
              ))}
            </div>

            {/* STUDENT MODULES + ACCOUNT */}
            <div className="mt-10 grid gap-5 xl:grid-cols-3">
              <section className={`${CARD} p-6 xl:col-span-2`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3
                      className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
                    >
                      Student Learning Modules
                    </h3>

                    <p className="mt-1 text-xs text-slate-400">
                      Your academic activities and learning workspace
                    </p>
                  </div>

                  <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold tracking-wider text-blue-600 ring-1 ring-blue-100">
                    STUDENT PORTAL
                  </span>
                </div>

                {moduleGroups.map((group) => (
                  <div key={group.title} className="mt-7">
                    <div className="mb-3 flex items-center gap-3">
                      <span className="text-[10px] font-bold tracking-[0.2em] text-slate-400">
                        {group.title}
                      </span>
                      <span className="h-px flex-1 bg-slate-100" />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {group.items.map((module) => {
                        const delay = Math.min(cardIndex++, 11) * 40;

                        return (
                          <Link
                            key={module.title}
                            href={module.href}
                            style={{ animationDelay: `${delay}ms` }}
                            className="k-rise group rounded-2xl border border-slate-200/80 bg-white p-4 transition duration-300 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/30 hover:shadow-[0_16px_30px_-20px_rgba(37,99,235,0.5)] focus-visible:ring-4 focus-visible:ring-blue-100"
                          >
                            <div className="flex items-start gap-3.5">
                              <div
                                className={`relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl ring-1 transition duration-300 group-hover:scale-110 ${TONES[module.tone].chip}`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`absolute inset-0 bg-gradient-to-br opacity-0 transition duration-300 group-hover:opacity-100 ${TONES[module.tone].bar}`}
                                />
                                <Icon
                                  name={module.icon}
                                  className="relative h-5 w-5 transition duration-300 group-hover:text-white"
                                />
                              </div>

                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900">
                                  {module.title}
                                </div>

                                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                                  {module.description}
                                </p>
                              </div>
                            </div>

                            <div className="mt-4 flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-blue-600">
                              {module.label}
                              <Icon
                                name="arrow"
                                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                              />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>

              {/* ACCOUNT INFORMATION */}
              <section className={`${CARD} self-start overflow-hidden`}>
                <div className="relative bg-gradient-to-br from-[#0e2a6b] to-[#2563eb] px-6 pb-12 pt-6 text-white">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full border border-white/15 shadow-[0_0_0_26px_rgba(255,255,255,0.04)]"
                  />
                  <h3
                    className={`${BRAND_FONT} relative font-bold tracking-[-0.03em]`}
                  >
                    My Account Information
                  </h3>

                  <p className="relative mt-1 text-xs text-blue-100/80">
                    Your registered student account details
                  </p>
                </div>

                <div className="px-6 pb-6">
                  <div className="relative z-10 -mt-9 grid h-[72px] w-[72px] place-items-center rounded-2xl border-4 border-white bg-gradient-to-br from-blue-500 to-blue-700 text-2xl font-bold text-white shadow-lg shadow-blue-600/30">
                    {initial}
                  </div>

                  <div className="mt-5 space-y-5">
                    <div>
                      <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400">
                        FULL NAME
                      </div>

                      <div className="mt-1 text-sm font-semibold text-slate-900">
                        {currentUser.full_name}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400">
                        EMAIL ADDRESS
                      </div>

                      <div className="mt-1 break-all text-sm font-semibold text-slate-900">
                        {currentUser.email}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-8 gap-y-4">
                      <div>
                        <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400">
                          SYSTEM ROLE
                        </div>

                        <div className="mt-2 inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 ring-1 ring-blue-100">
                          {currentUser.role}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400">
                          ACCOUNT STATUS
                        </div>

                        <div
                          className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${
                            currentUser.is_active
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                              : "bg-red-50 text-red-700 ring-red-200"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              currentUser.is_active
                                ? "bg-emerald-500"
                                : "bg-red-500"
                            }`}
                          />
                          {currentUser.is_active ? "Active" : "Inactive"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* FOOTER */}
            <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-400">
              <span>
                © 2026 Knowletive. Student Development &amp; Management System.
              </span>
              <span className="font-semibold tracking-[0.16em] text-slate-400">
                LEARN · GROW · ACHIEVE
              </span>
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}