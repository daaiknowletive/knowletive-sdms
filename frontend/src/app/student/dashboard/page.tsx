import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import Link from "next/link";
import NotificationBell from "@/components/notifications/NotificationBell";
import {
  StudentMobileNav,
  StudentSidebar,
} from "@/components/student/StudentSidebar";
import {
  AssignmentProgressKpiCard,
  AssignmentProgressProvider,
} from "@/components/student/AssignmentProgressKpi";
import { DashboardHeaderAvatar } from "@/components/student/LeaderboardSection";
import { StudentProfileAvatarEditor } from "@/components/student/StudentProfileAvatarEditor";
import StudentVideoUpdatesSection from "@/components/video-resources/StudentVideoUpdatesSection";
import StudentLiveClassCard from "@/components/student/StudentLiveClassCard";
import StudentOnHoldBanner from "@/components/student/StudentOnHoldBanner";
import StudentMyBatchCard from "@/components/student/StudentMyBatchCard";
import PreviousBatchHistorySection from "@/components/student/PreviousBatchHistorySection";

export const instant = false;

interface StudentUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  is_verified: boolean;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  absentCount?: number;
  totalLectures?: number;
  presentDays?: number;
  attendancePercent?: number;
  attendanceScore?: number;
  submittedAssignments?: number;
  totalAssignments?: number;
  pendingAssignments?: number;
  assignmentProgressPercent?: number;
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
  | "cap"
  | "calendarCheck"
  | "calendarWarn"
  | "calendarX";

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
  calendarCheck: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M9 15l2 2 4-4" />
    </>
  ),
  calendarWarn: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M12 13v3M12 18.5v.01" />
    </>
  ),
  calendarX: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M9.5 13.5l5 5M14.5 13.5l-5 5" />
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

type Tone = "blue" | "emerald" | "violet" | "amber" | "sky" | "rose" | "red" | "slate";

const TONES: Record<Tone, { chip: string; bar: string }> = {
  blue: { chip: "bg-blue-50 text-blue-600 ring-blue-100", bar: "from-blue-500 to-blue-600" },
  emerald: { chip: "bg-emerald-50 text-[#10B981] ring-emerald-100", bar: "from-[#10B981] to-emerald-600" },
  violet: { chip: "bg-violet-50 text-violet-600 ring-violet-100", bar: "from-violet-400 to-violet-600" },
  amber: { chip: "bg-amber-50 text-[#F59E0B] ring-amber-100", bar: "from-[#F59E0B] to-amber-500" },
  sky: { chip: "bg-sky-50 text-sky-600 ring-sky-100", bar: "from-sky-400 to-sky-600" },
  rose: { chip: "bg-rose-50 text-rose-600 ring-rose-100", bar: "from-rose-400 to-rose-500" },
  red: { chip: "bg-red-50 text-[#EF4444] ring-red-100", bar: "from-[#EF4444] to-red-600" },
  slate: { chip: "bg-slate-100 text-slate-500 ring-slate-200", bar: "from-slate-400 to-slate-500" },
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

  const fullName = currentUser.full_name;

  const absentCount = Number(currentUser.absentCount ?? 0);
  const totalLectures = Number(currentUser.totalLectures ?? 0);
  const attendancePercent = Number(currentUser.attendancePercent ?? 0);

  const initialAssignmentProgress = {
    submittedAssignments: Number(currentUser.submittedAssignments ?? 0),
    totalAssignments: Number(currentUser.totalAssignments ?? 0),
    pendingAssignments: Number(currentUser.pendingAssignments ?? 0),
    progressPercent: Number(currentUser.assignmentProgressPercent ?? 0),
  };

  const attendanceTone: Tone =
    totalLectures === 0
      ? "slate"
      : attendancePercent >= 75
        ? "emerald"
        : attendancePercent >= 60
          ? "amber"
          : "red";

  const attendanceIcon: IconName =
    totalLectures === 0
      ? "calendarCheck"
      : attendancePercent >= 75
        ? "calendarCheck"
        : attendancePercent >= 60
          ? "calendarWarn"
          : "calendarX";

  const metrics: {
    title: string;
    value: string;
    description: string;
    icon: IconName;
    tone: Tone;
  }[] = [
    {
      title: "Absences",
      value: `${absentCount} / ${totalLectures}`,
      description:
        totalLectures > 0
          ? `Absent out of ${totalLectures} lectures done (${attendancePercent.toFixed(1)}% attended)`
          : "No lectures recorded yet",
      icon: attendanceIcon,
      tone: attendanceTone,
    },
    {
      title: "Portal Access",
      value: "Student",
      description: "Your assigned system role",
      icon: "shield",
      tone: "blue",
    },
  ];

  const initial = currentUser.full_name.charAt(0).toUpperCase();
  const currentPhotoUrl =
    currentUser.profile_photo_url ?? currentUser.profile_pic_url ?? null;

  return (
    <AssignmentProgressProvider initialProgress={initialAssignmentProgress}>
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
        <StudentSidebar
          fullName={fullName}
          initial={initial}
          photoUrl={currentPhotoUrl}
        />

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
                <Link
                  href="/student/leaderboard"
                  aria-label="Leaderboard"
                  title="Leaderboard"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50 px-3 text-xs font-semibold text-amber-700 transition hover:border-amber-300 hover:bg-amber-100 sm:px-3.5 sm:text-sm"
                >
                  <svg
                    className="h-4 w-4 shrink-0 text-amber-600"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                    <path d="M4 22h16" />
                    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                  </svg>
                  <span className="hidden sm:inline">Leaderboard</span>
                </Link>

                <NotificationBell href="/student/notifications" />

                <div className="hidden text-right sm:block">
                  <div className="text-sm font-semibold text-slate-900">
                    {currentUser.full_name}
                  </div>

                  <div className="mt-0.5 text-[10px] font-bold tracking-[0.14em] text-blue-600">
                    STUDENT
                  </div>
                </div>

                <DashboardHeaderAvatar
                  initial={initial}
                  name={currentUser.full_name}
                  photoUrl={currentPhotoUrl}
                />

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
            <StudentMobileNav />
          </header>

          {/* DASHBOARD BODY */}
          <div className="mx-auto max-w-[1500px] p-4 sm:p-8">
            {/* ON HOLD BANNER (shown only when student is On Hold) */}
            <StudentOnHoldBanner />

            {/* LIVE CLASS / GOOGLE MEET */}
            <StudentLiveClassCard
              cardClass={CARD}
              brandFontClass={BRAND_FONT}
            />

            {/* WELCOME BANNER */}
            <section className="k-rise relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] px-5 py-4 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:px-7 sm:py-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-sky-300/20 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]"
              />

              <div className="relative flex flex-wrap items-center justify-between gap-6">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-sky-100">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
                    STUDENT LEARNING WORKSPACE
                  </span>

                  <h2
                    className={`${BRAND_FONT} mt-2.5 text-xl font-bold tracking-[-0.045em] sm:text-3xl`}
                  >
                    Welcome back, {firstName}!
                  </h2>

                  <p className="mt-1.5 max-w-xl text-[13px] leading-snug text-blue-100/90">
                    Manage your daily learning activities, track your progress,
                    submit your work and stay connected with your faculty
                    throughout your learning journey.
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <Link
                      href="/student/tracker"
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-xl sm:text-sm"
                    >
                      Open Daily Tracker
                      <Icon name="arrow" className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/student/study-materials"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/20 sm:text-sm"
                    >
                      Study Materials
                    </Link>
                  </div>
                </div>

                {/* HERO ILLUSTRATION */}
                <div className="relative hidden w-[21rem] shrink-0 lg:block xl:w-[23rem]">
                  <img
                    src="/images/student-hero-illustration.jpg"
                    alt="Student learning workspace illustration"
                    className="aspect-video w-full rounded-2xl object-cover shadow-2xl shadow-blue-950/35 ring-1 ring-white/25"
                  />
                </div>
              </div>
            </section>

            {/* STATISTICS */}
            <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {metrics.map((metric, i) => (
                <article
                  key={metric.title}
                  style={{ animationDelay: `${i * 70}ms` }}
                  className={`${CARD} k-rise group relative flex items-center justify-between gap-3 overflow-hidden px-4 py-2.5 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-18px_rgba(30,64,140,0.32)]`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${TONES[metric.tone].bar}`}
                  />

                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full bg-gradient-to-br opacity-10 blur-xl transition-opacity duration-300 group-hover:opacity-25 ${TONES[metric.tone].bar}`}
                  />

                  <div className="relative min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {metric.title}
                      </span>
                      <span
                        className={`${BRAND_FONT} text-lg font-bold tracking-[-0.04em] text-slate-900`}
                      >
                        {metric.value}
                      </span>
                    </div>

                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {metric.description}
                    </div>
                  </div>

                  <div
                    className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 transition group-hover:scale-105 ${TONES[metric.tone].chip}`}
                  >
                    <Icon name={metric.icon} className="h-4 w-4" />
                  </div>
                </article>
              ))}
              <AssignmentProgressKpiCard
                cardClass={CARD}
                brandFontClass={BRAND_FONT}
              />
            </div>

            {/* MY BATCH */}
            <StudentMyBatchCard />

            {/* LEARNING RESOURCES & VIDEO UPDATES + ACCOUNT */}
            <div className="mt-10 grid gap-5 xl:grid-cols-3">
              <StudentVideoUpdatesSection />
              {/* ACCOUNT INFORMATION */}
              <section id="my-profile" className={`${CARD} self-start overflow-hidden`}>
                <div className="relative bg-gradient-to-br from-[#0e2a6b] to-[#2563eb] px-6 pb-12 pt-6 text-white">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full border border-white/15 shadow-[0_0_0_26px_rgba(255,255,255,0.04)]"
                  />
                  <div className="relative flex items-start justify-between gap-2">
                    <div>
                      <h3
                        className={`${BRAND_FONT} font-bold tracking-[-0.03em]`}
                      >
                        My Account Information
                      </h3>

                      <p className="mt-1 text-xs text-blue-100/80">
                        Your registered student account details
                      </p>
                    </div>

                    <Link
                      href="/student/profile"
                      className="shrink-0 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/20"
                    >
                      My Profile →
                    </Link>
                  </div>
                </div>

                <div className="px-6 pb-6">
                  <StudentProfileAvatarEditor
                    studentName={currentUser.full_name}
                    initialPhotoUrl={currentPhotoUrl}
                  />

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

            {/* PREVIOUS BATCH HISTORY (shown only when student has transferred/archived batches) */}
            <PreviousBatchHistorySection />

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
    </AssignmentProgressProvider>
  );
}