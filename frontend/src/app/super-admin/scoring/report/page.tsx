import SuperAdminScoringReport from "./SuperAdminScoringReport";

export const instant = false;

export default async function SuperAdminScoringReportPage({
  searchParams,
}: {
  searchParams: Promise<{ student_id?: string; period_id?: string }>;
}) {
  const params = await searchParams;
  return (
    <SuperAdminScoringReport
      studentId={params.student_id}
      periodId={params.period_id}
    />
  );
}
