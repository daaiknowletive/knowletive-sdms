
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";

export const instant = false;

interface FacultyUser {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

interface Project {
  id: string;
  batch_id: string;
  title: string;
  description: string | null;
  project_type: string;
  technology_stack: string | null;
  start_date: string;
  expected_end_date: string;
  progress_percent: number;
  status: string;
  members?: Array<{
    id: string;
    student_id: string;
    member_role: string;
    is_lead: boolean;
  }>;
}

interface ProjectListResponse {
  items: Project[];
  pagination?: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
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

function statusStyle(status: string) {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700";
    case "COMPLETED":
      return "bg-blue-50 text-blue-700";
    case "ON_HOLD":
      return "bg-amber-50 text-amber-700";
    case "REJECTED":
      return "bg-red-50 text-red-700";
    case "PENDING_APPROVAL":
      return "bg-violet-50 text-violet-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

export default async function FacultyProjectsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;

  if (!token) redirect("/");

  let currentUser: FacultyUser;

  try {
    const meResponse = await fetchBackend("/auth/me", token);

    if (!meResponse.ok) redirect("/");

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

  let projects: Project[] = [];
  let total = 0;
  let loadError = "";

  try {
    const response = await fetchBackend(
      "/projects?page=1&page_size=100",
      token
    );

    if (!response.ok) {
      const body = await response.json().catch(() => null);

      loadError =
        typeof body?.detail === "string"
          ? body.detail
          : `Unable to load projects (HTTP ${response.status}).`;
    } else {
      const data: ProjectListResponse = await response.json();

      projects = Array.isArray(data.items)
        ? data.items
        : [];

      total = data.pagination?.total ?? projects.length;
    }
  } catch {
    loadError =
      "Could not connect to the Project Development service. Please try again.";
  }

  const pending = projects.filter((p) =>
    ["PROPOSED", "PENDING_APPROVAL"].includes(p.status)
  ).length;

  const active = projects.filter(
    (p) => p.status === "ACTIVE"
  ).length;

  const completed = projects.filter(
    (p) => p.status === "COMPLETED"
  ).length;

  const batchIds = [
    ...new Set(
      projects
        .map((project) => project.batch_id)
        .filter(Boolean)
    ),
  ];

  const averageProgress = projects.length
    ? Math.round(
        projects.reduce(
          (sum, p) =>
            sum + Number(p.progress_percent || 0),
          0
        ) / projects.length
      )
    : 0;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* PAGE HEADER */}

        <div>
          <Link
            href="/faculty/dashboard"
            className="text-sm font-medium text-blue-700 hover:underline"
          >
            ← Faculty Dashboard
          </Link>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-[1.5px] text-blue-700">
                FACULTY WORKSPACE
              </p>

              <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
                Project Development Monitoring
              </h1>

              <p className="mt-2 text-sm text-slate-500">
                Welcome, {currentUser.full_name}. Monitor projects in your assigned batches.
              </p>
            </div>

            <Link
              href="/faculty/dashboard"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>

        {/* ERROR MESSAGE */}

        {loadError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-semibold">
              Projects could not be loaded
            </p>

            <p className="mt-1">
              {loadError}
            </p>
          </div>
        )}

        {/* DASHBOARD STATISTICS */}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Assigned Projects",
              value: total,
              tone: "text-slate-900",
            },
            {
              label: "Pending Approval",
              value: pending,
              tone: "text-violet-700",
            },
            {
              label: "Active Projects",
              value: active,
              tone: "text-emerald-700",
            },
            {
              label: "Average Progress",
              value: `${averageProgress}%`,
              tone: "text-blue-700",
            },
          ].map((item) => (
            <article
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-slate-500">
                {item.label}
              </p>

              <p
                className={`mt-3 text-3xl font-bold ${item.tone}`}
              >
                {item.value}
              </p>
            </article>
          ))}
        </section>

        {/* ASSIGNED PROJECT LIST */}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">
                Assigned Project List
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Open a project to inspect its details and daily work history.
              </p>
            </div>

            <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
              {projects.length} LOADED
            </span>
          </div>

          {!loadError && projects.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-10 text-center">
              <h3 className="font-semibold">
                No projects found
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Projects from your currently assigned batches will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">

                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Project</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Members</th>
                    <th className="px-4 py-3">Progress</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Expected end</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {projects.map((project) => (
                    <tr
                      key={project.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-4 py-4">
                        <Link
                          href={`/faculty/projects/${project.id}`}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          {project.title}
                        </Link>

                        <p className="mt-1 max-w-xs truncate text-xs text-slate-500">
                          {project.technology_stack ||
                            project.description ||
                            "No description provided"}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-slate-600">
                        {project.project_type}
                      </td>

                      <td className="px-4 py-4 text-slate-600">
                        {project.members?.length ?? "—"}
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.max(
                                    0,
                                    Number(project.progress_percent) || 0
                                  )
                                )}%`,
                              }}
                            />
                          </div>

                          <span className="font-semibold tabular-nums">
                            {project.progress_percent}%
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(
                            project.status
                          )}`}
                        >
                          {project.status.replaceAll("_", " ")}
                        </span>
                      </td>

                      <td className="px-4 py-4 text-slate-600">
                        {project.expected_end_date}
                      </td>

                      <td className="px-4 py-4">
                        <Link
                          href={`/faculty/projects/${project.id}`}
                          className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          View details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>

              </table>
            </div>
          )}
        </section>

        {/* COMPLETED PROJECTS AND EXPORT TOOLS */}

        <section className="grid gap-4 md:grid-cols-2">

          {/* COMPLETED PROJECTS */}

          <article className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold">
              Completed Projects
            </h3>

            <p className="mt-2 text-2xl font-bold text-blue-700">
              {completed}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Projects marked as completed in the current result set.
            </p>
          </article>

          {/* BATCH EXPORT SECTION */}

          <article className="rounded-2xl border border-slate-200 bg-white p-5">

            <h3 className="font-bold">
              Batch Combined Excel Export
            </h3>

            <p className="mt-2 text-sm text-slate-600">
              Download one workbook for a batch, including a batch summary and a separate worksheet for each student.
            </p>

            {batchIds.length > 0 ? (
              <div className="mt-4 space-y-3">

                {batchIds.map((batchId, index) => (
                  <div
                    key={batchId}
                    className="flex flex-wrap gap-2"
                  >

                    {/* BATCH EXCEL DOWNLOAD */}

                    <a
                      href={`/api/projects/exports/batches/${batchId}/combined`}
                      className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      Download Batch {index + 1} Excel
                    </a>

                    {/* STUDENT REPORTS ZIP DOWNLOAD */}

                    <a
                      href={`/api/projects/exports/batches/${batchId}/students-zip`}
                      className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      Download Student Reports ZIP
                    </a>

                  </div>
                ))}

              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                Batch export will appear here when projects are available.
              </p>
            )}

            <p className="mt-3 text-xs text-slate-500">
              Only batches represented in your assigned project list are shown.
            </p>

          </article>
        </section>

      </div>
    </main>
  );
}
