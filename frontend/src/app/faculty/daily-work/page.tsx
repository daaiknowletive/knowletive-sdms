"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import { UserAvatar } from "@/components/common/UserAvatar";

type Batch = {
  assignment_id: string;
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
  assigned_from: string | null;
  assigned_until: string | null;
};

type AssignmentAttachment = {
  id: string;
  assignment_id: string;
  original_filename: string;
  content_type?: string | null;
  file_size: number;
  created_at: string;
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
  attachments?: AssignmentAttachment[];
};

type QueuedAttachment = {
  localId: string;
  file: File;
  progress: number;
  status: "queued" | "uploading" | "uploaded" | "error";
  error?: string;
};

const MAX_ASSIGNMENT_FILES = 10;
const MAX_ASSIGNMENT_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".txt",
  ".xls",
  ".xlsx",
  ".csv",
  ".ppt",
  ".pptx",
];
const ALLOWED_ATTACHMENT_MIMES = new Set([
  "application/pdf",
  "application/x-pdf",
  "application/msword",
  "application/vnd.ms-word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "application/vnd.ms-excel",
  "application/msexcel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "application/csv",
  "application/vnd.ms-powerpoint",
  "application/mspowerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/octet-stream",
]);

function getFileExtMeta(filename: string) {
  const dotIdx = filename.lastIndexOf(".");
  const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : "";
  if (ext === ".pdf") {
    return { ext: ".pdf", label: "PDF", badge: "bg-red-50 text-red-700 border-red-200" };
  }
  if (ext === ".doc" || ext === ".docx") {
    return {
      ext,
      label: ext === ".docx" ? "DOCX" : "DOC",
      badge: "bg-blue-50 text-blue-700 border-blue-200",
    };
  }
  if (ext === ".xls" || ext === ".xlsx" || ext === ".csv") {
    return {
      ext,
      label: ext.slice(1).toUpperCase(),
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  if (ext === ".ppt" || ext === ".pptx") {
    return {
      ext,
      label: ext.slice(1).toUpperCase(),
      badge: "bg-amber-50 text-amber-700 border-amber-200",
    };
  }
  if (ext === ".txt") {
    return { ext: ".txt", label: "TXT", badge: "bg-slate-100 text-slate-700 border-slate-200" };
  }
  return {
    ext: ext || "file",
    label: (ext.replace(".", "") || "FILE").toUpperCase(),
    badge: "bg-slate-100 text-slate-700 border-slate-200",
  };
}

function formatFileSize(bytes?: number | null) {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function toDatetimeLocalValue(iso?: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type StudentInfo = {
  student_code?: string;
  roll_number?: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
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

type AssignmentStudentStatus = {
  student_id: string;
  student_name: string;
  student_code: string;
  roll_number?: string | null;
  email: string;
  student_profile_pic_url?: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  submission_status: "NOT_SUBMITTED" | "SUBMITTED" | "EVALUATED" | "RETURNED" | string;
  evaluation_status: string;
  latest_submission_id?: string | null;
  attempt_number?: number | null;
  submitted_at?: string | null;
  is_late?: boolean | null;
  submission_text?: string | null;
  attachments: SubmissionAttachment[];
  marks_obtained?: number | string | null;
  feedback?: string | null;
  evaluated_at?: string | null;
};

type AssignmentStatusSummary = {
  assignment_id: string;
  assignment_title: string;
  batch_id: string;
  total_students_assigned: number;
  submitted_students_count: number;
  not_submitted_students_count: number;
  pending_evaluation_count: number;
  evaluated_submissions_count: number;
  returned_submissions_count: number;
  students: AssignmentStudentStatus[];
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
  const [statusSummary, setStatusSummary] = useState<AssignmentStatusSummary | null>(null);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [history, setHistory] = useState<Evaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [title, setTitle] = useState("");
  const [batchId, setBatchId] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [allowLate, setAllowLate] = useState(true);
  const [allowResubmissions, setAllowResubmissions] = useState(true);
  const [queuedAttachments, setQueuedAttachments] = useState<QueuedAttachment[]>([]);
  const [savedAttachments, setSavedAttachments] = useState<AssignmentAttachment[]>([]);
  const [isDraggingAttachments, setIsDraggingAttachments] = useState(false);
  const [removingAttachmentId, setRemovingAttachmentId] = useState<string | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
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
      setStatusSummary(null);
      return;
    }
    setLoadingSubmissions(true);
    setError("");
    try {
      const [subsResponse, summaryResponse] = await Promise.all([
        fetch(
          `/api/work-submissions/submissions?assignment_id=${encodeURIComponent(assignmentId)}&page=1&page_size=100`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/work-submissions/assignments/${encodeURIComponent(assignmentId)}/status-summary`,
          { cache: "no-store" }
        ),
      ]);
      const subsData = await readResponse<Paginated<Submission>>(subsResponse);
      setSubmissions(Array.isArray(subsData.items) ? subsData.items : []);
      if (summaryResponse.ok) {
        const summaryData = (await summaryResponse.json()) as AssignmentStatusSummary;
        setStatusSummary(summaryData);
      } else {
        setStatusSummary(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load submissions.");
      setSubmissions([]);
      setStatusSummary(null);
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

  useEffect(() => {
    if (!selectedAssignment) return;
    const refreshOnFocus = () => {
      if (document.visibilityState === "visible") {
        void loadSubmissions(selectedAssignment);
      }
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadSubmissions(selectedAssignment);
      }
    }, 30000);
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, [selectedAssignment, loadSubmissions]);

  const resetAssignmentForm = useCallback(() => {
    setEditingAssignment(null);
    setTitle("");
    setBatchId("");
    setDescription("");
    setInstructions("");
    setDueAt("");
    setMaxMarks("100");
    setAllowLate(true);
    setAllowResubmissions(true);
    setQueuedAttachments([]);
    setSavedAttachments([]);
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
  }, []);

  const startEditDraft = (assignment: Assignment) => {
    setError("");
    setNotice("");
    setEditingAssignment(assignment);
    setTitle(assignment.title);
    setBatchId(assignment.batch_id);
    setDescription(assignment.description ?? "");
    setInstructions(assignment.instructions ?? "");
    setDueAt(toDatetimeLocalValue(assignment.due_at));
    setMaxMarks(String(assignment.max_marks ?? "100"));
    setAllowLate(Boolean(assignment.allow_late_submissions));
    setAllowResubmissions(Boolean(assignment.allow_resubmissions));
    setSavedAttachments(assignment.attachments ?? []);
    setQueuedAttachments([]);
    setShowCreateForm(true);
  };

  const handleAttachmentFilesSelected = (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const totalAfter = savedAttachments.length + queuedAttachments.length + files.length;
    if (totalAfter > MAX_ASSIGNMENT_FILES) {
      setError(`Maximum ${MAX_ASSIGNMENT_FILES} attachments are allowed per assignment.`);
      if (attachmentInputRef.current) attachmentInputRef.current.value = "";
      return;
    }

    const validToAdd: QueuedAttachment[] = [];
    for (const file of files) {
      const lower = file.name.toLowerCase();
      const hasValidExt = ALLOWED_ATTACHMENT_EXTENSIONS.some((ext) => lower.endsWith(ext));
      if (!hasValidExt) {
        setError(
          `${file.name}: Unsupported file type. Allowed formats: PDF, Word (.doc, .docx), Text (.txt), Excel (.xls, .xlsx), CSV (.csv), PowerPoint (.ppt, .pptx).`
        );
        if (attachmentInputRef.current) attachmentInputRef.current.value = "";
        return;
      }

      const mime = (file.type || "").split(";")[0].trim().toLowerCase();
      if (mime && !ALLOWED_ATTACHMENT_MIMES.has(mime)) {
        setError(`${file.name}: Unsupported MIME type (${mime}).`);
        if (attachmentInputRef.current) attachmentInputRef.current.value = "";
        return;
      }

      if (file.size === 0) {
        setError(`${file.name}: The selected file is empty.`);
        if (attachmentInputRef.current) attachmentInputRef.current.value = "";
        return;
      }

      if (file.size > MAX_ASSIGNMENT_FILE_BYTES) {
        setError(`${file.name}: File size must not exceed 10 MB.`);
        if (attachmentInputRef.current) attachmentInputRef.current.value = "";
        return;
      }

      validToAdd.push({
        localId: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        progress: 0,
        status: "queued",
      });
    }

    setError("");
    setQueuedAttachments((prev) => [...prev, ...validToAdd]);
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
  };

  const removeQueuedAttachment = (localId: string) => {
    setQueuedAttachments((prev) => prev.filter((item) => item.localId !== localId));
  };

  const removeSavedAttachment = async (assignmentId: string, attachmentId: string) => {
    setRemovingAttachmentId(attachmentId);
    setError("");
    try {
      const response = await fetch(
        `/api/work-submissions/assignments/${encodeURIComponent(assignmentId)}/attachments/${encodeURIComponent(attachmentId)}`,
        { method: "DELETE", cache: "no-store" }
      );
      await readResponse<{ message: string }>(response);
      setSavedAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
      setAssignments((prev) =>
        prev.map((a) =>
          a.id === assignmentId
            ? {
                ...a,
                attachments: (a.attachments ?? []).filter((item) => item.id !== attachmentId),
              }
            : a
        )
      );
      setNotice("Attachment removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove attachment.");
    } finally {
      setRemovingAttachmentId(null);
    }
  };

  const uploadQueuedAttachmentsWithProgress = (
    assignmentId: string,
    items: QueuedAttachment[]
  ): Promise<AssignmentAttachment[]> => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      items.forEach((item) => formData.append("files", item.file));

      setQueuedAttachments((prev) =>
        prev.map((item) => ({ ...item, status: "uploading", progress: 5, error: undefined }))
      );

      const xhr = new XMLHttpRequest();
      xhr.open(
        "POST",
        `/api/work-submissions/assignments/${encodeURIComponent(assignmentId)}/attachments`
      );

      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
        setQueuedAttachments((prev) =>
          prev.map((item) => ({ ...item, status: "uploading", progress: pct }))
        );
      };

      xhr.onload = () => {
        let parsed: { attachments?: AssignmentAttachment[]; detail?: string } = {};
        try {
          parsed = JSON.parse(xhr.responseText || "{}");
        } catch {
          parsed = {};
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          setQueuedAttachments((prev) =>
            prev.map((item) => ({ ...item, status: "uploaded", progress: 100 }))
          );
          resolve(Array.isArray(parsed.attachments) ? parsed.attachments : []);
        } else {
          const message =
            typeof parsed.detail === "string"
              ? parsed.detail
              : "Failed to upload assignment attachments.";
          setQueuedAttachments((prev) =>
            prev.map((item) => ({ ...item, status: "error", error: message }))
          );
          reject(new Error(message));
        }
      };

      xhr.onerror = () => {
        const message = "Network error while uploading attachments.";
        setQueuedAttachments((prev) =>
          prev.map((item) => ({ ...item, status: "error", error: message }))
        );
        reject(new Error(message));
      };

      xhr.send(formData);
    });
  };

  async function createAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    let savedRecord: Assignment | null = editingAssignment;
    try {
      if (editingAssignment) {
        const response = await fetch(
          `/api/work-submissions/assignments/${encodeURIComponent(editingAssignment.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: title.trim(),
              description: description.trim() || null,
              instructions: instructions.trim() || null,
              due_at: new Date(dueAt).toISOString(),
              max_marks: Number(maxMarks),
              allow_late_submissions: allowLate,
              allow_resubmissions: allowResubmissions,
            }),
          }
        );
        savedRecord = await readResponse<Assignment>(response);
      } else {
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
        savedRecord = await readResponse<Assignment>(response);
      }

      let uploadedAttachments: AssignmentAttachment[] = [];
      if (queuedAttachments.length > 0 && savedRecord) {
        uploadedAttachments = await uploadQueuedAttachmentsWithProgress(
          savedRecord.id,
          queuedAttachments
        );
      }

      const finalAssignment: Assignment = {
        ...savedRecord,
        attachments: [
          ...(savedRecord.attachments ?? savedAttachments),
          ...uploadedAttachments,
        ],
      };

      setAssignments((current) => {
        const exists = current.some((item) => item.id === finalAssignment.id);
        return exists
          ? current.map((item) => (item.id === finalAssignment.id ? finalAssignment : item))
          : [finalAssignment, ...current];
      });
      setSelectedAssignment(finalAssignment.id);
      const wasEditing = Boolean(editingAssignment);
      resetAssignmentForm();
      setShowCreateForm(false);
      setNotice(
        wasEditing
          ? "Draft assignment updated successfully."
          : "Assignment saved as draft. Publish it when it is ready for students."
      );
    } catch (err) {
      if (savedRecord && !editingAssignment) {
        // Assignment draft was created before attachment upload failed: keep it as draft in edit mode so user doesn't create a duplicate.
        const draftCopy: Assignment = {
          ...savedRecord,
          attachments: savedRecord.attachments ?? [],
        };
        setAssignments((current) =>
          current.some((item) => item.id === draftCopy.id)
            ? current
            : [draftCopy, ...current]
        );
        setEditingAssignment(draftCopy);
        setSavedAttachments(draftCopy.attachments ?? []);
        setSelectedAssignment(draftCopy.id);
      }
      setError(err instanceof Error ? err.message : "Unable to save assignment.");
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
            <button
              type="button"
              onClick={() => {
                if (showCreateForm) {
                  resetAssignmentForm();
                  setShowCreateForm(false);
                } else {
                  resetAssignmentForm();
                  setShowCreateForm(true);
                }
              }}
              className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
            >
              {showCreateForm ? "Close form" : "+ Create assignment"}
            </button>
          </div>

          {showCreateForm && (
            <form onSubmit={createAssignment} className="mt-6 grid gap-4 rounded-xl border border-blue-100 bg-blue-50/40 p-4 sm:grid-cols-2 sm:p-5">
              <div className="sm:col-span-2">
                <h3 className="font-bold">
                  {editingAssignment ? "Edit draft assignment" : "New assignment"}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {editingAssignment
                    ? "Update details or manage attachments for this draft assignment."
                    : "New assignments are saved as drafts. Publish them from the assignment list when ready."}
                </p>
              </div>
              <div><label className={labelClass} htmlFor="work-title">Assignment title *</label><input id="work-title" className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} placeholder="e.g. Python Practical 01" /></div>
              <div><label className={labelClass} htmlFor="work-batch">Assigned batch *</label><select id="work-batch" className={inputClass} value={batchId} onChange={(event) => setBatchId(event.target.value)} required disabled={Boolean(editingAssignment)}><option value="">Select your batch</option>{batches.map((batch) => <option key={batch.batch_id} value={batch.batch_id}>{batch.batch_name}{batch.batch_code ? ` (${batch.batch_code})` : ""}</option>)}</select>{batches.length === 0 && <p className="mt-1 text-xs text-amber-700">No currently active batches are assigned to you.</p>}</div>
              <div className="sm:col-span-2"><label className={labelClass} htmlFor="work-description">Description</label><textarea id="work-description" className={inputClass} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Briefly describe the work" /></div>
              <div className="sm:col-span-2"><label className={labelClass} htmlFor="work-instructions">Instructions</label><textarea id="work-instructions" className={inputClass} rows={3} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Explain what students need to submit" /></div>

              {/* ASSIGNMENT ATTACHMENTS */}
              <div className="sm:col-span-2">
                <label className={labelClass}>Assignment Attachments</label>
                <div
                  onDragOver={(event: DragEvent<HTMLDivElement>) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (!isDraggingAttachments) setIsDraggingAttachments(true);
                  }}
                  onDragLeave={(event: DragEvent<HTMLDivElement>) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setIsDraggingAttachments(false);
                  }}
                  onDrop={(event: DragEvent<HTMLDivElement>) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setIsDraggingAttachments(false);
                    handleAttachmentFilesSelected(event.dataTransfer.files);
                  }}
                  className={`rounded-xl border-2 border-dashed p-5 text-center transition ${
                    isDraggingAttachments
                      ? "border-blue-500 bg-blue-50"
                      : "border-slate-300 bg-white hover:border-blue-300"
                  }`}
                >
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <svg
                      className="h-6 w-6"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <path d="M12 18v-6" />
                      <path d="m9 15 3-3 3 3" />
                    </svg>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    Drag and drop files here or click to browse.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Attach learning materials, assignment questions, reference documents, or Excel files.
                  </p>
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.csv,.ppt,.pptx"
                    onChange={(event) => handleAttachmentFilesSelected(event.target.files)}
                    disabled={saving}
                    className="sr-only"
                    aria-label="Upload assignment attachment files"
                  />
                  <div className="mt-4">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => attachmentInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Upload Files
                    </button>
                  </div>
                  <p className="mt-2.5 text-[11px] text-slate-400">
                    PDF, Word (.doc, .docx), Text (.txt), Excel (.xls, .xlsx), CSV (.csv), PowerPoint (.ppt, .pptx) · Max 10 MB per file · Up to {MAX_ASSIGNMENT_FILES} files
                  </p>
                </div>

                {/* SAVED ATTACHMENTS WHEN EDITING A DRAFT */}
                {savedAttachments.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      Saved attachments ({savedAttachments.length})
                    </p>
                    {savedAttachments.map((att) => {
                      const meta = getFileExtMeta(att.original_filename);
                      return (
                        <div
                          key={att.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span
                              className={`rounded-md border px-2 py-1 text-[10px] font-bold ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-800">
                                {att.original_filename}
                              </p>
                              <p className="text-xs text-slate-500">
                                {meta.ext} · {formatFileSize(att.file_size)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                              Saved
                            </span>
                            {editingAssignment && (
                              <a
                                href={`/api/work-submissions/assignments/${encodeURIComponent(editingAssignment.id)}/attachments/${encodeURIComponent(att.id)}/download`}
                                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Download
                              </a>
                            )}
                            {editingAssignment && (
                              <button
                                type="button"
                                disabled={saving || removingAttachmentId === att.id}
                                onClick={() => void removeSavedAttachment(editingAssignment.id, att.id)}
                                className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                {removingAttachmentId === att.id ? "Removing..." : "Remove"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* QUEUED / UPLOADING ATTACHMENTS */}
                {queuedAttachments.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      Selected files ({queuedAttachments.length})
                    </p>
                    {queuedAttachments.map((item) => {
                      const meta = getFileExtMeta(item.file.name);
                      const statusLabel =
                        item.status === "uploading"
                          ? `Uploading ${item.progress}%`
                          : item.status === "uploaded"
                            ? "Uploaded"
                            : item.status === "error"
                              ? "Upload failed"
                              : "Ready to upload";
                      const statusTone =
                        item.status === "uploaded"
                          ? "bg-emerald-50 text-emerald-700"
                          : item.status === "uploading"
                            ? "bg-blue-50 text-blue-700"
                            : item.status === "error"
                              ? "bg-red-50 text-red-700"
                              : "bg-slate-100 text-slate-600";

                      return (
                        <div
                          key={item.localId}
                          className="rounded-lg border border-slate-200 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <span
                                className={`rounded-md border px-2 py-1 text-[10px] font-bold ${meta.badge}`}
                              >
                                {meta.label}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-slate-800">
                                  {item.file.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {meta.ext} · {formatFileSize(item.file.size)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusTone}`}>
                                {statusLabel}
                              </span>
                              <button
                                type="button"
                                disabled={saving || item.status === "uploading"}
                                onClick={() => removeQueuedAttachment(item.localId)}
                                className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          {(item.status === "uploading" || item.status === "uploaded") && (
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full transition-all duration-200 ${
                                  item.status === "uploaded" ? "bg-emerald-500" : "bg-blue-600"
                                }`}
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                          )}

                          {item.error && (
                            <p className="mt-1.5 text-xs text-red-600">{item.error}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div><label className={labelClass} htmlFor="work-due">Due date and time *</label><input id="work-due" type="datetime-local" className={inputClass} value={dueAt} onChange={(event) => setDueAt(event.target.value)} required /></div>
              <div><label className={labelClass} htmlFor="work-marks">Maximum marks *</label><input id="work-marks" type="number" min="0.01" step="0.01" className={inputClass} value={maxMarks} onChange={(event) => setMaxMarks(event.target.value)} required /></div>
              <div className="flex flex-wrap gap-5 sm:col-span-2"><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={allowLate} onChange={(event) => setAllowLate(event.target.checked)} className="h-4 w-4" /> Allow late submissions</label><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={allowResubmissions} onChange={(event) => setAllowResubmissions(event.target.checked)} className="h-4 w-4" /> Allow resubmissions</label></div>
              <div className="flex flex-wrap gap-2 sm:col-span-2"><button type="submit" disabled={saving || batches.length === 0} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Saving..." : editingAssignment ? "Update draft" : "Save as draft"}</button><button type="button" onClick={() => { resetAssignmentForm(); setShowCreateForm(false); }} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700">Cancel</button></div>
            </form>
          )}

          {loading ? <p className="py-10 text-center text-sm text-slate-500">Loading Daily Work...</p> : assignments.length === 0 ? <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-10 text-center"><h3 className="font-semibold">No assignments yet</h3><p className="mt-1 text-sm text-slate-500">Create your first assignment for one of your assigned batches.</p></div> : (
            <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Assignment</th><th className="px-4 py-3">Due date</th><th className="px-4 py-3">Max marks</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{assignments.map((assignment) => { const batch = batches.find((item) => item.batch_id === assignment.batch_id); const attCount = assignment.attachments?.length ?? 0; return <tr key={assignment.id} className={selectedAssignment === assignment.id ? "bg-blue-50/60" : "hover:bg-slate-50"}><td className="px-4 py-4"><button type="button" onClick={() => setSelectedAssignment(assignment.id)} className="text-left font-semibold text-blue-700 hover:underline">{assignment.title}</button><p className="mt-1 text-xs text-slate-500">{batch?.batch_name ?? "Assigned batch"}{batch?.batch_code ? ` · ${batch.batch_code}` : ""}{attCount > 0 ? ` · ${attCount} ${attCount === 1 ? "attachment" : "attachments"}` : ""}</p></td><td className="px-4 py-4 text-xs text-slate-600">{formatDate(assignment.due_at)}</td><td className="px-4 py-4">{assignment.max_marks}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(assignment.status)}`}>{assignment.status}</span></td><td className="px-4 py-4"><div className="flex flex-wrap gap-2">{assignment.status === "DRAFT" && <button type="button" disabled={saving} onClick={() => startEditDraft(assignment)} className="text-xs font-semibold text-slate-700 hover:underline">Edit draft</button>}{assignment.status === "DRAFT" && <button type="button" disabled={saving} onClick={() => void changeAssignmentStatus(assignment, "PUBLISHED")} className="text-xs font-semibold text-emerald-700 hover:underline">Publish</button>}{assignment.status === "PUBLISHED" && <button type="button" disabled={saving} onClick={() => void changeAssignmentStatus(assignment, "CLOSED")} className="text-xs font-semibold text-amber-700 hover:underline">Close</button>}<button type="button" onClick={() => setSelectedAssignment(assignment.id)} className="text-xs font-semibold text-blue-700 hover:underline">View submissions</button></div></td></tr>; })}</tbody></table></div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Student submissions</h2>
              <p className="mt-1 text-xs text-slate-500">
                Track student submission status, review attempts, and evaluate work.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select assignment"
                className={`${inputClass} max-w-md`}
                value={selectedAssignment}
                onChange={(event) => setSelectedAssignment(event.target.value)}
              >
                <option value="">Select assignment</option>
                {assignments.map((assignment) => (
                  <option key={assignment.id} value={assignment.id}>
                    {assignment.title}
                  </option>
                ))}
              </select>
              {selectedAssignment && (
                <button
                  type="button"
                  disabled={loadingSubmissions}
                  onClick={() => void loadSubmissions(selectedAssignment)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {loadingSubmissions ? "Refreshing..." : "Refresh"}
                </button>
              )}
            </div>
          </div>

          {selectedAssignment && statusSummary && (
            <div className="mt-5 space-y-5">
              {/* ASSIGNMENT SUBMISSION SUMMARY COUNTS */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">
                    Total students assigned
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {statusSummary.total_students_assigned}
                  </p>
                </div>
                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5">
                  <p className="text-xs font-medium text-blue-700">
                    Students submitted
                  </p>
                  <p className="mt-1 text-2xl font-bold text-blue-900">
                    {statusSummary.submitted_students_count}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">
                    Not submitted
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-700">
                    {statusSummary.not_submitted_students_count}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3.5">
                  <p className="text-xs font-medium text-amber-700">
                    Pending evaluation
                  </p>
                  <p className="mt-1 text-2xl font-bold text-amber-900">
                    {statusSummary.pending_evaluation_count}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5">
                  <p className="text-xs font-medium text-emerald-700">
                    Evaluated submissions
                  </p>
                  <p className="mt-1 text-2xl font-bold text-emerald-900">
                    {statusSummary.evaluated_submissions_count}
                  </p>
                </div>
              </div>

              {/* STUDENT SUBMISSION STATUS ROSTER */}
              {statusSummary.students.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    Student submission status
                  </h3>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[960px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Student</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Submitted</th>
                          <th className="px-4 py-3">Attempt</th>
                          <th className="px-4 py-3">Written answer</th>
                          <th className="px-4 py-3">Submitted files</th>
                          <th className="px-4 py-3">Evaluation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {statusSummary.students.map((stu) => {
                          const matchingSubmission = stu.latest_submission_id
                            ? submissions.find((s) => s.id === stu.latest_submission_id)
                            : undefined;
                          return (
                            <tr key={stu.student_id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 align-top">
                                <div className="flex items-center gap-2.5">
                                  <UserAvatar
                                    src={stu.student_profile_pic_url ?? stu.profile_pic_url ?? stu.profile_photo_url}
                                    name={stu.student_name}
                                    size="sm"
                                    fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                                  />
                                  <div>
                                    <p className="font-semibold text-slate-900">
                                      {stu.student_name}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      {stu.student_code}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 align-top">
                                <span
                                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(
                                    stu.submission_status
                                  )}`}
                                >
                                  {stu.submission_status === "NOT_SUBMITTED"
                                    ? "NOT SUBMITTED"
                                    : stu.submission_status}
                                </span>
                              </td>
                              <td className="px-4 py-3 align-top text-xs text-slate-600">
                                {stu.submitted_at ? formatDate(stu.submitted_at) : "—"}
                                {stu.is_late && (
                                  <span className="mt-1 block font-semibold text-amber-700">
                                    Late
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 align-top text-xs">
                                {stu.attempt_number ? `#${stu.attempt_number}` : "—"}
                              </td>
                              <td className="max-w-[220px] px-4 py-3 align-top text-xs text-slate-600">
                                {stu.submission_text ? (
                                  <p className="line-clamp-2 whitespace-pre-wrap">
                                    {stu.submission_text}
                                  </p>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="px-4 py-3 align-top text-xs">
                                {stu.attachments.length === 0 ? (
                                  <span className="text-slate-400">—</span>
                                ) : (
                                  <div className="space-y-1">
                                    {stu.attachments.map((att) => (
                                      <a
                                        key={att.id}
                                        href={`/api/work-submissions/submissions/${encodeURIComponent(
                                          stu.latest_submission_id || ""
                                        )}/attachments/${encodeURIComponent(att.id)}/download`}
                                        className="block truncate font-medium text-blue-700 hover:underline"
                                      >
                                        {att.original_filename}
                                      </a>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 align-top text-xs">
                                <p className="font-semibold text-slate-700">
                                  {stu.evaluation_status}
                                </p>
                                {stu.marks_obtained != null && (
                                  <p className="text-emerald-700">
                                    {stu.marks_obtained} / {selectedAssignmentData?.max_marks ?? "—"}
                                  </p>
                                )}
                                {matchingSubmission && (
                                  <button
                                    type="button"
                                    onClick={() => void openEvaluation(matchingSubmission)}
                                    className="mt-1 font-semibold text-blue-700 hover:underline"
                                  >
                                    Review / Evaluate
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {!selectedAssignment ? <p className="py-10 text-center text-sm text-slate-500">Choose an assignment to view submissions.</p> : loadingSubmissions ? <p className="py-10 text-center text-sm text-slate-500">Loading submissions...</p> : submissions.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">No submissions received for this assignment yet.</p> : (
            <div className="mt-5">
              <h3 className="mb-2 text-sm font-bold text-slate-800">All submission attempts</h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Attempt</th><th className="px-4 py-3">Submitted</th><th className="px-4 py-3">Timing</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Marks</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{submissions.map((submission) => <tr key={submission.id} className="hover:bg-slate-50"><td className="px-4 py-4"><div className="flex items-center gap-2.5"><UserAvatar src={submission.student?.profile_pic_url ?? submission.student?.profile_photo_url} name={submission.student?.user?.full_name ?? "Student"} size="sm" fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white" /><div><p className="font-semibold">{submission.student?.user?.full_name ?? "Student"}</p><p className="mt-1 text-xs text-slate-500">{submission.student?.student_code ?? submission.student_id}</p></div></div></td><td className="px-4 py-4">#{submission.attempt_number}</td><td className="px-4 py-4 text-xs text-slate-600">{formatDate(submission.submitted_at)}</td><td className="px-4 py-4">{submission.is_late ? <span className="font-semibold text-amber-700">Late</span> : <span className="text-emerald-700">On time</span>}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(submission.status)}`}>{submission.status}</span></td><td className="px-4 py-4">{submission.marks_obtained ?? "—"} / {selectedAssignmentData?.max_marks ?? "—"}</td><td className="px-4 py-4"><button type="button" onClick={() => void openEvaluation(submission)} className="text-xs font-semibold text-blue-700 hover:underline">Review / Evaluate</button></td></tr>)}</tbody></table></div>
            </div>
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
