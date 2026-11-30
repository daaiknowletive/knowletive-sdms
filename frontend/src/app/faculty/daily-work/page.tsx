"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

type Batch = {
  assignment_id: string;
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
  assigned_from: string | null;
  assigned_until: string | null;
};

type Assignment = {
  id: string;
  batch_id: string;
  created_by: string;
  title: string;
  description: string | null;
  instructions: string | null;
  due_at: string | null;
  max_marks: number | string;
  allow_late_submissions: boolean;
  allow_resubmissions: boolean;
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

type StudentInfo = {
  student_code?: string;
  roll_number?: string | null;
  user?: { full_name?: string; email?: string };
};

type Evaluation = {
  id: string;
  submission_id: string;
  revision_number: number;
  marks_obtained: number | string;
  feedback: string | null;
  evaluated_by: string;
  evaluated_at: string;
};

type SubmissionAttachment = {
  id: string;
  submission_id: string;
  original_filename: string;
  file_size: number;
  content_type: string;
  created_at: string;
};

type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  attempt_number: number;
  submission_text: string | null;
  submitted_at: string;
  is_late: boolean;
  status: "SUBMITTED" | "EVALUATED" | "RETURNED";
  marks_obtained: number | string | null;
  feedback: string | null;
  evaluated_by: string | null;
  evaluated_at: string | null;
  evaluations?: Evaluation[];
  student?: StudentInfo;
  attachments?: SubmissionAttachment[];
};

type Paginated<T> = {
  items: T[];
  pagination?: { page: number; page_size: number; total: number; total_pages: number };
};

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "mb-1.5 block text-xs font-semibold text-slate-600";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function statusClass(status: string) {
  if (status === "PUBLISHED" || status === "EVALUATED") return "bg-emerald-50 text-emerald-700";
  if (status === "DRAFT" || status === "SUBMITTED") return "bg-amber-50 text-amber-700";
  if (status === "RETURNED") return "bg-blue-50 text-blue-700";
  return "bg-slate-100 text-slate-600";
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data && typeof data.detail === "string" ? data.detail : "The request could not be completed.";
    throw new Error(detail);
  }
  return data as T;
}

export default function FacultyDailyWorkPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<string>("");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [history, setHistory] = useState<Evaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState("");
  const [batchId, setBatchId] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [allowLate, setAllowLate] = useState(true);
  const [allowResubmissions, setAllowResubmissions] = useState(true);
  const [evaluationMarks, setEvaluationMarks] = useState("");
  const [evaluationFeedback, setEvaluationFeedback] = useState("");
  const [evaluationStatus, setEvaluationStatus] = useState<"EVALUATED" | "RETURNED">("EVALUATED");

  const selectedAssignmentData = useMemo(
    () => assignments.find((item) => item.id === selectedAssignment) ?? null,
    [assignments, selectedAssignment]
  );

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [batchResponse, assignmentResponse] = await Promise.all([
        fetch("/api/faculty/me/assignments", { cache: "no-store" }),
        fetch("/api/work-submissions/assignments?page=1&page_size=100", { cache: "no-store" }),
      ]);
      const [batchData, assignmentData] = await Promise.all([
        readResponse<Batch[]>(batchResponse),
        readResponse<Paginated<Assignment>>(assignmentResponse),
      ]);
      setBatches(Array.isArray(batchData) ? batchData : []);
      setAssignments(Array.isArray(assignmentData.items) ? assignmentData.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Daily Work data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSubmissions = useCallback(async (assignmentId: string) => {
    if (!assignmentId) {
      setSubmissions([]);
      return;
    }
    setLoadingSubmissions(true);
    setError("");
    try {
      const response = await fetch(
        `/api/work-submissions/submissions?assignment_id=${encodeURIComponent(assignmentId)}&page=1&page_size=100`,
        { cache: "no-store" }
      );
      const data = await readResponse<Paginated<Submission>>(response);
      setSubmissions(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load submissions.");
      setSubmissions([]);
    } finally {
      setLoadingSubmissions(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    void loadSubmissions(selectedAssignment);
  }, [selectedAssignment, loadSubmissions]);

  async function createAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/work-submissions/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_id: batchId,
          title: title.trim(),
          description: description.trim() || null,
          instructions: instructions.trim() || null,
          due_at: new Date(dueAt).toISOString(),
          max_marks: Number(maxMarks),
          allow_late_submissions: allowLate,
          allow_resubmissions: allowResubmissions,
          status: "DRAFT",
        }),
      });
      const created = await readResponse<Assignment>(response);
      setAssignments((current) => [created, ...current]);
      setSelectedAssignment(created.id);
      setTitle("");
      setDescription("");
      setInstructions("");
      setDueAt("");
      setMaxMarks("100");
      setShowCreateForm(false);
      setNotice("Assignment saved as draft. Publish it when it is ready for students.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create assignment.");
    } finally {
      setSaving(false);
    }
  }

  async function changeAssignmentStatus(assignment: Assignment, status: "PUBLISHED" | "CLOSED" | "ARCHIVED") {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/work-submissions/assignments/${encodeURIComponent(assignment.id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await readResponse<Assignment>(response);
      setNotice(`Assignment status changed to ${status}.`);
      await loadInitialData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update assignment status.");
    } finally {
      setSaving(false);
    }
  }

  async function openEvaluation(submission: Submission) {
    setSelectedSubmission(submission);
    setEvaluationMarks(submission.marks_obtained == null ? "" : String(submission.marks_obtained));
    setEvaluationFeedback(submission.feedback ?? "");
    setEvaluationStatus(submission.status === "RETURNED" ? "RETURNED" : "EVALUATED");
    setHistory([]);
    try {
      const response = await fetch(`/api/work-submissions/submissions/${encodeURIComponent(submission.id)}/evaluations`, { cache: "no-store" });
      const data = await readResponse<Evaluation[]>(response);
      setHistory(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load evaluation history.");
    }
  }

  async function saveEvaluation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSubmission || !selectedAssignmentData) return;
    const marks = Number(evaluationMarks);
    if (!Number.isFinite(marks) || marks < 0 || marks > Number(selectedAssignmentData.max_marks)) {
      setError(`Enter marks between 0 and ${selectedAssignmentData.max_marks}.`);
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/work-submissions/submissions/${encodeURIComponent(selectedSubmission.id)}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marks_obtained: marks,
          feedback: evaluationFeedback.trim() || null,
          status: evaluationStatus,
        }),
      });
      await readResponse<Submission>(response);
      setNotice("Evaluation saved successfully. Previous evaluation revisions are retained.");
      setSelectedSubmission(null);
      await loadSubmissions(selectedAssignment);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save evaluation.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-[#17243a]">
      <header className="border-b border-[#e6ebf2] bg-white px-5 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Knowletive / Faculty Portal</p>
            <h1 className="mt-1 text-xl font-bold">Daily Work Submissions</h1>
            <p className="mt-1 text-sm text-slate-500">Create assignments, review student attempts and record evaluations.</p>
          </div>
          <Link href="/faculty/dashboard" className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50">Back to Dashboard</Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl space-y-6 p-5 sm:p-8">
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</div>}

        <div className="grid gap-4 sm:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Assigned batches</p><p className="mt-2 text-3xl font-bold">{batches.length}</p></article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Total assignments</p><p className="mt-2 text-3xl font-bold">{assignments.length}</p></article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Submissions in selected assignment</p><p className="mt-2 text-3xl font-bold">{submissions.length}</p></article>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-bold">Assignments</h2><p className="mt-1 text-xs text-slate-500">Only batches currently assigned to your faculty account are available.</p></div>
            <button type="button" onClick={() => setShowCreateForm((value) => !value)} className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">{showCreateForm ? "Close form" : "+ Create assignment"}</button>
          </div>

          {showCreateForm && (
            <form onSubmit={createAssignment} className="mt-6 grid gap-4 rounded-xl border border-blue-100 bg-blue-50/40 p-4 sm:grid-cols-2 sm:p-5">
              <div className="sm:col-span-2"><h3 className="font-bold">New assignment</h3><p className="mt-1 text-xs text-slate-500">New assignments are saved as drafts. Publish them from the assignment list when ready.</p></div>
              <div><label className={labelClass} htmlFor="work-title">Assignment title *</label><input id="work-title" className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} placeholder="e.g. Python Practical 01" /></div>
              <div><label className={labelClass} htmlFor="work-batch">Assigned batch *</label><select id="work-batch" className={inputClass} value={batchId} onChange={(event) => setBatchId(event.target.value)} required><option value="">Select your batch</option>{batches.map((batch) => <option key={batch.batch_id} value={batch.batch_id}>{batch.batch_name}{batch.batch_code ? ` (${batch.batch_code})` : ""}</option>)}</select>{batches.length === 0 && <p className="mt-1 text-xs text-amber-700">No currently active batches are assigned to you.</p>}</div>
              <div className="sm:col-span-2"><label className={labelClass} htmlFor="work-description">Description</label><textarea id="work-description" className={inputClass} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Briefly describe the work" /></div>
              <div className="sm:col-span-2"><label className={labelClass} htmlFor="work-instructions">Instructions</label><textarea id="work-instructions" className={inputClass} rows={3} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Explain what students need to submit" /></div>
              <div><label className={labelClass} htmlFor="work-due">Due date and time *</label><input id="work-due" type="datetime-local" className={inputClass} value={dueAt} onChange={(event) => setDueAt(event.target.value)} required /></div>
              <div><label className={labelClass} htmlFor="work-marks">Maximum marks *</label><input id="work-marks" type="number" min="0.01" step="0.01" className={inputClass} value={maxMarks} onChange={(event) => setMaxMarks(event.target.value)} required /></div>
              <div className="flex flex-wrap gap-5 sm:col-span-2"><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={allowLate} onChange={(event) => setAllowLate(event.target.checked)} className="h-4 w-4" /> Allow late submissions</label><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={allowResubmissions} onChange={(event) => setAllowResubmissions(event.target.checked)} className="h-4 w-4" /> Allow resubmissions</label></div>
              <div className="flex flex-wrap gap-2 sm:col-span-2"><button type="submit" disabled={saving || batches.length === 0} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Saving..." : "Save as draft"}</button><button type="button" onClick={() => setShowCreateForm(false)} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700">Cancel</button></div>
            </form>
          )}

          {loading ? <p className="py-10 text-center text-sm text-slate-500">Loading Daily Work...</p> : assignments.length === 0 ? <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-10 text-center"><h3 className="font-semibold">No assignments yet</h3><p className="mt-1 text-sm text-slate-500">Create your first assignment for one of your assigned batches.</p></div> : (
            <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Assignment</th><th className="px-4 py-3">Due date</th><th className="px-4 py-3">Max marks</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{assignments.map((assignment) => { const batch = batches.find((item) => item.batch_id === assignment.batch_id); return <tr key={assignment.id} className={selectedAssignment === assignment.id ? "bg-blue-50/60" : "hover:bg-slate-50"}><td className="px-4 py-4"><button type="button" onClick={() => setSelectedAssignment(assignment.id)} className="text-left font-semibold text-blue-700 hover:underline">{assignment.title}</button><p className="mt-1 text-xs text-slate-500">{batch?.batch_name ?? "Assigned batch"}{batch?.batch_code ? ` · ${batch.batch_code}` : ""}</p></td><td className="px-4 py-4 text-xs text-slate-600">{formatDate(assignment.due_at)}</td><td className="px-4 py-4">{assignment.max_marks}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(assignment.status)}`}>{assignment.status}</span></td><td className="px-4 py-4"><div className="flex flex-wrap gap-2">{assignment.status === "DRAFT" && <button type="button" disabled={saving} onClick={() => void changeAssignmentStatus(assignment, "PUBLISHED")} className="text-xs font-semibold text-emerald-700 hover:underline">Publish</button>}{assignment.status === "PUBLISHED" && <button type="button" disabled={saving} onClick={() => void changeAssignmentStatus(assignment, "CLOSED")} className="text-xs font-semibold text-amber-700 hover:underline">Close</button>}<button type="button" onClick={() => setSelectedAssignment(assignment.id)} className="text-xs font-semibold text-blue-700 hover:underline">View submissions</button></div></td></tr>; })}</tbody></table></div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Student submissions</h2><p className="mt-1 text-xs text-slate-500">Select an assignment to review every submitted attempt.</p></div><select aria-label="Select assignment" className={`${inputClass} max-w-md`} value={selectedAssignment} onChange={(event) => setSelectedAssignment(event.target.value)}><option value="">Select assignment</option>{assignments.map((assignment) => <option key={assignment.id} value={assignment.id}>{assignment.title}</option>)}</select></div>
          {!selectedAssignment ? <p className="py-10 text-center text-sm text-slate-500">Choose an assignment to view submissions.</p> : loadingSubmissions ? <p className="py-10 text-center text-sm text-slate-500">Loading submissions...</p> : submissions.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">No submissions received for this assignment yet.</p> : (
            <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Attempt</th><th className="px-4 py-3">Submitted</th><th className="px-4 py-3">Timing</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Marks</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{submissions.map((submission) => <tr key={submission.id} className="hover:bg-slate-50"><td className="px-4 py-4"><p className="font-semibold">{submission.student?.user?.full_name ?? "Student"}</p><p className="mt-1 text-xs text-slate-500">{submission.student?.student_code ?? submission.student_id}</p></td><td className="px-4 py-4">#{submission.attempt_number}</td><td className="px-4 py-4 text-xs text-slate-600">{formatDate(submission.submitted_at)}</td><td className="px-4 py-4">{submission.is_late ? <span className="font-semibold text-amber-700">Late</span> : <span className="text-emerald-700">On time</span>}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(submission.status)}`}>{submission.status}</span></td><td className="px-4 py-4">{submission.marks_obtained ?? "—"} / {selectedAssignmentData?.max_marks ?? "—"}</td><td className="px-4 py-4"><button type="button" onClick={() => void openEvaluation(submission)} className="text-xs font-semibold text-blue-700 hover:underline">Review / Evaluate</button></td></tr>)}</tbody></table></div>
          )}
        </section>

        {selectedSubmission && (
          <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Evaluate submission</h2><p className="mt-1 text-sm text-slate-500">{selectedSubmission.student?.user?.full_name ?? "Student"} · Attempt #{selectedSubmission.attempt_number} · Submitted {formatDate(selectedSubmission.submitted_at)}</p></div><button type="button" onClick={() => setSelectedSubmission(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold">Close</button></div>
            <div className="mt-5 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Student response</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                {selectedSubmission.submission_text || "No text response was provided."}
              </p>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold text-slate-800">Submitted PDF attachments</h3>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {selectedSubmission.attachments?.length ?? 0} files
                </span>
              </div>

              {!selectedSubmission.attachments?.length ? (
                <p className="mt-3 text-sm text-slate-500">No PDF attachments submitted for this attempt.</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {selectedSubmission.attachments.map((attachment) => (
                    <div
                      key={attachment.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                          PDF
                        </span>
                        <div className="min-w-0">
                          <p className="break-all text-sm font-semibold text-slate-800">
                            {attachment.original_filename}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {(attachment.file_size / (1024 * 1024)).toFixed(2)} MB
                          </p>
                        </div>
                      </div>
                      <a
                        href={`/api/work-submissions/submissions/${encodeURIComponent(
                          selectedSubmission.id
                        )}/attachments/${encodeURIComponent(attachment.id)}/download`}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Download PDF
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_1fr]">
              <form onSubmit={saveEvaluation} className="space-y-4"><div><label className={labelClass} htmlFor="evaluation-marks">Marks (out of {selectedAssignmentData?.max_marks ?? "—"}) *</label><input id="evaluation-marks" type="number" min="0" max={Number(selectedAssignmentData?.max_marks ?? 0)} step="0.01" required className={inputClass} value={evaluationMarks} onChange={(event) => setEvaluationMarks(event.target.value)} /></div><div><label className={labelClass} htmlFor="evaluation-feedback">Feedback</label><textarea id="evaluation-feedback" rows={4} className={inputClass} value={evaluationFeedback} onChange={(event) => setEvaluationFeedback(event.target.value)} placeholder="Give constructive feedback to the student" /></div><div><label className={labelClass} htmlFor="evaluation-status">Result status</label><select id="evaluation-status" className={inputClass} value={evaluationStatus} onChange={(event) => setEvaluationStatus(event.target.value as "EVALUATED" | "RETURNED")}><option value="EVALUATED">Evaluated</option><option value="RETURNED">Return for revision</option></select></div><button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Save evaluation"}</button></form>
              <div><h3 className="font-bold">Evaluation history</h3><p className="mt-1 text-xs text-slate-500">Previous evaluation revisions are preserved.</p>{history.length === 0 ? <p className="mt-4 text-sm text-slate-500">No previous evaluations.</p> : <ol className="mt-4 space-y-3">{history.map((item) => <li key={item.id} className="rounded-xl border border-slate-200 p-3"><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">Revision {item.revision_number}</span><span className="text-sm font-bold">{item.marks_obtained} / {selectedAssignmentData?.max_marks}</span></div><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.feedback || "No feedback"}</p><p className="mt-2 text-xs text-slate-400">{formatDate(item.evaluated_at)}</p></li>)}</ol>}</div>
            </div>
          </section>
        )}

      </section>
    </main>
  );
}
