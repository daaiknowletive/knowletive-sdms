"use client";

import { useEffect } from "react";

type ReportDetail = {
  id: string;
  awarded_points: number | string;
  feedback?: string | null;
  category?: {
    name?: string;
    max_points?: number | string;
    weight?: number | string;
  } | null;
};

type ReportScore = {
  id: string;
  student_id: string;
  total_score: number | string;
  remarks?: string | null;
  status: string;
  evaluated_at?: string | null;
  period?: { name?: string; start_date?: string; end_date?: string } | null;
  details?: ReportDetail[];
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

type Props = {
  scores: ReportScore[];
  facultyName: string;
  batchLabel: string;
  periodLabel: string;
  generatedAt: string;
  singleStudent: boolean;
};

function dateLabel(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export default function ScoringPdfReport({
  scores,
  facultyName,
  batchLabel,
  periodLabel,
  generatedAt,
  singleStudent,
}: Props) {
  useEffect(() => {
    // Auto-open the browser's Save as PDF flow when the report page is opened.
    const timer = window.setTimeout(() => window.print(), 500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="report-shell min-h-screen bg-slate-100 p-4 text-slate-800 sm:p-8">
      <style jsx global>{`
        @page {
          size: A4;
          margin: 14mm;
        }
        @media print {
          html, body {
            background: #fff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print { display: none !important; }
          .report-shell { padding: 0 !important; background: #fff !important; }
          .student-report {
            break-after: page;
            page-break-after: always;
            box-shadow: none !important;
            border: 0 !important;
            margin: 0 !important;
            min-height: 265mm;
          }
          .student-report:last-child {
            break-after: auto;
            page-break-after: auto;
          }
        }
      `}</style>

      <div className="no-print mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Your PDF report is ready. If the print dialog did not open, use the button.
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Download / Save as PDF
          </button>
          <button
            onClick={() => window.history.back()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Back
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-4xl">
        {scores.map((score, index) => {
          const studentName =
            score.student?.user?.full_name || score.student?.student_code || "Student";
          const evaluatorName =
            score.evaluator?.user?.full_name ||
            score.evaluator?.employee_code ||
            facultyName ||
            "Faculty";
          return (
            <article
              key={score.id}
              className="student-report mb-6 min-h-[1050px] rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:mb-0 print:rounded-none print:p-0 print:shadow-none"
            >
              <header className="border-b-4 border-blue-700 pb-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.24em] text-blue-700">
                      Knowletive
                    </p>
                    <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                      Student Performance Report
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      Student Development Management System
                    </p>
                  </div>
                  <div className="rounded-lg bg-blue-50 px-4 py-3 text-right">
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                      {singleStudent ? "Individual Report" : "Overall Report"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Report {index + 1} of {scores.length}
                    </p>
                  </div>
                </div>
              </header>

              <section className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-5">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Student Name</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">{studentName}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Student Code</p>
                  <p className="mt-1 font-semibold text-slate-800">{score.student?.student_code || "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Roll Number</p>
                  <p className="mt-1 font-semibold text-slate-800">{score.student?.roll_number || "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Batch</p>
                  <p className="mt-1 font-semibold text-slate-800">{batchLabel}</p>
                </div>
              </section>

              <section className="mt-6 grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-blue-100 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Scoring Period</p>
                  <p className="mt-1 font-bold text-slate-900">{score.period?.name || periodLabel || "—"}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {dateLabel(score.period?.start_date)} – {dateLabel(score.period?.end_date)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-100 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Overall Score</p>
                  <p className="mt-1 text-3xl font-extrabold text-blue-700">
                    {Number(score.total_score).toFixed(2)}%
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-700">{score.status}</p>
                </div>
              </section>

              <section className="mt-7">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                  Category-wise Marks
                </h2>
                <table className="mt-3 w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-blue-700 text-left text-white">
                      <th className="p-3">Category</th>
                      <th className="p-3 text-right">Marks Obtained</th>
                      <th className="p-3 text-right">Maximum Marks</th>
                      <th className="p-3 text-right">Weight</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(score.details || []).map((detail) => (
                      <tr key={detail.id} className="border-b border-slate-200">
                        <td className="p-3 font-semibold">{detail.category?.name || "Scoring Category"}</td>
                        <td className="p-3 text-right font-bold">{Number(detail.awarded_points).toFixed(2)}</td>
                        <td className="p-3 text-right">{Number(detail.category?.max_points ?? 100).toFixed(2)}</td>
                        <td className="p-3 text-right">{Number(detail.category?.weight ?? 0).toFixed(2)}</td>
                      </tr>
                    ))}
                    {(!score.details || score.details.length === 0) && (
                      <tr><td colSpan={4} className="p-4 text-center text-slate-500">No category details available.</td></tr>
                    )}
                  </tbody>
                </table>
              </section>

              <section className="mt-7 grid grid-cols-2 gap-5">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Evaluated By</p>
                  <p className="mt-1 font-bold text-slate-900">{evaluatorName}</p>
                  <p className="mt-1 text-xs text-slate-500">Faculty</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">Evaluation Date</p>
                  <p className="mt-1 font-bold text-slate-900">{dateLabel(score.evaluated_at)}</p>
                </div>
              </section>

              <section className="mt-6">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">Faculty Remarks</h2>
                <div className="mt-2 min-h-16 rounded-lg border border-slate-200 p-4 text-sm text-slate-700">
                  {score.remarks || "No remarks provided."}
                </div>
              </section>

              <section className="mt-5">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">Category Feedback</h2>
                <div className="mt-2 space-y-2">
                  {(score.details || []).filter((detail) => detail.feedback).map((detail) => (
                    <div key={detail.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                      <p className="font-semibold">{detail.category?.name || "Category"}</p>
                      <p className="mt-1 text-slate-600">{detail.feedback}</p>
                    </div>
                  ))}
                  {!(score.details || []).some((detail) => detail.feedback) && (
                    <p className="text-sm text-slate-500">No category feedback provided.</p>
                  )}
                </div>
              </section>

              <footer className="mt-auto border-t border-slate-200 pt-5">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-blue-700">KNOWLETIVE</p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Student Development System · Confidential student record
                    </p>
                  </div>
                  <div className="text-right text-[10px] text-slate-500">
                    <p>Generated by: {facultyName}</p>
                    <p>Generated on: {generatedAt}</p>
                  </div>
                </div>
              </footer>
            </article>
          );
        })}
      </div>
    </main>
  );
}
