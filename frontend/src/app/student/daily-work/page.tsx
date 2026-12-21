"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import StudentOnHoldBanner from "@/components/student/StudentOnHoldBanner";

interface AssignmentAttachment {
  id: string;
  assignment_id: string;
  original_filename: string;
  content_type?: string | null;
  file_size: number;
  created_at: string;
}

interface Assignment {
  id: string;
  batch_id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  due_at?: string | null;
  max_marks: number;
  allow_late_submissions: boolean;
  allow_resubmissions: boolean;
  status: string;
  created_at: string;
  attachments?: AssignmentAttachment[];
  student_status?:
    | "PUBLISHED"
    | "SUBMITTED"
    | "EVALUATED"
    | "RETURNED"
    | "OVERDUE"
    | string
    | null;
  latest_submission_id?: string | null;
  latest_attempt_number?: number | null;
  submitted_at?: string | null;
  latest_marks_obtained?: number | string | null;
  latest_feedback?: string | null;
  latest_evaluated_at?: string | null;
}

function getAssignmentCardStatusBadge(status?: string | null) {
  const s = (status || "PUBLISHED").toUpperCase();
  if (s === "SUBMITTED") {
    return {
      label: "SUBMITTED",
      style: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    };
  }
  if (s === "EVALUATED") {
    return {
      label: "EVALUATED",
      style: "bg-emerald-100 text-emerald-800 border border-emerald-300",
    };
  }
  if (s === "RETURNED") {
    return {
      label: "RETURNED",
      style: "bg-amber-50 text-amber-800 border border-amber-200",
    };
  }
  if (s === "OVERDUE") {
    return {
      label: "OVERDUE",
      style: "bg-red-50 text-red-700 border border-red-200",
    };
  }
  return {
    label: "PUBLISHED",
    style: "bg-blue-50 text-blue-700 border border-blue-200",
  };
}

function getAttachmentMeta(filename: string) {
  const dotIdx = filename.lastIndexOf(".");
  const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : "";
  if (ext === ".pdf") {
    return {
      ext: ".pdf",
      label: "PDF",
      badge: "bg-red-50 text-red-700 border-red-200",
      isPdf: true,
    };
  }
  if (ext === ".doc" || ext === ".docx") {
    return {
      ext,
      label: ext === ".docx" ? "DOCX" : "DOC",
      badge: "bg-blue-50 text-blue-700 border-blue-200",
      isPdf: false,
    };
  }
  if (ext === ".xls" || ext === ".xlsx" || ext === ".csv") {
    return {
      ext,
      label: ext.slice(1).toUpperCase(),
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
      isPdf: false,
    };
  }
  if (ext === ".ppt" || ext === ".pptx") {
    return {
      ext,
      label: ext.slice(1).toUpperCase(),
      badge: "bg-amber-50 text-amber-700 border-amber-200",
      isPdf: false,
    };
  }
  return {
    ext: ext || ".txt",
    label: (ext.replace(".", "") || "FILE").toUpperCase(),
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    isPdf: false,
  };
}

function formatAttachmentSize(bytes?: number | null) {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface SubmissionAttachment {
  id: string;
  original_filename: string;
  content_type?: string | null;
  file_size?: number | null;
}

interface SubmissionAssignmentSummary {
  id: string;
  batch_id: string;
  title: string;
  description?: string | null;
  due_at?: string | null;
  max_marks: number | string;
}

interface Submission {
  id: string;
  assignment_id: string;
  student_id: string;
  attempt_number: number;
  submission_text?: string | null;
  submitted_at: string;
  is_late: boolean;
  status: string;
  marks_obtained?: number | null;
  feedback?: string | null;
  evaluated_at?: string | null;
  assignment?: SubmissionAssignmentSummary | null;
  attachments?: SubmissionAttachment[];
}

interface SubmissionConfirmation {
  assignmentId: string;
  assignmentTitle: string;
  submissionId: string;
  attemptNumber: number;
  submittedAt: string;
  status: string;
  fileCount: number;
}

interface FailedAttempt {
  assignmentId: string;
  message: string;
  attemptedAt: string;
}

type AssignmentFilter = "ALL" | "PENDING" | "SUBMITTED" | "EVALUATED";

function getSubmissionStatusBadge(status: string) {
  const s = (status || "").toUpperCase();
  if (s === "SUBMITTED") {
    return {
      label: "SUBMITTED",
      style: "bg-blue-50 text-blue-700 border border-blue-200",
    };
  }
  if (s === "PENDING") {
    return {
      label: "PENDING",
      style: "bg-amber-50 text-amber-700 border border-amber-200",
    };
  }
  if (s === "FAILED") {
    return {
      label: "FAILED",
      style: "bg-red-50 text-red-700 border border-red-200",
    };
  }
  if (s === "EVALUATED") {
    return {
      label: "EVALUATED",
      style: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    };
  }
  if (s === "RETURNED") {
    return {
      label: "RETURNED",
      style: "bg-orange-50 text-orange-700 border border-orange-200",
    };
  }
  return {
    label: s || "UNKNOWN",
    style: "bg-slate-100 text-slate-700 border border-slate-200",
  };
}

function formatDateOnly(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

function formatTimeOnly(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-IN", { timeStyle: "short" });
}

export default function StudentDailyWorkPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] =
    useState<Assignment | null>(null);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [submissionText, setSubmissionText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pendingUpload, setPendingUpload] = useState<{
    assignmentId: string;
    submissionId: string;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submissionConfirmation, setSubmissionConfirmation] =
    useState<SubmissionConfirmation | null>(null);
  const [failedAttempt, setFailedAttempt] = useState<FailedAttempt | null>(
    null
  );

  const [showHistory, setShowHistory] = useState(false);
  const [previewAttachment, setPreviewAttachment] =
    useState<AssignmentAttachment | null>(null);

  // Workspace navigation & filter states
  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [assignmentFilter, setAssignmentFilter] =
    useState<AssignmentFilter>("ALL");
  const [tabletLeftTab, setTabletLeftTab] = useState<
    "assignments" | "details"
  >("assignments");
  const [mobileStep, setMobileStep] = useState<1 | 2 | 3>(1);

  const loadAssignments = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setError("");
      }

      const response = await fetch(
        "/api/work-submissions/assignments?page=1&page_size=100",
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load assignments.");
      }

      const items: Assignment[] = Array.isArray(data)
        ? data
        : data.items || [];

      setAssignments(items);

      if (items.length > 0) {
        setSelectedAssignment((previous) => {
          if (previous) {
            return items.find((item) => item.id === previous.id) || items[0];
          }
          return items[0];
        });
      } else {
        setSelectedAssignment(null);
        setSubmissions([]);
      }
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error ? err.message : "Unable to load assignments."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  const loadSubmissions = useCallback(async (assignmentId: string) => {
    try {
      const response = await fetch(
        `/api/work-submissions/my-submissions?assignment_id=${encodeURIComponent(
          assignmentId
        )}&page=1&page_size=100`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load submission history.");
      }

      setSubmissions(Array.isArray(data) ? data : data.items || []);
    } catch (err) {
      setSubmissions([]);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load submission history."
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      await Promise.resolve();
      if (!cancelled) {
        await loadAssignments();
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [loadAssignments]);

  useEffect(() => {
    const syncOnFocus = () => {
      if (document.visibilityState === "visible") {
        void loadAssignments(true);
      }
    };
    window.addEventListener("focus", syncOnFocus);
    document.addEventListener("visibilitychange", syncOnFocus);
    return () => {
      window.removeEventListener("focus", syncOnFocus);
      document.removeEventListener("visibilitychange", syncOnFocus);
    };
  }, [loadAssignments]);

  const selectedAssignmentId = selectedAssignment?.id ?? "";

  useEffect(() => {
    if (!selectedAssignmentId) return;
    let cancelled = false;
    const fetchSubs = async () => {
      await Promise.resolve();
      if (!cancelled) {
        await loadSubmissions(selectedAssignmentId);
      }
    };
    void fetchSubs();
    return () => {
      cancelled = true;
    };
  }, [selectedAssignmentId, loadSubmissions]);

  const handleSelectAssignment = (assignment: Assignment) => {
    if (assignment.id !== selectedAssignmentId) {
      setSubmissionText("");
      setSelectedFiles([]);
      setShowHistory(false);
      setPreviewAttachment(null);
    }
    setSelectedAssignment(assignment);
    setError("");
    setSuccess("");
    setTabletLeftTab("details");
    setMobileStep(2);
  };

  const handleRefreshAssignments = () => {
    setLoading(true);
    void loadAssignments();
  };

  const latestSubmission = submissions.length
    ? [...submissions].sort(
        (a, b) => b.attempt_number - a.attempt_number
      )[0]
    : null;

  const canSubmit = Boolean(
    selectedAssignment &&
      selectedAssignment.status === "PUBLISHED" &&
      (!latestSubmission ||
        (selectedAssignment.allow_resubmissions &&
          latestSubmission.status !== "RETURNED") ||
        latestSubmission.status === "RETURNED")
  );

  const pendingUploadForSelectedAssignment = Boolean(
    selectedAssignment && pendingUpload?.assignmentId === selectedAssignment.id
  );

  const handleFileSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const existingCount = selectedFiles.length;

    if (existingCount + files.length > 5) {
      setError("You can upload a maximum of 5 PDF files per submission.");
      event.target.value = "";
      return;
    }

    for (const file of files) {
      if (
        !file.name.toLowerCase().endsWith(".pdf") ||
        file.type !== "application/pdf"
      ) {
        setError(`${file.name}: Only PDF files are allowed.`);
        event.target.value = "";
        return;
      }

      if (file.size === 0) {
        setError(`${file.name}: The selected file is empty.`);
        event.target.value = "";
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        setError(`${file.name}: File size must not exceed 10 MB.`);
        event.target.value = "";
        return;
      }
    }

    setError("");
    setSelectedFiles((previous) => [...previous, ...files]);
    event.target.value = "";
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((previous) =>
      previous.filter((_, fileIndex) => fileIndex !== index)
    );
  };

  const performSubmitWork = async () => {
    if (!selectedAssignment) return;

    const isRetryingLegacyUpload = pendingUploadForSelectedAssignment;

    if (
      !isRetryingLegacyUpload &&
      !submissionText.trim() &&
      selectedFiles.length === 0
    ) {
      const msg =
        "Please enter your written answer or attach at least one PDF file before submitting.";
      setError(msg);
      setFailedAttempt({
        assignmentId: selectedAssignment.id,
        message: msg,
        attemptedAt: new Date().toISOString(),
      });
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      setFailedAttempt(null);

      let savedSubmission: Submission | null = null;

      if (isRetryingLegacyUpload && pendingUpload) {
        const formData = new FormData();
        selectedFiles.forEach((file) => {
          formData.append("files", file);
        });
        const uploadResponse = await fetch(
          `/api/work-submissions/submissions/${pendingUpload.submissionId}/attachments`,
          { method: "POST", body: formData }
        );
        const uploadData = await uploadResponse.json().catch(() => ({}));
        if (!uploadResponse.ok) {
          throw new Error(
            uploadResponse.status === 401
              ? "Your session has expired. Please log in again and retry."
              : uploadData.detail ||
                  "Submission failed. Your assignment has not been completed. Please try again."
          );
        }
        setPendingUpload(null);
        await loadSubmissions(selectedAssignment.id);
        setSubmissionConfirmation({
          assignmentId: selectedAssignment.id,
          assignmentTitle: selectedAssignment.title,
          submissionId: pendingUpload.submissionId,
          attemptNumber: latestSubmission?.attempt_number ?? 1,
          submittedAt:
            latestSubmission?.submitted_at || new Date().toISOString(),
          status: "SUBMITTED",
          fileCount: selectedFiles.length,
        });
      } else {
        const formData = new FormData();
        if (submissionText.trim()) {
          formData.append("submission_text", submissionText.trim());
        }
        selectedFiles.forEach((file) => {
          formData.append("files", file);
        });

        const response = await fetch(
          `/api/work-submissions/assignments/${encodeURIComponent(
            selectedAssignment.id
          )}/submit-with-files`,
          {
            method: "POST",
            body: formData,
            cache: "no-store",
            signal: AbortSignal.timeout(120000),
          }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error(
              "Your session has expired. Please log in again and retry your submission."
            );
          }
          throw new Error(
            typeof data?.detail === "string"
              ? data.detail
              : "Submission failed. Your assignment has not been submitted. Please try again."
          );
        }

        savedSubmission = data as Submission;
        if (!savedSubmission?.id) {
          throw new Error(
            "Submission could not be verified by the server. Please try again."
          );
        }

        setSubmissionConfirmation({
          assignmentId: selectedAssignment.id,
          assignmentTitle: selectedAssignment.title,
          submissionId: savedSubmission.id,
          attemptNumber: savedSubmission.attempt_number,
          submittedAt: savedSubmission.submitted_at,
          status: savedSubmission.status || "SUBMITTED",
          fileCount:
            savedSubmission.attachments?.length ?? selectedFiles.length,
        });
      }

      setSubmissionText("");
      setSelectedFiles([]);
      setPendingUpload(null);
      setSuccess("Assignment Submitted Successfully!");
      setShowHistory(true);

      await Promise.all([
        loadSubmissions(selectedAssignment.id),
        loadAssignments(true),
      ]);

      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("knowletive-assignment-progress");
        ch.postMessage("updated");
        ch.close();
      }
    } catch (err) {
      let friendlyMessage =
        "Submission failed. Your assignment has not been submitted. Please try again.";
      if (err instanceof DOMException && err.name === "TimeoutError") {
        friendlyMessage =
          "Submission timed out. Your assignment has not been submitted. Please check your internet connection and try again.";
      } else if (err instanceof TypeError) {
        friendlyMessage =
          "Network error while connecting to the server. Your assignment has not been submitted. Please try again.";
      } else if (err instanceof Error && err.message) {
        friendlyMessage = err.message.startsWith("Submission failed")
          ? err.message
          : `Submission failed. Your assignment has not been submitted. (${err.message})`;
      }

      setError(friendlyMessage);
      setSubmissionConfirmation(null);
      setFailedAttempt({
        assignmentId: selectedAssignment.id,
        message: friendlyMessage,
        attemptedAt: new Date().toISOString(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const submitWork = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await performSubmitWork();
  };

  const formatDate = (value?: string | null) => {
    if (!value) return "Not specified";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Invalid date";
    return date.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const submittedCount = useMemo(
    () =>
      assignments.filter((item) =>
        ["SUBMITTED", "EVALUATED", "RETURNED"].includes(
          (item.student_status || "").toUpperCase()
        )
      ).length,
    [assignments]
  );

  const evaluatedCount = useMemo(
    () =>
      assignments.filter(
        (item) => (item.student_status || "").toUpperCase() === "EVALUATED"
      ).length,
    [assignments]
  );

  const pendingAssignmentsCount = useMemo(
    () =>
      assignments.filter((item) => {
        const s = (item.student_status || "PUBLISHED").toUpperCase();
        return s === "PUBLISHED" || s === "OVERDUE" || s === "RETURNED";
      }).length,
    [assignments]
  );

  const filteredAssignments = useMemo(() => {
    const term = assignmentSearch.trim().toLowerCase();
    return assignments.filter((item) => {
      const effectiveStatus = (
        item.student_status ||
        item.status ||
        "PUBLISHED"
      ).toUpperCase();
      if (
        assignmentFilter === "PENDING" &&
        effectiveStatus !== "PUBLISHED" &&
        effectiveStatus !== "OVERDUE" &&
        effectiveStatus !== "RETURNED"
      ) {
        return false;
      }
      if (
        assignmentFilter === "SUBMITTED" &&
        !["SUBMITTED", "EVALUATED", "RETURNED"].includes(effectiveStatus)
      ) {
        return false;
      }
      if (
        assignmentFilter === "EVALUATED" &&
        effectiveStatus !== "EVALUATED"
      ) {
        return false;
      }
      if (!term) return true;
      return item.title.toLowerCase().includes(term);
    });
  }, [assignments, assignmentFilter, assignmentSearch]);

  return (
    <main className="flex min-h-screen flex-col bg-[#f4f7fc] text-[#17243a] lg:h-dvh lg:overflow-hidden">
      {/* HEADER + COMPACT COLOURED KPI STRIP */}
      <header className="shrink-0 border-b border-slate-200/90 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#7b8ba5]">
              Knowletive / Student Portal
            </p>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Daily Work Submissions
              </h1>
              <span className="hidden text-xs text-[#718096] sm:inline">
                View assignments, submit practical work and check your results.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* 3 Light-Coloured KPI Cards */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-sky-200 bg-sky-50/85 px-3 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700">
                  Available assignments
                </p>
                <p className="text-base font-bold text-sky-950">
                  {assignments.length}
                </p>
              </div>
              <div className="rounded-xl border border-violet-200 bg-violet-50/85 px-3 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                  Submitted assignments
                </p>
                <p className="text-base font-bold text-violet-950">
                  {submittedCount}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/85 px-3 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  Evaluated assignments
                </p>
                <p className="text-base font-bold text-emerald-950">
                  {evaluatedCount}
                </p>
              </div>
            </div>

            <Link
              href="/student/dashboard"
              className="rounded-xl border border-[#dce4ef] bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700 sm:text-sm"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1680px] min-h-0 flex-1 flex-col gap-3 px-4 py-3 sm:px-6">
        {/* ALERTS & SUBMISSION CONFIRMATION */}
        {(error ||
          (submissionConfirmation &&
            selectedAssignment &&
            submissionConfirmation.assignmentId === selectedAssignment.id) ||
          success) && (
          <div className="shrink-0 space-y-2">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">
                      !
                    </span>
                    <div>
                      <p className="font-semibold text-red-900">
                        Submission Failed
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm">{error}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {failedAttempt &&
                      selectedAssignment &&
                      failedAttempt.assignmentId === selectedAssignment.id &&
                      !submitting && (
                        <button
                          type="button"
                          onClick={() => void performSubmitWork()}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Retry Submission
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => setError("")}
                      className="text-xs font-bold text-red-700 hover:underline"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            )}

            {submissionConfirmation &&
            selectedAssignment &&
            submissionConfirmation.assignmentId === selectedAssignment.id ? (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <svg
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m5 12 5 5L20 7" />
                      </svg>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-emerald-950">
                          Assignment Submitted Successfully!
                        </h3>
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          {submissionConfirmation.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-emerald-800">
                        Your assignment has been successfully submitted. You can
                        view your submission in My Submission History.
                      </p>
                      <div className="mt-2 grid gap-2 text-[11px] text-emerald-900 sm:grid-cols-4">
                        <div className="rounded-lg bg-white/80 px-2.5 py-1.5">
                          <span className="block text-[10px] text-emerald-700">
                            Assignment
                          </span>
                          <span className="font-semibold">
                            {submissionConfirmation.assignmentTitle}
                          </span>
                        </div>
                        <div className="rounded-lg bg-white/80 px-2.5 py-1.5">
                          <span className="block text-[10px] text-emerald-700">
                            Submission Date
                          </span>
                          <span className="font-semibold">
                            {formatDateOnly(submissionConfirmation.submittedAt)}
                          </span>
                        </div>
                        <div className="rounded-lg bg-white/80 px-2.5 py-1.5">
                          <span className="block text-[10px] text-emerald-700">
                            Submission Time
                          </span>
                          <span className="font-semibold">
                            {formatTimeOnly(submissionConfirmation.submittedAt)}
                          </span>
                        </div>
                        <div className="rounded-lg bg-white/80 px-2.5 py-1.5">
                          <span className="block text-[10px] text-emerald-700">
                            Attempt Number
                          </span>
                          <span className="font-semibold">
                            Attempt #{submissionConfirmation.attemptNumber}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmissionConfirmation(null);
                      setSuccess("");
                    }}
                    className="text-xs font-bold text-emerald-800 hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ) : success ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 sm:text-sm">
                <span>{success}</span>
                <button
                  type="button"
                  onClick={() => setSuccess("")}
                  className="text-xs font-bold text-emerald-800 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* MOBILE STEP SWITCHER (< md) */}
        <nav
          aria-label="Assignment workspace steps"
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
            2. Details
          </button>
          <button
            type="button"
            onClick={() => setMobileStep(3)}
            disabled={!selectedAssignment}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              mobileStep === 3
                ? "bg-blue-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            3. Submit / History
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
              Available Assignments ({assignments.length})
            </button>
            <button
              type="button"
              onClick={() => setTabletLeftTab("details")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tabletLeftTab === "details"
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Assignment Details &amp; Materials
            </button>
          </div>
          {selectedAssignment && (
            <span className="truncate text-xs font-semibold text-slate-600">
              Selected: {selectedAssignment.title}
            </span>
          )}
        </div>

        {/* 3-COLUMN COLOURED WORKSPACE */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-[minmax(0,46fr)_minmax(0,54fr)] lg:grid-cols-[minmax(0,28fr)_minmax(0,34fr)_minmax(0,38fr)]">
          {/* LEFT PANEL (LIGHT SKY BLUE): AVAILABLE ASSIGNMENTS */}
          <section
            aria-label="Available Assignments"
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
                      Available Assignments
                    </h2>
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                      {assignments.length}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    Assignments published for your enrolled batches
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRefreshAssignments}
                  disabled={loading}
                  className="shrink-0 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-sky-50 disabled:opacity-50"
                >
                  {loading ? "Refreshing..." : "Refresh"}
                </button>
              </div>

              {assignments.length > 0 && (
                <div className="mt-2.5 space-y-2">
                  <input
                    type="search"
                    value={assignmentSearch}
                    onChange={(event) =>
                      setAssignmentSearch(event.target.value)
                    }
                    placeholder="Search assignments..."
                    aria-label="Search assignments"
                    className="w-full rounded-xl border border-sky-200/80 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { key: "ALL", label: `All (${assignments.length})` },
                        {
                          key: "PENDING",
                          label: `Pending (${pendingAssignmentsCount})`,
                        },
                        {
                          key: "SUBMITTED",
                          label: `Submitted (${submittedCount})`,
                        },
                        {
                          key: "EVALUATED",
                          label: `Evaluated (${evaluatedCount})`,
                        },
                      ] as const
                    ).map((pill) => {
                      const active = assignmentFilter === pill.key;
                      return (
                        <button
                          key={pill.key}
                          type="button"
                          onClick={() => setAssignmentFilter(pill.key)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? "bg-blue-700 text-white shadow-sm"
                              : "border border-sky-200/80 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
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
              {loading ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-24 animate-pulse rounded-xl border border-sky-100 bg-white"
                    />
                  ))}
                </div>
              ) : filteredAssignments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-sky-200 bg-white/80 p-6 text-center">
                  <h3 className="text-sm font-semibold text-slate-800">
                    {assignments.length === 0
                      ? "No assignments available"
                      : "No matching assignments"}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {assignments.length === 0
                      ? "Published assignments from your faculty will appear here."
                      : "Try selecting All or clearing the search."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAssignments.map((assignment) => {
                    const effectiveStatus =
                      assignment.student_status ||
                      assignment.status ||
                      "PUBLISHED";
                    const cardBadge =
                      getAssignmentCardStatusBadge(effectiveStatus);
                    const isEvaluated =
                      effectiveStatus.toUpperCase() === "EVALUATED";
                    const isSelected = selectedAssignment?.id === assignment.id;

                    return (
                      <button
                        key={assignment.id}
                        type="button"
                        onClick={() => handleSelectAssignment(assignment)}
                        className={`w-full rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? "border-blue-500 bg-white ring-2 ring-blue-200 shadow-sm"
                            : "border-slate-200/90 bg-white hover:border-blue-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <h3 className="line-clamp-2 text-sm font-bold text-slate-900">
                              {assignment.title}
                            </h3>

                            <p className="mt-1 text-[11px] text-slate-500">
                              Due: {formatDate(assignment.due_at)}
                              {assignment.attachments &&
                              assignment.attachments.length > 0
                                ? ` · ${assignment.attachments.length} ${
                                    assignment.attachments.length === 1
                                      ? "material"
                                      : "materials"
                                  }`
                                : ""}
                            </p>

                            {assignment.submitted_at && (
                              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                                Submitted: {formatDate(assignment.submitted_at)}
                                {isEvaluated &&
                                assignment.latest_marks_obtained !== null &&
                                assignment.latest_marks_obtained !== undefined
                                  ? ` · Marks: ${assignment.latest_marks_obtained} / ${assignment.max_marks}`
                                  : ""}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                            <p className="text-xs font-bold text-slate-900">
                              {assignment.max_marks} marks
                            </p>

                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${cardBadge.style}`}
                            >
                              {cardBadge.label}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* MIDDLE PANEL (LIGHT LAVENDER / VIOLET): ASSIGNMENT DETAILS & MATERIALS */}
          <section
            aria-label="Selected assignment details"
            className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-t-4 border-violet-200/90 border-t-violet-500 bg-violet-50/35 shadow-sm ${
              mobileStep === 2 ? "flex" : "hidden"
            } ${
              tabletLeftTab === "details" ? "md:flex" : "md:hidden"
            } lg:flex`}
          >
            <div className="shrink-0 border-b border-violet-100 bg-violet-50/85 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-slate-900">
                    {selectedAssignment
                      ? selectedAssignment.title
                      : "Assignment Details"}
                  </h2>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {selectedAssignment
                      ? `Instructions & materials · Max ${selectedAssignment.max_marks} marks`
                      : "Select an assignment to inspect details"}
                  </p>
                </div>

                {selectedAssignment && (
                  <button
                    type="button"
                    onClick={() => setMobileStep(3)}
                    className="shrink-0 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white md:hidden"
                  >
                    Submit →
                  </button>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {!selectedAssignment ? (
                <div className="flex h-full min-h-[220px] items-center justify-center rounded-xl border border-dashed border-violet-200 bg-white/75 p-6 text-center">
                  <div>
                    <p className="text-sm font-semibold text-slate-700">
                      No assignment selected
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Choose an assignment in the left panel to view its due
                      date, instructions, and faculty materials.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        Due date
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-900">
                        {formatDate(selectedAssignment.due_at)}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        Maximum marks
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-900">
                        {selectedAssignment.max_marks}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Description
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {selectedAssignment.description ||
                        "No description provided."}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Instructions
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {selectedAssignment.instructions ||
                        "No additional instructions."}
                    </p>
                  </div>

                  {/* ASSIGNMENT MATERIALS */}
                  <div className="rounded-xl border border-slate-200/90 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Assignment Materials
                      </h3>
                      <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                        {selectedAssignment.attachments?.length ?? 0}{" "}
                        {(selectedAssignment.attachments?.length ?? 0) === 1
                          ? "file"
                          : "files"}
                      </span>
                    </div>

                    {!selectedAssignment.attachments?.length ? (
                      <p className="mt-2 text-xs text-slate-500">
                        No assignment materials attached by faculty.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {selectedAssignment.attachments.map((attachment) => {
                          const meta = getAttachmentMeta(
                            attachment.original_filename
                          );
                          const downloadHref = `/api/work-submissions/assignments/${encodeURIComponent(
                            selectedAssignment.id
                          )}/attachments/${encodeURIComponent(
                            attachment.id
                          )}/download`;

                          return (
                            <div
                              key={attachment.id}
                              className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-2.5"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <span
                                  className={`flex h-9 w-11 shrink-0 items-center justify-center rounded-lg border text-[10px] font-bold ${meta.badge}`}
                                >
                                  {meta.label}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-slate-800 sm:text-sm">
                                    {attachment.original_filename}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {meta.label} ({meta.ext}) ·{" "}
                                    {formatAttachmentSize(attachment.file_size)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {meta.isPdf && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewAttachment(attachment)
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    Preview PDF
                                  </button>
                                )}
                                <a
                                  href={downloadHref}
                                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                                >
                                  Download
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full border border-blue-200 bg-white px-3 py-1.5 font-medium text-blue-700">
                      Late submissions:{" "}
                      {selectedAssignment.allow_late_submissions
                        ? "Allowed"
                        : "Not allowed"}
                    </span>

                    <span className="rounded-full border border-purple-200 bg-white px-3 py-1.5 font-medium text-purple-700">
                      Resubmissions:{" "}
                      {selectedAssignment.allow_resubmissions
                        ? "Allowed"
                        : "Not allowed"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* RIGHT PANEL (LIGHT MINT / EMERALD): SUBMIT YOUR WORK & HISTORY */}
          <section
            aria-label="Submit work and view history"
            className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-t-4 border-emerald-200/90 border-t-emerald-500 bg-emerald-50/30 shadow-sm ${
              mobileStep === 3 ? "flex" : "hidden"
            } md:flex`}
          >
            <div className="shrink-0 border-b border-emerald-100 bg-emerald-50/85 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">
                      Submit Your Work
                    </h2>
                    {submissions.length > 0 && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        {submissions.length}{" "}
                        {submissions.length === 1 ? "attempt" : "attempts"}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {selectedAssignment
                      ? `Upload answers or PDFs & check evaluation history`
                      : "Select an assignment to submit work"}
                  </p>
                </div>

                {selectedAssignment && (
                  <button
                    type="button"
                    onClick={() => setShowHistory((prev) => !prev)}
                    className="shrink-0 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50"
                  >
                    {showHistory
                      ? "Hide History"
                      : `View History (${submissions.length})`}
                  </button>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <StudentOnHoldBanner />
              {!selectedAssignment ? (
                <div className="flex h-full min-h-[220px] items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-white/75 p-6 text-center">
                  <div>
                    <p className="text-sm font-semibold text-slate-700">
                      No assignment selected
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Pick an assignment on the left to submit your answer and
                      view faculty evaluation feedback.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* SUBMISSION FORM CARD */}
                  <div className="rounded-xl border border-slate-200/90 bg-white p-4">
                    {canSubmit || pendingUploadForSelectedAssignment ? (
                      <form onSubmit={submitWork}>
                        {pendingUploadForSelectedAssignment && (
                          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 sm:text-sm">
                            Your written submission has been created. Upload the
                            remaining PDF files and submit again to finish this
                            attempt. This will not create a duplicate attempt.
                          </div>
                        )}

                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                          Your answer / practical work
                        </label>

                        <textarea
                          value={submissionText}
                          onChange={(event) =>
                            setSubmissionText(event.target.value)
                          }
                          rows={6}
                          maxLength={20000}
                          placeholder="Write your answer or explain your practical work here..."
                          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          required={selectedFiles.length === 0}
                          disabled={
                            submitting || pendingUploadForSelectedAssignment
                          }
                        />

                        <p className="mt-1 text-right text-[11px] text-slate-400">
                          {submissionText.length}/20000 characters
                        </p>

                        <div className="mt-3">
                          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                            Attach PDF files
                          </label>
                          <input
                            type="file"
                            accept=".pdf,application/pdf"
                            multiple
                            onChange={handleFileSelection}
                            disabled={
                              submitting || pendingUploadForSelectedAssignment
                            }
                            className="block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs sm:text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700"
                          />
                          <p className="mt-1.5 text-[11px] text-slate-500">
                            PDF only · Maximum 5 files · Maximum 10 MB per file.
                          </p>

                          {selectedFiles.length > 0 && (
                            <div className="mt-2.5 space-y-2">
                              {selectedFiles.map((file, index) => (
                                <div
                                  key={`${file.name}-${file.lastModified}-${index}`}
                                  className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-slate-800 sm:text-sm">
                                      {file.name}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      {(file.size / (1024 * 1024)).toFixed(2)}{" "}
                                      MB
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeSelectedFile(index)}
                                    disabled={
                                      submitting ||
                                      pendingUploadForSelectedAssignment
                                    }
                                    className="shrink-0 text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-50"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {submitting && (
                          <div
                            role="status"
                            className="mt-3 flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-blue-800"
                          >
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700" />
                            Submitting your assignment...
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={
                            submitting ||
                            (!pendingUploadForSelectedAssignment &&
                              !submissionText.trim() &&
                              selectedFiles.length === 0)
                          }
                          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {submitting
                            ? "Submitting your assignment..."
                            : pendingUploadForSelectedAssignment
                              ? "Retry PDF Upload"
                              : "Submit Work"}
                        </button>
                      </form>
                    ) : (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-800 sm:text-sm">
                        {selectedAssignment.status !== "PUBLISHED"
                          ? "This assignment is not currently accepting submissions."
                          : latestSubmission
                            ? "Further submissions are not currently allowed for this assignment."
                            : "You cannot submit this assignment right now."}
                      </div>
                    )}
                  </div>

                  {/* MY SUBMISSION HISTORY CARD */}
                  <div className="rounded-xl border border-slate-200/90 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          My Submission History
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Previous attempts, marks and faculty feedback.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowHistory((prev) => !prev)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {showHistory ? "Hide History" : "View History"}
                      </button>
                    </div>

                    {showHistory && (
                      <div className="mt-4 space-y-3">
                        {submitting && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                                  Current Submission Attempt
                                </h4>
                                <p className="mt-0.5 text-[11px] text-slate-600">
                                  Submission is being processed by the server...
                                </p>
                              </div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  getSubmissionStatusBadge("PENDING").style
                                }`}
                              >
                                PENDING
                              </span>
                            </div>
                          </div>
                        )}

                        {failedAttempt &&
                          failedAttempt.assignmentId ===
                            selectedAssignment.id &&
                          !submitting && (
                            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h4 className="text-xs font-bold text-red-900 sm:text-sm">
                                    Unsaved Submission Attempt
                                  </h4>
                                  <p className="mt-0.5 text-[11px] text-red-700">
                                    Attempted on{" "}
                                    {formatDateOnly(failedAttempt.attemptedAt)}{" "}
                                    at{" "}
                                    {formatTimeOnly(failedAttempt.attemptedAt)}
                                  </p>
                                </div>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                    getSubmissionStatusBadge("FAILED").style
                                  }`}
                                >
                                  FAILED
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs text-red-800">
                                {failedAttempt.message}
                              </p>
                            </div>
                          )}

                        {submissions.length === 0 &&
                        !submitting &&
                        !failedAttempt ? (
                          <p className="py-4 text-center text-xs text-slate-500">
                            You have not submitted this assignment yet.
                          </p>
                        ) : (
                          [...submissions]
                            .sort((a, b) => b.attempt_number - a.attempt_number)
                            .map((submission) => {
                              const badge = getSubmissionStatusBadge(
                                submission.status
                              );
                              const assignmentTitle =
                                submission.assignment?.title ||
                                selectedAssignment.title;
                              const assignmentDescription =
                                submission.assignment?.description ??
                                (submission.assignment_id ===
                                selectedAssignment.id
                                  ? selectedAssignment.description
                                  : null);
                              return (
                                <div
                                  key={submission.id}
                                  className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <h4 className="text-sm font-bold text-slate-900">
                                        Assignment: {assignmentTitle}
                                      </h4>
                                      {assignmentDescription && (
                                        <p className="mt-1 text-xs text-slate-600">
                                          {assignmentDescription}
                                        </p>
                                      )}
                                      <p className="mt-1 text-xs font-semibold text-slate-700">
                                        Attempt #{submission.attempt_number}
                                      </p>

                                      <p className="mt-0.5 text-[11px] text-slate-500">
                                        Date:{" "}
                                        {formatDateOnly(
                                          submission.submitted_at
                                        )}{" "}
                                        | Time:{" "}
                                        {formatTimeOnly(
                                          submission.submitted_at
                                        )}
                                      </p>
                                    </div>

                                    <span
                                      className={`h-fit shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.style}`}
                                    >
                                      {badge.label}
                                    </span>
                                  </div>

                                  {submission.is_late && (
                                    <p className="mt-1.5 text-xs font-semibold text-red-600">
                                      Late submission
                                    </p>
                                  )}

                                  <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-white p-2.5">
                                    <p className="text-[11px] font-semibold text-slate-500">
                                      Submitted answer
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 sm:text-sm">
                                      {submission.submission_text ||
                                        "No text provided."}
                                    </p>
                                  </div>

                                  {submission.attachments &&
                                    submission.attachments.length > 0 && (
                                      <div className="mt-2.5 rounded-lg border border-slate-200 bg-white p-2.5">
                                        <p className="mb-1.5 text-[11px] font-semibold text-slate-600">
                                          Attached PDF files
                                        </p>
                                        <div className="space-y-1.5">
                                          {submission.attachments.map(
                                            (attachment) => (
                                              <div
                                                key={attachment.id}
                                                className="flex flex-wrap items-center justify-between gap-2"
                                              >
                                                <div className="flex min-w-0 items-center gap-2">
                                                  <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                                    PDF
                                                  </span>
                                                  <span className="truncate text-xs font-medium text-slate-800">
                                                    {
                                                      attachment.original_filename
                                                    }
                                                  </span>
                                                  {typeof attachment.file_size ===
                                                    "number" && (
                                                    <span className="shrink-0 text-[11px] text-slate-400">
                                                      {(
                                                        attachment.file_size /
                                                        (1024 * 1024)
                                                      ).toFixed(2)}{" "}
                                                      MB
                                                    </span>
                                                  )}
                                                </div>
                                                <a
                                                  href={`/api/work-submissions/submissions/${submission.id}/attachments/${attachment.id}/download`}
                                                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                                                >
                                                  Download
                                                </a>
                                              </div>
                                            )
                                          )}
                                        </div>
                                      </div>
                                    )}

                                  {submission.marks_obtained !== null &&
                                    submission.marks_obtained !== undefined && (
                                      <p className="mt-2.5 text-xs font-bold text-emerald-700 sm:text-sm">
                                        Marks: {submission.marks_obtained} /{" "}
                                        {selectedAssignment.max_marks}
                                      </p>
                                    )}

                                  {submission.feedback && (
                                    <div className="mt-2.5 rounded-lg bg-blue-50 p-2.5">
                                      <p className="text-[11px] font-semibold text-blue-800">
                                        Faculty feedback
                                      </p>
                                      <p className="mt-1 whitespace-pre-wrap text-xs text-blue-900 sm:text-sm">
                                        {submission.feedback}
                                      </p>
                                    </div>
                                  )}

                                  {submission.evaluated_at && (
                                    <p className="mt-2 text-[11px] text-slate-500">
                                      Evaluated:{" "}
                                      {formatDate(submission.evaluated_at)}
                                    </p>
                                  )}
                                </div>
                              );
                            })
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* PDF PREVIEW MODAL */}
      {previewAttachment && selectedAssignment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewAttachment.original_filename}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-slate-900">
                  {previewAttachment.original_filename}
                </h3>
                <p className="text-xs text-slate-500">
                  PDF · {formatAttachmentSize(previewAttachment.file_size)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/work-submissions/assignments/${encodeURIComponent(
                    selectedAssignment.id
                  )}/attachments/${encodeURIComponent(
                    previewAttachment.id
                  )}/download`}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-50 p-4">
              <iframe
                src={`/api/work-submissions/assignments/${encodeURIComponent(
                  selectedAssignment.id
                )}/attachments/${encodeURIComponent(
                  previewAttachment.id
                )}/preview`}
                title={previewAttachment.original_filename}
                className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
