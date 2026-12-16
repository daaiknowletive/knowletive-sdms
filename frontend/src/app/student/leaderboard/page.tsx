import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import NotificationBell from "@/components/notifications/NotificationBell";
import {
  StudentMobileNav,
  StudentSidebar,
} from "@/components/student/StudentSidebar";
import StudentLeaderboardSection, {
  DashboardHeaderAvatar,
} from "@/components/student/LeaderboardSection";

export const instant = false;

interface StudentUser {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
}

async function fetchCurrentUser(token: string): Promise<StudentUser | null> {
  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) return null;
  try {
    const res = await fetch(`${backendUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as StudentUser;
  } catch {
    return null;
  }
}

export default async function StudentLeaderboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    redirect("/");
  }

  const currentUser = await fetchCurrentUser(token);
  if (
    !currentUser ||
    currentUser.role !== "STUDENT" ||
    !currentUser.is_active
  ) {
    redirect("/");
  }

  const initial = currentUser.full_name.charAt(0).toUpperCase();
  const currentPhotoUrl =
    currentUser.profile_photo_url ?? currentUser.profile_pic_url ?? null;

  return (
    <main className="min-h-screen bg-[#f3f6fc] font-[family-name:var(--font-body)] text-[#17243a] antialiased">
      <div className="flex min-h-screen">
        <StudentSidebar
          fullName={currentUser.full_name}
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
                  <span>Leaderboard</span>
                </div>
                <h1 className="mt-1 truncate font-[family-name:var(--font-brand)] text-base font-bold tracking-[-0.03em] text-slate-900 sm:text-xl">
                  Student Leaderboard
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
                <DashboardHeaderAvatar
                  initial={initial}
                  name={currentUser.full_name}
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

          <div className="mx-auto max-w-[1500px] p-4 sm:p-8">
            <div className="-mt-10">
              <StudentLeaderboardSection mode="full" />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
