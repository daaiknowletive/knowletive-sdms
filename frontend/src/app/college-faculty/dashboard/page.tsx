import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";

export const instant = false;

interface CollegeFacultyUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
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

type ModuleIcon =
  | "students"
  | "batches"
  | "attendance"
  | "progress"
  | "scoring"
  | "leaderboard"
  | "projects"
  | "suggestions";

type ModuleGroup = "academic" | "performance" | "support";

const modules: {
  title: string;
  description: string;
  icon: ModuleIcon;
  href: string;
  group: ModuleGroup;
}[] = [
  {
    title: "Students",
    description: "Monitor student information and academic progress.",
    icon: "students",
    href: "/college-faculty/students",
    group: "academic",
  },
  {
    title: "Batch Monitoring",
    description: "View faculty and students grouped under each authorized batch.",
    icon: "batches",
    href: "/college-faculty/faculty",
    group: "academic",
  },
  {
    title: "Attendance",
    description: "Monitor attendance records and reports.",
    icon: "attendance",
    href: "/college-faculty/attendance",
    group: "academic",
  },
  {
    title: "Progress Trackers",
    description: "Review student and faculty progress.",
    icon: "progress",
    href: "/college-faculty/progress-trackers",
    group: "academic",
  },
  {
    title: "Scoring & Activities",
    description: "Monitor academic scores and activities.",
    icon: "scoring",
    href: "/college-faculty/scoring-activities",
    group: "performance",
  },
  {
    title: "Student Leaderboard & Top Performers",
    description: "Compare overall college rankings, top 3 performers, and batch/course performance.",
    icon: "leaderboard",
    href: "/college-faculty/leaderboard",
    group: "performance",
  },
  {
    title: "Project Development",
    description: "Monitor ongoing student projects.",
    icon: "projects",
    href: "/college-faculty/project-development",
    group: "performance",
  },
  {
    title: "Suggestions",
    description: "Share ideas and feedback with the Knowletive team.",
    icon: "suggestions",
    href: "/college-faculty/suggestions",
    group: "support",
  },
];

const SECTIONS: { key: ModuleGroup; title: string; subtitle: string }[] = [
  {
    key: "academic",
    title: "Academic monitoring",
    subtitle: "Students, batches, attendance and progress across your authorized batches.",
  },
  {
    key: "performance",
    title: "Performance & development",
    subtitle: "Scores, activities and ongoing projects.",
  },
  {
    key: "support",
    title: "Support",
    subtitle: "Feedback for the Knowletive team.",
  },
];

function ModuleGlyph({ name, className = "h-5 w-5" }: { name: ModuleIcon; className?: string }) {
  const paths: Record<ModuleIcon, ReactNode> = {
    students: (
      <>
        <path d="M2 9l10-5 10 5-10 5L2 9z" />
        <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
        <path d="M22 9v6" />
      </>
    ),
    batches: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    attendance: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="3" />
        <path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4" />
      </>
    ),
    progress: (
      <>
        <path d="M3 3v18h18" />
        <path d="m7 15 4-4 3 3 5-6" />
      </>
    ),
    scoring: (
      <>
        <path d="M8 21h8M12 17v4" />
        <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
        <path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
      </>
    ),
    leaderboard: (
      <>
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" />
        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      </>
    ),
    projects: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4M9 9l-2 2 2 2M15 9l2 2-2 2" />
      </>
    ),
    suggestions: (
      <>
        <path d="M9 18h6M10 21h4" />
        <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] || "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")
  ).toUpperCase();
}

export default async function CollegeFacultyDashboard() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    redirect("/");
  }

  let currentUser: CollegeFacultyUser;

  try {
    const response = await fetchBackend("/auth/me", token);

    if (!response.ok) {
      redirect("/");
    }

    currentUser = await response.json();

    if (
      currentUser.role !== "COLLEGE_FACULTY" ||
      !currentUser.is_active
    ) {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  const firstName = currentUser.full_name.split(" ")[0];

  const renderCard = (item: (typeof modules)[number], index: number) => {
    const warm = item.group === "support";

    return (
      <Link
        key={item.title}
        href={item.href}
        style={{ animationDelay: `${index * 55}ms` }}
        className="cf-rise group block rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
        aria-label={`Open ${item.title}`}
      >
        <article
          className={`relative flex h-full flex-col overflow-hidden rounded-2xl border bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_14px_30px_-22px_rgba(30,64,140,0.4)] transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_26px_44px_-24px_rgba(30,64,140,0.5)] ${
            warm
              ? "border-orange-100 group-hover:border-orange-300"
              : "border-slate-200 group-hover:border-blue-300"
          }`}
        >
          <div
            aria-hidden="true"
            className={`absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r transition duration-300 group-hover:scale-x-100 ${
              warm ? "from-orange-400 to-rose-500" : "from-blue-600 to-sky-400"
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full blur-2xl transition duration-300 group-hover:opacity-100 ${
              warm ? "bg-orange-200/50 opacity-40" : "bg-sky-200/60 opacity-40"
            }`}
          />

          <div className="relative flex items-start justify-between">
            <span
              className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg transition duration-300 group-hover:scale-105 group-hover:-rotate-3 ${
                warm
                  ? "from-orange-500 to-rose-500 shadow-rose-500/30"
                  : "from-blue-500 to-blue-700 shadow-blue-600/30"
              }`}
            >
              <ModuleGlyph name={item.icon} className="h-6 w-6" />
            </span>

            <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10px] font-bold tracking-wider text-slate-400 ring-1 ring-slate-100">
              {String(index + 1).padStart(2, "0")}
            </span>
          </div>

          <h3 className="relative mt-4 font-[family-name:var(--font-brand)] text-[15.5px] font-bold tracking-[-0.025em] text-slate-900 transition group-hover:text-blue-700">
            {item.title}
          </h3>

          <p className="relative mt-1.5 flex-1 text-[13px] leading-6 text-slate-500">
            {item.description}
          </p>

          <div className="relative mt-4 flex items-center justify-between border-t border-dashed border-slate-200 pt-3.5">
            <span
              className={`text-[11px] font-bold tracking-[0.12em] ${
                warm ? "text-orange-600" : "text-blue-600"
              }`}
            >
              OPEN MODULE
            </span>
            <span
              aria-hidden="true"
              className={`grid h-7 w-7 place-items-center rounded-full text-sm transition duration-300 group-hover:translate-x-1 ${
                warm
                  ? "bg-orange-50 text-orange-600 group-hover:bg-orange-500 group-hover:text-white"
                  : "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white"
              }`}
            >
              →
            </span>
          </div>
        </article>
      </Link>
    );
  };

  const sectionHead = (
    id: string,
    section: (typeof SECTIONS)[number],
    count: number
  ) => (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div className="flex items-start gap-3">
        <span className="mt-1 h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
        <div>
          <h2
            id={id}
            className="font-[family-name:var(--font-brand)] text-lg font-bold tracking-[-0.03em] text-slate-900"
          >
            {section.title}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">{section.subtitle}</p>
        </div>
      </div>
      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-100">
        {count} {count === 1 ? "module" : "modules"}
      </span>
    </div>
  );

  const academic = modules.filter((m) => m.group === "academic");
  const performance = modules.filter((m) => m.group === "performance");
  const support = modules.filter((m) => m.group === "support");

  return (
    <main className="min-h-screen bg-[#f3f7fc] font-[family-name:var(--font-body)] text-slate-800 antialiased">
      <style>{`
        @keyframes cf-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        @keyframes cf-pulse { 0% { box-shadow: 0 0 0 0 rgba(52,211,153,0.55); } 100% { box-shadow: 0 0 0 8px rgba(52,211,153,0); } }
        .cf-rise { animation: cf-rise 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .cf-live { animation: cf-pulse 1.8s ease-out infinite; }
        @media (prefers-reduced-motion: reduce) { .cf-rise, .cf-live { animation: none; } }
      `}</style>

      <div className="flex min-h-screen">
        {/* REUSABLE SIDEBAR */}
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/dashboard"
        />

        {/* MAIN CONTENT */}
        <section className="min-w-0 flex-1">
          {/* HEADER */}
          <header className="sticky top-0 z-20 flex min-h-[72px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div>
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-2 text-xs text-slate-400"
              >
                <span>Knowletive</span>
                <span className="text-slate-300">/</span>
                <span>College Faculty</span>
                <span className="text-slate-300">/</span>
                <span className="font-semibold text-blue-600">Dashboard</span>
              </nav>

              <h1 className="mt-1 font-[family-name:var(--font-brand)] text-xl font-extrabold tracking-[-0.04em] text-slate-900">
                College Faculty Dashboard
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-3 rounded-full border border-slate-200 bg-white py-1.5 pl-1.5 pr-4 shadow-sm sm:flex">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-blue-600 to-sky-400 text-xs font-bold text-white shadow-md shadow-blue-600/30">
                  {initialsOf(currentUser.full_name)}
                </span>
                <div className="leading-tight">
                  <p className="max-w-[170px] truncate text-sm font-semibold text-slate-800">
                    {currentUser.full_name}
                  </p>
                  <p className="text-[11px] text-slate-400">College Faculty</p>
                </div>
              </div>

              <form action={logout}>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                  </svg>
                  Logout
                </button>
              </form>
            </div>
          </header>

          <div className="mx-auto max-w-[1400px] space-y-10 p-5 sm:p-8">
            {/* WELCOME */}
            <section className="cf-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0a1f5c] via-[#1237a6] to-[#2f7fe8] p-7 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-10">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_70%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-sky-400/30 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-indigo-400/25 blur-3xl"
              />
              {/* abstract line ornament (decorative only) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 420 140"
                className="pointer-events-none absolute bottom-0 right-0 hidden h-44 w-auto opacity-40 md:block"
                fill="none"
              >
                <defs>
                  <linearGradient id="cfOrn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 110 C40 100 60 70 100 76 S170 118 210 88 S280 30 330 44 S400 20 420 14 V140 H0 Z"
                  fill="url(#cfOrn)"
                />
                <path
                  d="M0 110 C40 100 60 70 100 76 S170 118 210 88 S280 30 330 44 S400 20 420 14"
                  stroke="#e0f2fe"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>

              <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[10.5px] font-bold tracking-[0.18em] text-sky-100 backdrop-blur">
                    <span className="cf-live h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    COLLEGE MANAGEMENT WORKSPACE
                  </span>

                  <h2 className="mt-5 font-[family-name:var(--font-brand)] text-3xl font-extrabold tracking-[-0.045em] sm:text-5xl">
                    Welcome back,{" "}
                    <span className="bg-gradient-to-r from-sky-200 via-white to-sky-300 bg-clip-text text-transparent">
                      {firstName}
                    </span>
                  </h2>

                  <p className="mt-4 text-sm leading-7 text-blue-100 sm:text-[15px]">
                    Monitor institutional activities, review academic progress,
                    track performance and share suggestions with the Knowletive
                    administration.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <Link
                      href="/college-faculty/attendance"
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-800 shadow-lg shadow-black/10 transition hover:-translate-y-0.5"
                    >
                      View attendance
                    </Link>

                    <Link
                      href="/college-faculty/suggestions"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                    >
                      Submit a suggestion
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </div>

                {/* workspace facts (derived, not invented) */}
                <div className="grid grid-cols-3 gap-3 lg:w-[380px] lg:grid-cols-1">
                  {[
                    { label: "Modules", value: String(modules.length) },
                    { label: "Access", value: "Read-only" },
                    { label: "Role", value: "College Faculty" },
                  ].map((fact) => (
                    <div
                      key={fact.label}
                      className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-md lg:flex lg:items-center lg:justify-between"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-100/80">
                        {fact.label}
                      </p>
                      <p className="mt-0.5 font-[family-name:var(--font-brand)] text-base font-bold tracking-[-0.02em] lg:mt-0">
                        {fact.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* STUDENT LEADERBOARD & TOP PERFORMERS */}
            <Link
              href="/college-faculty/leaderboard"
              className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_30px_-18px_rgba(30,64,140,0.28)] transition duration-200 hover:-translate-y-0.5 hover:border-blue-300"
            >
              <div className="flex min-w-0 items-center gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
                  <ModuleGlyph name="leaderboard" className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-[family-name:var(--font-brand)] text-base font-bold text-slate-900 sm:text-lg">
                    Student Leaderboard &amp; Top Performers
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                    Compare student rankings across courses, batches, and departments in your assigned college
                  </p>
                </div>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-sm font-bold text-blue-600 ring-1 ring-blue-100 transition group-hover:translate-x-0.5 group-hover:bg-blue-600 group-hover:text-white">
                →
              </span>
            </Link>

            {/* ACADEMIC */}
            <section aria-labelledby="sec-academic">
              {sectionHead("sec-academic", SECTIONS[0], academic.length)}

              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {academic.map((item, index) => renderCard(item, index))}
              </div>
            </section>

            {/* PERFORMANCE + SUPPORT */}
            <div className="grid gap-10 lg:grid-cols-3">
              <section className="lg:col-span-2" aria-labelledby="sec-performance">
                {sectionHead("sec-performance", SECTIONS[1], performance.length)}

                <div className="grid gap-5 sm:grid-cols-2">
                  {performance.map((item, index) =>
                    renderCard(item, academic.length + index)
                  )}
                </div>
              </section>

              <section aria-labelledby="sec-support">
                {sectionHead("sec-support", SECTIONS[2], support.length)}

                <div className="grid gap-5">
                  {support.map((item, index) =>
                    renderCard(item, academic.length + performance.length + index)
                  )}
                </div>
              </section>
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-400">
              <span>Knowletive SDMS · College Faculty Portal</span>
              <span>Read-only access to institutional information and reports.</span>
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}