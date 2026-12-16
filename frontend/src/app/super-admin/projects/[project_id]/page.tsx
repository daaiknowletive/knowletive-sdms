import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import GuideFacultyAssignment from "./components/GuideFacultyAssignment";
import { UserAvatar } from "@/components/common/UserAvatar";

export const instant = false;

// ==============================
// TYPES
// ==============================

interface Member {
  id: string;
  member_role: string;
  is_lead: boolean;
  full_name: string | null;
  student_code: string | null;
  roll_number: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  joined_at: string;
  left_at: string | null;
}

interface Project {
  id: string;
  title: string;
  description: string | null;
  objectives: string | null;
  expected_outcome: string | null;
  project_type: string;
  technology_stack: string | null;
  start_date: string;
  expected_end_date: string;
  actual_end_date: string | null;
  progress_percent: number;
  status: string;
  guide_faculty_id: string | null;
  guide_faculty_name: string | null;
  members: Member[];
}

interface FacultyOption {
  id: string;
  is_active: boolean;
  user?: {
    full_name?: string;
    email?: string;
  };
}

interface Session {
  id: string;
  full_name: string | null;
  student_code: string | null;
  session_date: string;
  revision_number: number;
  title: string;
  work_done: string;
  prompt_or_task: string | null;
  response_or_result: string | null;
  progress_percent: number;
  issues_faced: string | null;
  solutions_applied: string | null;
  next_day_plan: string | null;
  status: string;
  submitted_at: string;
}

interface Review {
  id: string;
  revision_number: number;
  marks_obtained: number | null;
  max_marks: number | null;
  feedback: string | null;
  decision: string;
  reviewed_at: string;
}

// ==============================
// BACKEND API HELPER
// ==============================

async function api(path: string, token: string) {
  const base = process.env.BACKEND_API_URL;

  if (!base) {
    throw new Error("Backend configuration is missing.");
  }

  return fetch(`${base}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

// ==============================
// REUSABLE COMPONENTS
// ==============================

function Field({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </p>

      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
        {value || "Not provided"}
      </p>
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="font-bold">{title}</h2>

        {count !== undefined && (
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
            {count}
          </span>
        )}
      </header>

      <div className="p-5">{children}</div>
    </section>
  );
}

// ==============================
// PROJECT DETAILS PAGE
// ==============================

export default async function ProjectDetailsPage({
  params,
}: {
  params: Promise<{ project_id: string }>;
}) {
  const { project_id } = await params;

  const token = (await cookies()).get("knowletive_session")?.value;

  if (!token) {
    redirect("/");
  }

  // Super Admin authentication
  try {
    const me = await api("/auth/me", token);

    if (!me.ok) {
      redirect("/");
    }

    const currentUser = await me.json();

    if (currentUser.role !== "SUPER_ADMIN") {
      redirect("/");
    }
  } catch {
    redirect("/");
  }

  let project: Project;
  let sessions: Session[] = [];
  let reviews: Review[] = [];
  let faculty: FacultyOption[] = [];

  // Fetch project information
  try {
    const [projectResponse, sessionsResponse, reviewsResponse, facultyResponse] =
      await Promise.all([
        api(`/projects/${project_id}`, token),
        api(`/projects/${project_id}/sessions?page=1&page_size=100`, token),
        api(`/projects/${project_id}/reviews`, token),
        api("/faculty?offset=0&limit=100&is_active=true", token).catch(() => null),
      ]);

    if (projectResponse.status === 404) {
      notFound();
    }

    if (!projectResponse.ok) {
      throw new Error(
        `Project details request failed (HTTP ${projectResponse.status}).`
      );
    }

    project = await projectResponse.json();

    if (sessionsResponse.ok) {
      const sessionData = await sessionsResponse.json();
      sessions = sessionData.items || [];
    }

    if (reviewsResponse.ok) {
      reviews = await reviewsResponse.json();
    }

    if (facultyResponse?.ok) {
      const facultyData = await facultyResponse.json();
      faculty = Array.isArray(facultyData.items)
        ? facultyData.items.filter((member: FacultyOption) => member.is_active)
        : [];
    }
  } catch (error) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-4xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          <h1 className="font-bold">
            Unable to load project details
          </h1>

          <p className="mt-2 text-sm">
            {error instanceof Error
              ? error.message
              : "Please try again."}
          </p>

          <Link
            href="/super-admin/dashboard"
            className="mt-4 inline-block text-sm font-semibold underline"
          >
            Back to dashboard
          </Link>
        </div>
      </main>
    );
  }

  const members = project.members.filter(
    (member) => !member.left_at
  );

  return (
    <main className="min-h-screen bg-[#f4f7fc] px-4 py-6 text-[#17243a] sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* PAGE HEADER */}

        <div>
          <Link
            href="/super-admin/dashboard"
            className="text-sm font-semibold text-blue-600 hover:underline"
          >
            ← Back to Project Monitoring
          </Link>

          <p className="mt-4 text-xs font-bold tracking-widest text-blue-600">
            PROJECT DEVELOPMENT / DETAILS
          </p>

          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {project.title}
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Project overview and guide assignment for Super Admin
          </p>
        </div>

        {/* PROJECT SUMMARY CARDS */}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Project Status", project.status.replaceAll("_", " ")],
            ["Project Type", project.project_type],
            ["Overall Progress", `${project.progress_percent}%`],
            ["Active Students", String(members.length)],
          ].map(([label, value]) => (
            <article
              key={label}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <p className="text-xs text-slate-500">
                {label}
              </p>

              <p className="mt-2 text-xl font-bold">
                {value}
              </p>
            </article>
          ))}
        </div>

        {/* GUIDE FACULTY ASSIGNMENT */}

        <GuideFacultyAssignment
          projectId={project.id}
          faculty={faculty}
          currentFacultyId={project.guide_faculty_id}
          currentFacultyName={project.guide_faculty_name}
        />

        {/* PROJECT INFORMATION */}

        <Section title="Project Information">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">

            <Field label="Title" value={project.title} />

            <Field label="Type" value={project.project_type} />

            <Field label="Status" value={project.status} />

            <Field label="Start Date" value={project.start_date} />

            <Field
              label="Expected End Date"
              value={project.expected_end_date}
            />

            <Field
              label="Actual End Date"
              value={project.actual_end_date}
            />

            <Field
              label="Technology Stack"
              value={project.technology_stack}
            />

            <Field
              label="Description"
              value={project.description}
            />

            <Field
              label="Objectives"
              value={project.objectives}
            />

            <Field
              label="Expected Outcome"
              value={project.expected_outcome}
            />

          </div>

          <div className="mt-6">
            <div className="mb-2 flex justify-between text-xs font-semibold">
              <span>Project Progress</span>
              <span>{project.progress_percent}%</span>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, project.progress_percent)
                  )}%`,
                }}
              />
            </div>
          </div>
        </Section>

        {/* STUDENT MEMBERS */}

        <Section title="Student Members" count={members.length}>
          {members.length === 0 ? (
            <p className="text-sm text-slate-500">
              No active members recorded.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-3">Student</th>
                    <th className="px-3 py-3">Student Code</th>
                    <th className="px-3 py-3">Roll Number</th>
                    <th className="px-3 py-3">Role</th>
                    <th className="px-3 py-3">Joined</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {members.map((member) => (
                    <tr key={member.id}>
                      <td className="px-3 py-3 font-medium">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            src={member.profile_pic_url ?? member.profile_photo_url}
                            name={member.full_name || "Unknown"}
                            size="sm"
                            fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                          />
                          <span>{member.full_name || "Unknown"}</span>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        {member.student_code || "—"}
                      </td>

                      <td className="px-3 py-3">
                        {member.roll_number || "—"}
                      </td>

                      <td className="px-3 py-3">
                        {member.is_lead
                          ? "Project Lead"
                          : member.member_role}
                      </td>

                      <td className="px-3 py-3">
                        {member.joined_at.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* DAILY WORK SUBMISSIONS */}

        <Section
          title="Daily Work Submissions"
          count={sessions.length}
        >
          {sessions.length === 0 ? (
            <p className="text-sm text-slate-500">
              No submissions recorded.
            </p>
          ) : (
            <div className="space-y-4">
              {sessions.map((session) => (
                <article
                  key={session.id}
                  className="rounded-xl border border-slate-100 p-4"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">
                        {session.title}
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        {session.full_name || "Unknown student"}
                        {" · "}
                        {session.session_date}
                        {" · "}
                        Revision {session.revision_number}
                      </p>
                    </div>

                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                      {session.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Work Done"
                      value={session.work_done}
                    />

                    <Field
                      label="Prompt / Task"
                      value={session.prompt_or_task}
                    />

                    <Field
                      label="Result"
                      value={session.response_or_result}
                    />

                    <Field
                      label="Progress"
                      value={`${session.progress_percent}%`}
                    />

                    <Field
                      label="Issues Faced"
                      value={session.issues_faced}
                    />

                    <Field
                      label="Solutions Applied"
                      value={session.solutions_applied}
                    />

                    <Field
                      label="Next Day Plan"
                      value={session.next_day_plan}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </Section>

        {/* FACULTY REVIEWS */}

        <Section
          title="Faculty Reviews & Feedback"
          count={reviews.length}
        >
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500">
              No reviews recorded.
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-xl border border-slate-100 p-4"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-semibold">
                      Review · Revision {review.revision_number}
                    </p>

                    <span className="text-xs text-slate-500">
                      {review.reviewed_at.slice(0, 10)}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-slate-700">
                    {review.feedback || "No written feedback."}
                  </p>

                  <p className="mt-3 text-xs text-slate-500">
                    Decision:{" "}
                    <strong className="text-slate-800">
                      {review.decision}
                    </strong>

                    {review.marks_obtained !== null &&
                      review.max_marks !== null &&
                      ` · Marks: ${review.marks_obtained}/${review.max_marks}`}
                  </p>
                </article>
              ))}
            </div>
          )}
        </Section>

        {/* FOOTER */}

        <p className="pb-6 text-center text-xs text-slate-400">
          Knowletive SDMS · Super Admin Project Monitoring
        </p>

      </div>
    </main>
  );
}
