import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import LiveClassManagerClient from "@/components/faculty/LiveClassManagerClient";

export const instant = false;

interface AuthUser {
  id: string;
  full_name: string;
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

export default async function FacultyLiveClassPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) redirect("/");

  let currentUser: AuthUser;
  try {
    const meRes = await fetchBackend("/auth/me", token);
    if (!meRes.ok) redirect("/");
    currentUser = await meRes.json();
    const allowed = new Set(["FACULTY", "ADMIN", "SUPER_ADMIN"]);
    if (!allowed.has(currentUser.role) || !currentUser.is_active) {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  return (
    <main className="min-h-screen bg-[#f3f6fc] font-[family-name:var(--font-body)] text-[#17243a] antialiased">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-5 py-4 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400">
              Knowletive / Faculty Portal /{" "}
              <span className="font-semibold text-blue-600">
                Live Class Management
              </span>
            </p>
            <h1 className="mt-1 font-[family-name:var(--font-brand)] text-xl font-bold tracking-[-0.03em] text-slate-900">
              Live Class Management (Google Meet)
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 sm:inline-flex">
              {currentUser.full_name}
            </span>
            <Link
              href="/faculty/dashboard"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl p-5 sm:p-8">
        <LiveClassManagerClient />
      </div>
    </main>
  );
}
