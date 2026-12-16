import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";
import ManagementLeaderboardView from "@/components/leaderboard/ManagementLeaderboardView";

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

export default async function CollegeFacultyLeaderboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) redirect("/");

  let currentUser: CollegeFacultyUser;
  try {
    const meRes = await fetchBackend("/auth/me", token);
    if (!meRes.ok) redirect("/");
    currentUser = await meRes.json();
    if (currentUser.role !== "COLLEGE_FACULTY" || !currentUser.is_active) {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  return (
    <main className="min-h-screen bg-[#f3f6fc] font-[family-name:var(--font-body)] text-slate-800 antialiased">
      <div className="flex min-h-screen">
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/leaderboard"
        />

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive <span className="mx-1 text-slate-300">/</span> College Faculty{" "}
                <span className="mx-1 text-slate-300">/</span>{" "}
                <span className="font-semibold text-blue-600">Leaderboard</span>
              </p>
              <h1 className="mt-1 font-[family-name:var(--font-brand)] text-xl font-bold tracking-[-0.03em] text-slate-900">
                Student Leaderboard &amp; Top Performers
              </h1>
            </div>

            <Link
              href="/college-faculty/dashboard"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
            >
              Dashboard
            </Link>
          </header>

          <div className="mx-auto max-w-[1400px] p-5 sm:p-8">
            <ManagementLeaderboardView role="COLLEGE_FACULTY" />
          </div>
        </section>
      </div>
    </main>
  );
}
