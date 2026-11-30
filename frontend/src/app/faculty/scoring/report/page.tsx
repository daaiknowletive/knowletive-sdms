import FacultyScoringReport from "./FacultyScoringReport";

export const instant = false;

export default async function FacultyScoringReportPage({
  searchParams,
}: {
  searchParams: Promise<{ batch_id?: string; period_id?: string; student_id?: string }>;
}) {
  const params = await searchParams;
  if (!params.batch_id || !params.period_id) {
    return <main className="p-10 text-center">Select a batch and scoring period first.</main>;
  }
  return (
    <FacultyScoringReport
      batchId={params.batch_id}
      periodId={params.period_id}
      studentId={params.student_id}
    />
  );
}
