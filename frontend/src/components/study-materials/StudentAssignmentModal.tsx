"use client";

import { useCallback, useEffect, useState } from "react";
import type { DragEvent } from "react";

export type StudentSubmissionFile = {
  id: string;
  original_filename: string;
  file_extension: string;
  file_size: number;
  mime_type?: string | null;
  uploaded_at: string;
};

export type StudentSubmissionAttempt = {
  id: string;
  assignment_id: string;
  student_id: string;
  attempt_number: number;
  submission_comments?: string | null;
  submission_status: string;
  display_status: string;
  submitted_at: string;
  is_late: boolean;
  marks_obtained?: number | null;
  faculty_feedback?: string | null;
  evaluator_name?: string | null;
  evaluated_at?: string | null;
  resubmission_requested: boolean;
  files: StudentSubmissionFile[];
};

export type AssignmentDetail = {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  topic?: string | null;
  original_filename: string;
  file_size: number;
  uploader_name?: string | null;
  submission_deadline?: string | null;
  max_marks?: number | null;
  allowed_file_types?: string[];
  max_submission_file_size_mb?: number | null;
  allow_late_submission?: boolean;
  allow_resubmission?: boolean;
};

type HistoryResponse = {
  assignment: AssignmentDetail;
  can_submit: boolean;
  submission_block_reason?: string | null;
  attempts: StudentSubmissionAttempt[];
};

type Props = {
  materialId: string | null;
  onClose: () => void;
  onSubmitted: () => void;
};

function formatDateTime(value?: string | null) {
  if (!value) return "Not specified";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function badgeClasses(status: string, isLate: boolean) {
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
  return "bg-zinc-100 text-zinc-700 ring-zinc-200";
}

export default function StudentAssignmentModal({
  materialId,
  onClose,
  onSubmitted,
}: Props) {
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [comments, setComments] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [extraCommentMap, setExtraCommentMap] = useState<Record<string, string>>({});
  const [addingNoteId, setAddingNoteId] = useState<string | null>(null);
  const [addingFileId, setAddingFileId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!materialId) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/study-materials/${encodeURIComponent(materialId)}/my-submissions`,
        { cache: "no-store" }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Unable to load assignment details."
        );
      }
      setHistory(data as HistoryResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load assignment details."
      );
    } finally {
      setLoading(false);
    }
  }, [materialId]);

  useEffect(() => {
    if (!materialId) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(
          `/api/study-materials/${encodeURIComponent(materialId)}/my-submissions`,
          { cache: "no-store" }
        );
        const data = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (!response.ok) {
          throw new Error(
            typeof data.detail === "string"
              ? data.detail
              : "Unable to load assignment details."
          );
        }
        setHistory(data as HistoryResponse);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load assignment details."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [materialId]);

  if (!materialId) return null;

  const assignment = history?.assignment;
  const allowedExts =
    assignment?.allowed_file_types && assignment.allowed_file_types.length > 0
      ? assignment.allowed_file_types
      : [
          ".pdf",
          ".doc",
          ".docx",
          ".xls",
          ".xlsx",
          ".ppt",
          ".pptx",
          ".zip",
          ".jpg",
          ".jpeg",
          ".png",
        ];
  const maxMb = assignment?.max_submission_file_size_mb || 10;
  const maxBytes = maxMb * 1024 * 1024;

  function validateAndAddFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError("");
    setSuccessMsg("");

    const next = [...selectedFiles];
    for (const file of Array.from(fileList)) {
      const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
      if (!allowedExts.includes(ext)) {
        setError(
          `"${file.name}" is not allowed. Accepted types: ${allowedExts
            .map((e) => e.replace(".", "").toUpperCase())
            .join(", ")}`
        );
        return;
      }
      if (file.size <= 0) {
        setError(`"${file.name}" is empty.`);
        return;
      }
      if (file.size > maxBytes) {
        setError(
          `"${file.name}" exceeds the ${maxMb} MB per-file size limit.`
        );
        return;
      }
      if (next.length >= 10) {
        setError("You can attach at most 10 files per submission.");
        return;
      }
      const alreadyAdded = next.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified
      );
      if (!alreadyAdded) {
        next.push(file);
      }
    }
    setSelectedFiles(next);
  }

  function removeFile(index: number) {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    validateAndAddFiles(event.dataTransfer.files);
  }

  async function handleSubmit() {
    if (!materialId || uploading) return;
    if (selectedFiles.length === 0) {
      setError("Please attach at least one file before submitting.");
      return;
    }

    setError("");
    setSuccessMsg("");
    setUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      if (comments.trim()) {
        formData.append("submission_comments", comments.trim());
      }
      for (const file of selectedFiles) {
        formData.append("files", file);
      }

      const result = await new Promise<StudentSubmissionAttempt>(
        (resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open(
            "POST",
            `/api/study-materials/${encodeURIComponent(materialId)}/submissions`
          );

          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) {
              setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
            }
          };

          xhr.onload = () => {
            let parsed: Record<string, unknown> = {};
            try {
              parsed = JSON.parse(xhr.responseText || "{}");
            } catch {
              parsed = {};
            }
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(parsed as unknown as StudentSubmissionAttempt);
            } else {
              reject(
                new Error(
                  typeof parsed.detail === "string"
                    ? parsed.detail
                    : "Assignment submission failed. Please try again."
                )
              );
            }
          };

          xhr.onerror = () => {
            reject(
              new Error(
                "Network error while uploading submission. Please check your connection and try again."
              )
            );
          };

          xhr.send(formData);
        }
      );

      setSelectedFiles([]);
      setComments("");
      setUploadProgress(100);
      setSuccessMsg(
        `Assignment submitted successfully (Attempt #${result.attempt_number} · ${result.display_status}).`
      );
      await loadHistory();
      onSubmitted();
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("knowletive-assignment-progress");
        ch.postMessage("updated");
        ch.close();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit your assignment."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleAddClarification(submissionId: string) {
    if (!materialId) return;
    const text = (extraCommentMap[submissionId] || "").trim();
    if (!text) return;
    setError("");
    setSuccessMsg("");
    setAddingNoteId(submissionId);
    try {
      const response = await fetch(
        `/api/study-materials/${encodeURIComponent(materialId)}/submissions/${encodeURIComponent(submissionId)}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comment: text }),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Failed to add clarification."
        );
      }
      setExtraCommentMap((prev) => ({ ...prev, [submissionId]: "" }));
      setSuccessMsg("Clarification note added and faculty notified.");
      await loadHistory();
      onSubmitted();
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("knowletive-assignment-progress");
        ch.postMessage("updated");
        ch.close();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add clarification."
      );
    } finally {
      setAddingNoteId(null);
    }
  }

  async function handleAddExtraFiles(
    submissionId: string,
    fileList: FileList | null
  ) {
    if (!materialId || !fileList || fileList.length === 0) return;
    setError("");
    setSuccessMsg("");

    const formData = new FormData();
    for (const file of Array.from(fileList)) {
      const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
      if (!allowedExts.includes(ext)) {
        setError(`"${file.name}" is not an allowed format.`);
        return;
      }
      if (file.size <= 0 || file.size > maxBytes) {
        setError(`"${file.name}" must be between 1 B and ${maxMb} MB.`);
        return;
      }
      formData.append("files", file);
    }

    setAddingFileId(submissionId);
    try {
      const response = await fetch(
        `/api/study-materials/${encodeURIComponent(materialId)}/submissions/${encodeURIComponent(submissionId)}/files`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Failed to upload additional files."
        );
      }
      setSuccessMsg("Additional file(s) uploaded and faculty notified.");
      await loadHistory();
      onSubmitted();
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("knowletive-assignment-progress");
        ch.postMessage("updated");
        ch.close();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to upload additional files."
      );
    } finally {
      setAddingFileId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Assignment Submission"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 bg-gradient-to-r from-[#5B21B6] via-[#7C3AED] to-[#A855F7] px-6 py-4 text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-purple-100">
              Assignment Workspace
            </p>
            <h2 className="mt-0.5 truncate text-lg font-extrabold tracking-tight sm:text-xl">
              {assignment?.title || "Loading assignment..."}
            </h2>
            {assignment && (
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-purple-100">
                {assignment.submission_deadline && (
                  <span>
                    Deadline: {formatDateTime(assignment.submission_deadline)}
                  </span>
                )}
                {assignment.max_marks != null && (
                  <span>Max Marks: {assignment.max_marks}</span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-sm font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
            aria-label="Close assignment modal"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
              {successMsg}
            </div>
          )}

          {loading && !history ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              Loading assignment details and submission history...
            </div>
          ) : (
            <>
              {/* Assignment Instructions & Reference File */}
              {assignment && (
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                        Instructions &amp; Attachment
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Attached file: {assignment.original_filename} (
                        {formatBytes(assignment.file_size)})
                      </p>
                    </div>
                    <a
                      href={`/api/study-materials/${encodeURIComponent(assignment.id)}/download`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-purple-700 ring-1 ring-purple-200 transition hover:bg-purple-50"
                    >
                      Download Assignment File
                    </a>
                  </div>

                  {assignment.description && (
                    <p className="mt-3 whitespace-pre-wrap border-t border-zinc-200/80 pt-3 text-sm leading-relaxed text-zinc-700">
                      {assignment.description}
                    </p>
                  )}
                </div>
              )}

              {/* Submit Form */}
              {history?.can_submit ? (
                <div className="rounded-2xl border border-purple-200 bg-purple-50/30 p-4 sm:p-5">
                  <h3 className="text-sm font-extrabold text-zinc-900">
                    {history.attempts.length > 0
                      ? "Submit New Attempt"
                      : "Submit Your Work"}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500">
                    Accepted formats:{" "}
                    <span className="font-semibold text-zinc-700">
                      {allowedExts
                        .map((e) => e.replace(".", "").toUpperCase())
                        .join(", ")}
                    </span>{" "}
                    · Max file size: {maxMb} MB per file
                  </p>

                  {/* Dropzone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={`mt-3 rounded-2xl border-2 border-dashed p-5 text-center transition ${
                      dragActive
                        ? "border-purple-500 bg-purple-100/50"
                        : "border-purple-200 bg-white hover:border-purple-400"
                    }`}
                  >
                    <p className="text-sm font-semibold text-zinc-800">
                      Drag &amp; drop your completed assignment files here
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      or click below to browse from your device
                    </p>
                    <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-purple-700">
                      Browse Files
                      <input
                        type="file"
                        multiple
                        accept={allowedExts.join(",")}
                        onChange={(e) => {
                          validateAndAddFiles(e.target.files);
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {/* Selected files */}
                  {selectedFiles.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {selectedFiles.map((file, idx) => (
                        <div
                          key={`${file.name}-${file.size}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-zinc-800">
                              {file.name}
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              {formatBytes(file.size)}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={uploading}
                            onClick={() => removeFile(idx)}
                            className="shrink-0 rounded-lg bg-rose-50 px-2.5 py-1 font-semibold text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Comments */}
                  <div className="mt-3">
                    <label
                      htmlFor="student-submission-comments"
                      className="mb-1 block text-xs font-semibold text-zinc-700"
                    >
                      Submission Comments (optional)
                    </label>
                    <textarea
                      id="student-submission-comments"
                      rows={2}
                      value={comments}
                      onChange={(e) => setComments(e.target.value)}
                      placeholder="Add notes or context for your faculty..."
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 outline-none focus:border-purple-500"
                    />
                  </div>

                  {uploading && (
                    <div className="mt-3">
                      <div className="flex justify-between text-xs font-semibold text-purple-700">
                        <span>Uploading submission...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-purple-100">
                        <div
                          className="h-full rounded-full bg-purple-600 transition-all"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={uploading || selectedFiles.length === 0}
                      onClick={() => void handleSubmit()}
                      className="rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-purple-600/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {uploading ? "Submitting..." : "Submit Assignment"}
                    </button>
                  </div>
                </div>
              ) : (
                history?.submission_block_reason && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                    {history.submission_block_reason}
                  </div>
                )
              )}

              {/* Submission History */}
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">
                  Submission History ({history?.attempts.length ?? 0})
                </h3>

                {!history || history.attempts.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500">
                    You have not submitted this assignment yet.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {history.attempts.map((attempt) => (
                      <div
                        key={attempt.id}
                        className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-zinc-900">
                              Attempt #{attempt.attempt_number}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${badgeClasses(
                                attempt.submission_status,
                                attempt.is_late
                              )}`}
                            >
                              {attempt.display_status}
                            </span>
                          </div>
                          <span className="text-xs text-zinc-500">
                            Submitted: {formatDateTime(attempt.submitted_at)}
                          </span>
                        </div>

                        {attempt.submission_comments && (
                          <p className="mt-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
                            <span className="font-semibold text-zinc-500">
                              Your comment:{" "}
                            </span>
                            {attempt.submission_comments}
                          </p>
                        )}

                        <div className="mt-3 space-y-1.5">
                          {attempt.files.map((file) => (
                            <div
                              key={file.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-zinc-800">
                                  {file.original_filename}
                                </p>
                                <p className="text-[11px] text-zinc-400">
                                  {file.file_extension
                                    .replace(".", "")
                                    .toUpperCase()}{" "}
                                  · {formatBytes(file.file_size)}
                                </p>
                              </div>
                              <a
                                href={`/api/study-materials/submissions/${encodeURIComponent(attempt.id)}/files/${encodeURIComponent(file.id)}/download`}
                                className="shrink-0 rounded-lg bg-white px-3 py-1 font-semibold text-purple-700 ring-1 ring-purple-200 hover:bg-purple-50"
                              >
                                Download
                              </a>
                            </div>
                          ))}
                        </div>

                        {(attempt.submission_status === "SUBMITTED" ||
                          attempt.submission_status === "UNDER_REVIEW") && (
                          <div className="mt-3 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-zinc-700">
                                Add clarification or extra file
                              </span>
                              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-purple-700 ring-1 ring-purple-200 hover:bg-purple-50">
                                {addingFileId === attempt.id
                                  ? "Uploading..."
                                  : "+ Attach Extra File"}
                                <input
                                  type="file"
                                  multiple
                                  accept={allowedExts.join(",")}
                                  disabled={addingFileId === attempt.id}
                                  onChange={(e) => {
                                    void handleAddExtraFiles(
                                      attempt.id,
                                      e.target.files
                                    );
                                    e.target.value = "";
                                  }}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={extraCommentMap[attempt.id] || ""}
                                onChange={(e) =>
                                  setExtraCommentMap((prev) => ({
                                    ...prev,
                                    [attempt.id]: e.target.value,
                                  }))
                                }
                                placeholder="Add a comment or clarification for faculty..."
                                className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-purple-500"
                              />
                              <button
                                type="button"
                                disabled={
                                  addingNoteId === attempt.id ||
                                  !(extraCommentMap[attempt.id] || "").trim()
                                }
                                onClick={() =>
                                  void handleAddClarification(attempt.id)
                                }
                                className="shrink-0 rounded-lg bg-purple-600 px-3 py-1.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                              >
                                {addingNoteId === attempt.id ? "Sending..." : "Send"}
                              </button>
                            </div>
                          </div>
                        )}

                        {(attempt.marks_obtained != null ||
                          attempt.faculty_feedback) && (
                          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-emerald-900">
                                Faculty Evaluation
                              </span>
                              {attempt.marks_obtained != null && (
                                <span className="rounded-lg bg-white px-2.5 py-0.5 font-extrabold text-emerald-700 ring-1 ring-emerald-200">
                                  Marks: {attempt.marks_obtained}
                                  {assignment?.max_marks != null
                                    ? ` / ${assignment.max_marks}`
                                    : ""}
                                </span>
                              )}
                            </div>
                            {attempt.faculty_feedback && (
                              <p className="mt-1.5 whitespace-pre-wrap text-emerald-900">
                                {attempt.faculty_feedback}
                              </p>
                            )}
                            {attempt.evaluated_at && (
                              <p className="mt-1 text-[11px] text-emerald-700/80">
                                Evaluated{" "}
                                {attempt.evaluator_name
                                  ? `by ${attempt.evaluator_name} · `
                                  : ""}
                                {formatDateTime(attempt.evaluated_at)}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
