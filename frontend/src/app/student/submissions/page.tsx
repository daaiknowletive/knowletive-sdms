
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Attachment = {
  id: string;
  file_name?: string;
  original_filename?: string;
  filename?: string;
  content_type?: string;
};

type Evaluation = {
  id?: string;
  marks_obtained?: number;
  marks?: number;
  feedback?: string;
  remarks?: string;
  evaluated_at?: string;
  evaluated_by_name?: string;
};

type Submission = {
  id: string;
  assignment_id?: string;
  assignment?: {
    id?: string;
    title?: string;
    name?: string;
    subject?: string;
    total_marks?: number;
    max_marks?: number;
  };
  assignment_title?: string;
  title?: string;
  attempt_number?: number;
  status?: string;
  submitted_at?: string;
  created_at?: string;
  marks_obtained?: number;
  marks?: number;
  total_marks?: number;
  max_marks?: number;
  feedback?: string;
  remarks?: string;
  evaluated_at?: string;
  attachments?: Attachment[];
  evaluations?: Evaluation[];
};

const API = "/api/work-submissions";

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function getStatus(status?: string) {
  const value = (status || "PENDING").toUpperCase();

  if (["EVALUATED", "GRADED", "COMPLETED"].includes(value)) {
    return {
      label: "Evaluated",
      style: "bg-green-100 text-green-700",
    };
  }

  if (["RETURNED", "RESUBMISSION_REQUIRED"].includes(value)) {
    return {
      label: "Returned",
      style: "bg-orange-100 text-orange-700",
    };
  }

  if (["SUBMITTED", "PENDING", "UNDER_REVIEW"].includes(value)) {
    return {
      label: value === "SUBMITTED" ? "Submitted" : "Pending",
      style: "bg-blue-100 text-blue-700",
    };
  }

  return {
    label: value.replaceAll("_", " "),
    style: "bg-gray-100 text-gray-700",
  };
}

function getMarks(submission: Submission) {
  const latest = submission.evaluations?.[0];

  return (
    latest?.marks_obtained ??
    latest?.marks ??
    submission.marks_obtained ??
    submission.marks
  );
}

function getFeedback(submission: Submission) {
  const latest = submission.evaluations?.[0];

  return (
    latest?.feedback ||
    latest?.remarks ||
    submission.feedback ||
    submission.remarks ||
    ""
  );
}

export default function StudentSubmissionsPage() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [downloading, setDownloading] = useState<string | null>(null);

  const loadSubmissions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `${API}/my-submissions?page=1&page_size=100`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          data?.detail || "Unable to load your submissions."
        );
      }

      const data = await response.json();
      setSubmissions(Array.isArray(data) ? data : data?.items || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading submissions."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((item) => {
      const title =
        item.assignment?.title ||
        item.assignment?.name ||
        item.assignment_title ||
        item.title ||
        "Assignment";

      const matchesSearch = title
        .toLowerCase()
        .includes(search.toLowerCase());

      const status = getStatus(item.status).label.toUpperCase();
      const matchesFilter =
        filter === "ALL" ||
        (filter === "EVALUATED" && status === "EVALUATED") ||
        (filter === "PENDING" && status === "PENDING") ||
        (filter === "RETURNED" && status === "RETURNED") ||
        (filter === "SUBMITTED" && status === "SUBMITTED");

      return matchesSearch && matchesFilter;
    });
  }, [submissions, search, filter]);

  const evaluatedCount = submissions.filter((item) =>
    ["EVALUATED", "GRADED", "COMPLETED"].includes(
      (item.status || "").toUpperCase()
    )
  ).length;

  const returnedCount = submissions.filter((item) =>
    ["RETURNED", "RESUBMISSION_REQUIRED"].includes(
      (item.status || "").toUpperCase()
    )
  ).length;

  const pendingCount = submissions.filter((item) =>
    ["PENDING", "SUBMITTED", "UNDER_REVIEW"].includes(
      (item.status || "").toUpperCase()
    )
  ).length;

  async function downloadAttachment(
    submissionId: string,
    attachment: Attachment
  ) {
    const attachmentId = attachment.id;
    const key = `${submissionId}-${attachmentId}`;

    try {
      setDownloading(key);

      const response = await fetch(
        `${API}/submissions/${submissionId}/attachments/${attachmentId}/download`
      );

      if (!response.ok) {
        throw new Error("Unable to download this attachment.");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        attachment.original_filename ||
        attachment.file_name ||
        attachment.filename ||
        "submission-file";

      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Download failed."
      );
    } finally {
      setDownloading(null);
    }
  }

  const getAssignmentTitle = (item: Submission) =>
    item.assignment?.title ||
    item.assignment?.name ||
    item.assignment_title ||
    item.title ||
    "Assignment";

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            My Submissions & Feedback
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            View your assignment submissions, marks and faculty feedback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
        <Link
            href="/student/dashboard"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
            ← Back to Dashboard
        </Link>

        <button
            onClick={loadSubmissions}
            disabled={loading}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
            {loading ? "Refreshing..." : "Refresh"}
        </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Submissions" value={submissions.length} />
        <StatCard title="Evaluated" value={evaluatedCount} color="green" />
        <StatCard title="Pending" value={pendingCount} color="blue" />
        <StatCard title="Returned" value={returnedCount} color="orange" />
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search assignment..."
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500 lg:max-w-sm"
          />

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="ALL">All Submissions</option>
            <option value="EVALUATED">Evaluated</option>
            <option value="PENDING">Pending</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="RETURNED">Returned</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center text-gray-500">
          Loading your submissions...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="font-medium text-red-700">{error}</p>
          <button
            onClick={loadSubmissions}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      ) : filteredSubmissions.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center">
          <div className="text-4xl">📄</div>
          <h3 className="mt-3 font-semibold text-gray-800">
            No submissions found
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Your assignment submission history will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSubmissions.map((item) => {
            const status = getStatus(item.status);
            const marks = getMarks(item);
            const feedback = getFeedback(item);
            const maxMarks =
              item.assignment?.total_marks ??
              item.assignment?.max_marks ??
              item.max_marks ??
              item.total_marks;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">
                      {getAssignmentTitle(item)}
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Attempt #{item.attempt_number || 1}
                      {" • "}
                      Submitted: {formatDate(item.submitted_at || item.created_at)}
                    </p>
                  </div>

                  <span
                    className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${status.style}`}
                  >
                    {status.label}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-gray-100 pt-4 sm:grid-cols-3">
                  <InfoItem
                    label="Marks Obtained"
                    value={
                      marks !== undefined && marks !== null
                        ? `${marks}${maxMarks != null ? ` / ${maxMarks}` : ""}`
                        : "Not evaluated"
                    }
                  />
                  <InfoItem
                    label="Evaluation Date"
                    value={formatDate(
                      item.evaluated_at || item.evaluations?.[0]?.evaluated_at
                    )}
                  />
                  <InfoItem
                    label="Attachments"
                    value={`${item.attachments?.length || 0} file(s)`}
                  />
                </div>

                {feedback && (
                  <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                      Faculty Feedback
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">
                      {feedback}
                    </p>
                  </div>
                )}

                {item.attachments && item.attachments.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-semibold text-gray-700">
                      Submitted Files
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {item.attachments.map((attachment) => {
                        const key = `${item.id}-${attachment.id}`;

                        return (
                          <button
                            key={attachment.id}
                            onClick={() =>
                              downloadAttachment(item.id, attachment)
                            }
                            disabled={downloading === key}
                            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                          >
                            <span>📎</span>
                            <span className="max-w-48 truncate">
                              {attachment.original_filename ||
                                attachment.file_name ||
                                attachment.filename ||
                                "Download file"}
                            </span>
                            <span>
                              {downloading === key ? "..." : "↓"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {item.evaluations && item.evaluations.length > 1 && (
                  <details className="mt-4">
                    <summary className="cursor-pointer text-sm font-medium text-blue-700">
                      View evaluation history ({item.evaluations.length})
                    </summary>
                    <div className="mt-3 space-y-2">
                      {item.evaluations.map((evaluation, index) => (
                        <div
                          key={evaluation.id || index}
                          className="rounded-lg bg-gray-50 p-3 text-sm"
                        >
                          <p className="font-medium text-gray-800">
                            Evaluation {index + 1}
                            {" — "}
                            {evaluation.marks_obtained ??
                              evaluation.marks ??
                              "—"}{" "}
                            marks
                          </p>
                          {evaluation.feedback && (
                            <p className="mt-1 text-gray-600">
                              {evaluation.feedback}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-gray-400">
                            {formatDate(evaluation.evaluated_at)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatCard({
  title,
  value,
  color = "gray",
}: {
  title: string;
  value: number;
  color?: "gray" | "green" | "blue" | "orange";
}) {
  const colors = {
    gray: "text-gray-900",
    green: "text-green-700",
    blue: "text-blue-700",
    orange: "text-orange-700",
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-gray-500">{title}</p>
      <p className={`mt-2 text-3xl font-bold ${colors[color]}`}>{value}</p>
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-gray-800">{value}</p>
    </div>
  );
}
