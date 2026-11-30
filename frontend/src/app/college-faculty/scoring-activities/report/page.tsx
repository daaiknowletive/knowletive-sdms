import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import ScoringPdfReport from "./ScoringPdfReport";

export const instant = false;

type ReportScore = {
  id: string;
  student_id: string;
  total_score: number | string;
  remarks?: string | null;
  status: string;
  evaluated_at?: string | null;
  period?: { name?: string; start_date?: string; end_date?: string } | null;
  details?: Array<{
    id: string;
    awarded_points: number | string;
    feedback?: string | null;
    category?: { name?: string; max_points?: number | string; weight?: number | string } | null;
  }>;
  student?: {
    student_code?: string;
    roll_number?: string | null;
    user?: { full_name?: string } | null;
  } | null;
  evaluator?: {
    employee_code?: string;
    user?: { full_name?: string } | null;
  } | null;
};

async function fetchBackend(path: string, token: string) {
  const backendUrl = process.env.BACKEND_API_URL;
  if (!backendUrl) throw new Error("Backend configuration is missing.");
  return fetch(`${backendUrl}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

function formatDateNow() {
  return new Date().toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export default async function ScoringReportPage({
  searchParams,
}: {
  searchParams: Promise<{ batch_id?: string; period_id?: string; student_id?: string }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("knowletive_session")?.value;
  if (!token) redirect("/");

  const meResponse = await fetchBackend("/auth/me", token);
  if (!meResponse.ok) redirect("/");
  const currentUser = await meResponse.json();
  if (currentUser.role !== "COLLEGE_FACULTY" || !currentUser.is_active) redirect("/");

  const params = await searchParams;
  const query = new URLSearchParams({ page: "1", page_size: "100", status: "PUBLISHED" });
  if (params.batch_id) query.set("batch_id", params.batch_id);
  if (params.period_id) query.set("period_id", params.period_id);
  if (params.student_id) query.set("student_id", params.student_id);

  const allScores: ReportScore[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    query.set("page", String(page));
    const response = await fetchBackend(`/scoring/scores?${query.toString()}`, token);
    if (!response.ok) {
      throw new Error(`Unable to load report records (HTTP ${response.status}).`);
    }
    const data = await response.json();
    allScores.push(...(data.items ?? []));
    totalPages = data.pagination?.total_pages ?? 1;
    page += 1;
  } while (page <= totalPages);

  let batchLabel = "All Authorized Batches";
  if (params.batch_id) {
    const batchesResponse = await fetchBackend("/scoring/college-faculty/batches", token);
    if (!batchesResponse.ok) throw new Error("Unable to verify batch access.");
    const batchesData = await batchesResponse.json();
    const batch = (batchesData.items ?? []).find((item: { id: string; name: string; code?: string }) => item.id === params.batch_id);
    if (!batch) redirect("/college-faculty/scoring-activities");
    batchLabel = `${batch.name}${batch.code ? ` (${batch.code})` : ""}`;
  }

  let periodLabel = "All Scoring Periods";
  if (params.period_id) {
    const periodResponse = await fetchBackend(`/scoring/periods?page=1&page_size=100${params.batch_id ? `&batch_id=${encodeURIComponent(params.batch_id)}` : ""}`, token);
    if (periodResponse.ok) {
      const data = await periodResponse.json();
      const period = (data.items ?? []).find((item: { id: string; name: string }) => item.id === params.period_id);
      if (period) periodLabel = period.name;
    }
  }

  if (params.student_id) {
    const match = allScores.filter((score) => score.student_id === params.student_id);
    if (match.length === 0) redirect("/college-faculty/scoring-activities");
  }

  return (
    <ScoringPdfReport
      scores={allScores}
      facultyName={currentUser.full_name || "College Faculty"}
      batchLabel={batchLabel}
      periodLabel={periodLabel}
      generatedAt={formatDateNow()}
      singleStudent={Boolean(params.student_id)}
    />
  );
}
