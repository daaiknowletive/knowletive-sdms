"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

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
}

interface SubmissionAttachment {
  id: string;
  original_filename: string;
  content_type?: string | null;
  file_size?: number | null;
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
  attachments?: SubmissionAttachment[];
}

interface ApiList<T> {
  items: T[];
  pagination?: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
  };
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

  const [showHistory, setShowHistory] = useState(false);

  const loadAssignments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "/api/work-submissions/assignments?page=1&page_size=100",
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load assignments."
        );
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
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load assignments."
      );
    } finally {
      setLoading(false);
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
        throw new Error(
          data.detail || "Unable to load submission history."
        );
      }

      setSubmissions(
        Array.isArray(data) ? data : data.items || []
      );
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
    loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    if (selectedAssignment) {
      loadSubmissions(selectedAssignment.id);
      setSubmissionText("");
      setSelectedFiles([]);
      setShowHistory(false);
    }
  }, [selectedAssignment, loadSubmissions]);

  const latestSubmission = submissions.length
    ? [...submissions].sort(
        (a, b) => b.attempt_number - a.attempt_number
      )[0]
    : null;

  const canSubmit = Boolean(
    selectedAssignment &&
      selectedAssignment.status === "PUBLISHED" &&
      (
        !latestSubmission ||
        (
          selectedAssignment.allow_resubmissions &&
          latestSubmission.status !== "RETURNED"
        ) ||
        latestSubmission.status === "RETURNED"
      )
  );

  const pendingUploadForSelectedAssignment = Boolean(
    selectedAssignment &&
      pendingUpload?.assignmentId === selectedAssignment.id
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
      if (!file.name.toLowerCase().endsWith(".pdf") ||
          file.type !== "application/pdf") {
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

  const submitWork = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedAssignment) return;

    const isRetryingUpload = pendingUploadForSelectedAssignment;

    if (!isRetryingUpload && !submissionText.trim()) {
      setError("Please enter your submission before submitting.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      let submissionId = isRetryingUpload
        ? pendingUpload!.submissionId
        : "";

      // Create the submission first because the upload API requires its ID.
      if (!isRetryingUpload) {
        const response = await fetch(
          `/api/work-submissions/assignments/${selectedAssignment.id}/submit`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              submission_text: submissionText.trim(),
            }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.detail || "Submission could not be completed."
          );
        }

        submissionId = data.id;

        if (!submissionId) {
          throw new Error(
            "Submission was created, but the server did not return its ID. Please refresh and check submission history."
          );
        }

        setPendingUpload({
          assignmentId: selectedAssignment.id,
          submissionId,
        });
      }

      // Upload the selected PDFs after the submission record exists.
      if (selectedFiles.length > 0) {
        const formData = new FormData();

        selectedFiles.forEach((file) => {
          formData.append("files", file);
        });

        const uploadResponse = await fetch(
          `/api/work-submissions/submissions/${submissionId}/attachments`,
          {
            method: "POST",
            body: formData,
          }
        );

        const uploadData = await uploadResponse.json().catch(() => ({}));

        if (!uploadResponse.ok) {
          throw new Error(
            uploadData.detail ||
              "Your written submission was saved, but PDF upload failed. Retry the upload without creating another attempt."
          );
        }
      }

      setSubmissionText("");
      setSelectedFiles([]);
      setPendingUpload(null);
      setSuccess(
        selectedFiles.length > 0
          ? "Your work and PDF files have been submitted successfully."
          : "Your work has been submitted successfully."
      );

      await loadSubmissions(selectedAssignment.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Submission failed."
      );
      if (selectedAssignment) {
        await loadSubmissions(selectedAssignment.id);
      }
    } finally {
      setSubmitting(false);
    }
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

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-[#17243a]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">

        {/* HEADER */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#7b8ba5]">
              Knowletive / Student Portal
            </p>

            <h1 className="mt-1 text-2xl font-bold">
              Daily Work Submissions
            </h1>

            <p className="mt-1 text-sm text-[#718096]">
              View assignments, submit practical work and check your results.
            </p>
          </div>

          <Link
            href="/student/dashboard"
            className="rounded-lg border border-[#dce4ef] bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
          >
            Back to Dashboard
          </Link>
        </div>

        {/* ALERTS */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {/* SUMMARY */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Available assignments
            </p>
            <p className="mt-2 text-3xl font-bold">
              {assignments.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Submitted attempts
            </p>
            <p className="mt-2 text-3xl font-bold">
              {submissions.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Evaluated attempts
            </p>
            <p className="mt-2 text-3xl font-bold">
              {submissions.filter(
                (item) => item.status === "EVALUATED"
              ).length}
            </p>
          </div>
        </div>

        {/* ASSIGNMENTS */}
        <section className="mb-6 rounded-xl border bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">
                Available Assignments
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Assignments published for your enrolled batches.
              </p>
            </div>

            <button
              onClick={loadAssignments}
              disabled={loading}
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-gray-500">
              Loading assignments...
            </p>
          ) : assignments.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <h3 className="font-semibold">
                No assignments available
              </h3>
              <p className="mt-2 text-sm text-gray-500">
                Published assignments from your faculty will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {assignments.map((assignment) => (
                <button
                  key={assignment.id}
                  onClick={() => {
                    setSelectedAssignment(assignment);
                    setError("");
                    setSuccess("");
                  }}
                  className={`w-full rounded-lg border p-4 text-left transition ${
                    selectedAssignment?.id === assignment.id
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">
                        {assignment.title}
                      </h3>

                      <p className="mt-1 text-xs text-gray-500">
                        Due: {formatDate(assignment.due_at)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-semibold">
                        {assignment.max_marks} marks
                      </p>

                      <span className="text-xs font-medium text-emerald-700">
                        PUBLISHED
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* SELECTED ASSIGNMENT */}
        {selectedAssignment && (
          <section className="mb-6 rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold">
              {selectedAssignment.title}
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-gray-50 p-3">
                <p className="text-xs text-gray-500">
                  Due date
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {formatDate(selectedAssignment.due_at)}
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-3">
                <p className="text-xs text-gray-500">
                  Maximum marks
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {selectedAssignment.max_marks}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="font-semibold">Description</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
                {selectedAssignment.description || "No description provided."}
              </p>
            </div>

            <div className="mt-5">
              <h3 className="font-semibold">Instructions</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
                {selectedAssignment.instructions || "No additional instructions."}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap gap-3 text-xs">
              <span className="rounded-full bg-blue-50 px-3 py-2 text-blue-700">
                Late submissions:{" "}
                {selectedAssignment.allow_late_submissions ? "Allowed" : "Not allowed"}
              </span>

              <span className="rounded-full bg-purple-50 px-3 py-2 text-purple-700">
                Resubmissions:{" "}
                {selectedAssignment.allow_resubmissions ? "Allowed" : "Not allowed"}
              </span>
            </div>
          </section>
        )}

        {/* SUBMISSION FORM */}
        {selectedAssignment && (
          <section className="mb-6 rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold">
              Submit Your Work
            </h2>

            {canSubmit || pendingUploadForSelectedAssignment ? (
              <form onSubmit={submitWork} className="mt-4">
                {pendingUploadForSelectedAssignment && (
                  <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    Your written submission has been created. Upload the remaining PDF files and submit again to finish this attempt. This will not create a duplicate attempt.
                  </div>
                )}

                <label className="mb-2 block text-sm font-medium">
                  Your answer / practical work
                </label>

                <textarea
                  value={submissionText}
                  onChange={(event) =>
                    setSubmissionText(event.target.value)
                  }
                  rows={7}
                  maxLength={20000}
                  placeholder="Write your answer or explain your practical work here..."
                  className="w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  required
                  disabled={pendingUploadForSelectedAssignment}
                />

                <p className="mt-1 text-right text-xs text-gray-400">
                  {submissionText.length}/20000 characters
                </p>

                <div className="mt-5">
                  <label className="mb-2 block text-sm font-medium">
                    Attach PDF files
                  </label>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    multiple
                    onChange={handleFileSelection}
                    disabled={submitting || pendingUploadForSelectedAssignment}
                    className="block w-full rounded-lg border border-gray-300 bg-white p-3 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-blue-700"
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    PDF only · Maximum 5 files · Maximum 10 MB per file.
                  </p>

                  {selectedFiles.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {selectedFiles.map((file, index) => (
                        <div
                          key={`${file.name}-${file.lastModified}-${index}`}
                          className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {file.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              {(file.size / (1024 * 1024)).toFixed(2)} MB
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeSelectedFile(index)}
                            disabled={submitting || pendingUploadForSelectedAssignment}
                            className="shrink-0 text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (!pendingUploadForSelectedAssignment && !submissionText.trim())
                  }
                  className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? "Submitting..."
                    : pendingUploadForSelectedAssignment
                      ? "Retry PDF Upload"
                      : "Submit Work"}
                </button>
              </form>
            ) : (
              <div className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
                {selectedAssignment.status !== "PUBLISHED"
                  ? "This assignment is not currently accepting submissions."
                  : latestSubmission
                    ? "Further submissions are not currently allowed for this assignment."
                    : "You cannot submit this assignment right now."}
              </div>
            )}
          </section>
        )}

        {/* SUBMISSION HISTORY */}
        {selectedAssignment && (
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">
                  My Submission History
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Previous attempts, marks and faculty feedback.
                </p>
              </div>

              <button
                onClick={() => setShowHistory(!showHistory)}
                className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
              >
                {showHistory ? "Hide History" : "View History"}
              </button>
            </div>

            {showHistory && (
              <div className="mt-5 space-y-4">
                {submissions.length === 0 ? (
                  <p className="py-5 text-center text-sm text-gray-500">
                    You have not submitted this assignment yet.
                  </p>
                ) : (
                  [...submissions]
                    .sort((a, b) => a.attempt_number - b.attempt_number)
                    .map((submission) => (
                      <div
                        key={submission.id}
                        className="rounded-lg border p-4"
                      >
                        <div className="flex flex-wrap justify-between gap-3">
                          <div>
                            <h3 className="font-semibold">
                              Attempt {submission.attempt_number}
                            </h3>

                            <p className="mt-1 text-xs text-gray-500">
                              Submitted: {formatDate(submission.submitted_at)}
                            </p>
                          </div>

                          <span className="h-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                            {submission.status}
                          </span>
                        </div>

                        {submission.is_late && (
                          <p className="mt-2 text-xs font-semibold text-red-600">
                            Late submission
                          </p>
                        )}

                        <div className="mt-3 rounded-lg bg-gray-50 p-3">
                          <p className="text-xs font-medium text-gray-500">
                            Submitted answer
                          </p>

                          <p className="mt-2 whitespace-pre-wrap text-sm">
                            {submission.submission_text || "No text provided."}
                          </p>
                        </div>

                        {submission.attachments && submission.attachments.length > 0 && (
                          <div className="mt-3 rounded-lg border border-gray-200 p-3">
                            <p className="mb-2 text-xs font-semibold text-gray-600">
                              Attached PDF files
                            </p>
                            <div className="space-y-2">
                              {submission.attachments.map((attachment) => (
                                <div
                                  key={attachment.id}
                                  className="flex flex-wrap items-center justify-between gap-2"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span className="rounded bg-red-50 px-2 py-1 text-xs font-bold text-red-700">
                                      PDF
                                    </span>
                                    <span className="truncate text-sm">
                                      {attachment.original_filename}
                                    </span>
                                    {typeof attachment.file_size === "number" && (
                                      <span className="shrink-0 text-xs text-gray-400">
                                        {(attachment.file_size / (1024 * 1024)).toFixed(2)} MB
                                      </span>
                                    )}
                                  </div>
                                  <a
                                    href={`/api/work-submissions/submissions/${submission.id}/attachments/${attachment.id}/download`}
                                    className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                                  >
                                    Download
                                  </a>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {submission.marks_obtained !== null &&
                          submission.marks_obtained !== undefined && (
                            <p className="mt-3 text-sm font-semibold text-emerald-700">
                              Marks: {submission.marks_obtained} /{" "}
                              {selectedAssignment.max_marks}
                            </p>
                          )}

                        {submission.feedback && (
                          <div className="mt-3 rounded-lg bg-blue-50 p-3">
                            <p className="text-xs font-semibold text-blue-800">
                              Faculty feedback
                            </p>

                            <p className="mt-1 whitespace-pre-wrap text-sm text-blue-900">
                              {submission.feedback}
                            </p>
                          </div>
                        )}

                        {submission.evaluated_at && (
                          <p className="mt-2 text-xs text-gray-500">
                            Evaluated: {formatDate(submission.evaluated_at)}
                          </p>
                        )}
                      </div>
                    ))
                )}
              </div>
            )}
          </section>
        )}

        <p className="mt-6 text-center text-xs text-gray-400">
          Knowletive Student Development & Management System
        </p>
      </div>
    </main>
  );
}