"use client";

import { useEffect, useState } from "react";

type ReportScore = {
  id: string;
  student_id: string;
  total_score: number;
  remarks?: string | null;
  status: string;
  evaluated_at?: string | null;
  student?: {
    student_code?: string;
    roll_number?: string | null;
    user?: { full_name?: string } | null;
  } | null;
  evaluator?: { user?: { full_name?: string } | null } | null;
  period?: {
    name?: string;
    start_date?: string;
    end_date?: string;
    batch?: { name?: string; code?: string | null } | null;
  } | null;
  details?: Array<{
    id: string;
    awarded_points: number;
    feedback?: string | null;
    category?: { name?: string; max_points?: number; weight?: number } | null;
  }>;
};

type Props = { studentId?: string; periodId?: string };

function displayDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
}

export default function SuperAdminScoringReport({ studentId, periodId }: Props) {
  const [scores, setScores] = useState<ReportScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const params = new URLSearchParams({ page: "1", page_size: "100" });
        if (studentId) params.set("student_id", studentId);
        if (periodId) params.set("period_id", periodId);
        const collected: ReportScore[] = [];
        let currentPage = 1;
        let totalPages = 1;

        do {
          params.set("page", String(currentPage));
          const response = await fetch(`/api/admin/scoring/scores?${params.toString()}`, { cache: "no-store" });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.detail || "Unable to load scoring report.");
          collected.push(...(data.items || []));
          totalPages = data.pagination?.total_pages || 1;
          currentPage += 1;
        } while (currentPage <= totalPages);

        if (alive) setScores(collected);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Unable to load report.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    load();
    return () => { alive = false; };
  }, [studentId, periodId]);

  useEffect(() => {
    if (!loading && !error && scores.length) {
      const timer = window.setTimeout(() => window.print(), 700);
      return () => window.clearTimeout(timer);
    }
  }, [loading, error, scores]);

  if (loading) return <main className="p-10 text-center">Preparing Knowletive report...</main>;
  if (error) return <main className="p-10 text-center text-red-600">{error}</main>;
  if (!scores.length) return <main className="p-10 text-center">No scoring records found.</main>;

  return (
    <main className="min-h-screen bg-slate-100 p-5 text-slate-800">
      <style jsx global>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          html, body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
          .score-report-page { break-after: page; page-break-after: always; box-shadow: none !important; border: 0 !important; margin: 0 !important; }
          .score-report-page:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>
      <div className="no-print mx-auto mb-5 flex max-w-4xl items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Use Save as PDF in the print dialog.</p>
        <div className="flex gap-2">
          <button onClick={() => window.print()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Download / Save PDF</button>
          <button onClick={() => window.history.back()} className="rounded-lg border bg-white px-4 py-2 text-sm">Back</button>
        </div>
      </div>
      <div className="mx-auto max-w-4xl">
        {scores.map((score, index) => (
          <article key={score.id} className="score-report-page mb-6 flex min-h-[1050px] flex-col rounded-xl border border-slate-200 bg-white p-9 shadow-sm">
            <header className="flex items-start justify-between border-b-4 border-blue-700 pb-5">
              <div>
                <p className="text-xs font-black tracking-[0.28em] text-blue-700">KNOWLETIVE</p>
                <h1 className="mt-2 text-2xl font-extrabold text-slate-900">Student Performance Report</h1>
                <p className="mt-1 text-sm text-slate-500">Student Development Management System</p>
              </div>
              <div className="rounded-lg bg-blue-50 px-3 py-2 text-right text-xs text-blue-800">
                <p className="font-bold">{studentId ? "INDIVIDUAL REPORT" : "OVERALL REPORT"}</p>
                <p className="mt-1">Student {index + 1} of {scores.length}</p>
              </div>
            </header>
            <section className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-5">
              <div><p className="text-xs uppercase text-slate-500">Student Name</p><p className="mt-1 text-lg font-bold">{score.student?.user?.full_name || "Name unavailable"}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Student Code</p><p className="mt-1 font-semibold">{score.student?.student_code || "—"}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Roll Number</p><p className="mt-1 font-semibold">{score.student?.roll_number || "—"}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Batch</p><p className="mt-1 font-semibold">{score.period?.batch?.name || "—"} {score.period?.batch?.code ? `(${score.period.batch.code})` : ""}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Scoring Period</p><p className="mt-1 font-semibold">{score.period?.name || "—"}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Evaluated By</p><p className="mt-1 font-semibold">{score.evaluator?.user?.full_name || "—"}</p></div>
            </section>
            <section className="mt-5 grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-blue-100 p-4"><p className="text-xs uppercase text-slate-500">Overall Score</p><p className="mt-1 text-3xl font-extrabold text-blue-700">{Number(score.total_score).toFixed(2)}%</p><p className="mt-1 text-xs font-semibold text-emerald-700">{score.status}</p></div>
              <div className="rounded-xl border border-slate-200 p-4"><p className="text-xs uppercase text-slate-500">Evaluation Date</p><p className="mt-2 font-bold">{displayDate(score.evaluated_at)}</p><p className="mt-2 text-xs text-slate-500">Period: {displayDate(score.period?.start_date)} – {displayDate(score.period?.end_date)}</p></div>
            </section>
            <section className="mt-7">
              <h2 className="text-sm font-bold uppercase tracking-wide">Category-wise Marks</h2>
              <table className="mt-3 w-full border-collapse text-sm">
                <thead><tr className="bg-blue-700 text-left text-white"><th className="p-3">Category</th><th className="p-3 text-right">Marks Obtained</th><th className="p-3 text-right">Maximum Marks</th><th className="p-3 text-right">Weight</th></tr></thead>
                <tbody>{(score.details || []).map((detail) => <tr key={detail.id} className="border-b border-slate-200"><td className="p-3 font-semibold">{detail.category?.name || "Category"}</td><td className="p-3 text-right font-bold">{Number(detail.awarded_points).toFixed(2)}</td><td className="p-3 text-right">{Number(detail.category?.max_points ?? 100).toFixed(2)}</td><td className="p-3 text-right">{Number(detail.category?.weight ?? 0).toFixed(2)}%</td></tr>)}</tbody>
              </table>
            </section>
            <section className="mt-6"><h2 className="text-sm font-bold uppercase tracking-wide">Faculty Remarks</h2><div className="mt-2 min-h-16 rounded-lg border border-slate-200 p-4 text-sm">{score.remarks || "No remarks provided."}</div></section>
            <section className="mt-5"><h2 className="text-sm font-bold uppercase tracking-wide">Category Feedback</h2><div className="mt-2 space-y-2">{(score.details || []).filter((detail) => detail.feedback).map((detail) => <div key={detail.id} className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-semibold">{detail.category?.name}</p><p className="mt-1 text-slate-600">{detail.feedback}</p></div>)}{!(score.details || []).some((detail) => detail.feedback) && <p className="text-sm text-slate-500">No category feedback provided.</p>}</div></section>
            <footer className="mt-auto flex justify-between border-t border-slate-200 pt-5 text-[10px] text-slate-500"><div><p className="font-black tracking-widest text-blue-700">KNOWLETIVE</p><p className="mt-1">Confidential student performance record</p></div><div className="text-right"><p>Generated {displayDate(new Date().toISOString())}</p><p>Knowletive SDMS · Scoring Management</p></div></footer>
          </article>
        ))}
      </div>
    </main>
  );
}
