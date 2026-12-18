import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import SuperAdminMobileNav from "@/components/super-admin/SuperAdminMobileNav";
import EmailNotificationsHistoryClient from "@/components/super-admin/EmailNotificationsHistoryClient";

export const instant = false;

interface AdminUser {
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

export default async function SuperAdminEmailNotificationsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) redirect("/");

  let currentUser: AdminUser;
  try {
    const meRes = await fetchBackend("/auth/me", token);
    if (!meRes.ok) redirect("/");
    currentUser = await meRes.json();
    if (
      (currentUser.role !== "SUPER_ADMIN" && currentUser.role !== "ADMIN") ||
      !currentUser.is_active
    ) {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  return (
    <main className="min-h-screen bg-[#f3f6fc] font-[family-name:var(--font-body)] text-[#17243a] antialiased">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-4 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <SuperAdminMobileNav />
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive / Communication /{" "}
                <span className="font-semibold text-blue-600">
                  Email Notifications
                </span>
              </p>
              <h1 className="mt-1 truncate font-[family-name:var(--font-brand)] text-xl font-bold tracking-[-0.03em] text-slate-900">
                Email Notifications History
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 sm:inline-flex">
              {currentUser.full_name}
            </span>
            <Link
              href="/super-admin/settings/email"
              className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
            >
              Email Configuration
            </Link>
            <Link
              href="/super-admin/dashboard"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] p-4 sm:p-8">
        <EmailNotificationsHistoryClient />
      </div>
    </main>
  );
}
