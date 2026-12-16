import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import NotificationBell from "@/components/notifications/NotificationBell";
import {
  StudentMobileNav,
  StudentSidebar,
} from "@/components/student/StudentSidebar";
import { DashboardHeaderAvatar } from "@/components/student/LeaderboardSection";
import { StudentProfileAvatarEditor } from "@/components/student/StudentProfileAvatarEditor";

export const instant = false;

interface AuthStudentUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  is_verified: boolean;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
}

interface StudentProfileRecord {
  id: string;
  student_code: string;
  roll_number: string | null;
  phone: string | null;
  date_of_birth: string | null;
  admission_date: string | null;
  status: string;
  profile_photo_url: string | null;
  profile_pic_url?: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  user: {
    id: string;
    full_name: string;
    email: string;
    is_active: boolean;
    is_verified: boolean;
  };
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

function formatDisplayDate(value?: string | null) {
  if (!value) return "—";
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

export default async function StudentProfilePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    redirect("/");
  }

  let currentUser: AuthStudentUser | null = null;
  let studentProfile: StudentProfileRecord | null = null;

  try {
    const [meRes, profileRes] = await Promise.all([
      fetchBackend("/auth/me", token),
      fetchBackend("/students/me", token).catch(() => null),
    ]);

    if (!meRes.ok) {
      redirect("/");
    }

    currentUser = (await meRes.json()) as AuthStudentUser;
    if (profileRes?.ok) {
      studentProfile = (await profileRes.json()) as StudentProfileRecord;
    }
  } catch {
    redirect("/");
  }

  if (
    !currentUser ||
    currentUser.role !== "STUDENT" ||
    !currentUser.is_active
  ) {
    redirect("/");
  }

  const fullName =
    studentProfile?.user?.full_name || currentUser.full_name || "Student";
  const email = studentProfile?.user?.email || currentUser.email;
  const initial = fullName.charAt(0).toUpperCase();
  const currentPhotoUrl =
    studentProfile?.profile_pic_url ??
    studentProfile?.profile_photo_url ??
    currentUser.profile_pic_url ??
    currentUser.profile_photo_url ??
    null;

  const accountFields = [
    { label: "Full Name", value: fullName },
    { label: "Email Address", value: email },
    {
      label: "Student Code",
      value: studentProfile?.student_code || "—",
    },
    {
      label: "Roll Number",
      value: studentProfile?.roll_number || "—",
    },
    {
      label: "Phone",
      value: studentProfile?.phone || "—",
    },
    {
      label: "Date of Birth",
      value: formatDisplayDate(studentProfile?.date_of_birth),
    },
    {
      label: "Admission Date",
      value: formatDisplayDate(studentProfile?.admission_date),
    },
    {
      label: "Address",
      value: studentProfile?.address || "—",
    },
  ];

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent)] font-[family-name:var(--font-body)] text-[#17243a] antialiased">
      <div className="flex min-h-screen">
        <StudentSidebar
          fullName={fullName}
          initial={initial}
          photoUrl={currentPhotoUrl}
        />

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
            <div className="flex min-h-[78px] items-center justify-between gap-3 px-4 sm:gap-4 sm:px-8">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>Knowletive</span>
                  <span aria-hidden="true">/</span>
                  <Link href="/student/dashboard" className="hover:text-blue-600">
                    Student Portal
                  </Link>
                  <span aria-hidden="true">/</span>
                  <span>My Profile</span>
                </div>
                <h1 className="mt-1 truncate font-[family-name:var(--font-brand)] text-base font-bold tracking-[-0.03em] text-slate-900 sm:text-xl">
                  My Profile
                </h1>
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <NotificationBell href="/student/notifications" />
                <div className="hidden text-right sm:block">
                  <div className="text-sm font-semibold text-slate-900">
                    {fullName}
                  </div>
                  <div className="mt-0.5 text-[10px] font-bold tracking-[0.14em] text-blue-600">
                    STUDENT
                  </div>
                </div>
                <DashboardHeaderAvatar
                  initial={initial}
                  name={fullName}
                  photoUrl={currentPhotoUrl}
                />
                <Link
                  href="/student/dashboard"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
                >
                  Dashboard
                </Link>
              </div>
            </div>
            <StudentMobileNav />
          </header>

          <div className="mx-auto max-w-[1100px] space-y-6 p-4 sm:p-8">
            <section className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_20px_50px_-24px_rgba(30,64,140,0.18)]">
              <div className="relative bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2563eb] px-6 py-7 text-white sm:px-8">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full border border-white/15 shadow-[0_0_0_26px_rgba(255,255,255,0.04)]"
                />
                <div className="relative flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-200">
                      Student Account Profile
                    </p>
                    <h2 className="mt-1 font-[family-name:var(--font-brand)] text-2xl font-bold tracking-[-0.03em]">
                      {fullName}
                    </h2>
                    <p className="mt-1 text-xs text-blue-100/90">
                      Manage your profile photo and review your student account details.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold text-white">
                      {currentUser.role}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        currentUser.is_active
                          ? "bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-300/40"
                          : "bg-red-400/20 text-red-100 ring-1 ring-red-300/40"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          currentUser.is_active ? "bg-emerald-300" : "bg-red-300"
                        }`}
                      />
                      {currentUser.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-6 sm:px-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Profile Photo
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      JPG, JPEG, PNG or WEBP · Max 2 MB · Visible across Dashboard, Leaderboard, Community &amp; Faculty portals.
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <StudentProfileAvatarEditor
                    studentName={fullName}
                    initialPhotoUrl={currentPhotoUrl}
                    layout="inline"
                  />
                </div>
              </div>

              <div className="grid gap-5 px-6 py-6 sm:grid-cols-2 sm:px-8 lg:grid-cols-3">
                {accountFields.map((field) => (
                  <div
                    key={field.label}
                    className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                      {field.label}
                    </p>
                    <p className="mt-1.5 break-words text-sm font-semibold text-slate-900">
                      {field.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}
