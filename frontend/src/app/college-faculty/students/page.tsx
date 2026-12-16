import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";
import { UserAvatar } from "@/components/common/UserAvatar";
export const instant = false;

interface CollegeFacultyUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface Student {
  id: string;
  user_id: string;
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
  created_at: string;
  updated_at: string;
  user: {
    id: string;
    full_name: string;
    email: string;
    is_active: boolean;
    is_verified: boolean;
  };
}

interface StudentListResponse {
  items: Student[];
  total: number;
  offset: number;
  limit: number;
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

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  );
}

function statusClasses(status: string) {
  const normalized = status.toUpperCase();

  if (normalized === "ACTIVE") {
    return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
  }

  if (normalized === "INACTIVE" || normalized === "DISABLED") {
    return "bg-slate-100 text-slate-600 ring-slate-500/20";
  }

  return "bg-amber-50 text-amber-700 ring-amber-600/20";
}

function buildPageUrl(offset: number, search: string) {
  const params = new URLSearchParams();
  params.set("offset", String(offset));
  params.set("limit", "20");
  if (search) params.set("search", search);

  return `/college-faculty/students?${params.toString()}`;
}

export default async function CollegeFacultyStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    offset?: string;
    limit?: string;
  }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) redirect("/");

  let currentUser: CollegeFacultyUser;

  try {
    const response = await fetchBackend("/auth/me", token);

    if (!response.ok) redirect("/");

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

  const params = await searchParams;
  const search = (params.search ?? "").trim();
  const requestedOffset = Number(params.offset ?? "0");
  const offset =
    Number.isFinite(requestedOffset) && requestedOffset >= 0
      ? Math.floor(requestedOffset)
      : 0;
  const limit = 20;

  const query = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });

  if (search) query.set("search", search);

  let data: StudentListResponse = {
    items: [],
    total: 0,
    offset,
    limit,
  };
  let loadError = "";

  try {
    const response = await fetchBackend(
      `/students/college-faculty?${query.toString()}`,
      token,
    );

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      loadError =
        body?.detail ||
        "We couldn't load student records. Please try again.";
    } else {
      data = await response.json();
    }
  } catch {
    loadError =
      "Unable to connect to the server. Please check that the backend is running.";
  }

  const firstName = currentUser.full_name.split(" ")[0];
  const initial = currentUser.full_name.charAt(0).toUpperCase();
  const totalPages = Math.ceil(data.total / limit);
  const currentPage = Math.floor(offset / limit) + 1;
  const showingFrom = data.total === 0 ? 0 : offset + 1;
  const showingTo = Math.min(offset + data.items.length, data.total);
  const activeOnPage = data.items.filter(
    (student) => student.status.toUpperCase() === "ACTIVE",
  ).length;

  const pill =
    "inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-blue-50 backdrop-blur";

  const stats = [
    {
      label: "Accessible Students",
      value: String(data.total),
      note: "Available to your account",
      tone: "bg-blue-50 text-blue-600",
      icon: "M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 20c0-3.3 3.6-6 8-6s8 2.7 8 6",
    },
    {
      label: "Showing On This Page",
      value: String(data.items.length),
      note: `Page ${currentPage} of ${Math.max(totalPages, 1)}`,
      tone: "bg-sky-50 text-sky-600",
      icon: "M4 6h16M4 12h16M4 18h10",
    },
    {
      label: "Active On This Page",
      value: String(activeOnPage),
      note: "Students with ACTIVE status",
      tone: "bg-emerald-50 text-emerald-600",
      icon: "M5 12.5l4.5 4.5L19 7.5",
    },
    {
      label: "Access Type",
      value: "Read only",
      note: "Viewing only, no changes",
      tone: "bg-indigo-50 text-indigo-600",
      icon: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z",
    },
  ];

  return (
    <main className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <style>{`
        @keyframes st-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes st-live { 0%,100% { box-shadow: 0 0 0 0 rgba(74,222,128,.55); } 50% { box-shadow: 0 0 0 6px rgba(74,222,128,0); } }
        .st-rise { animation: st-rise .55s cubic-bezier(.2,.7,.2,1) both; }
        .st-live { animation: st-live 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .st-rise, .st-live { animation: none !important; } }
      `}</style>

      <div className="flex min-h-screen">
        {/* SIDEBAR */}
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/students"
        />

        {/* MAIN CONTENT */}
        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive <span className="mx-1 text-slate-300">/</span> College Faculty{" "}
                <span className="mx-1 text-slate-300">/</span>{" "}
                <span className="font-semibold text-blue-600">Students</span>
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">
                Students Management
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-4 shadow-sm sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-sm font-bold text-white">
                  {initial}
                </span>
                <span className="max-w-[150px] truncate text-sm font-semibold text-slate-700">
                  {currentUser.full_name}
                </span>
              </div>

              <form action={logout}>
                <button
                  type="submit"
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-red-100 hover:bg-red-50 hover:text-red-600"
                >
                  Logout
                </button>
              </form>
            </div>
          </header>

          <div className="mx-auto max-w-[1450px] p-5 sm:p-8">
            {/* PAGE INTRO */}
            <section className="st-rise relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2159] via-[#0f3a8f] to-blue-600 p-7 text-white shadow-xl shadow-blue-900/10 sm:p-10">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-[0.12]"
                style={{
                  backgroundImage:
                    "radial-gradient(circle, #fff 1px, transparent 1.4px)",
                  backgroundSize: "22px 22px",
                }}
              />
              <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-sky-300/25 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl" />
              <div className="pointer-events-none absolute -right-14 -top-16 h-64 w-64 rounded-full border border-white/20" />
              <div className="pointer-events-none absolute -right-6 -top-8 h-64 w-64 rounded-full border border-white/10" />

              <div className="relative flex flex-wrap items-end justify-between gap-6">
                <div className="max-w-2xl">
                  <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-blue-100">
                    <span className="st-live h-2 w-2 rounded-full bg-green-400" />
                    INSTITUTIONAL MONITORING
                  </p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                    Student Directory
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    Hello <span className="font-semibold text-white">{firstName}</span>,
                    view the student records assigned to your College Faculty
                    account. This section is strictly read-only.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className={pill}>{data.total} students</span>
                  <span className={pill}>Read-only access</span>
                </div>
              </div>
            </section>

            {/* SUMMARY */}
            <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat, i) => (
                <article
                  key={stat.label}
                  className="st-rise group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-900/5"
                  style={{ animationDelay: `${80 + i * 70}ms` }}
                >
                  <div className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-blue-600 to-sky-400 transition-transform duration-500 group-hover:scale-x-100" />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-500">
                        {stat.label}
                      </p>
                      <p className="mt-2 truncate text-3xl font-bold tracking-tight text-slate-900">
                        {stat.value}
                      </p>
                    </div>
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${stat.tone}`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.9}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-5 w-5"
                        aria-hidden
                      >
                        <path d={stat.icon} />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{stat.note}</p>
                </article>
              ))}
            </div>

            {/* STUDENT LIST */}
            <section
              className="st-rise overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm"
              style={{ animationDelay: "320ms" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Student Records
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                      Search and view your accessible student information.
                    </p>
                  </div>
                </div>

                <form
                  action="/college-faculty/students"
                  method="GET"
                  className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"
                >
                  <div className="relative">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden
                    >
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" />
                    </svg>
                    <input
                      type="search"
                      name="search"
                      defaultValue={search}
                      placeholder="Search name, code, roll no..."
                      className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 sm:w-[300px]"
                    />
                  </div>
                  <input type="hidden" name="offset" value="0" />
                  <button
                    type="submit"
                    className="rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
                  >
                    Search
                  </button>
                  {search ? (
                    <Link
                      href="/college-faculty/students"
                      className="rounded-xl border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      Clear
                    </Link>
                  ) : null}
                </form>
              </div>

              {loadError ? (
                <div className="m-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5M12 16.5v.01" />
                  </svg>
                  {loadError}
                </div>
              ) : data.items.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-sky-100 text-blue-600">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-8 w-8"
                      aria-hidden
                    >
                      <path d="M2 9l10-5 10 5-10 5L2 9z" />
                      <path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5" />
                    </svg>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">
                    No student records found
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                    {search
                      ? "No students match your search. Try another name, student code or roll number."
                      : "There are currently no student records available to your account. Access is based on active student access assignments."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-left">
                      <thead className="bg-slate-50/80">
                        <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="w-14 px-6 py-4">#</th>
                          <th className="px-3 py-4">Student</th>
                          <th className="px-6 py-4">Student Code</th>
                          <th className="px-6 py-4">Roll Number</th>
                          <th className="px-6 py-4">Contact</th>
                          <th className="px-6 py-4">Admission Date</th>
                          <th className="px-6 py-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.items.map((student, index) => (
                          <tr
                            key={student.id}
                            className="group transition hover:bg-blue-50/40"
                          >
                            <td className="px-6 py-4 text-xs font-bold text-slate-300 transition group-hover:text-blue-500">
                              {String(offset + index + 1).padStart(2, "0")}
                            </td>
                            <td className="px-3 py-4">
                              <div className="flex items-center gap-3">
                                <UserAvatar
                                  src={student.profile_pic_url ?? student.profile_photo_url}
                                  name={student.user.full_name}
                                  sizeClass="h-10 w-10"
                                  fallbackClassName="bg-gradient-to-br from-blue-100 to-sky-100 text-sm font-bold text-blue-700 ring-1 ring-blue-200/60"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900">
                                    {student.user.full_name}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {student.user.email}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                                {student.student_code || "—"}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">
                              {student.roll_number || "—"}
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">
                              {student.phone || "—"}
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">
                              {formatDate(student.admission_date)}
                            </td>
                            <td className="px-6 py-4">
                              <span
                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${statusClasses(student.status)}`}
                              >
                                {student.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* PAGINATION */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:px-6">
                    <p className="text-sm text-slate-500">
                      Showing{" "}
                      <span className="font-semibold text-slate-800">
                        {showingFrom}–{showingTo}
                      </span>{" "}
                      of{" "}
                      <span className="font-semibold text-slate-800">
                        {data.total}
                      </span>{" "}
                      students
                    </p>

                    <div className="flex items-center gap-2">
                      <Link
                        href={buildPageUrl(Math.max(0, offset - limit), search)}
                        aria-disabled={offset === 0}
                        className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${
                          offset === 0
                            ? "pointer-events-none border-slate-100 bg-white text-slate-300"
                            : "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:text-blue-700"
                        }`}
                      >
                        ← Previous
                      </Link>
                      <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">
                        Page {currentPage} of {Math.max(totalPages, 1)}
                      </span>
                      <Link
                        href={buildPageUrl(offset + limit, search)}
                        aria-disabled={offset + limit >= data.total}
                        className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${
                          offset + limit >= data.total
                            ? "pointer-events-none border-slate-100 bg-white text-slate-300"
                            : "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:text-blue-700"
                        }`}
                      >
                        Next →
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </section>

            <p className="mt-5 text-center text-xs text-slate-400">
              Student information is displayed according to your active
              read-only access permissions.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}