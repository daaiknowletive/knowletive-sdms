"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { UserAvatar } from "@/components/common/UserAvatar";

export type SubmissionFileItem = {
  id: string;
  original_filename: string;
  file_extension: string;
  file_size: number;
  mime_type: string | null;
  uploaded_at: string;
};

export type FacultySubmissionAttempt = {
  id: string;
  assignment_id: string;
  student_id: string;
  attempt_number: number;
  submission_comments: string | null;
  submission_status: string;
  display_status: string;
  submitted_at: string;
  is_late: boolean;
  marks_obtained: number | null;
  faculty_feedback: string | null;
  evaluated_by: string | null;
  evaluator_name: string | null;
  evaluated_at: string | null;
  resubmission_requested: boolean;
  is_evaluation_draft: boolean;
  draft_marks_obtained: number | null;
  draft_faculty_feedback: string | null;
  files: SubmissionFileItem[];
};

export type RosterStudentItem = {
  student_id: string;
  student_code: string | null;
  student_name: string;
  student_email: string | null;
  student_profile_pic_url?: string | null;
  batch_id: string;
  batch_name: string;
  latest_submission_id: string | null;
  attempt_number: number | null;
  total_attempts: number;
  status: string;
  display_status: string;
  submitted_at: string | null;
  is_late: boolean;
  marks_obtained: number | null;
  faculty_feedback: string | null;
  is_evaluation_draft: boolean;
  draft_marks_obtained: number | null;
  draft_faculty_feedback: string | null;
  evaluated_at: string | null;
  submission_comments: string | null;
  files: SubmissionFileItem[];
  attempts: FacultySubmissionAttempt[];
};

type OverviewResponse = {
  assignment: {
    id: string;
    title: string;
    subject: string | null;
    topic: string | null;
    max_marks: number | null;
    submission_deadline: string | null;
    allow_late_submission: boolean;
    allow_resubmission: boolean;
  };
  summary: {
    total_assigned: number;
    total_submitted: number;
    not_submitted: number;
    under_review: number;
    evaluated: number;
    late_submissions: number;
    resubmission_required: number;
  };
  batches: Array<{ id: string; name: string }>;
  items: RosterStudentItem[];
};

type Props = {
  materialId: string | null;
  materialTitle: string;
  onClose: () => void;
  onSubmissionUpdated: () => void;
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function statusBadgeStyle(status: string, isLate: boolean) {
  if (status === "EVALUATED") {
    return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  }
  if (status === "RESUBMISSION_REQUIRED") {
    return "bg-rose-50 text-rose-700 ring-rose-200";
  }
  if (status === "UNDER_REVIEW") {
    return "bg-amber-50 text-amber-700 ring-amber-200";
  }
  if (status === "SUBMITTED") {
    return isLate
      ? "bg-orange-50 text-orange-700 ring-orange-200"
      : "bg-blue-50 text-blue-700 ring-blue-200";
  }
  return "bg-slate-100 text-slate-600 ring-slate-200";
}

export default function FacultySubmissionsModal({
  materialId,
  materialTitle,
  onClose,
  onSubmissionUpdated,
}: Props) {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [batchFilter, setBatchFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const [selectedStudent, setSelectedStudent] =
    useState<RosterStudentItem | null>(null);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string>("");
  const [marksInput, setMarksInput] = useState<string>("");
  const [feedbackInput, setFeedbackInput] = useState<string>("");
  const [evaluating, setEvaluating] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!materialId) return;
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter && statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }
      if (batchFilter) params.set("batch_id", batchFilter);
      if (dateFilter) params.set("submitted_date", dateFilter);

      const response = await fetch(
        `/api/study-materials/${encodeURIComponent(materialId)}/submissions?${params.toString()}`,
        { cache: "no-store" }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Failed to load student submissions."
        );
      }
      setOverview(data as OverviewResponse);

      // Keep selected student synced with fresh data if open
      if (selectedStudent) {
        const refreshed = (data as OverviewResponse).items.find(
          (item) => item.student_id === selectedStudent.student_id
        );
        if (refreshed) {
          setSelectedStudent(refreshed);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load assignment submissions."
      );
    } finally {
      setLoading(false);
    }
  }, [materialId, search, statusFilter, batchFilter, dateFilter, selectedStudent]);

  useEffect(() => {
    if (!materialId) return;
    const timer = setTimeout(() => {
      void loadOverview();
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materialId, search, statusFilter, batchFilter, dateFilter]);

  const activeAttempt = useMemo(() => {
    if (!selectedStudent || selectedStudent.attempts.length === 0) return null;
    return (
      selectedStudent.attempts.find((a) => a.id === selectedAttemptId) ??
      selectedStudent.attempts[0]
    );
  }, [selectedStudent, selectedAttemptId]);

  function openReview(item: RosterStudentItem) {
    setSelectedStudent(item);
    setNotice("");
    setError("");
    const latest = item.attempts[0];
    if (latest) {
      setSelectedAttemptId(latest.id);
      const initialMarks = latest.is_evaluation_draft
        ? latest.draft_marks_obtained
        : latest.marks_obtained;
      const initialFeedback = latest.is_evaluation_draft
        ? latest.draft_faculty_feedback
        : latest.faculty_feedback;
      setMarksInput(initialMarks != null ? String(initialMarks) : "");
      setFeedbackInput(initialFeedback ?? "");
    } else {
      setSelectedAttemptId("");
      setMarksInput("");
      setFeedbackInput("");
    }
  }

  function handleSelectAttempt(attempt: FacultySubmissionAttempt) {
    setSelectedAttemptId(attempt.id);
    const initialMarks = attempt.is_evaluation_draft
      ? attempt.draft_marks_obtained
      : attempt.marks_obtained;
    const initialFeedback = attempt.is_evaluation_draft
      ? attempt.draft_faculty_feedback
      : attempt.faculty_feedback;
    setMarksInput(initialMarks != null ? String(initialMarks) : "");
    setFeedbackInput(initialFeedback ?? "");
  }

  async function submitEvaluation(
    action:
      | "SAVE_DRAFT"
      | "UNDER_REVIEW"
      | "PUBLISH_EVALUATION"
      | "REQUEST_RESUBMISSION"
  ) {
    if (!materialId || !activeAttempt) return;
    setError("");
    setNotice("");

    const parsedMarks =
      marksInput.trim() === "" ? null : Number(marksInput.trim());

    if (
      marksInput.trim() !== "" &&
      (Number.isNaN(parsedMarks) || (parsedMarks ?? 0) < 0)
    ) {
      setError("Please enter a valid non-negative number for marks.");
      return;
    }

    if (
      action === "PUBLISH_EVALUATION" &&
      parsedMarks === null
    ) {
      setError("Please enter marks obtained before publishing the evaluation.");
      return;
    }

    if (
      action === "REQUEST_RESUBMISSION" &&
      !feedbackInput.trim()
    ) {
      setError(
        "Please provide clear faculty feedback when requesting resubmission."
      );
      return;
    }

    setEvaluating(true);
    try {
      const response = await fetch(
        `/api/study-materials/${encodeURIComponent(materialId)}/submissions/${encodeURIComponent(activeAttempt.id)}/evaluate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            marks_obtained: parsedMarks,
            faculty_feedback: feedbackInput.trim() || null,
          }),
        }
      );

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Failed to save evaluation."
        );
      }

      const actionMessage =
        action === "SAVE_DRAFT"
          ? "Evaluation draft saved."
          : action === "UNDER_REVIEW"
            ? "Submission marked Under Review."
            : action === "PUBLISH_EVALUATION"
              ? "Evaluation published and student notified."
              : "Resubmission requested and student notified.";

      setNotice(actionMessage);
      await loadOverview();
      onSubmissionUpdated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update evaluation."
      );
    } finally {
      setEvaluating(false);
    }
  }

  async function handleExportExcel() {
    if (!overview) return;
    const XLSX = await import("xlsx-js-style");
    const maxMarks = overview.assignment.max_marks;
    const rows = overview.items.map((item) => ({
      "Student Name": item.student_name,
      "Student ID": item.student_code || "—",
      "Email": item.student_email || "—",
      "Batch": item.batch_name,
      "Status": item.display_status,
      "Attempt": item.attempt_number ? `#${item.attempt_number}` : "—",
      "Submitted Date": formatDateTime(item.submitted_at),
      "Late Submission": item.latest_submission_id
        ? item.is_late
          ? "Yes"
          : "No"
        : "—",
      "Marks Obtained":
        item.marks_obtained != null ? item.marks_obtained : "Pending",
      "Max Marks": maxMarks != null ? maxMarks : "—",
      "Faculty Feedback": item.faculty_feedback || "",
      "Evaluated At": formatDateTime(item.evaluated_at),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Submissions");
    const safeTitle = (overview.assignment.title || "assignment")
      .replace(/[^a-z0-9-_]+/gi, "_")
      .slice(0, 40);
    XLSX.writeFile(wb, `${safeTitle}_submissions.xlsx`);
  }

  if (!materialId) return null;

  const maxMarksLabel =
    overview?.assignment.max_marks != null
      ? `${overview.assignment.max_marks}`
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Assignment Submissions"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-[#0B3B8C] via-[#1D4ED8] to-[#0EA5E9] px-6 py-4 text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-100">
              Assignment Submissions &amp; Evaluation
            </p>
            <h2 className="mt-0.5 truncate text-lg font-extrabold tracking-tight sm:text-xl">
              {overview?.assignment.title || materialTitle}
            </h2>
            {overview?.assignment.submission_deadline && (
              <p className="mt-1 text-xs text-blue-100">
                Deadline: {formatDateTime(overview.assignment.submission_deadline)}
                {maxMarksLabel ? ` · Max Marks: ${maxMarksLabel}` : ""}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={!overview || overview.items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/25 disabled:opacity-50"
            >
              Export Excel
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-sm font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
              aria-label="Close submissions panel"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
              {notice}
            </div>
          )}

          {/* Summary Metrics */}
          {overview && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                {
                  label: "Total Assigned",
                  value: overview.summary.total_assigned,
                  tone: "border-slate-200 bg-slate-50 text-slate-800",
                },
                {
                  label: "Total Submitted",
                  value: overview.summary.total_submitted,
                  tone: "border-blue-200 bg-blue-50 text-blue-800",
                },
                {
                  label: "Not Submitted",
                  value: overview.summary.not_submitted,
                  tone: "border-slate-200 bg-white text-slate-700",
                },
                {
                  label: "Under Review",
                  value: overview.summary.under_review,
                  tone: "border-amber-200 bg-amber-50 text-amber-800",
                },
                {
                  label: "Evaluated",
                  value: overview.summary.evaluated,
                  tone: "border-emerald-200 bg-emerald-50 text-emerald-800",
                },
                {
                  label: "Late Submissions",
                  value: overview.summary.late_submissions,
                  tone: "border-orange-200 bg-orange-50 text-orange-800",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-2xl border p-3.5 ${stat.tone}`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
                    {stat.label}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold">{stat.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Filter Bar */}
          <div className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Search student
              </label>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name or Student ID..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Submission Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="NOT_SUBMITTED">Not Submitted</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="EVALUATED">Evaluated</option>
                <option value="LATE">Late Submissions</option>
                <option value="RESUBMISSION_REQUIRED">
                  Resubmission Required
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Batch
              </label>
              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="">All Batches</option>
                {(overview?.batches ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Submission Date
              </label>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Main Split View: Roster Table + Evaluation Panel */}
          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            <div
              className={
                selectedStudent ? "lg:col-span-7" : "lg:col-span-12"
              }
            >
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Student ID</th>
                      <th className="px-4 py-3">Submission Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Marks</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {loading && !overview ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-10 text-center text-sm text-slate-500"
                        >
                          Loading submissions...
                        </td>
                      </tr>
                    ) : !overview || overview.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-10 text-center text-sm text-slate-500"
                        >
                          No matching students found for the selected filters.
                        </td>
                      </tr>
                    ) : (
                      overview.items.map((item) => {
                        const isSelected =
                          selectedStudent?.student_id === item.student_id;
                        return (
                          <tr
                            key={item.student_id}
                            className={`transition hover:bg-blue-50/40 ${
                              isSelected ? "bg-blue-50/70" : ""
                            }`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <UserAvatar
                                  src={item.student_profile_pic_url}
                                  name={item.student_name}
                                  size="sm"
                                  fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                                />
                                <div>
                                  <p className="font-semibold text-slate-800">
                                    {item.student_name}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {item.batch_name}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-slate-600">
                              {item.student_code || "—"}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {item.submitted_at
                                ? formatDateTime(item.submitted_at)
                                : "—"}
                              {item.total_attempts > 1 && (
                                <span className="mt-0.5 block text-[11px] font-semibold text-blue-600">
                                  Attempt #{item.attempt_number} ({item.total_attempts} total)
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${statusBadgeStyle(
                                  item.status,
                                  item.is_late
                                )}`}
                              >
                                {item.display_status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs font-bold text-slate-700">
                              {item.marks_obtained != null
                                ? `${item.marks_obtained}${maxMarksLabel ? `/${maxMarksLabel}` : ""}`
                                : item.is_evaluation_draft
                                  ? "Draft saved"
                                  : item.latest_submission_id
                                    ? "Pending"
                                    : "-"}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {item.latest_submission_id ? (
                                <button
                                  type="button"
                                  onClick={() => openReview(item)}
                                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                                >
                                  {item.status === "EVALUATED"
                                    ? "View / Edit"
                                    : "Review"}
                                </button>
                              ) : (
                                <span className="text-xs font-medium text-slate-400">
                                  Not Submitted
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Evaluation Panel */}
            {selectedStudent && activeAttempt && (
              <div className="rounded-2xl border border-blue-200 bg-gradient-to-b from-blue-50/40 to-white p-5 lg:col-span-5">
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                      Review Submission
                    </p>
                    <h3 className="mt-0.5 text-base font-extrabold text-slate-900">
                      {selectedStudent.student_name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selectedStudent.student_code || "No ID"} ·{" "}
                      {selectedStudent.batch_name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>

                {/* Attempt Tabs */}
                {selectedStudent.attempts.length > 1 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {selectedStudent.attempts.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => handleSelectAttempt(att)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 transition ${
                          att.id === activeAttempt.id
                            ? "bg-blue-600 text-white ring-blue-600"
                            : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        Attempt #{att.attempt_number}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">
                      Attempt #{activeAttempt.attempt_number}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${statusBadgeStyle(
                        activeAttempt.submission_status,
                        activeAttempt.is_late
                      )}`}
                    >
                      {activeAttempt.display_status}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    Submitted: {formatDateTime(activeAttempt.submitted_at)}
                    {activeAttempt.is_late && (
                      <span className="ml-2 font-bold text-orange-600">
                        (Submitted after deadline)
                      </span>
                    )}
                  </p>
                  {activeAttempt.submission_comments && (
                    <div className="rounded-lg bg-slate-50 p-2.5 text-slate-700">
                      <span className="block text-[11px] font-bold text-slate-500">
                        Student Comments:
                      </span>
                      <p className="mt-1 whitespace-pre-wrap">
                        {activeAttempt.submission_comments}
                      </p>
                    </div>
                  )}
                </div>

                {/* Uploaded Files */}
                <div className="mt-3">
                  <p className="mb-1.5 text-xs font-bold text-slate-700">
                    Submitted Files ({activeAttempt.files.length})
                  </p>
                  <div className="space-y-2">
                    {activeAttempt.files.map((file) => (
                      <div
                        key={file.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">
                            {file.original_filename}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {file.file_extension.replace(".", "").toUpperCase()} ·{" "}
                            {formatBytes(file.file_size)}
                          </p>
                        </div>
                        <a
                          href={`/api/study-materials/submissions/${encodeURIComponent(activeAttempt.id)}/files/${encodeURIComponent(file.id)}/download`}
                          className="shrink-0 rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100"
                        >
                          Download
                        </a>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Evaluation Form */}
                <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      Evaluation &amp; Feedback
                    </h4>
                    {activeAttempt.is_evaluation_draft && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">
                        Draft Saved (Hidden from student)
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Marks Obtained{" "}
                      {maxMarksLabel ? `(out of ${maxMarksLabel})` : ""}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={overview?.assignment.max_marks ?? undefined}
                      value={marksInput}
                      onChange={(e) => setMarksInput(e.target.value)}
                      placeholder={
                        maxMarksLabel ? `0 - ${maxMarksLabel}` : "Enter marks"
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Faculty Feedback
                    </label>
                    <textarea
                      rows={3}
                      value={feedbackInput}
                      onChange={(e) => setFeedbackInput(e.target.value)}
                      placeholder="Write constructive feedback or resubmission instructions..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() => void submitEvaluation("SAVE_DRAFT")}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      Save as Draft
                    </button>

                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() => void submitEvaluation("UNDER_REVIEW")}
                      className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                    >
                      Mark Under Review
                    </button>

                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() =>
                        void submitEvaluation("REQUEST_RESUBMISSION")
                      }
                      className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    >
                      Request Resubmission
                    </button>

                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() => void submitEvaluation("PUBLISH_EVALUATION")}
                      className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3 py-2 text-xs font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:opacity-95 disabled:opacity-50"
                    >
                      Publish Evaluation
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
