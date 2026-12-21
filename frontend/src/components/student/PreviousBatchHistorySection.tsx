"use client";

import { useEffect, useState } from "react";

type PreviousBatchAttendance = {
  total_lectures: number;
  present_days: number;
  absent_count: number;
  on_hold_count: number;
  attendance_percent: number;
};

type PreviousBatchAssignment = {
  assignment_id: string;
  title: string;
  due_at: string | null;
  max_marks: number | null;
  submission_status: string;
  attempt_number: number | null;
  submitted_at: string | null;
  marks_obtained: number | null;
  feedback: string | null;
};

type PreviousBatchAssessment = {
  period_name: string;
  total_score: number;
  status: string;
  remarks: string | null;
  evaluated_at: string | null;
};

type PreviousBatchProject = {
  project_id: string;
  project_title: string;
  marks_obtained: number | null;
  max_marks: number | null;
  feedback: string | null;
  reviewed_at: string | null;
};

type PreviousBatchHistoryItem = {
  enrollment_id: string;
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
  course_name: string | null;
  enrollment_status: string;
  enrollment_date: string | null;
  start_date: string | null;
  end_date: string | null;
  attendance: PreviousBatchAttendance;
  assignments: PreviousBatchAssignment[];
  assessments: PreviousBatchAssessment[];
  projects: PreviousBatchProject[];
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

export default function PreviousBatchHistorySection() {
  const [items, setItems] = useState<PreviousBatchHistoryItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/student-holds/me/previous-batches", {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as PreviousBatchHistoryItem[];
        if (!active || !Array.isArray(data)) return;
        setItems(data);
        if (data.length > 0) setExpandedId(data[0].enrollment_id);
      } catch {
        // Silently ignore if no history or unavailable.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section
      id="previous-batch-history"
      className="mt-8 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_12px_30px_-20px_rgba(15,23,42,0.18)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
        <div>
          <h3 className="text-sm font-bold tracking-tight text-slate-900">
            Previous Batch History
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Read-only archive of your earlier batch attendance, assignments, assessments, and project evaluations.
          </p>
        </div>
        <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
          Read Only • {items.length} Archived
        </span>
      </div>

      <div className="divide-y divide-slate-100">
        {items.map((item) => {
          const isOpen = expandedId === item.enrollment_id;
          return (
            <div key={item.enrollment_id} className="px-5 py-4">
              <button
                type="button"
                onClick={() =>
                  setExpandedId(isOpen ? null : item.enrollment_id)
                }
                className="flex w-full flex-wrap items-center justify-between gap-3 text-left"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {item.batch_name}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700 ring-1 ring-blue-200">
                      {item.enrollment_status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.course_name ? `${item.course_name} • ` : ""}
                    {formatDate(item.start_date || item.enrollment_date)} –{" "}
                    {formatDate(item.end_date)}
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <div className="text-right">
                    <p className="font-bold text-slate-900">
                      {item.attendance.attendance_percent}%
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {item.attendance.present_days}/{item.attendance.total_lectures} days
                    </p>
                  </div>
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    {isOpen ? "Hide" : "View"}
                  </span>
                </div>
              </button>

              {isOpen && (
                <div className="mt-4 space-y-4 border-t border-slate-100 pt-4 text-xs">
                  {/* Attendance Summary */}
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Attendance</p>
                      <p className="mt-0.5 text-base font-bold text-slate-900">
                        {item.attendance.attendance_percent}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Present Days</p>
                      <p className="mt-0.5 text-base font-bold text-emerald-700">
                        {item.attendance.present_days}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Absent Days</p>
                      <p className="mt-0.5 text-base font-bold text-rose-700">
                        {item.attendance.absent_count}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">On Hold Days</p>
                      <p className="mt-0.5 text-base font-bold text-amber-700">
                        {item.attendance.on_hold_count}
                      </p>
                    </div>
                  </div>

                  {/* Assignments */}
                  <div>
                    <h4 className="mb-2 font-bold text-slate-800">
                      Assignments ({item.assignments.length})
                    </h4>
                    {item.assignments.length === 0 ? (
                      <p className="text-slate-400">No assignments recorded in this batch.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-100">
                        <table className="w-full min-w-[560px] text-left text-xs">
                          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Assignment</th>
                              <th className="px-3 py-2">Status</th>
                              <th className="px-3 py-2">Marks</th>
                              <th className="px-3 py-2">Feedback</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {item.assignments.map((a) => (
                              <tr key={a.assignment_id}>
                                <td className="px-3 py-2 font-semibold text-slate-800">
                                  {a.title}
                                </td>
                                <td className="px-3 py-2 text-slate-600">
                                  {a.submission_status.replace(/_/g, " ")}
                                </td>
                                <td className="px-3 py-2 font-semibold text-slate-800">
                                  {a.marks_obtained !== null
                                    ? `${a.marks_obtained}${a.max_marks !== null ? ` / ${a.max_marks}` : ""}`
                                    : "—"}
                                </td>
                                <td className="px-3 py-2 text-slate-600">
                                  {a.feedback || "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Assessments */}
                  {item.assessments.length > 0 && (
                    <div>
                      <h4 className="mb-2 font-bold text-slate-800">
                        Assessment Results ({item.assessments.length})
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {item.assessments.map((sc, idx) => (
                          <div
                            key={`${sc.period_name}-${idx}`}
                            className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">
                                {sc.period_name}
                              </span>
                              <span className="font-bold text-blue-700">
                                {sc.total_score}%
                              </span>
                            </div>
                            {sc.remarks && (
                              <p className="mt-1 text-slate-600">{sc.remarks}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Project Evaluations */}
                  {item.projects.length > 0 && (
                    <div>
                      <h4 className="mb-2 font-bold text-slate-800">
                        Project Evaluations ({item.projects.length})
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {item.projects.map((p) => (
                          <div
                            key={p.project_id}
                            className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">
                                {p.project_title}
                              </span>
                              <span className="font-bold text-indigo-700">
                                {p.marks_obtained !== null
                                  ? `${p.marks_obtained}${p.max_marks !== null ? ` / ${p.max_marks}` : ""}`
                                  : "Pending"}
                              </span>
                            </div>
                            {p.feedback && (
                              <p className="mt-1 text-slate-600">{p.feedback}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
