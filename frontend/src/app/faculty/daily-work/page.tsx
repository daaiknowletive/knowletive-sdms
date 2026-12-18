"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import { UserAvatar } from "@/components/common/UserAvatar";
import SubmissionPdfPreviewModal, {
  type PreviewPdfAttachment,
} from "@/components/daily-work/SubmissionPdfPreviewModal";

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
  submission_status:
    | "NOT_SUBMITTED"
    | "SUBMITTED"
    | "EVALUATED"
    | "RETURNED"
    | string;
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
  pagination?: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
  };
};

type SubmissionFilter =
  | "ALL"
  | "SUBMITTED"
  | "PENDING_EVALUATION"
  | "EVALUATED"
  | "LATE";

type EvaluationDraft = {
  marks: string;
  feedback: string;
  status: "EVALUATED" | "RETURNED";
};

type PendingDiscardAction =
  | { type: "switch-assignment"; assignmentId: string }
  | { type: "refresh-submissions" }
  | { type: "discard-single"; submissionId: string };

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
    return {
      ext: ".pdf",
      label: "PDF",
      badge: "bg-red-50 text-red-700 border-red-200",
    };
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
    return {
      ext: ".txt",
      label: "TXT",
      badge: "bg-slate-100 text-slate-700 border-slate-200",
    };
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
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getSubmissionBaseline(submission: Submission): EvaluationDraft {
  return {
    marks:
      submission.marks_obtained == null
        ? ""
        : String(submission.marks_obtained),
    feedback: submission.feedback ?? "",
    status: submission.status === "RETURNED" ? "RETURNED" : "EVALUATED",
  };
}

function isDraftModified(
  submission: Submission,
  draft?: EvaluationDraft
): boolean {
  if (!draft) return false;
  const baseline = getSubmissionBaseline(submission);
  return (
    draft.marks !== baseline.marks ||
    draft.feedback !== baseline.feedback ||
    draft.status !== baseline.status
  );
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "mb-1.5 block text-xs font-semibold text-slate-600";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function statusClass(status: string) {
  if (status === "PUBLISHED" || status === "EVALUATED")
    return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70";
  if (status === "DRAFT" || status === "SUBMITTED")
    return "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70";
  if (status === "RETURNED")
    return "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70";
  return "bg-slate-100 text-slate-600 ring-1 ring-slate-200";
}

function evaluationStatusLabel(status: Submission["status"]) {
  if (status === "EVALUATED") return "Evaluated";
  if (status === "RETURNED") return "Returned";
  return "Pending Eval";
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail =
      data && typeof data.detail === "string"
        ? data.detail
        : "The request could not be completed.";
    throw new Error(detail);
  }
  return data as T;
}

export default function FacultyDailyWorkPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<string>("");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [statusSummary, setStatusSummary] =
    useState<AssignmentStatusSummary | null>(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>("");
  const [historyBySubmission, setHistoryBySubmission] = useState<
    Record<string, Evaluation[]>
  >({});
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Workspace navigation & filtering states
  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [submissionSearch, setSubmissionSearch] = useState("");
  const [submissionFilter, setSubmissionFilter] =
    useState<SubmissionFilter>("ALL");
  const [showNotSubmitted, setShowNotSubmitted] = useState(false);
  const [tabletLeftTab, setTabletLeftTab] = useState<
    "assignments" | "submissions"
  >("assignments");
  const [mobileStep, setMobileStep] = useState<1 | 2 | 3>(1);

  // Assignment Create / Edit Modal state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingAssignment, setEditingAssignment] =
    useState<Assignment | null>(null);
  const [title, setTitle] = useState("");
  const [batchId, setBatchId] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [allowLate, setAllowLate] = useState(true);
  const [allowResubmissions, setAllowResubmissions] = useState(true);
  const [queuedAttachments, setQueuedAttachments] = useState<
    QueuedAttachment[]
  >([]);
  const [savedAttachments, setSavedAttachments] = useState<
    AssignmentAttachment[]
  >([]);
  const [isDraggingAttachments, setIsDraggingAttachments] = useState(false);
  const [removingAttachmentId, setRemovingAttachmentId] = useState<
    string | null
  >(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  // Preserved per-submission evaluation drafts & PDF preview state
  const [draftsBySubmissionId, setDraftsBySubmissionId] = useState<
    Record<string, EvaluationDraft>
  >({});
  const [previewAttachmentId, setPreviewAttachmentId] = useState<string | null>(
    null
  );
  const [pendingDiscardAction, setPendingDiscardAction] =
    useState<PendingDiscardAction | null>(null);

  const selectedAssignmentRef = useRef(selectedAssignment);
  useEffect(() => {
    selectedAssignmentRef.current = selectedAssignment;
  }, [selectedAssignment]);

  const selectedAssignmentData = useMemo(
    () => assignments.find((item) => item.id === selectedAssignment) ?? null,
    [assignments, selectedAssignment]
  );

  const selectedSubmission = useMemo(
    () =>
      submissions.find((item) => item.id === selectedSubmissionId) ?? null,
    [submissions, selectedSubmissionId]
  );

  const dirtySubmissionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sub of submissions) {
      if (isDraftModified(sub, draftsBySubmissionId[sub.id])) {
        ids.add(sub.id);
      }
    }
    return ids;
  }, [submissions, draftsBySubmissionId]);

  const hasAnyDirtyDraft = dirtySubmissionIds.size > 0;

  // Warn before accidental browser navigation if unsaved evaluation edits exist
  useEffect(() => {
    if (!hasAnyDirtyDraft) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasAnyDirtyDraft]);

  const currentEvaluationValues = useMemo<EvaluationDraft>(() => {
    if (!selectedSubmission) {
      return { marks: "", feedback: "", status: "EVALUATED" };
    }
    return (
      draftsBySubmissionId[selectedSubmission.id] ??
      getSubmissionBaseline(selectedSubmission)
    );
  }, [selectedSubmission, draftsBySubmissionId]);

  const isCurrentSubmissionDirty = Boolean(
    selectedSubmission && dirtySubmissionIds.has(selectedSubmission.id)
  );

  const updateCurrentDraft = useCallback(
    (patch: Partial<EvaluationDraft>) => {
      if (!selectedSubmission) return;
      setDraftsBySubmissionId((prev) => {
        const current =
          prev[selectedSubmission.id] ??
          getSubmissionBaseline(selectedSubmission);
        const next: EvaluationDraft = { ...current, ...patch };
        if (!isDraftModified(selectedSubmission, next)) {
          const rest = { ...prev };
          delete rest[selectedSubmission.id];
          return rest;
        }
        return {
          ...prev,
          [selectedSubmission.id]: next,
        };
      });
    },
    [selectedSubmission]
  );

  const previewAttachments = useMemo<PreviewPdfAttachment[]>(() => {
    if (!selectedSubmission?.attachments?.length) return [];
    return selectedSubmission.attachments.map((attachment) => ({
      id: attachment.id,
      original_filename: attachment.original_filename,
      file_size: attachment.file_size,
      downloadUrl: `/api/work-submissions/submissions/${encodeURIComponent(
        selectedSubmission.id
      )}/attachments/${encodeURIComponent(attachment.id)}/download`,
    }));
  }, [selectedSubmission]);

  const fetchInitialDataAsync = useCallback(async () => {
    try {
      const [batchResponse, assignmentResponse] = await Promise.all([
        fetch("/api/faculty/me/assignments", { cache: "no-store" }),
        fetch("/api/work-submissions/assignments?page=1&page_size=100", {
          cache: "no-store",
        }),
      ]);
      const [batchData, assignmentData] = await Promise.all([
        readResponse<Batch[]>(batchResponse),
        readResponse<Paginated<Assignment>>(assignmentResponse),
      ]);
      const nextBatches = Array.isArray(batchData) ? batchData : [];
      const nextAssignments = Array.isArray(assignmentData.items)
        ? assignmentData.items
        : [];
      setBatches(nextBatches);
      setAssignments(nextAssignments);

      if (!selectedAssignmentRef.current && nextAssignments.length > 0) {
        const preferred =
          nextAssignments.find((item) => item.status === "PUBLISHED") ??
          nextAssignments[0];
        setSelectedAssignment(preferred.id);
      }
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Daily Work data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSubmissionsAsync = useCallback(async (assignmentId: string) => {
    if (!assignmentId) {
      setSubmissions([]);
      setStatusSummary(null);
      setLoadingSubmissions(false);
      return;
    }

    try {
      const [subsResponse, summaryResponse] = await Promise.all([
        fetch(
          `/api/work-submissions/submissions?assignment_id=${encodeURIComponent(
            assignmentId
          )}&page=1&page_size=100`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/work-submissions/assignments/${encodeURIComponent(
            assignmentId
          )}/status-summary`,
          { cache: "no-store" }
        ),
      ]);
      const subsData = await readResponse<Paginated<Submission>>(subsResponse);
      if (selectedAssignmentRef.current !== assignmentId) return;

      const items = Array.isArray(subsData.items) ? subsData.items : [];
      setSubmissions(items);
      if (summaryResponse.ok) {
        const summaryData =
          (await summaryResponse.json()) as AssignmentStatusSummary;
        if (selectedAssignmentRef.current === assignmentId) {
          setStatusSummary(summaryData);
        }
      } else {
        setStatusSummary(null);
      }
      setError("");
    } catch (err) {
      if (selectedAssignmentRef.current !== assignmentId) return;
      setError(
        err instanceof Error ? err.message : "Unable to load submissions."
      );
      setSubmissions([]);
      setStatusSummary(null);
    } finally {
      if (selectedAssignmentRef.current === assignmentId) {
        setLoadingSubmissions(false);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      await Promise.resolve();
      if (!cancelled) {
        await fetchInitialDataAsync();
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [fetchInitialDataAsync]);

  useEffect(() => {
    if (!selectedAssignment) return;
    let cancelled = false;
    const loadForAssignment = async () => {
      await Promise.resolve();
      if (!cancelled) {
        setLoadingSubmissions(true);
        await fetchSubmissionsAsync(selectedAssignment);
      }
    };
    void loadForAssignment();

    const refreshOnFocus = () => {
      if (document.visibilityState === "visible") {
        void fetchSubmissionsAsync(selectedAssignment);
      }
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchSubmissionsAsync(selectedAssignment);
      }
    }, 30000);
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, [selectedAssignment, fetchSubmissionsAsync]);

  const loadEvaluationHistory = useCallback(async (submissionId: string) => {
    setLoadingHistory(true);
    try {
      const response = await fetch(
        `/api/work-submissions/submissions/${encodeURIComponent(
          submissionId
        )}/evaluations`,
        { cache: "no-store" }
      );
      const data = await readResponse<Evaluation[]>(response);
      setHistoryBySubmission((prev) => ({
        ...prev,
        [submissionId]: Array.isArray(data) ? data : [],
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load evaluation history."
      );
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const selectSubmissionForEvaluation = useCallback(
    (submission: Submission) => {
      setSelectedSubmissionId(submission.id);
      setPreviewAttachmentId(null);
      setError("");
      setMobileStep(3);
      if (!historyBySubmission[submission.id]) {
        void loadEvaluationHistory(submission.id);
      }
    },
    [historyBySubmission, loadEvaluationHistory]
  );

  const performSwitchAssignment = useCallback((nextAssignmentId: string) => {
    setDraftsBySubmissionId({});
    setSelectedSubmissionId("");
    setPreviewAttachmentId(null);
    setSubmissions([]);
    setStatusSummary(null);
    setSubmissionSearch("");
    setSubmissionFilter("ALL");
    setShowNotSubmitted(false);
    setError("");
    setLoadingSubmissions(true);
    setSelectedAssignment(nextAssignmentId);
    setTabletLeftTab("submissions");
    setMobileStep(2);
  }, []);

  const requestSelectAssignment = useCallback(
    (assignmentId: string) => {
      if (assignmentId === selectedAssignment) {
        setTabletLeftTab("submissions");
        setMobileStep(2);
        return;
      }
      if (hasAnyDirtyDraft) {
        setPendingDiscardAction({
          type: "switch-assignment",
          assignmentId,
        });
        return;
      }
      performSwitchAssignment(assignmentId);
    },
    [selectedAssignment, hasAnyDirtyDraft, performSwitchAssignment]
  );

  const handleManualRefreshSubmissions = useCallback(() => {
    if (!selectedAssignment) return;
    if (hasAnyDirtyDraft) {
      setPendingDiscardAction({ type: "refresh-submissions" });
      return;
    }
    setLoadingSubmissions(true);
    void fetchSubmissionsAsync(selectedAssignment);
  }, [selectedAssignment, hasAnyDirtyDraft, fetchSubmissionsAsync]);

  const confirmPendingDiscardAction = useCallback(() => {
    const action = pendingDiscardAction;
    setPendingDiscardAction(null);
    if (!action) return;

    if (action.type === "switch-assignment") {
      performSwitchAssignment(action.assignmentId);
      return;
    }
    if (action.type === "refresh-submissions") {
      setDraftsBySubmissionId({});
      if (selectedAssignment) {
        setLoadingSubmissions(true);
        void fetchSubmissionsAsync(selectedAssignment);
      }
      return;
    }
    if (action.type === "discard-single") {
      setDraftsBySubmissionId((prev) => {
        const rest = { ...prev };
        delete rest[action.submissionId];
        return rest;
      });
    }
  }, [
    pendingDiscardAction,
    performSwitchAssignment,
    selectedAssignment,
    fetchSubmissionsAsync,
  ]);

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

  const handleAttachmentFilesSelected = (
    fileList: FileList | File[] | null
  ) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const totalAfter =
      savedAttachments.length + queuedAttachments.length + files.length;
    if (totalAfter > MAX_ASSIGNMENT_FILES) {
      setError(
        `Maximum ${MAX_ASSIGNMENT_FILES} attachments are allowed per assignment.`
      );
      if (attachmentInputRef.current) attachmentInputRef.current.value = "";
      return;
    }

    const validToAdd: QueuedAttachment[] = [];
    for (const file of files) {
      const lower = file.name.toLowerCase();
      const hasValidExt = ALLOWED_ATTACHMENT_EXTENSIONS.some((ext) =>
        lower.endsWith(ext)
      );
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
        localId: `${file.name}-${file.lastModified}-${Math.random()
          .toString(36)
          .slice(2)}`,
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
    setQueuedAttachments((prev) =>
      prev.filter((item) => item.localId !== localId)
    );
  };

  const removeSavedAttachment = async (
    assignmentId: string,
    attachmentId: string
  ) => {
    setRemovingAttachmentId(attachmentId);
    setError("");
    try {
      const response = await fetch(
        `/api/work-submissions/assignments/${encodeURIComponent(
          assignmentId
        )}/attachments/${encodeURIComponent(attachmentId)}`,
        { method: "DELETE", cache: "no-store" }
      );
      await readResponse<{ message: string }>(response);
      setSavedAttachments((prev) =>
        prev.filter((item) => item.id !== attachmentId)
      );
      setAssignments((prev) =>
        prev.map((a) =>
          a.id === assignmentId
            ? {
                ...a,
                attachments: (a.attachments ?? []).filter(
                  (item) => item.id !== attachmentId
                ),
              }
            : a
        )
      );
      setNotice("Attachment removed.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove attachment."
      );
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
        prev.map((item) => ({
          ...item,
          status: "uploading",
          progress: 5,
          error: undefined,
        }))
      );

      const xhr = new XMLHttpRequest();
      xhr.open(
        "POST",
        `/api/work-submissions/assignments/${encodeURIComponent(
          assignmentId
        )}/attachments`
      );

      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        const pct = Math.min(
          99,
          Math.max(5, Math.round((event.loaded / event.total) * 100))
        );
        setQueuedAttachments((prev) =>
          prev.map((item) => ({ ...item, status: "uploading", progress: pct }))
        );
      };

      xhr.onload = () => {
        let parsed: {
          attachments?: AssignmentAttachment[];
          detail?: string;
        } = {};
        try {
          parsed = JSON.parse(xhr.responseText || "{}");
        } catch {
          parsed = {};
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          setQueuedAttachments((prev) =>
            prev.map((item) => ({
              ...item,
              status: "uploaded",
              progress: 100,
            }))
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
          `/api/work-submissions/assignments/${encodeURIComponent(
            editingAssignment.id
          )}`,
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
          ? current.map((item) =>
              item.id === finalAssignment.id ? finalAssignment : item
            )
          : [finalAssignment, ...current];
      });
      if (!selectedAssignment) {
        setSelectedAssignment(finalAssignment.id);
      }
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
      setError(
        err instanceof Error ? err.message : "Unable to save assignment."
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeAssignmentStatus(
    assignment: Assignment,
    status: "PUBLISHED" | "CLOSED"
  ) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/work-submissions/assignments/${encodeURIComponent(
          assignment.id
        )}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      await readResponse<Assignment>(response);
      setNotice(`Assignment status changed to ${status}.`);
      await fetchInitialDataAsync();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update assignment status."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveEvaluation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSubmission || !selectedAssignmentData) return;

    const marks = Number(currentEvaluationValues.marks);
    if (
      !currentEvaluationValues.marks.trim() ||
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > Number(selectedAssignmentData.max_marks)
    ) {
      setError(
        `Enter marks between 0 and ${selectedAssignmentData.max_marks}.`
      );
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    const targetSubmissionId = selectedSubmission.id;

    try {
      const response = await fetch(
        `/api/work-submissions/submissions/${encodeURIComponent(
          targetSubmissionId
        )}/evaluate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            marks_obtained: marks,
            feedback: currentEvaluationValues.feedback.trim() || null,
            status: currentEvaluationValues.status,
          }),
        }
      );
      const updatedSubmission = await readResponse<Submission>(response);

      // Immediately update submissions list + remove dirty draft while preserving context
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === targetSubmissionId
            ? { ...item, ...updatedSubmission, student: item.student, attachments: item.attachments }
            : item
        )
      );
      setDraftsBySubmissionId((prev) => {
        const rest = { ...prev };
        delete rest[targetSubmissionId];
        return rest;
      });

      setNotice(
        `Evaluation saved for ${
          selectedSubmission.student?.user?.full_name ?? "student"
        } (Attempt #${selectedSubmission.attempt_number}).`
      );

      // Refresh evaluation history and summary counts without resetting selected submission
      await Promise.all([
        loadEvaluationHistory(targetSubmissionId),
        fetchSubmissionsAsync(selectedAssignment),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save evaluation."
      );
    } finally {
      setSaving(false);
    }
  }

  // Filtered assignment list
  const filteredAssignments = useMemo(() => {
    const term = assignmentSearch.trim().toLowerCase();
    if (!term) return assignments;
    return assignments.filter((item) => {
      const batch = batches.find((b) => b.batch_id === item.batch_id);
      return (
        item.title.toLowerCase().includes(term) ||
        (batch?.batch_name ?? "").toLowerCase().includes(term) ||
        (batch?.batch_code ?? "").toLowerCase().includes(term) ||
        item.status.toLowerCase().includes(term)
      );
    });
  }, [assignments, batches, assignmentSearch]);

  // Avatar lookup from statusSummary for richer student cards
  const studentRosterById = useMemo(() => {
    const map = new Map<string, AssignmentStudentStatus>();
    if (statusSummary?.students) {
      for (const stu of statusSummary.students) {
        map.set(stu.student_id, stu);
      }
    }
    return map;
  }, [statusSummary]);

  const submissionCounts = useMemo(() => {
    return {
      all: submissions.length,
      submitted: submissions.length,
      pending: submissions.filter((s) => s.status === "SUBMITTED").length,
      evaluated: submissions.filter(
        (s) => s.status === "EVALUATED" || s.status === "RETURNED"
      ).length,
      late: submissions.filter((s) => s.is_late).length,
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const term = submissionSearch.trim().toLowerCase();
    return submissions.filter((sub) => {
      if (
        submissionFilter === "PENDING_EVALUATION" &&
        sub.status !== "SUBMITTED"
      ) {
        return false;
      }
      if (
        submissionFilter === "EVALUATED" &&
        sub.status !== "EVALUATED" &&
        sub.status !== "RETURNED"
      ) {
        return false;
      }
      if (submissionFilter === "LATE" && !sub.is_late) {
        return false;
      }

      if (!term) return true;
      const rosterStu = studentRosterById.get(sub.student_id);
      const name = (
        sub.student?.user?.full_name ??
        rosterStu?.student_name ??
        ""
      ).toLowerCase();
      const code = (
        sub.student?.student_code ??
        rosterStu?.student_code ??
        ""
      ).toLowerCase();
      return name.includes(term) || code.includes(term);
    });
  }, [submissions, submissionFilter, submissionSearch, studentRosterById]);

  const notSubmittedStudents = useMemo(() => {
    if (!statusSummary?.students) return [];
    const term = submissionSearch.trim().toLowerCase();
    return statusSummary.students.filter((stu) => {
      if (stu.submission_status !== "NOT_SUBMITTED") return false;
      if (!term) return true;
      return (
        stu.student_name.toLowerCase().includes(term) ||
        stu.student_code.toLowerCase().includes(term)
      );
    });
  }, [statusSummary, submissionSearch]);

  const nextPendingSubmission = useMemo(() => {
    return (
      submissions.find(
        (item) =>
          item.id !== selectedSubmissionId && item.status === "SUBMITTED"
      ) ?? null
    );
  }, [submissions, selectedSubmissionId]);

  const currentHistory = selectedSubmission
    ? historyBySubmission[selectedSubmission.id] ?? []
    : [];

  return (
    <main className="flex min-h-screen flex-col bg-[#f4f7fc] text-[#17243a] lg:h-dvh lg:overflow-hidden">
      {/* HEADER + COMPACT DASHBOARD STATISTICS */}
      <header className="shrink-0 border-b border-slate-200/90 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500">
              Knowletive / Faculty Portal
            </p>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Daily Work Submissions
              </h1>
              <span className="hidden text-xs text-slate-500 sm:inline">
                Evaluate student attempts, preview PDFs, and record marks side by side.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* Compact KPI Strip */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-sky-200 bg-sky-50/85 px-3 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700">
                  Assigned batches
                </p>
                <p className="text-base font-bold text-sky-950">
                  {batches.length}
                </p>
              </div>
              <div className="rounded-xl border border-violet-200 bg-violet-50/85 px-3 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                  Total assignments
                </p>
                <p className="text-base font-bold text-violet-950">
                  {assignments.length}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/85 px-3 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  Selected submissions
                </p>
                <p className="text-base font-bold text-emerald-950">
                  {submissions.length}
                </p>
              </div>
            </div>

            <Link
              href="/faculty/dashboard"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700 sm:text-sm"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* ALERTS & STEP NAVIGATION BAR */}
      <div className="mx-auto flex w-full max-w-[1680px] min-h-0 flex-1 flex-col gap-3 px-4 py-3 sm:px-6">
        {(error || notice) && (
          <div className="shrink-0 space-y-2">
            {error && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 sm:text-sm"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError("")}
                  className="shrink-0 font-bold text-red-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}
            {notice && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 sm:text-sm"
              >
                <span>{notice}</span>
                <button
                  type="button"
                  onClick={() => setNotice("")}
                  className="shrink-0 font-bold text-emerald-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}

        {/* MOBILE STEP SWITCHER (< md) */}
        <nav
          aria-label="Evaluation steps"
          className="grid shrink-0 grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1 md:hidden"
        >
          <button
            type="button"
            onClick={() => setMobileStep(1)}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
              mobileStep === 1
                ? "bg-blue-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            1. Assignments ({assignments.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileStep(2)}
            disabled={!selectedAssignment}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              mobileStep === 2
                ? "bg-blue-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            2. Submissions ({submissions.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileStep(3)}
            disabled={!selectedSubmission}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              mobileStep === 3
                ? "bg-blue-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            3. Evaluate {hasAnyDirtyDraft ? "•" : ""}
          </button>
        </nav>

        {/* TABLET PANEL SWITCHER (md to lg) */}
        <div className="hidden shrink-0 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 md:flex lg:hidden">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setTabletLeftTab("assignments")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tabletLeftTab === "assignments"
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Assignments ({assignments.length})
            </button>
            <button
              type="button"
              onClick={() => setTabletLeftTab("submissions")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tabletLeftTab === "submissions"
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Student Submissions ({submissions.length})
            </button>
          </div>
          {selectedAssignmentData && (
            <span className="truncate text-xs font-semibold text-slate-600">
              Selected: {selectedAssignmentData.title}
            </span>
          )}
        </div>

        {/* 3-COLUMN EVALUATION WORKSPACE */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-[minmax(0,44fr)_minmax(0,56fr)] lg:grid-cols-[minmax(0,25fr)_minmax(0,35fr)_minmax(0,40fr)]">
          {/* LEFT PANEL (25%): ASSIGNMENTS */}
          <section
            aria-label="Assignments list"
            className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-t-4 border-sky-200/90 border-t-sky-500 bg-sky-50/40 shadow-sm ${
              mobileStep === 1 ? "flex" : "hidden"
            } ${
              tabletLeftTab === "assignments" ? "md:flex" : "md:hidden"
            } lg:flex`}
          >
            <div className="shrink-0 border-b border-sky-100 bg-sky-50/85 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">
                      Assignments
                    </h2>
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                      {assignments.length}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    Click an assignment to load submissions
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    resetAssignmentForm();
                    setShowCreateForm(true);
                  }}
                  className="shrink-0 rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-800"
                >
                  + Create
                </button>
              </div>

              {assignments.length > 0 && (
                <div className="mt-2.5">
                  <input
                    type="search"
                    value={assignmentSearch}
                    onChange={(event) => setAssignmentSearch(event.target.value)}
                    placeholder="Filter assignments or batch..."
                    aria-label="Filter assignments"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {loading ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-24 animate-pulse rounded-xl border border-slate-100 bg-slate-50"
                    />
                  ))}
                </div>
              ) : filteredAssignments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
                  <p className="text-sm font-semibold text-slate-700">
                    {assignments.length === 0
                      ? "No assignments yet"
                      : "No matching assignments"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {assignments.length === 0
                      ? "Create your first assignment for an assigned batch."
                      : "Try clearing the assignment filter."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAssignments.map((assignment) => {
                    const isSelected = selectedAssignment === assignment.id;
                    const batch = batches.find(
                      (item) => item.batch_id === assignment.batch_id
                    );
                    const attCount = assignment.attachments?.length ?? 0;

                    return (
                      <div
                        key={assignment.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => requestSelectAssignment(assignment.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            requestSelectAssignment(assignment.id);
                          }
                        }}
                        className={`cursor-pointer rounded-xl border p-3.5 transition ${
                          isSelected
                            ? "border-blue-500 bg-blue-50/70 ring-2 ring-blue-100"
                            : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="line-clamp-2 text-sm font-bold text-slate-900">
                            {assignment.title}
                          </h3>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusClass(
                              assignment.status
                            )}`}
                          >
                            {assignment.status}
                          </span>
                        </div>

                        <p className="mt-1 truncate text-xs text-slate-500">
                          {batch?.batch_name ?? "Assigned batch"}
                          {batch?.batch_code ? ` · ${batch.batch_code}` : ""}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span>Due: {formatDate(assignment.due_at)}</span>
                          <span className="font-semibold text-slate-800">
                            {assignment.max_marks} marks
                          </span>
                        </div>

                        {(assignment.status === "DRAFT" ||
                          assignment.status === "PUBLISHED" ||
                          attCount > 0) && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                            <span className="text-[11px] text-slate-400">
                              {attCount > 0
                                ? `${attCount} attachment${
                                    attCount > 1 ? "s" : ""
                                  }`
                                : ""}
                            </span>
                            <div
                              className="flex flex-wrap items-center gap-2"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {assignment.status === "DRAFT" && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => startEditDraft(assignment)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Edit draft
                                </button>
                              )}
                              {assignment.status === "DRAFT" && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    void changeAssignmentStatus(
                                      assignment,
                                      "PUBLISHED"
                                    )
                                  }
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  Publish
                                </button>
                              )}
                              {assignment.status === "PUBLISHED" && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    void changeAssignmentStatus(
                                      assignment,
                                      "CLOSED"
                                    )
                                  }
                                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                >
                                  Close
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* MIDDLE PANEL (35%): STUDENT SUBMISSIONS */}
          <section
            aria-label="Student submissions list"
            className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-t-4 border-violet-200/90 border-t-violet-500 bg-violet-50/35 shadow-sm ${
              mobileStep === 2 ? "flex" : "hidden"
            } ${
              tabletLeftTab === "submissions" ? "md:flex" : "md:hidden"
            } lg:flex`}
          >
            <div className="shrink-0 border-b border-violet-100 bg-violet-50/85 px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">
                      Student Submissions
                    </h2>
                    {selectedAssignment && (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800">
                        {submissions.length}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {selectedAssignmentData
                      ? `${selectedAssignmentData.title} · Max ${selectedAssignmentData.max_marks} marks`
                      : "Select an assignment on the left"}
                  </p>
                </div>

                {selectedAssignment && (
                  <button
                    type="button"
                    disabled={loadingSubmissions}
                    onClick={handleManualRefreshSubmissions}
                    className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    {loadingSubmissions ? "Refreshing..." : "Refresh"}
                  </button>
                )}
              </div>

              {selectedAssignment && (
                <div className="mt-2.5 space-y-2">
                  {statusSummary && (
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        Assigned: {statusSummary.total_students_assigned}
                      </span>
                      <span className="rounded-lg bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                        Submitted: {statusSummary.submitted_students_count}
                      </span>
                      <span className="rounded-lg bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                        Pending: {statusSummary.pending_evaluation_count}
                      </span>
                      <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        Evaluated: {statusSummary.evaluated_submissions_count}
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                        Not Submitted:{" "}
                        {statusSummary.not_submitted_students_count}
                      </span>
                    </div>
                  )}

                  <input
                    type="search"
                    value={submissionSearch}
                    onChange={(event) =>
                      setSubmissionSearch(event.target.value)
                    }
                    placeholder="Search student name or code..."
                    aria-label="Search student submissions"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        {
                          key: "ALL",
                          label: `All (${submissionCounts.all})`,
                        },
                        {
                          key: "SUBMITTED",
                          label: `Submitted (${submissionCounts.submitted})`,
                        },
                        {
                          key: "PENDING_EVALUATION",
                          label: `Pending Evaluation (${submissionCounts.pending})`,
                        },
                        {
                          key: "EVALUATED",
                          label: `Evaluated (${submissionCounts.evaluated})`,
                        },
                        {
                          key: "LATE",
                          label: `Late (${submissionCounts.late})`,
                        },
                      ] as const
                    ).map((pill) => {
                      const active = submissionFilter === pill.key;
                      return (
                        <button
                          key={pill.key}
                          type="button"
                          onClick={() => setSubmissionFilter(pill.key)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? "bg-blue-700 text-white shadow-sm"
                              : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                          }`}
                        >
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {!selectedAssignment ? (
                <div className="flex h-full min-h-[220px] items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-center">
                  <div>
                    <p className="text-sm font-semibold text-slate-700">
                      No assignment selected
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Choose an assignment in the left panel to review its
                      student submissions.
                    </p>
                  </div>
                </div>
              ) : loadingSubmissions && submissions.length === 0 ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-24 animate-pulse rounded-xl border border-slate-100 bg-slate-50"
                    />
                  ))}
                </div>
              ) : filteredSubmissions.length === 0 ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                      {submissions.length === 0
                        ? "No submissions received yet"
                        : "No submissions match your filter"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {submissions.length === 0
                        ? "Student attempts will appear here as soon as they submit."
                        : "Try switching back to All or clearing the student search."}
                    </p>
                  </div>

                  {submissionFilter === "ALL" &&
                    notSubmittedStudents.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <button
                          type="button"
                          onClick={() => setShowNotSubmitted((prev) => !prev)}
                          className="flex w-full items-center justify-between text-xs font-bold text-slate-700"
                        >
                          <span>
                            Not Submitted Students ({notSubmittedStudents.length})
                          </span>
                          <span className="text-blue-700">
                            {showNotSubmitted ? "Hide" : "Show"}
                          </span>
                        </button>
                        {showNotSubmitted && (
                          <ul className="mt-2.5 space-y-2">
                            {notSubmittedStudents.map((stu) => (
                              <li
                                key={stu.student_id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <UserAvatar
                                    src={
                                      stu.student_profile_pic_url ??
                                      stu.profile_pic_url ??
                                      stu.profile_photo_url
                                    }
                                    name={stu.student_name}
                                    size="xs"
                                    fallbackClassName="bg-slate-200 text-slate-700"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-slate-800">
                                      {stu.student_name}
                                    </p>
                                    <p className="truncate text-[11px] text-slate-400">
                                      {stu.student_code}
                                    </p>
                                  </div>
                                </div>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  NOT SUBMITTED
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredSubmissions.map((submission) => {
                    const isSelected = selectedSubmissionId === submission.id;
                    const rosterStu = studentRosterById.get(
                      submission.student_id
                    );
                    const studentName =
                      submission.student?.user?.full_name ??
                      rosterStu?.student_name ??
                      "Student";
                    const studentCode =
                      submission.student?.student_code ??
                      rosterStu?.student_code ??
                      submission.student_id;
                    const avatarSrc =
                      submission.student?.profile_photo_url ??
                      submission.student?.profile_pic_url ??
                      rosterStu?.student_profile_pic_url ??
                      rosterStu?.profile_pic_url ??
                      rosterStu?.profile_photo_url;
                    const isDirty = dirtySubmissionIds.has(submission.id);
                    const pdfCount = submission.attachments?.length ?? 0;

                    return (
                      <button
                        key={submission.id}
                        type="button"
                        onClick={() => selectSubmissionForEvaluation(submission)}
                        className={`block w-full rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? "border-blue-500 bg-blue-50/70 ring-2 ring-blue-100"
                            : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/70"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <UserAvatar
                              src={avatarSrc}
                              name={studentName}
                              size="sm"
                              fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-slate-900">
                                  {studentName}
                                </p>
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                  Attempt #{submission.attempt_number}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-slate-500">
                                {studentCode}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusClass(
                                submission.status
                              )}`}
                            >
                              {submission.status}
                            </span>
                            {isDirty && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Unsaved
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2 text-slate-500">
                            <span>{formatDate(submission.submitted_at)}</span>
                            {submission.is_late ? (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">
                                Late
                              </span>
                            ) : (
                              <span className="text-emerald-700">On time</span>
                            )}
                            {pdfCount > 0 && (
                              <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-700">
                                {pdfCount} PDF{pdfCount > 1 ? "s" : ""}
                              </span>
                            )}
                          </div>

                          <div className="text-right font-semibold">
                            <span className="text-slate-700">
                              {submission.marks_obtained != null
                                ? `${submission.marks_obtained} / ${
                                    selectedAssignmentData?.max_marks ?? "—"
                                  }`
                                : `— / ${
                                    selectedAssignmentData?.max_marks ?? "—"
                                  }`}
                            </span>
                            <span className="ml-1.5 text-[10px] font-medium text-slate-400">
                              · {evaluationStatusLabel(submission.status)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {submissionFilter === "ALL" &&
                    notSubmittedStudents.length > 0 && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <button
                          type="button"
                          onClick={() => setShowNotSubmitted((prev) => !prev)}
                          className="flex w-full items-center justify-between text-xs font-bold text-slate-700"
                        >
                          <span>
                            Not Yet Submitted ({notSubmittedStudents.length})
                          </span>
                          <span className="text-blue-700">
                            {showNotSubmitted ? "Hide" : "Show"}
                          </span>
                        </button>
                        {showNotSubmitted && (
                          <ul className="mt-2.5 space-y-2">
                            {notSubmittedStudents.map((stu) => (
                              <li
                                key={stu.student_id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <UserAvatar
                                    src={
                                      stu.student_profile_pic_url ??
                                      stu.profile_pic_url ??
                                      stu.profile_photo_url
                                    }
                                    name={stu.student_name}
                                    size="xs"
                                    fallbackClassName="bg-slate-200 text-slate-700"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-slate-800">
                                      {stu.student_name}
                                    </p>
                                    <p className="truncate text-[11px] text-slate-400">
                                      {stu.student_code}
                                    </p>
                                  </div>
                                </div>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  NOT SUBMITTED
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT PANEL (40%): EVALUATE SUBMISSION */}
          <section
            aria-label="Evaluate selected submission"
            className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-t-4 border-emerald-200/90 border-t-emerald-500 bg-emerald-50/30 shadow-sm ${
              mobileStep === 3 ? "flex" : "hidden"
            } md:flex`}
          >
            <div className="shrink-0 border-b border-emerald-100 bg-emerald-50/85 px-4 py-3">
              {selectedSubmission ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar
                      src={
                        selectedSubmission.student?.profile_photo_url ??
                        selectedSubmission.student?.profile_pic_url ??
                        studentRosterById.get(selectedSubmission.student_id)
                          ?.student_profile_pic_url ??
                        studentRosterById.get(selectedSubmission.student_id)
                          ?.profile_pic_url ??
                        studentRosterById.get(selectedSubmission.student_id)
                          ?.profile_photo_url
                      }
                      name={
                        selectedSubmission.student?.user?.full_name ??
                        studentRosterById.get(selectedSubmission.student_id)
                          ?.student_name ??
                        "Student"
                      }
                      size="md"
                      fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                          {selectedSubmission.student?.user?.full_name ??
                            studentRosterById.get(selectedSubmission.student_id)
                              ?.student_name ??
                            "Student"}
                        </h2>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusClass(
                            selectedSubmission.status
                          )}`}
                        >
                          {selectedSubmission.status}
                        </span>
                        {isCurrentSubmissionDirty && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Unsaved draft
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {selectedAssignmentData?.title} · Attempt #
                        {selectedSubmission.attempt_number} ·{" "}
                        {formatDate(selectedSubmission.submitted_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isCurrentSubmissionDirty && (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDiscardAction({
                            type: "discard-single",
                            submissionId: selectedSubmission.id,
                          })
                        }
                        className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        Discard changes
                      </button>
                    )}
                    {nextPendingSubmission && (
                      <button
                        type="button"
                        onClick={() =>
                          selectSubmissionForEvaluation(nextPendingSubmission)
                        }
                        className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Next Pending →
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Evaluate Submission
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Select any student attempt in the middle panel to inspect
                    and grade.
                  </p>
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {!selectedSubmission ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-6 text-center">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <path d="M14 2v6h6" />
                      <path d="M9 15h6" />
                      <path d="M9 11h3" />
                    </svg>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-800">
                    Ready to Evaluate
                  </h3>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                    Click a student submission from the middle column to read
                    their written answer, preview attached PDFs in-browser, and
                    submit marks and feedback.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Student Profile Meta */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
                    <span>
                      Code:{" "}
                      <strong className="font-semibold text-slate-800">
                        {selectedSubmission.student?.student_code ??
                          studentRosterById.get(selectedSubmission.student_id)
                            ?.student_code ??
                          "—"}
                      </strong>
                    </span>
                    <span>
                      {selectedSubmission.is_late ? (
                        <span className="font-semibold text-amber-700">
                          Submitted Late
                        </span>
                      ) : (
                        <span className="font-semibold text-emerald-700">
                          Submitted On Time
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Written Response */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Student response
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {selectedSubmission.submission_text ||
                        "No text response was provided."}
                    </p>
                  </div>

                  {/* Submitted PDF Attachments */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Submitted PDF attachments
                      </h3>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                        {selectedSubmission.attachments?.length ?? 0} files
                      </span>
                    </div>

                    {!selectedSubmission.attachments?.length ? (
                      <p className="mt-2.5 text-xs text-slate-500">
                        No PDF attachments submitted for this attempt.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {selectedSubmission.attachments.map((attachment) => {
                          const isPreviewingThis =
                            previewAttachmentId === attachment.id;
                          return (
                            <div
                              key={attachment.id}
                              className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border p-2.5 transition ${
                                isPreviewingThis
                                  ? "border-blue-400 bg-blue-50/40"
                                  : "border-slate-200 bg-white"
                              }`}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <span
                                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700 ring-1 ring-red-200/70"
                                  aria-hidden="true"
                                >
                                  <svg
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.9"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                    <path d="M14 2v6h6" />
                                    <path d="M9 15h6" />
                                    <path d="M9 11h3" />
                                  </svg>
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="truncate text-xs font-semibold text-slate-800 sm:text-sm">
                                      {attachment.original_filename}
                                    </p>
                                    {isPreviewingThis && (
                                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                        Previewing
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500">
                                    PDF · {formatFileSize(attachment.file_size)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewAttachmentId(attachment.id)
                                  }
                                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                                >
                                  Preview PDF
                                </button>
                                <a
                                  href={`/api/work-submissions/submissions/${encodeURIComponent(
                                    selectedSubmission.id
                                  )}/attachments/${encodeURIComponent(
                                    attachment.id
                                  )}/download`}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-slate-50"
                                >
                                  Download PDF
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Evaluation Form */}
                  <form
                    onSubmit={saveEvaluation}
                    className="space-y-3.5 rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Evaluation &amp; Grading
                      </h3>
                      {isCurrentSubmissionDirty && (
                        <span className="text-[11px] font-medium text-amber-700">
                          Unsaved edits preserved while switching students
                        </span>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          className={labelClass}
                          htmlFor="evaluation-marks"
                        >
                          Marks (out of{" "}
                          {selectedAssignmentData?.max_marks ?? "—"}) *
                        </label>
                        <input
                          id="evaluation-marks"
                          type="number"
                          min="0"
                          max={Number(selectedAssignmentData?.max_marks ?? 0)}
                          step="0.01"
                          required
                          className={inputClass}
                          value={currentEvaluationValues.marks}
                          onChange={(event) =>
                            updateCurrentDraft({ marks: event.target.value })
                          }
                        />
                      </div>

                      <div>
                        <label
                          className={labelClass}
                          htmlFor="evaluation-status"
                        >
                          Result status
                        </label>
                        <select
                          id="evaluation-status"
                          className={inputClass}
                          value={currentEvaluationValues.status}
                          onChange={(event) =>
                            updateCurrentDraft({
                              status: event.target.value as
                                | "EVALUATED"
                                | "RETURNED",
                            })
                          }
                        >
                          <option value="EVALUATED">Evaluated</option>
                          <option value="RETURNED">Return for revision</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        className={labelClass}
                        htmlFor="evaluation-feedback"
                      >
                        Feedback
                      </label>
                      <textarea
                        id="evaluation-feedback"
                        rows={4}
                        className={inputClass}
                        value={currentEvaluationValues.feedback}
                        onChange={(event) =>
                          updateCurrentDraft({ feedback: event.target.value })
                        }
                        placeholder="Give constructive feedback to the student"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                      >
                        {saving ? "Saving..." : "Save evaluation"}
                      </button>

                      {nextPendingSubmission && (
                        <button
                          type="button"
                          onClick={() =>
                            selectSubmissionForEvaluation(nextPendingSubmission)
                          }
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Skip to next pending →
                        </button>
                      )}
                    </div>
                  </form>

                  {/* Evaluation History */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                          Evaluation history
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Previous evaluation revisions are preserved.
                        </p>
                      </div>
                      {loadingHistory && (
                        <span className="text-[11px] text-slate-400">
                          Loading...
                        </span>
                      )}
                    </div>

                    {currentHistory.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-500">
                        No previous evaluations recorded for this attempt.
                      </p>
                    ) : (
                      <ol className="mt-3 space-y-2.5">
                        {currentHistory.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-xl border border-slate-200 bg-white p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800">
                                Revision {item.revision_number}
                              </span>
                              <span className="text-xs font-bold text-blue-700">
                                {item.marks_obtained} /{" "}
                                {selectedAssignmentData?.max_marks}
                              </span>
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                              {item.feedback || "No feedback"}
                            </p>
                            <p className="mt-1.5 text-[11px] text-slate-400">
                              {formatDate(item.evaluated_at)}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* CREATE / EDIT ASSIGNMENT MODAL */}
      {showCreateForm && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            resetAssignmentForm();
            setShowCreateForm(false);
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                  {editingAssignment
                    ? "Edit draft assignment"
                    : "New assignment"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingAssignment
                    ? "Update details or manage attachments for this draft assignment."
                    : "New assignments are saved as drafts. Publish them from the assignment list when ready."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetAssignmentForm();
                  setShowCreateForm(false);
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={createAssignment}
              className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2"
            >
              <div>
                <label className={labelClass} htmlFor="work-title">
                  Assignment title *
                </label>
                <input
                  id="work-title"
                  className={inputClass}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  maxLength={200}
                  placeholder="e.g. Python Practical 01"
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="work-batch">
                  Assigned batch *
                </label>
                <select
                  id="work-batch"
                  className={inputClass}
                  value={batchId}
                  onChange={(event) => setBatchId(event.target.value)}
                  required
                  disabled={Boolean(editingAssignment)}
                >
                  <option value="">Select your batch</option>
                  {batches.map((batch) => (
                    <option key={batch.batch_id} value={batch.batch_id}>
                      {batch.batch_name}
                      {batch.batch_code ? ` (${batch.batch_code})` : ""}
                    </option>
                  ))}
                </select>
                {batches.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    No currently active batches are assigned to you.
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="work-description">
                  Description
                </label>
                <textarea
                  id="work-description"
                  className={inputClass}
                  rows={2}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Briefly describe the work"
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="work-instructions">
                  Instructions
                </label>
                <textarea
                  id="work-instructions"
                  className={inputClass}
                  rows={3}
                  value={instructions}
                  onChange={(event) => setInstructions(event.target.value)}
                  placeholder="Explain what students need to submit"
                />
              </div>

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
                      : "border-slate-300 bg-slate-50/50 hover:border-blue-300"
                  }`}
                >
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <svg
                      className="h-5 w-5"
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
                  <p className="mt-2.5 text-sm font-semibold text-slate-800">
                    Drag and drop files here or click to browse.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Attach learning materials, assignment questions, reference
                    documents, or Excel files.
                  </p>
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.csv,.ppt,.pptx"
                    onChange={(event) =>
                      handleAttachmentFilesSelected(event.target.files)
                    }
                    disabled={saving}
                    className="sr-only"
                    aria-label="Upload assignment attachment files"
                  />
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => attachmentInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Upload Files
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    PDF, Word (.doc, .docx), Text (.txt), Excel (.xls, .xlsx),
                    CSV (.csv), PowerPoint (.ppt, .pptx) · Max 10 MB per file ·
                    Up to {MAX_ASSIGNMENT_FILES} files
                  </p>
                </div>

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
                                href={`/api/work-submissions/assignments/${encodeURIComponent(
                                  editingAssignment.id
                                )}/attachments/${encodeURIComponent(
                                  att.id
                                )}/download`}
                                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Download
                              </a>
                            )}
                            {editingAssignment && (
                              <button
                                type="button"
                                disabled={
                                  saving || removingAttachmentId === att.id
                                }
                                onClick={() =>
                                  void removeSavedAttachment(
                                    editingAssignment.id,
                                    att.id
                                  )
                                }
                                className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                {removingAttachmentId === att.id
                                  ? "Removing..."
                                  : "Remove"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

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
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusTone}`}
                              >
                                {statusLabel}
                              </span>
                              <button
                                type="button"
                                disabled={
                                  saving || item.status === "uploading"
                                }
                                onClick={() =>
                                  removeQueuedAttachment(item.localId)
                                }
                                className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          {(item.status === "uploading" ||
                            item.status === "uploaded") && (
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full transition-all duration-200 ${
                                  item.status === "uploaded"
                                    ? "bg-emerald-500"
                                    : "bg-blue-600"
                                }`}
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                          )}

                          {item.error && (
                            <p className="mt-1.5 text-xs text-red-600">
                              {item.error}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass} htmlFor="work-due">
                  Due date and time *
                </label>
                <input
                  id="work-due"
                  type="datetime-local"
                  className={inputClass}
                  value={dueAt}
                  onChange={(event) => setDueAt(event.target.value)}
                  required
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="work-marks">
                  Maximum marks *
                </label>
                <input
                  id="work-marks"
                  type="number"
                  min="0.01"
                  step="0.01"
                  className={inputClass}
                  value={maxMarks}
                  onChange={(event) => setMaxMarks(event.target.value)}
                  required
                />
              </div>

              <div className="flex flex-wrap gap-5 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={allowLate}
                    onChange={(event) => setAllowLate(event.target.checked)}
                    className="h-4 w-4"
                  />{" "}
                  Allow late submissions
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={allowResubmissions}
                    onChange={(event) =>
                      setAllowResubmissions(event.target.checked)
                    }
                    className="h-4 w-4"
                  />{" "}
                  Allow resubmissions
                </label>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving || batches.length === 0}
                  className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingAssignment
                      ? "Update draft"
                      : "Save as draft"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAssignmentForm();
                    setShowCreateForm(false);
                  }}
                  className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNSAVED CHANGES CONFIRMATION MODAL */}
      {pendingDiscardAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDiscardAction(null)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Unsaved evaluation changes
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {pendingDiscardAction.type === "discard-single"
                ? "Are you sure you want to discard your unsaved marks, feedback, or result status changes for this submission?"
                : `You have unsaved evaluation changes for ${dirtySubmissionIds.size} student submission${
                    dirtySubmissionIds.size === 1 ? "" : "s"
                  }. Continuing will discard those unsaved edits.`}
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDiscardAction(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={confirmPendingDiscardAction}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Discard &amp; continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IN-BROWSER PDF PREVIEW MODAL */}
      {selectedSubmission && (
        <SubmissionPdfPreviewModal
          isOpen={Boolean(previewAttachmentId)}
          submissionKey={selectedSubmission.id}
          attachments={previewAttachments}
          activeAttachmentId={previewAttachmentId}
          onSelectAttachment={(attachmentId) =>
            setPreviewAttachmentId(attachmentId)
          }
          onClose={() => setPreviewAttachmentId(null)}
          studentLabel={`${
            selectedSubmission.student?.user?.full_name ??
            studentRosterById.get(selectedSubmission.student_id)
              ?.student_name ??
            "Student"
          } · Attempt #${selectedSubmission.attempt_number}`}
          maxMarks={selectedAssignmentData?.max_marks ?? "100"}
          marksValue={currentEvaluationValues.marks}
          onMarksChange={(value) => updateCurrentDraft({ marks: value })}
          feedbackValue={currentEvaluationValues.feedback}
          onFeedbackChange={(value) => updateCurrentDraft({ feedback: value })}
          statusValue={currentEvaluationValues.status}
          onStatusChange={(value) => updateCurrentDraft({ status: value })}
          onSubmitEvaluation={saveEvaluation}
          savingEvaluation={saving}
          evaluationError={error || undefined}
        />
      )}
    </main>
  );
}
