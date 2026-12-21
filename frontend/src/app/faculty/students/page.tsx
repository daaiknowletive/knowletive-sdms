
import { connection } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

export const instant = false;

type FacultyUser = {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
};

type Student = {
  id: string;
  student_code: string;
  roll_number: string | null;
  phone: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  status: string;
  user: {
    full_name: string;
    email: string;
    is_active: boolean;
  };
};

type StudentResponse = {
  items: Student[];
  total: number;
  offset: number;
  limit: number;
};

type PageProps = {
  searchParams?: Promise<{ search?: string }>;
};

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

export default async function AssignedStudentsPage({
  searchParams,
}: PageProps) {
  // Force request-time rendering before accessing dynamic data.
  await connection();

  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) {
    redirect("/");
  }

  let currentUser: FacultyUser;

  try {
    const meResponse = await fetchBackend("/auth/me", token);

    if (!meResponse.ok) {
      redirect("/");
    }

    currentUser = await meResponse.json();

    if (
      currentUser.role !== "FACULTY" ||
      !currentUser.is_active
    ) {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  const params = await searchParams;
  const search = params?.search?.trim() ?? "";

  const query = new URLSearchParams({
    offset: "0",
    limit: "100",
  });

  if (search) {
    query.set("search", search);
  }

  let students: Student[] = [];
  let total = 0;
  let error = "";

  try {
    const response = await fetchBackend(
      `/faculty/me/students?${query.toString()}`,
      token
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        typeof data.detail === "string"
          ? data.detail
          : "Unable to load assigned students."
      );
    }

    const result = data as StudentResponse;

    students = result.items ?? [];
    total = result.total ?? students.length;
  } catch (err) {
    error =
      err instanceof Error
        ? err.message
        : "Unable to load assigned students.";
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-[#17243a]">
      <header className="border-b border-[#e6ebf2] bg-white px-5 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              Knowletive / Faculty Portal
            </p>

            <h1 className="mt-1 text-xl font-bold">
              Assigned Students
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Students in your currently active, assigned batches.
            </p>
          </div>

          <Link
            href="/faculty/dashboard"
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50"
          >
            Back to Dashboard
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl p-5 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <p className="text-sm text-slate-500">
              Total assigned students
            </p>

            <p className="mt-1 text-3xl font-bold">
              {total}
            </p>
          </div>

          <form method="get" className="flex w-full max-w-lg gap-2">
            <input
              name="search"
              defaultValue={search}
              placeholder="Search name, email, student code or roll number"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
            />

            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Search
            </button>
          </form>
        </div>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        ) : students.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <h2 className="text-lg font-bold">
              No assigned students found
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              No active students were found in your currently valid batch assignments.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Student</th>
                    <th className="px-5 py-4">Student Code</th>
                    <th className="px-5 py-4">Roll Number</th>
                    <th className="px-5 py-4">Phone</th>
                    <th className="px-5 py-4">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {students.map((student) => (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            src={student.profile_pic_url ?? student.profile_photo_url}
                            name={student.user?.full_name || "Student"}
                            size="md"
                            fallbackClassName="bg-gradient-to-br from-blue-500 to-blue-700 font-bold text-white shadow-sm ring-2 ring-blue-100"
                          />
                          <div>
                            <div className="font-semibold">
                              {student.user?.full_name ?? "—"}
                            </div>

                            <div className="mt-1 text-xs text-slate-500">
                              {student.user?.email ?? "—"}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {student.student_code}
                      </td>

                      <td className="px-5 py-4">
                        {student.roll_number || "—"}
                      </td>

                      <td className="px-5 py-4">
                        {student.phone || "—"}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            student.status === "ON_HOLD"
                              ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                              : student.status === "ACTIVE"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                          }`}
                        >
                          {student.status === "ON_HOLD"
                            ? "On Hold"
                            : student.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              Showing {students.length} of {total} assigned students (maximum 100 per view).
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
