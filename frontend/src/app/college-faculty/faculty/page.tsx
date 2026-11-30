import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";

export const instant = false;

interface CollegeFacultyUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface PersonUser {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
}

interface FacultyMember {
  id: string;
  user_id: string;
  employee_code: string;
  designation: string | null;
  department: string | null;
  phone: string | null;
  date_of_joining: string | null;
  is_active: boolean;
  user: PersonUser;
}

interface StudentMember {
  id: string;
  user_id: string;
  student_code: string;
  roll_number: string | null;
  phone: string | null;
  admission_date: string | null;
  status: string;
  user: PersonUser;
}

interface BatchOverviewItem {
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
  is_active: boolean;
  faculty_count: number;
  student_count: number;
  faculty: FacultyMember[];
  students: StudentMember[];
}

interface BatchOverviewResponse {
  items: BatchOverviewItem[];
  total: number;
}

async function fetchBackend(path: string, token: string) {
  const backendUrl = process.env.BACKEND_API_URL;

  if (!backendUrl) {
    throw new Error("Backend configuration is missing.");
  }

  return fetch(`${backendUrl}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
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

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(
    "en-IN",
    { day: "2-digit", month: "short", year: "numeric" },
  );
}

function matchesSearch(batch: BatchOverviewItem, search: string) {
  if (!search) return true;
  const needle = search.toLowerCase();

  const batchText = [
    batch.batch_name,
    batch.batch_code ?? "",
  ].join(" ").toLowerCase();

  const facultyText = batch.faculty
    .map((person) =>
      [
        person.user?.full_name,
        person.user?.email,
        person.employee_code,
        person.designation,
        person.department,
        person.phone,
      ].join(" "),
    )
    .join(" ")
    .toLowerCase();

  const studentText = batch.students
    .map((person) =>
      [
        person.user?.full_name,
        person.user?.email,
        person.student_code,
        person.roll_number,
        person.phone,
        person.status,
      ].join(" "),
    )
    .join(" ")
    .toLowerCase();

  return `${batchText} ${facultyText} ${studentText}`.includes(needle);
}

export default async function CollegeFacultyFacultyPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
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

  let data: BatchOverviewResponse = { items: [], total: 0 };
  let loadError = "";

  try {
    const response = await fetchBackend(
      "/faculty/college-faculty/batch-overview",
      token,
    );

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      loadError =
        body?.detail ||
        "We couldn't load batch-wise records. Please try again.";
    } else {
      data = await response.json();
    }
  } catch {
    loadError =
      "Unable to connect to the server. Please check that the backend is running.";
  }

  const batches = (data.items ?? []).filter((batch) =>
    matchesSearch(batch, search),
  );
  const totalFaculty = batches.reduce(
    (sum, batch) => sum + (batch.faculty?.length ?? 0),
    0,
  );
  const totalStudents = batches.reduce(
    (sum, batch) => sum + (batch.students?.length ?? 0),
    0,
  );
  const firstName = currentUser.full_name.split(" ")[0];
  const initial = currentUser.full_name.charAt(0).toUpperCase();

  const stats = [
    {
      label: "Authorized Batches",
      value: String(data.total),
      note: "Active batches available to your account",
      tone: "bg-blue-50 text-blue-600",
      icon: "M3 20h18M5 20V8l7-4 7 4v12M9 20v-6h6v6",
    },
    {
      label: "Faculty Members",
      value: String(totalFaculty),
      note: "Faculty across the displayed batches",
      tone: "bg-sky-50 text-sky-600",
      icon: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7",
    },
    {
      label: "Students",
      value: String(totalStudents),
      note: "Students across the displayed batches",
      tone: "bg-indigo-50 text-indigo-600",
      icon: "M2 9l10-5 10 5-10 5L2 9zM6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5",
    },
    {
      label: "Access Type",
      value: "Read only",
      note: "Viewing only, no changes can be made",
      tone: "bg-emerald-50 text-emerald-600",
      icon: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z",
    },
  ];

  const icoProps = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  const avatar = (name: string | undefined | null, tone: string) => (
    <div
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold ring-1 ${tone}`}
    >
      {(name || "?").charAt(0).toUpperCase()}
    </div>
  );

  return (
    <main className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <style>{`
        @keyframes bm-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes bm-live { 0%,100% { box-shadow: 0 0 0 0 rgba(74,222,128,.55); } 50% { box-shadow: 0 0 0 6px rgba(74,222,128,0); } }
        .bm-rise { animation: bm-rise .55s cubic-bezier(.2,.7,.2,1) both; }
        .bm-live { animation: bm-live 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .bm-rise, .bm-live { animation: none !important; } }
      `}</style>

      <div className="flex min-h-screen">
        <CollegeFacultySidebar
          fullName={currentUser.full_name}
          activePath="/college-faculty/faculty"
        />

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive <span className="mx-1 text-slate-300">/</span> College Faculty{" "}
                <span className="mx-1 text-slate-300">/</span>{" "}
                <span className="font-semibold text-blue-600">Batch Monitoring</span>
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">
                Batch Monitoring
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
            {/* BANNER */}
            <section className="bm-rise relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2159] via-[#0f3a8f] to-blue-600 p-7 text-white shadow-xl shadow-blue-900/10 sm:p-10">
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
                    <span className="bm-live h-2 w-2 rounded-full bg-green-400" />
                    INSTITUTIONAL MONITORING
                  </p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                    Batch-wise Batch Monitoring
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    Hello <span className="font-semibold text-white">{firstName}</span>,
                    view faculty members and students grouped under each batch
                    authorized for your College Faculty account. This section
                    is strictly read-only.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[`${data.total} batches`, "Read-only access"].map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-blue-50 backdrop-blur"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* SUMMARY */}
            <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat, i) => (
                <article
                  key={stat.label}
                  className="bm-rise group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-900/5"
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
                      <svg {...icoProps} className="h-5 w-5">
                        <path d={stat.icon} />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{stat.note}</p>
                </article>
              ))}
            </div>

            {/* SEARCH */}
            <section
              className="bm-rise mb-7 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm"
              style={{ animationDelay: "300ms" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Authorized Batch Records
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                      Faculty and students are listed separately under each
                      authorized batch.
                    </p>
                  </div>
                </div>
                <form
                  action="/college-faculty/faculty"
                  method="GET"
                  className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"
                >
                  <div className="relative">
                    <svg
                      {...icoProps}
                      strokeWidth={2}
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    >
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" />
                    </svg>
                    <input
                      type="search"
                      name="search"
                      defaultValue={search}
                      placeholder="Search batch, faculty or student..."
                      className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 sm:w-[340px]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
                  >
                    Search
                  </button>
                  {search ? (
                    <Link
                      href="/college-faculty/faculty"
                      className="rounded-xl border border-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      Clear
                    </Link>
                  ) : null}
                </form>
              </div>
            </section>

            {loadError ? (
              <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <svg {...icoProps} strokeWidth={2} className="mt-0.5 h-4 w-4 shrink-0">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v5M12 16.5v.01" />
                </svg>
                {loadError}
              </div>
            ) : batches.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-sky-100 text-blue-600">
                  <svg {...icoProps} strokeWidth={1.8} className="h-8 w-8">
                    <path d="M3 20h18M5 20V8l7-4 7 4v12M9 20v-6h6v6" />
                  </svg>
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">
                  {search ? "No matching batch records found" : "No authorized batches found"}
                </h3>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-500">
                  {search
                    ? "Try another batch name, faculty name, employee code, student name or student code."
                    : "No active batches are currently assigned to your College Faculty account. Contact your Super Admin if you believe this is incorrect."}
                </p>
              </div>
            ) : (
              <div className="space-y-7">
                {batches.map((batch, index) => (
                  <section
                    key={batch.batch_id}
                    className="bm-rise overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm"
                    style={{ animationDelay: `${360 + Math.min(index, 5) * 80}ms` }}
                  >
                    {/* batch header */}
                    <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-blue-50/60 to-sky-50/70 px-5 py-5 sm:px-6">
                      <div className="flex items-center gap-4">
                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-700 to-sky-500 text-lg font-bold text-white shadow-md shadow-blue-600/25">
                          {String(index + 1).padStart(2, "0")}
                        </div>
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600">
                            Authorized Batch {index + 1}
                          </p>
                          <h2 className="mt-0.5 text-xl font-bold text-slate-900">
                            {batch.batch_name}
                          </h2>
                          <p className="mt-0.5 text-sm text-slate-500">
                            Batch Code:{" "}
                            <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                              {batch.batch_code || "—"}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-full bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-700">
                          {batch.faculty?.length ?? 0} Faculty
                        </span>
                        <span className="rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                          {batch.students?.length ?? 0} Students
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          ACTIVE
                        </span>
                      </div>
                    </div>

                    <div className="grid gap-6 p-5 sm:p-6">
                      {/* faculty */}
                      <div>
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <h3 className="flex items-center gap-2.5 font-bold text-slate-900">
                            <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-50 text-sky-600">
                              <svg {...icoProps} className="h-4 w-4">
                                <path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7" />
                              </svg>
                            </span>
                            Faculty
                          </h3>
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                            {batch.faculty?.length ?? 0} assigned
                          </span>
                        </div>
                        {(batch.faculty?.length ?? 0) === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
                            No active faculty members are assigned to this batch.
                          </p>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-slate-100">
                            <table className="w-full min-w-[760px] text-left">
                              <thead className="bg-slate-50/80">
                                <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  <th className="px-4 py-3">Faculty</th>
                                  <th className="px-4 py-3">Employee Code</th>
                                  <th className="px-4 py-3">Designation</th>
                                  <th className="px-4 py-3">Department</th>
                                  <th className="px-4 py-3">Contact</th>
                                  <th className="px-4 py-3">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {batch.faculty.map((faculty) => (
                                  <tr key={faculty.id} className="transition hover:bg-blue-50/40">
                                    <td className="px-4 py-3">
                                      <div className="flex items-center gap-3">
                                        {avatar(
                                          faculty.user?.full_name,
                                          "bg-sky-50 text-sky-700 ring-sky-200/70",
                                        )}
                                        <div className="min-w-0">
                                          <div className="font-semibold text-slate-900">
                                            {faculty.user?.full_name || "—"}
                                          </div>
                                          <div className="mt-0.5 text-xs text-slate-500">
                                            {faculty.user?.email || "—"}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-4 py-3">
                                      <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                                        {faculty.employee_code || "—"}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3 text-sm text-slate-600">
                                      {faculty.designation || "—"}
                                    </td>
                                    <td className="px-4 py-3 text-sm text-slate-600">
                                      {faculty.department || "—"}
                                    </td>
                                    <td className="px-4 py-3 text-sm text-slate-600">
                                      {faculty.phone || "—"}
                                    </td>
                                    <td className="px-4 py-3">
                                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                        ACTIVE
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      {/* students */}
                      <div className="border-t border-dashed border-slate-200 pt-5">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <h3 className="flex items-center gap-2.5 font-bold text-slate-900">
                            <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                              <svg {...icoProps} className="h-4 w-4">
                                <path d="M2 9l10-5 10 5-10 5L2 9zM6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5" />
                              </svg>
                            </span>
                            Students
                          </h3>
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                            {batch.students?.length ?? 0} enrolled
                          </span>
                        </div>
                        {(batch.students?.length ?? 0) === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
                            No active students are enrolled in this batch.
                          </p>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-slate-100">
                            <table className="w-full min-w-[760px] text-left">
                              <thead className="bg-slate-50/80">
                                <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  <th className="px-4 py-3">Student</th>
                                  <th className="px-4 py-3">Student Code</th>
                                  <th className="px-4 py-3">Roll Number</th>
                                  <th className="px-4 py-3">Contact</th>
                                  <th className="px-4 py-3">Admission Date</th>
                                  <th className="px-4 py-3">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {batch.students.map((student) => (
                                  <tr key={student.id} className="transition hover:bg-blue-50/40">
                                    <td className="px-4 py-3">
                                      <div className="flex items-center gap-3">
                                        {avatar(
                                          student.user?.full_name,
                                          "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
                                        )}
                                        <div className="min-w-0">
                                          <div className="font-semibold text-slate-900">
                                            {student.user?.full_name || "—"}
                                          </div>
                                          <div className="mt-0.5 text-xs text-slate-500">
                                            {student.user?.email || "—"}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-4 py-3">
                                      <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                                        {student.student_code || "—"}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3 text-sm text-slate-600">
                                      {student.roll_number || "—"}
                                    </td>
                                    <td className="px-4 py-3 text-sm text-slate-600">
                                      {student.phone || "—"}
                                    </td>
                                    <td className="px-4 py-3 text-sm text-slate-600">
                                      {formatDate(student.admission_date)}
                                    </td>
                                    <td className="px-4 py-3">
                                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                        {student.status || "ACTIVE"}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                ))}
              </div>
            )}

            <p className="mt-5 text-center text-xs text-slate-400">
              Faculty and student information is displayed only for batches
              covered by your active read-only access permissions.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}