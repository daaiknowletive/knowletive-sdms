import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { connection } from "next/server";
import SuperAdminMobileNav from "@/components/super-admin/SuperAdminMobileNav";
import NotificationBell from "@/components/notifications/NotificationBell";
import {
  DashboardDatePill,
  GreetingText,
} from "@/components/super-admin/DashboardClock";

export const instant = false;

interface DashboardUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface UserListResponse {
  items: DashboardUser[];
  total: number;
}

interface StudentProfile {
  id: string;
  student_code: string;
  status: string;
}

interface StudentListResponse {
  items: StudentProfile[];
  total: number;
  offset: number;
  limit: number;
}

interface MonitoringOption {
  id: string;
  name: string;
}

interface MonitoringProject {
  id: string;
  title: string;
  project_type: string;
  status: string;
  progress_percent: number;
  batch_name: string;
  academic_year_name: string;
  guide_faculty_name: string | null;
  student_count: number;
  submission_count: number;
  review_count: number;
  start_date: string | null;
  expected_end_date: string | null;
  actual_end_date: string | null;
}

interface ProjectMonitoringResponse {
  summary: {
    total_projects: number;
    active_projects: number;
    completed_projects: number;
    on_hold_projects: number;
    total_student_memberships: number;
    total_daily_submissions: number;
    total_faculty_reviews: number;
    average_progress: number;
  };
  projects: MonitoringProject[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
  };
  filters: {
    academic_years: MonitoringOption[];
    batches: MonitoringOption[];
    faculty: MonitoringOption[];
  };
}

/* ---------- Fonts (loaded in layout.tsx) ---------- */

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

/* ---------- Status + tone styling ---------- */

function projectStatusStyle(value: string) {
  switch (value) {
    case "ACTIVE":
      return { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" };
    case "COMPLETED":
      return { pill: "bg-blue-50 text-blue-700 ring-blue-200", dot: "bg-blue-500" };
    case "ON_HOLD":
      return { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" };
    case "REJECTED":
      return { pill: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500" };
    case "PENDING_APPROVAL":
      return { pill: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" };
    default:
      return { pill: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-400" };
  }
}

type Tone = "blue" | "emerald" | "violet" | "amber" | "sky" | "rose";

const TONES: Record<Tone, { chip: string; bar: string }> = {
  blue: { chip: "bg-blue-50 text-blue-600 ring-blue-100", bar: "from-blue-500 to-blue-600" },
  emerald: { chip: "bg-emerald-50 text-emerald-600 ring-emerald-100", bar: "from-emerald-400 to-emerald-600" },
  violet: { chip: "bg-violet-50 text-violet-600 ring-violet-100", bar: "from-violet-400 to-violet-600" },
  amber: { chip: "bg-amber-50 text-amber-600 ring-amber-100", bar: "from-amber-400 to-amber-500" },
  sky: { chip: "bg-sky-50 text-sky-600 ring-sky-100", bar: "from-sky-400 to-sky-600" },
  rose: { chip: "bg-rose-50 text-rose-600 ring-rose-100", bar: "from-rose-400 to-rose-500" },
};

/* ---------- Icons ---------- */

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
  | "arrow"
  | "communication"
  | "shield"
  | "project"
  | "check"
  | "pause"
  | "layers"
  | "send"
  | "review"
  | "trend"
  | "issue"
  | "book"
  | "logout"
  | "chevron"
  | "leaderboard"
  | "video";

interface NavigationChild {
  label: string;
  href: string;
}

interface NavigationItem {
  label: string;
  icon: IconName;
  href?: string;
  soon?: boolean;
  children?: NavigationChild[];
}

function DashboardIcon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}) {
  const common = {
    className,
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
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );

    case "academic":
      return (
        <svg {...common}>
          <path d="m2 8 10-5 10 5-10 5L2 8Z" />
          <path d="M6 10v6c3.5 3 8.5 3 12 0v-6" />
          <path d="M22 8v7" />
        </svg>
      );

    case "attendance":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
          <path d="m8 15 2 2 5-5" />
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
          <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
          <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
        </svg>
      );

    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" />
        </svg>
      );

    case "communication":
      return (
        <svg {...common}>
          <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
        </svg>
      );

    case "arrow":
      return (
        <svg {...common}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );

    case "shield":
      return (
        <svg {...common}>
          <path d="M12 3 4 6v6c0 4.5 3.2 8.3 8 9 4.8-.7 8-4.5 8-9V6l-8-3Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );

    case "project":
      return (
        <svg {...common}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
        </svg>
      );

    case "check":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" />
        </svg>
      );

    case "pause":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M10 9v6M14 9v6" />
        </svg>
      );

    case "layers":
      return (
        <svg {...common}>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 13 9 5 9-5" />
        </svg>
      );

    case "send":
      return (
        <svg {...common}>
          <path d="m21 3-9.5 9.5" />
          <path d="m21 3-6.5 18-3-8-8-3L21 3Z" />
        </svg>
      );

    case "review":
      return (
        <svg {...common}>
          <path d="M9 12.5 11 14.5l4-4.5" />
          <path d="M21 12a9 9 0 1 1-4-7.5" />
          <path d="M21 4v5h-5" />
        </svg>
      );

    case "trend":
      return (
        <svg {...common}>
          <path d="m3 17 6-6 4 4 8-8" />
          <path d="M15 7h6v6" />
        </svg>
      );

    case "issue":
      return (
        <svg {...common}>
          <path d="M12 3 2.5 20h19L12 3Z" />
          <path d="M12 10v4M12 17v.01" />
        </svg>
      );

    case "book":
      return (
        <svg {...common}>
          <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
          <path d="M4 19a2 2 0 0 1 2-2h13" />
        </svg>
      );

    case "logout":
      return (
        <svg {...common}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="m16 17 5-5-5-5M21 12H9" />
        </svg>
      );

    case "chevron":
      return (
        <svg {...common}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );

    default:
      return null;
  }
}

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

/* ---------- Backend + actions ---------- */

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

async function activateProject(formData: FormData) {
  "use server";

  const projectId = String(formData.get("project_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
    throw new Error("Invalid project identifier.");
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;
  if (!token) redirect("/");

  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) throw new Error("Backend configuration is missing.");

  const response = await fetch(`${backendUrl}/projects/${projectId}/activate`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      typeof body?.detail === "string"
        ? body.detail
        : `Unable to activate project (HTTP ${response.status}).`
    );
  }

  revalidatePath("/super-admin/dashboard");
  redirect("/super-admin/dashboard");
}

async function logout() {
  "use server";

  const cookieStore = await cookies();
  cookieStore.delete("knowletive_session");

  redirect("/");
}

function monitoringPageHref(
  page: number,
  academicYear: string,
  batch: string,
  faculty: string,
  status: string
) {
  const params = new URLSearchParams({ page: String(page) });
  if (academicYear) params.set("academic_year_id", academicYear);
  if (batch) params.set("batch_id", batch);
  if (faculty) params.set("guide_faculty_id", faculty);
  if (status) params.set("project_status", status);
  return `/super-admin/dashboard?${params.toString()}`;
}

/* Shared class strings */

const CARD =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] ring-1 ring-white/60";

const SELECT =
  "mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

export default async function SuperAdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Render this authenticated, time-dependent dashboard at request time.
  await connection();
  const params = await searchParams;
  const selectedAcademicYear =
    typeof params.academic_year_id === "string" ? params.academic_year_id : "";
  const selectedBatch =
    typeof params.batch_id === "string" ? params.batch_id : "";
  const selectedFaculty =
    typeof params.guide_faculty_id === "string" ? params.guide_faculty_id : "";
  const selectedStatus =
    typeof params.project_status === "string" ? params.project_status : "";
  const requestedPage = Number(
    typeof params.page === "string" ? params.page : "1"
  );
  const monitoringPage =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    redirect("/");
  }

  let currentUser: DashboardUser;

  try {
    const response = await fetchBackend("/auth/me", token);

    if (!response.ok) {
      redirect("/");
    }

    currentUser = await response.json();

    if (currentUser.role !== "SUPER_ADMIN") {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  let totalUsers: number | null = null;
  let activeUsersLoaded: number | null = null;
  let studentProfilesLoaded: number | null = null;
  let dataError = false;
  let monitoring: ProjectMonitoringResponse | null = null;
  let monitoringError = "";

  const monitoringParams = new URLSearchParams({
    page: String(monitoringPage),
    page_size: "20",
  });
  if (selectedAcademicYear)
    monitoringParams.set("academic_year_id", selectedAcademicYear);
  if (selectedBatch) monitoringParams.set("batch_id", selectedBatch);
  if (selectedFaculty)
    monitoringParams.set("guide_faculty_id", selectedFaculty);
  if (selectedStatus) monitoringParams.set("project_status", selectedStatus);

  const [usersResult, studentsResult, monitoringResult] =
    await Promise.allSettled([
      fetchBackend("/users?offset=0&limit=100", token),
      fetchBackend("/students?offset=0&limit=100", token),
      fetchBackend(
        `/projects/monitoring/dashboard?${monitoringParams.toString()}`,
        token
      ),
    ]);

  try {
    if (usersResult.status === "fulfilled" && usersResult.value.ok) {
      const userData: UserListResponse = await usersResult.value.json();
      totalUsers = userData.total;
      activeUsersLoaded = userData.items.filter(
        (user) => user.is_active
      ).length;
    } else {
      dataError = true;
    }

    if (studentsResult.status === "fulfilled" && studentsResult.value.ok) {
      const studentData: StudentListResponse =
        await studentsResult.value.json();
      studentProfilesLoaded = studentData.total;
    } else {
      dataError = true;
    }
  } catch {
    dataError = true;
  }

  try {
    if (monitoringResult.status === "fulfilled") {
      const monitoringResponse = monitoringResult.value;
      if (monitoringResponse.ok) {
        monitoring = await monitoringResponse.json();
      } else {
        const body = await monitoringResponse.json().catch(() => null);
        monitoringError =
          typeof body?.detail === "string"
            ? body.detail
            : `Unable to load project monitoring (HTTP ${monitoringResponse.status}).`;
      }
    } else {
      monitoringError = "Unable to connect to project monitoring service.";
    }
  } catch {
    monitoringError =
      "Could not connect to the Project Development monitoring service.";
  }

  const metrics: {
    title: string;
    value: string;
    description: string;
    icon: IconName;
    tone: Tone;
  }[] = [
    {
      title: "Total User Accounts",
      value:
        totalUsers === null ? "Unavailable" : totalUsers.toLocaleString(),
      description: "All registered user accounts",
      icon: "users",
      tone: "blue",
    },
    {
      title: "Active Users",
      value:
        activeUsersLoaded === null
          ? "Unavailable"
          : activeUsersLoaded.toLocaleString(),
      description: "Active accounts in the first 100 users",
      icon: "activity",
      tone: "emerald",
    },
    {
      title: "Student Profiles",
      value:
        studentProfilesLoaded === null
          ? "Unavailable"
          : studentProfilesLoaded.toLocaleString(),
      description: "Total registered student profiles",
      icon: "academic",
      tone: "violet",
    },
    {
      title: "Your Access",
      value: "SUPER_ADMIN",
      description: "Full system permissions",
      icon: "shield",
      tone: "amber",
    },
  ];

  const navigation: NavigationItem[] = [
    { label: "Dashboard", icon: "dashboard", href: "/super-admin/dashboard" },
    { label: "User Management", icon: "users", href: "/super-admin/users" },
    {
      label: "Student Management",
      icon: "students",
      href: "/super-admin/students",
    },
    {
      label: "Faculty Management",
      icon: "faculty",
      href: "/super-admin/faculty",
    },
    {
      label: "Academic Management",
      icon: "academic",
      children: [
        { label: "Courses", href: "/super-admin/courses" },
        { label: "Academic Years", href: "/super-admin/academic-years" },
        { label: "Batches", href: "/super-admin/batches" },
      ],
    },

    {
      label: "Attendance & Trackers",
      icon: "attendance",
      href: "/super-admin/attendance",
    },
    {
      label: "Student Activity Monitoring",
      icon: "activity",
      href: "/super-admin/student-activity",
    },
    {
      label: "Scoring & Activities",
      icon: "scoring",
      href: "/super-admin/scoring",
    },
    {
      label: "Student Leaderboard",
      icon: "leaderboard",
      href: "/super-admin/leaderboard",
    },
    { label: "Issue Monitoring", icon: "activity", href: "/super-admin/issues" },
    {
      label: "Announcements & Notifications",
      icon: "send",
      href: "/super-admin/announcements",
    },
    {
      label: "Communication Centre",
      icon: "communication",
      href: "/super-admin/communication",
    },
    {
      label: "Email Notifications",
      icon: "send",
      href: "/super-admin/communication/email-notifications",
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
    {
      label: "PostHub",
      icon: "communication",
      href: "/super-admin/community",
    },
    {
      label: "College Faculty Suggestions",
      icon: "review",
      href: "/super-admin/suggestions",
    },
    { label: "Reports & Analytics", icon: "reports", soon: true },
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

  const managementModules: {
    title: string;
    description: string;
    href: string | null;
    icon: IconName;
    tone: Tone;
  }[] = [
    {
      title: "User Management",
      description: "Manage accounts, roles and access",
      href: "/super-admin/users",
      icon: "users",
      tone: "blue",
    },
    {
      title: "Student Management",
      description: "Manage student profiles",
      href: "/super-admin/students",
      icon: "students",
      tone: "violet",
    },
    {
      title: "Faculty Management",
      description: "Manage faculty records",
      href: "/super-admin/faculty",
      icon: "faculty",
      tone: "sky",
    },
    {
      title: "Academic Management",
      description: "Courses, batches and academic years",
      href: "/super-admin/courses",
      icon: "academic",
      tone: "emerald",
    },
    {
      title: "Attendance & Trackers",
      description: "Monitor attendance and daily progress",
      href: "/super-admin/attendance",
      icon: "attendance",
      tone: "amber",
    },
    {
      title: "Student Activity Monitoring",
      description:
        "Monitor student attendance, learning progress and activities",
      href: "/super-admin/student-activity",
      icon: "activity",
      tone: "rose",
    },
    {
      title: "Scoring & Activities",
      description: "Manage scoring categories, evaluation periods and student performance",
      href: "/super-admin/scoring",
      icon: "scoring",
      tone: "emerald",
    },
    {
      title: "Student Performance Analytics & Leaderboard",
      description: "Compare institution-wide rankings, colleges, departments, courses, and top performers",
      href: "/super-admin/leaderboard",
      icon: "leaderboard",
      tone: "amber",
    },
    {
      title: "Issue Monitoring",
      description: "Monitor student issues, priorities and resolutions",
      href: "/super-admin/issues",
      icon: "issue",
      tone: "amber",
    },
    {
      title: "Communication Centre",
      description:
        "View and participate in all student and faculty conversations",
      href: "/super-admin/communication",
      icon: "communication",
      tone: "blue",
    },
    {
      title: "Announcements & Notifications",
      description:
        "Create, publish and manage important announcements for students and faculty.",
      href: "/super-admin/announcements",
      icon: "send",
      tone: "rose",
    },
    {
      title: "Email Notifications History",
      description:
        "Monitor automated Brevo absence alerts, notice deliveries, low-attendance warnings, and retry logs",
      href: "/super-admin/communication/email-notifications",
      icon: "communication",
      tone: "violet",
    },
    {
      title: "Email Configuration (Brevo)",
      description:
        "Configure encrypted Brevo API credentials, sender identity, thresholds, and test emails",
      href: "/super-admin/settings/email",
      icon: "settings",
      tone: "blue",
    },
    {
      title: "Study Materials Monitoring",
      description:
        "Monitor faculty uploads, published resources, batch coverage and student downloads",
      href: "/super-admin/study-materials",
      icon: "book",
      tone: "violet",
    },
    {
      title: "Video Learning Resources",
      description:
        "Publish and manage YouTube, Shorts, Drive, Vimeo and curated learning videos across batches",
      href: "/super-admin/video-resources",
      icon: "video",
      tone: "sky",
    },
    {
      title: "Live Class Management (Google Meet)",
      description:
        "Create, edit, activate and manage batch-wise Google Meet live class links for students",
      href: "/super-admin/live-class",
      icon: "video",
      tone: "emerald",
    },
    {
      title: "PostHub",
      description:
        "Publish announcements, job opportunities, internships and learning resources for students",
      href: "/super-admin/community",
      icon: "communication",
      tone: "blue",
    },

    {
      title: "College Faculty Suggestions",
      description:
        "Review faculty suggestions, monitor feedback and submit official replies",
      href: "/super-admin/suggestions",
      icon: "review",
      tone: "violet",
    },
    
  ];

  const projectStats: {
    label: string;
    value: string | number;
    icon: IconName;
    tone: Tone;
  }[] = monitoring
    ? [
        {
          label: "Total Projects",
          value: monitoring.summary.total_projects,
          icon: "project",
          tone: "blue",
        },
        {
          label: "Active Projects",
          value: monitoring.summary.active_projects,
          icon: "activity",
          tone: "emerald",
        },
        {
          label: "Completed Projects",
          value: monitoring.summary.completed_projects,
          icon: "check",
          tone: "sky",
        },
        {
          label: "On-Hold Projects",
          value: monitoring.summary.on_hold_projects,
          icon: "pause",
          tone: "amber",
        },
        {
          label: "Student Memberships",
          value: monitoring.summary.total_student_memberships,
          icon: "users",
          tone: "violet",
        },
        {
          label: "Daily Submissions",
          value: monitoring.summary.total_daily_submissions,
          icon: "send",
          tone: "blue",
        },
        {
          label: "Faculty Reviews",
          value: monitoring.summary.total_faculty_reviews,
          icon: "review",
          tone: "rose",
        },
        {
          label: "Average Progress",
          value: `${Number(monitoring.summary.average_progress || 0).toFixed(1)}%`,
          icon: "trend",
          tone: "emerald",
        },
      ]
    : [];

  const statusMix = monitoring
    ? (() => {
        const s = monitoring.summary;
        const other = Math.max(
          0,
          s.total_projects -
            s.active_projects -
            s.completed_projects -
            s.on_hold_projects
        );

        return {
          total: Math.max(1, s.total_projects),
          parts: [
            { label: "Active", value: s.active_projects, bar: "bg-emerald-500" },
            { label: "Completed", value: s.completed_projects, bar: "bg-blue-500" },
            { label: "On hold", value: s.on_hold_projects, bar: "bg-amber-400" },
            { label: "Other", value: other, bar: "bg-slate-300" },
          ],
        };
      })()
    : null;

  const firstName = currentUser.full_name.split(" ")[0];
  const initial = currentUser.full_name.charAt(0).toUpperCase();

  return (
    <main
      className={`min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] text-[#17243a] antialiased font-[family-name:var(--font-body)]`}
    >
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        @media (prefers-reduced-motion:reduce){.k-rise{animation:none}}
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
            {/* MAIN MENU */}
            <div className="px-6 pb-3 pt-7 text-[10px] font-bold tracking-[0.2em] text-blue-200/70">
              MAIN MENU
            </div>

            <nav aria-label="Main navigation" className="space-y-1 px-3">
              {navigation.map((item) => {
                const isActive = item.label === "Dashboard";

                const className = [
                  "group relative flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 py-2",
                  "text-left text-[13px] font-medium transition-all duration-200",
                  isActive
                    ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-950/40 ring-1 ring-white/10 before:absolute before:-left-3 before:top-1/2 before:h-6 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-sky-300"
                    : item.soon
                      ? "cursor-not-allowed text-slate-400/80"
                      : "text-slate-300 hover:bg-white/[0.08] hover:text-white",
                ].join(" ");

                const content = (
                  <>
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-white/[0.06] text-slate-400 group-hover:bg-white/10 group-hover:text-white"
                      }`}
                    >
                      <DashboardIcon name={item.icon} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {item.label}
                    </span>
                    {item.soon ? (
                      <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                        Soon
                      </span>
                    ) : isActive ? (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)]" />
                    ) : item.children ? null : (
                      <DashboardIcon
                        name="arrow"
                        className="h-4 w-4 shrink-0 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-60"
                      />
                    )}
                  </>
                );

                if (item.children) {
                  return (
                    <details
                      key={item.label}
                      className="group/academic"
                      open={false}
                    >
                      <summary
                        className={`${className} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
                      >
                        {content}
                        <DashboardIcon
                          name="chevron"
                          className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open/academic:rotate-180"
                        />
                      </summary>
                      <div className="ml-7 mt-1 space-y-1 border-l border-white/15 pl-4">
                        {item.children.map((child) => (
                          <Link
                            key={child.href}
                            href={child.href}
                            className="block rounded-lg px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                          >
                            {child.label}
                          </Link>
                        ))}
                      </div>
                    </details>
                  );
                }

                return item.href ? (
                  <Link
                    key={item.label}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={className}
                  >
                    {content}
                  </Link>
                ) : (
                  <div
                    key={item.label}
                    aria-disabled="true"
                    className={className}
                  >
                    {content}
                  </div>
                );
              })}
            </nav>

            {/* SYSTEM MENU */}
            <div className="mx-6 my-6 h-px bg-white/10" />

            <div className="px-6 pb-3 text-[10px] font-bold tracking-[0.2em] text-blue-200/70">
              SYSTEM
            </div>

            <nav aria-label="System navigation" className="space-y-1 px-3">
              {systemNavigation.map((item) => (
                <div
                  key={item.label}
                  aria-disabled="true"
                  className="group flex min-h-[46px] items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-400/80"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-slate-400">
                    <DashboardIcon name={item.icon} />
                  </span>

                  <span className="min-w-0 flex-1 truncate">{item.label}</span>

                  <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                    Soon
                  </span>
                </div>
              ))}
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
                  SUPER ADMIN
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
          <header className="sticky top-0 z-30 flex min-h-[78px] items-center justify-between gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70 sm:gap-4 sm:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <SuperAdminMobileNav />

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>Knowletive</span>
                  <span aria-hidden="true">/</span>
                  <span>Administration</span>
                </div>

                <h1
                  className={`${BRAND_FONT} mt-1 truncate text-base font-bold tracking-[-0.03em] text-slate-900 sm:text-xl`}
                >
                  Super Admin Dashboard
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">

              <NotificationBell
                  href="/super-admin/suggestions"
                  filterTitle="New Suggestion Received"
                />
              <DashboardDatePill />
              

              <div className="hidden text-right sm:block">
                <div className="text-sm font-semibold text-slate-900">
                  {currentUser.full_name}
                </div>

                <div className="mt-0.5 text-[10px] font-bold tracking-[0.14em] text-blue-600">
                  SUPER ADMIN
                </div>
              </div>

              <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 font-bold text-white shadow-md shadow-blue-600/30 ring-2 ring-blue-100">
                {initial}
              </div>

              <form action={logout}>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-100 sm:px-4 sm:text-sm"
                  aria-label="Logout"
                >
                  <DashboardIcon name="logout" className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </form>
            </div>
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
                    ADMINISTRATION OVERVIEW
                  </span>

                  <h2
                    className={`${BRAND_FONT} mt-4 text-2xl font-bold tracking-[-0.045em] sm:text-4xl`}
                  >
                    <GreetingText name={firstName} />
                  </h2>

                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-blue-100/90">
                    Here&apos;s an overview of your Knowletive system: users,
                    students, projects and everything you manage in one place.
                  </p>

                  <div className="mt-7 flex flex-wrap gap-3">
                    <Link
                      href="/super-admin/users"
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-xl"
                    >
                      Manage Users
                      <DashboardIcon name="arrow" className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/super-admin/students"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/20"
                    >
                      View Students
                    </Link>
                  </div>

                  <div className="mt-7 grid max-w-xl grid-cols-3 gap-3">
                    {metrics.slice(0, 3).map((m) => (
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

                <div
                  aria-hidden="true"
                  className="relative hidden h-48 w-72 shrink-0 lg:block"
                >
                  <div className="absolute right-0 top-0 h-32 w-56 rotate-6 rounded-3xl border border-white/20 bg-white/10 shadow-2xl backdrop-blur-sm" />
                  <div className="absolute right-6 top-6 h-32 w-56 -rotate-3 rounded-3xl border border-white/25 bg-white/15 shadow-2xl backdrop-blur" />
                  <div className="absolute right-12 top-12 grid h-32 w-56 place-items-center rounded-3xl border border-white/30 bg-gradient-to-br from-white/30 to-white/10 shadow-2xl backdrop-blur">
                    <svg
                      className="h-16 w-16 text-white/90"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="3" width="7" height="9" rx="1.5" />
                      <rect x="14" y="3" width="7" height="5" rx="1.5" />
                      <rect x="14" y="12" width="7" height="9" rx="1.5" />
                      <rect x="3" y="16" width="7" height="5" rx="1.5" />
                    </svg>
                  </div>
                </div>
              </div>
            </section>

            {/* ERROR MESSAGE */}
            {dataError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-800"
              >
                <DashboardIcon name="issue" className="mt-0.5 h-5 w-5 shrink-0" />
                <span>
                  Some dashboard information could not be loaded. Please check
                  the backend API.
                </span>
              </div>
            )}

            {/* STATISTICS */}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {metrics.map((metric, i) => (
                <article
                  key={metric.title}
                  style={{ animationDelay: `${i * 70}ms` }}
                  className={`${CARD} k-rise group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${TONES[metric.tone].bar}`}
                  />

                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${TONES[metric.tone].bar}`}
                  />

                  <DashboardIcon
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
                      <DashboardIcon name={metric.icon} />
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

            {/* STUDENT PERFORMANCE ANALYTICS & LEADERBOARD */}
            <div className="mt-6">
              <Link
                href="/super-admin/leaderboard"
                className={`${CARD} group flex items-center justify-between gap-4 px-6 py-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300/80 hover:shadow-[0_4px_12px_rgba(15,28,51,0.06),0_16px_36px_-14px_rgba(37,99,235,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70 transition-colors group-hover:bg-amber-100/80">
                    <DashboardIcon name="leaderboard" className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      className={`${BRAND_FONT} text-base font-bold tracking-tight text-slate-900 sm:text-lg`}
                    >
                      Student Performance Analytics &amp; Leaderboard
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                      Institution-wide student rankings, college &amp; department comparisons, and academic period filters
                    </p>
                  </div>
                </div>
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 transition-all duration-200 group-hover:translate-x-0.5 group-hover:bg-blue-600 group-hover:text-white">
                  <DashboardIcon name="arrow" className="h-5 w-5" />
                </span>
              </Link>
            </div>

            {/* SUPER ADMIN PROJECT MONITORING */}
            <section className="mt-10 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-blue-600">
                    <span className="h-0.5 w-5 rounded bg-blue-600" />
                    PROJECT DEVELOPMENT
                  </p>
                  <h3
                    className={`${BRAND_FONT} mt-2 text-xl font-bold tracking-[-0.04em] text-slate-900`}
                  >
                    Project Monitoring
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Institution-wide project progress and faculty review
                    overview
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-100">
                  Super Admin View
                </span>
              </div>

              {monitoringError && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-800"
                >
                  <DashboardIcon
                    name="issue"
                    className="mt-0.5 h-5 w-5 shrink-0"
                  />
                  <div>
                    <p className="font-semibold">
                      Project monitoring is unavailable
                    </p>
                    <p className="mt-1">{monitoringError}</p>
                  </div>
                </div>
              )}

              {monitoring && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {projectStats.map((stat) => (
                      <article
                        key={stat.label}
                        className={`${CARD} flex items-center gap-4 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-blue-200`}
                      >
                        <div
                          className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ring-1 ${TONES[stat.tone].chip}`}
                        >
                          <DashboardIcon name={stat.icon} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-500">
                            {stat.label}
                          </p>
                          <p
                            className={`${BRAND_FONT} mt-1 text-2xl font-bold tracking-[-0.04em] text-slate-900`}
                          >
                            {typeof stat.value === "number"
                              ? stat.value.toLocaleString()
                              : stat.value}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>

                  {/* PROJECT STATUS MIX */}
                  {statusMix && (
                    <div className={`${CARD} p-5`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4
                            className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
                          >
                            Project status mix
                          </h4>
                          <p className="mt-1 text-xs text-slate-400">
                            How projects are distributed across statuses
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                          {monitoring.summary.total_projects.toLocaleString()}{" "}
                          total
                        </span>
                      </div>

                      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
                        {statusMix.parts.map(
                          (part) =>
                            part.value > 0 && (
                              <div
                                key={part.label}
                                className={`${part.bar} transition-all duration-700`}
                                style={{
                                  width: `${(part.value / statusMix.total) * 100}%`,
                                }}
                              />
                            )
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs">
                        {statusMix.parts.map((part) => (
                          <span
                            key={part.label}
                            className="inline-flex items-center gap-2 text-slate-500"
                          >
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${part.bar}`}
                            />
                            {part.label}
                            <span className="font-bold tabular-nums text-slate-800">
                              {part.value.toLocaleString()}
                            </span>
                            <span className="text-slate-400">
                              {Math.round((part.value / statusMix.total) * 100)}%
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* FILTERS */}
                  <form
                    method="GET"
                    className={`${CARD} grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-5`}
                  >
                    <label className="text-xs font-semibold text-slate-500">
                      Academic Year
                      <select
                        name="academic_year_id"
                        defaultValue={selectedAcademicYear}
                        className={SELECT}
                      >
                        <option value="">All Academic Years</option>
                        {monitoring.filters.academic_years.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-semibold text-slate-500">
                      Batch
                      <select
                        name="batch_id"
                        defaultValue={selectedBatch}
                        className={SELECT}
                      >
                        <option value="">All Batches</option>
                        {monitoring.filters.batches.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-semibold text-slate-500">
                      Guide Faculty
                      <select
                        name="guide_faculty_id"
                        defaultValue={selectedFaculty}
                        className={SELECT}
                      >
                        <option value="">All Faculty</option>
                        {monitoring.filters.faculty.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-semibold text-slate-500">
                      Project Status
                      <select
                        name="project_status"
                        defaultValue={selectedStatus}
                        className={SELECT}
                      >
                        <option value="">All Statuses</option>
                        {[
                          "PROPOSED",
                          "PENDING_APPROVAL",
                          "ACTIVE",
                          "ON_HOLD",
                          "COMPLETED",
                          "REJECTED",
                          "ARCHIVED",
                        ].map((x) => (
                          <option key={x} value={x}>
                            {x.replaceAll("_", " ")}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex items-end gap-2">
                      <button
                        type="submit"
                        className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:-translate-y-0.5 hover:shadow-lg"
                      >
                        Apply Filters
                      </button>
                      <Link
                        href="/super-admin/dashboard"
                        className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                      >
                        Reset
                      </Link>
                    </div>
                  </form>

                  {/* PROJECTS TABLE */}
                  <div className={`${CARD} overflow-hidden`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                      <div>
                        <h4
                          className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
                        >
                          Projects Overview
                        </h4>
                        <p className="mt-1 text-xs text-slate-400">
                          {monitoring.pagination.total.toLocaleString()}{" "}
                          matching projects
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        Page {monitoring.pagination.page} of{" "}
                        {Math.max(1, monitoring.pagination.total_pages)}
                      </span>
                    </div>

                    {monitoring.projects.length === 0 ? (
                      <div className="flex flex-col items-center gap-3 p-12 text-center">
                        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-500">
                          <DashboardIcon name="project" className="h-7 w-7" />
                        </div>
                        <p className="text-sm font-medium text-slate-500">
                          No projects match the selected filters.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[1050px] text-left text-sm">
                          <thead className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase tracking-[0.1em] text-slate-500">
                            <tr>
                              <th className="px-5 py-3.5 font-bold">Project</th>
                              <th className="px-4 py-3.5 font-bold">
                                Batch / Year
                              </th>
                              <th className="px-4 py-3.5 font-bold">
                                Guide Faculty
                              </th>
                              <th className="px-4 py-3.5 font-bold">Students</th>
                              <th className="px-4 py-3.5 font-bold">Progress</th>
                              <th className="px-4 py-3.5 font-bold">
                                Submissions
                              </th>
                              <th className="px-4 py-3.5 font-bold">Reviews</th>
                              <th className="px-4 py-3.5 font-bold">Status</th>
                              <th className="px-4 py-3.5 font-bold">Action</th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {monitoring.projects.map((project) => {
                              const status = projectStatusStyle(project.status);
                              const progress = Math.min(
                                100,
                                Math.max(0, Number(project.progress_percent || 0))
                              );

                              return (
                                <tr
                                  key={project.id}
                                  className="transition hover:bg-blue-50/40"
                                >
                                  <td className="px-5 py-4">
                                    <Link
                                      href={`/super-admin/projects/${project.id}`}
                                      className="rounded font-semibold text-blue-700 hover:text-blue-900 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    >
                                      {project.title}
                                      <span aria-hidden="true"> ↗</span>
                                    </Link>
                                    <div className="mt-1 text-xs text-slate-500">
                                      {project.project_type}
                                    </div>
                                  </td>

                                  <td className="px-4 py-4">
                                    <div className="font-medium text-slate-800">
                                      {project.batch_name}
                                    </div>
                                    <div className="mt-1 text-xs text-slate-500">
                                      {project.academic_year_name}
                                    </div>
                                  </td>

                                  <td className="px-4 py-4">
                                    {project.guide_faculty_name ? (
                                      <div className="flex items-center gap-2.5">
                                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-500 text-xs font-bold text-white shadow-sm">
                                          {project.guide_faculty_name
                                            .charAt(0)
                                            .toUpperCase()}
                                        </span>
                                        <span className="font-medium text-slate-800">
                                          {project.guide_faculty_name}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">
                                        Not assigned
                                      </span>
                                    )}
                                  </td>

                                  <td className="px-4 py-4 font-semibold text-slate-700">
                                    {project.student_count}
                                  </td>

                                  <td className="px-4 py-4">
                                    <div className="min-w-28">
                                      <div className="mb-1.5 text-xs font-bold text-slate-700">
                                        {progress.toFixed(0)}%
                                      </div>
                                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                                        <div
                                          className={`h-full rounded-full bg-gradient-to-r ${
                                            progress >= 75
                                              ? "from-emerald-500 to-teal-400"
                                              : progress >= 40
                                                ? "from-blue-500 to-sky-400"
                                                : "from-amber-500 to-orange-400"
                                          }`}
                                          style={{ width: `${progress}%` }}
                                        />
                                      </div>
                                    </div>
                                  </td>

                                  <td className="px-4 py-4 font-semibold text-slate-700">
                                    {project.submission_count}
                                  </td>

                                  <td className="px-4 py-4 font-semibold text-slate-700">
                                    {project.review_count}
                                  </td>

                                  <td className="px-4 py-4">
                                    <span
                                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${status.pill}`}
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${status.dot}`}
                                      />
                                      {project.status.replaceAll("_", " ")}
                                    </span>
                                  </td>
                                  <td className="px-4 py-4">
                                    {project.status === "PROPOSED" ? (
                                      <form action={activateProject}>
                                        <input type="hidden" name="project_id" value={project.id} />
                                        <button
                                          type="submit"
                                          className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
                                        >
                                          Activate Project
                                        </button>
                                      </form>
                                    ) : (
                                      <span className="text-xs text-slate-400">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                      <span className="text-xs text-slate-500">
                        Showing {monitoring.projects.length} of{" "}
                        {monitoring.pagination.total} projects
                      </span>

                      <div className="flex gap-2">
                        {monitoring.pagination.page > 1 && (
                          <Link
                            href={monitoringPageHref(
                              monitoring.pagination.page - 1,
                              selectedAcademicYear,
                              selectedBatch,
                              selectedFaculty,
                              selectedStatus
                            )}
                            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50"
                          >
                            ← Previous
                          </Link>
                        )}
                        {monitoring.pagination.page <
                          monitoring.pagination.total_pages && (
                          <Link
                            href={monitoringPageHref(
                              monitoring.pagination.page + 1,
                              selectedAcademicYear,
                              selectedBatch,
                              selectedFaculty,
                              selectedStatus
                            )}
                            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50"
                          >
                            Next →
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* MANAGEMENT MODULES */}
            <div className="mt-10 grid gap-5 xl:grid-cols-3">
              <section className={`${CARD} p-6 xl:col-span-2`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3
                      className={`${BRAND_FONT} font-bold tracking-[-0.03em] text-slate-900`}
                    >
                      Management Modules
                    </h3>

                    <p className="mt-1 text-xs text-slate-400">
                      Your system management workspace
                    </p>
                  </div>

                  <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold tracking-wider text-blue-600 ring-1 ring-blue-100">
                    ADMINISTRATION
                  </span>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {managementModules.map((module) => {
                    const isOpenModule = module.href !== null;

                    const cardContent = (
                      <>
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl ring-1 transition duration-300 group-hover:scale-110 ${TONES[module.tone].chip}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`absolute inset-0 bg-gradient-to-br opacity-0 transition duration-300 group-hover:opacity-100 ${TONES[module.tone].bar}`}
                            />
                            <DashboardIcon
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
                          {isOpenModule ? "OPEN MODULE" : "MODULE PLANNED"}
                          {isOpenModule && (
                            <DashboardIcon
                              name="arrow"
                              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                            />
                          )}
                        </div>
                      </>
                    );

                    return module.href ? (
                      <Link
                        key={module.title}
                        href={module.href}
                        className="group rounded-2xl border border-slate-200/80 bg-white p-4 transition duration-300 focus-visible:ring-4 focus-visible:ring-blue-100 hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/30 hover:shadow-[0_16px_30px_-20px_rgba(37,99,235,0.5)]"
                      >
                        {cardContent}
                      </Link>
                    ) : (
                      <div
                        key={module.title}
                        className="group rounded-2xl border border-slate-200/80 p-4"
                      >
                        {cardContent}
                      </div>
                    );
                  })}
                </div>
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
                    Account Information
                  </h3>

                  <p className="relative mt-1 text-xs text-blue-100/80">
                    Current administrator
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