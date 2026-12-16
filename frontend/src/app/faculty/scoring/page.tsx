
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type Batch = {
  id: string;
  name: string;
  code: string | null;
};

type Category = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  weight: number;
  max_points: number;
  is_active: boolean;
};

type Period = {
  id: string;
  batch_id: string;
  name: string;
  start_date: string;
  end_date: string;
  total_points: number;
  status: "DRAFT" | "ACTIVE" | "COMPLETED";
};

type EligibleStudent = {
  id: string;
  student_code: string;
  roll_number: string | null;
  status: string;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  user: {
    full_name: string;
    email: string;
  };
};

type ScoreInput = {
  category_id: string;
  awarded_points: string;
  feedback: string;
};

type SavedScore = {
  id: string;
  student_id: string;
  period_id: string;
  total_score: number;
  remarks: string | null;
  status: string;
  evaluated_at: string | null;
  student?: {
    student_code?: string;
    roll_number?: string | null;
    profile_photo_url?: string | null;
    profile_pic_url?: string | null;
    user?: { full_name?: string } | null;
  } | null;
  period?: { name?: string; start_date?: string; end_date?: string } | null;
  evaluator?: {
    employee_code?: string;
    user?: { full_name?: string } | null;
  } | null;
  details?: Array<{
    id: string;
    awarded_points: number;
    feedback: string | null;
    category?: { name?: string; max_points?: number; weight?: number } | null;
  }>;
};

type ApiList<T> = {
  items?: T[];
  data?: T[];
  results?: T[];
};

const INPUT_CLASS =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100";

const BUTTON_CLASS =
  "rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

async function readResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) return null;

  try {
    return JSON.parse(text);
  } catch {
    return { detail: text };
  }
}

function getRows<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];

  if (data && typeof data === "object") {
    const value = data as ApiList<T>;

    if (Array.isArray(value.items)) return value.items;
    if (Array.isArray(value.data)) return value.data;
    if (Array.isArray(value.results)) return value.results;
  }

  return [];
}

function getError(data: unknown, fallback: string): string {
  if (data && typeof data === "object") {
    const detail = (data as { detail?: unknown }).detail;

    if (typeof detail === "string") return detail;

    if (Array.isArray(detail)) {
      return detail
        .map((item) =>
          item && typeof item === "object" && "msg" in item
            ? String((item as { msg: unknown }).msg)
            : String(item)
        )
        .join("; ");
    }
  }

  return fallback;
}

function formatDate(value: string) {
  if (!value) return "—";

  return new Date(`${value}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

export default function FacultyScoringPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [students, setStudents] = useState<EligibleStudent[]>([]);
  const [draftScores, setDraftScores] = useState<SavedScore[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [publishingDraftId, setPublishingDraftId] = useState("");
  const [publishedScores, setPublishedScores] = useState<SavedScore[]>([]);
  const [loadingPublished, setLoadingPublished] = useState(false);

  const [batchId, setBatchId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [studentId, setStudentId] = useState("");

  const [scores, setScores] = useState<ScoreInput[]>([]);
  const [remarks, setRemarks] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadingPeriods, setLoadingPeriods] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const activeCategories = useMemo(
    () => categories.filter((category) => category.is_active),
    [categories]
  );

  const selectedPeriod = periods.find(
    (period) => period.id === periodId
  );

  const selectedStudent = students.find(
    (student) => student.id === studentId
  );

  const weightedScore = useMemo(() => {
    if (!activeCategories.length) return 0;

    let total = 0;
    let totalWeight = 0;

    for (const category of activeCategories) {
      const entry = scores.find(
        (item) => item.category_id === category.id
      );

      const points = Number(entry?.awarded_points || 0);

      total +=
        (points / Number(category.max_points)) *
        Number(category.weight);

      totalWeight += Number(category.weight);
    }

    return totalWeight > 0
      ? (total / totalWeight) * 100
      : 0;
  }, [activeCategories, scores]);

  const updateScore = (
    categoryId: string,
    field: "awarded_points" | "feedback",
    value: string
  ) => {
    setScores((previous) =>
      previous.map((item) =>
        item.category_id === categoryId
          ? { ...item, [field]: value }
          : item
      )
    );
  };

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const today = new Date().toISOString().slice(0, 10);

      const [batchResponse, categoryResponse] = await Promise.all([
        fetch(
          `/api/admin/attendance?attendance_date=${today}`,
          { cache: "no-store" }
        ),
        fetch("/api/admin/scoring/categories", {
          cache: "no-store",
        }),
      ]);

      const batchData = await batchResponse.json();
      const categoryData = await categoryResponse.json();

      if (!batchResponse.ok) {
        throw new Error(
          getError(batchData, "Unable to load assigned batches.")
        );
      }

      if (!categoryResponse.ok) {
        throw new Error(
          getError(categoryData, "Unable to load scoring categories.")
        );
      }

      setBatches(getRows<Batch>(batchData));
      setCategories(getRows<Category>(categoryData));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to initialize Academic Scoring."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const loadPeriods = useCallback(async (selectedBatch: string) => {
    setPeriods([]);
    setPeriodId("");
    setStudents([]);
    setStudentId("");

    if (!selectedBatch) return;

    setLoadingPeriods(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/scoring/periods?batch_id=${encodeURIComponent(
          selectedBatch
        )}&page=1&page_size=100`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getError(data, "Unable to load scoring periods.")
        );
      }

      const rows = getRows<Period>(data);
      setPeriods(rows);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load scoring periods."
      );
    } finally {
      setLoadingPeriods(false);
    }
  }, []);

  const loadDraftScores = useCallback(async (selectedPeriod: string) => {
    if (!selectedPeriod) {
      setDraftScores([]);
      return;
    }

    setLoadingDrafts(true);
    try {
      const response = await fetch(
        `/api/admin/scoring/scores?period_id=${encodeURIComponent(
          selectedPeriod
        )}&status=DRAFT&page=1&page_size=100`,
        { cache: "no-store" }
      );
      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(getError(data, "Unable to load saved draft scores."));
      }

      setDraftScores(getRows<SavedScore>(data));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load saved draft scores."
      );
    } finally {
      setLoadingDrafts(false);
    }
  }, []);

  const loadPublishedScores = useCallback(async (selectedPeriod: string) => {
    if (!selectedPeriod) {
      setPublishedScores([]);
      return;
    }

    setLoadingPublished(true);
    try {
      const response = await fetch(
        `/api/admin/scoring/scores?period_id=${encodeURIComponent(
          selectedPeriod
        )}&status=PUBLISHED&page=1&page_size=100`,
        { cache: "no-store" }
      );
      const data = await readResponse(response);
      if (!response.ok) {
        throw new Error(getError(data, "Unable to load published evaluations."));
      }
      setPublishedScores(getRows<SavedScore>(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load published evaluations.");
    } finally {
      setLoadingPublished(false);
    }
  }, []);

  const loadEligibleStudents = useCallback(
    async (selectedPeriod: string) => {
      setStudents([]);
      setStudentId("");
      setScores([]);
      setRemarks("");

      if (!selectedPeriod) {
        setDraftScores([]);
        return;
      }

      setLoadingStudents(true);
      setError("");
      setSuccess("");

      try {
        const response = await fetch(
          `/api/admin/scoring/periods/${encodeURIComponent(
            selectedPeriod
          )}/eligible-students`,
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            getError(data, "Unable to load eligible students.")
          );
        }

        setStudents(getRows<EligibleStudent>(data));
        await Promise.all([
          loadDraftScores(selectedPeriod),
          loadPublishedScores(selectedPeriod),
        ]);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load eligible students."
        );
      } finally {
        setLoadingStudents(false);
      }
    },
    [loadDraftScores]
  );

  useEffect(() => {
    if (!studentId) {
      setScores([]);
      return;
    }

    setScores(
      activeCategories.map((category) => ({
        category_id: category.id,
        awarded_points: "",
        feedback: "",
      }))
    );
    setRemarks("");
  }, [studentId, activeCategories]);

  const validateForm = () => {
    if (!batchId || !periodId || !studentId) {
      setError("Select a batch, scoring period and student.");
      return false;
    }

    if (selectedPeriod?.status !== "ACTIVE") {
      setError("Only ACTIVE scoring periods accept scores.");
      return false;
    }

    if (!activeCategories.length) {
      setError("No active scoring categories are available.");
      return false;
    }

    for (const category of activeCategories) {
      const entry = scores.find(
        (item) => item.category_id === category.id
      );

      if (
        !entry ||
        entry.awarded_points.trim() === "" ||
        !Number.isFinite(Number(entry.awarded_points))
      ) {
        setError(`Enter marks for ${category.name}.`);
        return false;
      }

      const points = Number(entry.awarded_points);

      if (points < 0 || points > Number(category.max_points)) {
        setError(
          `${category.name}: marks must be between 0 and ${category.max_points}.`
        );
        return false;
      }
    }

    setError("");
    return true;
  };

  const publishSavedDraft = async (scoreId: string) => {
    setPublishingDraftId(scoreId);
    setError("");
    setSuccess("");

    try {
      const publishResponse = await fetch(
        `/api/admin/scoring/scores/${encodeURIComponent(scoreId)}/publish`,
        { method: "PATCH", headers: { "Content-Type": "application/json" } }
      );
      const publishData = await readResponse(publishResponse);

      if (!publishResponse.ok) {
        throw new Error(
          getError(publishData, "Unable to publish this saved draft.")
        );
      }

      // The publish proxy may return an empty body. Verify the persisted status
      // with the score detail endpoint instead of parsing an empty response.
      const verifyResponse = await fetch(
        `/api/admin/scoring/scores/${encodeURIComponent(scoreId)}`,
        { cache: "no-store" }
      );
      const verifyData = await readResponse(verifyResponse);

      if (!verifyResponse.ok || !verifyData || typeof verifyData !== "object") {
        throw new Error(
          "Publish request was accepted, but the final score status could not be verified. Refresh drafts and check again."
        );
      }

      const verifiedScore = verifyData as SavedScore;
      if (String(verifiedScore.status).toUpperCase() !== "PUBLISHED") {
        await loadDraftScores(periodId);
        throw new Error(
          "The score is still a draft. You can retry publishing it from Saved Drafts."
        );
      }

      setDraftScores((previous) => previous.filter((score) => score.id !== scoreId));
      setSuccess("Student score published successfully.");
    } catch (err) {
      await loadDraftScores(periodId);
      setError(
        err instanceof Error ? err.message : "Unable to publish saved draft."
      );
    } finally {
      setPublishingDraftId("");
    }
  };

  const saveScore = async (publish: boolean) => {
    if (!validateForm()) return;

    setSaving(true);
    setPublishing(publish);
    setError("");
    setSuccess("");

    try {
      const payload = {
        student_id: studentId,
        period_id: periodId,
        remarks: remarks.trim() || null,
        details: scores.map((item) => ({
          category_id: item.category_id,
          awarded_points: Number(item.awarded_points),
          feedback: item.feedback.trim() || null,
        })),
      };

      const response = await fetch("/api/admin/scoring/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(getError(data, "Unable to save student score."));
      }

      if (!data || typeof data !== "object" || !("id" in data)) {
        throw new Error(
          "The save response did not include a score ID. Refresh the page and check Saved Drafts before trying again."
        );
      }

      const createdScoreId = String((data as { id: unknown }).id);

      // The POST has succeeded. Clear the form and refresh eligibility BEFORE
      // attempting publish, so a publish failure can never cause a duplicate POST.
      setStudentId("");
      setScores([]);
      setRemarks("");
      setSuccess("Score saved as a draft. Updating eligible students...");
      await loadEligibleStudents(periodId);

      if (publish) {
        await publishSavedDraft(createdScoreId);
      } else {
        setSuccess("Student score saved successfully as a draft.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save student score."
      );
    } finally {
      setSaving(false);
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="rounded-2xl bg-white px-8 py-6 text-sm font-semibold text-slate-600 shadow-sm">
          Loading Academic Scoring...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] px-4 py-6 text-slate-800 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/faculty/dashboard"
              className="mb-3 inline-flex text-sm font-semibold text-violet-700 hover:text-violet-900"
            >
              ← Back to Faculty Dashboard
            </Link>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Academic Scoring
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Evaluate student performance and manage academic scores.
            </p>
          </div>

          <div className="rounded-2xl border border-violet-100 bg-violet-50 px-5 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">
              Weighted Score Preview
            </p>
            <p className="mt-1 text-2xl font-extrabold text-violet-800">
              {weightedScore.toFixed(2)}%
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {success}
          </div>
        )}

        <section className="mb-6 grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-3">
          <div>
            <label className="text-sm font-semibold text-slate-700">
              Select Batch
            </label>

            <select
              className={INPUT_CLASS}
              value={batchId}
              onChange={(event) => {
                const value = event.target.value;
                setBatchId(value);
                loadPeriods(value);
              }}
            >
              <option value="">Choose assigned batch</option>
              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.name}
                  {batch.code ? ` (${batch.code})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-700">
              Scoring Period
            </label>

            <select
              className={INPUT_CLASS}
              value={periodId}
              disabled={!batchId || loadingPeriods}
              onChange={(event) => {
                const value = event.target.value;
                setPeriodId(value);
                loadEligibleStudents(value);
              }}
            >
              <option value="">
                {loadingPeriods
                  ? "Loading periods..."
                  : "Choose scoring period"}
              </option>

              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.name} — {period.status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-700">
              Select Student
            </label>

            <select
              className={INPUT_CLASS}
              value={studentId}
              disabled={!periodId || loadingStudents}
              onChange={(event) => setStudentId(event.target.value)}
            >
              <option value="">
                {loadingStudents
                  ? "Loading students..."
                  : "Choose eligible student"}
              </option>

              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.user.full_name} — {student.student_code}
                </option>
              ))}
            </select>
          </div>
        </section>

        {selectedPeriod && (
          <section className="mb-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">
                Period
              </p>
              <p className="mt-1 font-bold text-slate-800">
                {selectedPeriod.name}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">
                Duration
              </p>
              <p className="mt-1 font-semibold text-slate-800">
                {formatDate(selectedPeriod.start_date)} –{" "}
                {formatDate(selectedPeriod.end_date)}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">
                Period Status
              </p>
              <span
                className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                  selectedPeriod.status === "ACTIVE"
                    ? "bg-green-100 text-green-700"
                    : selectedPeriod.status === "COMPLETED"
                      ? "bg-slate-100 text-slate-600"
                      : "bg-amber-100 text-amber-700"
                }`}
              >
                {selectedPeriod.status}
              </span>
            </div>
          </section>
        )}

        {selectedPeriod && (
          <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
            <div>
              <h2 className="font-bold text-slate-900">Published Evaluation Reports</h2>
              <p className="mt-1 text-xs text-slate-500">
                Download reports for students evaluated in this scoring period.
              </p>
            </div>
            <Link
              href={`/faculty/scoring/report?batch_id=${encodeURIComponent(batchId)}&period_id=${encodeURIComponent(periodId)}`}
              className="rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
            >
              Download Overall PDF
            </Link>
          </section>
        )}

        {selectedPeriod && (
          <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
              <div>
                <h2 className="font-bold text-slate-900">Published Student Marks</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Your published evaluations with category-wise marks and feedback.
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                {publishedScores.length} published
              </span>
            </div>
            {loadingPublished ? (
              <p className="p-5 text-sm text-slate-500">Loading published marks...</p>
            ) : publishedScores.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">No published marks for this period yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-5 py-3">Overall</th>
                      <th className="px-5 py-3">Category-wise marks</th>
                      <th className="px-5 py-3">Evaluation date</th>
                      <th className="px-5 py-3">Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {publishedScores.map((score) => (
                      <tr key={score.id} className="align-top">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              src={score.student?.profile_pic_url ?? score.student?.profile_photo_url}
                              name={score.student?.user?.full_name || "Student"}
                              size="sm"
                              fallbackClassName="bg-gradient-to-br from-violet-500 to-indigo-600 font-bold text-white"
                            />
                            <div>
                              <p className="font-semibold text-slate-800">
                                {score.student?.user?.full_name || "Student name unavailable"}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {score.student?.student_code || score.student_id}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 font-bold text-violet-700">
                          {Number(score.total_score).toFixed(2)}%
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-2">
                            {(score.details || []).map((detail) => (
                              <div key={detail.id} className="flex min-w-[230px] justify-between gap-4">
                                <span className="text-slate-600">{detail.category?.name || "Category"}</span>
                                <span className="font-semibold text-slate-800">
                                  {Number(detail.awarded_points).toFixed(2)} / {Number(detail.category?.max_points ?? 100).toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                          {score.remarks && (
                            <p className="mt-2 max-w-[300px] text-xs text-slate-500">
                              Remarks: {score.remarks}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          {score.evaluated_at ? new Date(score.evaluated_at).toLocaleDateString("en-IN") : "—"}
                        </td>
                        <td className="px-5 py-4">
                          <Link
                            href={`/faculty/scoring/report?batch_id=${encodeURIComponent(batchId)}&period_id=${encodeURIComponent(periodId)}&student_id=${encodeURIComponent(score.student_id)}`}
                            className="font-semibold text-violet-700 hover:text-violet-900"
                          >
                            Download PDF
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {selectedPeriod && (
          <section className="mb-6 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-slate-900">Saved Drafts</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Publish an existing draft here. Retrying publish will not create another score.
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadDraftScores(periodId)}
                disabled={loadingDrafts || Boolean(publishingDraftId)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {loadingDrafts ? "Refreshing..." : "Refresh drafts"}
              </button>
            </div>

            {loadingDrafts && draftScores.length === 0 ? (
              <p className="text-sm text-slate-500">Loading saved drafts...</p>
            ) : draftScores.length === 0 ? (
              <p className="text-sm text-slate-500">No saved drafts for this period.</p>
            ) : (
              <div className="space-y-3">
                {draftScores.map((draft) => (
                  <div
                    key={draft.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/50 p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        Student ID: {draft.student_id}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Score: {Number(draft.total_score || 0).toFixed(2)}% · Draft
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => publishSavedDraft(draft.id)}
                      disabled={Boolean(publishingDraftId) || saving}
                      className={`${BUTTON_CLASS} bg-violet-700 text-white hover:bg-violet-800`}
                    >
                      {publishingDraftId === draft.id ? "Publishing..." : "Publish saved draft"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {selectedStudent && (
          <section className="mb-6 rounded-2xl border border-violet-100 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-violet-600">
              Student Being Evaluated
            </p>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={selectedStudent.profile_pic_url ?? selectedStudent.profile_photo_url}
                  name={selectedStudent.user.full_name}
                  size="lg"
                  fallbackClassName="bg-gradient-to-br from-violet-500 to-indigo-600 font-bold text-white"
                />
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {selectedStudent.user.full_name}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Student Code: {selectedStudent.student_code}
                    {selectedStudent.roll_number
                      ? ` | Roll No: ${selectedStudent.roll_number}`
                      : ""}
                  </p>
                </div>
              </div>

              <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-700">
                ELIGIBLE
              </span>
            </div>
          </section>
        )}

        {selectedStudent && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-5">
              <h2 className="text-lg font-bold text-slate-900">
                Category-wise Evaluation
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter marks and individual feedback for each active category.
              </p>
            </div>

            {activeCategories.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No active scoring categories are configured.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeCategories.map((category) => {
                  const entry = scores.find(
                    (item) => item.category_id === category.id
                  );

                  return (
                    <div
                      key={category.id}
                      className="grid gap-4 p-5 lg:grid-cols-[1fr_170px_1.3fr]"
                    >
                      <div>
                        <h3 className="font-bold text-slate-800">
                          {category.name}
                        </h3>

                        <p className="mt-1 text-xs text-slate-500">
                          {category.code}
                          {category.description
                            ? ` — ${category.description}`
                            : ""}
                        </p>

                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                          <span className="rounded-lg bg-violet-50 px-2 py-1 font-semibold text-violet-700">
                            Weight: {category.weight}%
                          </span>

                          <span className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-600">
                            Maximum: {category.max_points}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-600">
                          Awarded Marks
                        </label>

                        <input
                          type="number"
                          min="0"
                          max={category.max_points}
                          step="0.01"
                          className={INPUT_CLASS}
                          placeholder={`0 - ${category.max_points}`}
                          value={entry?.awarded_points ?? ""}
                          onChange={(event) =>
                            updateScore(
                              category.id,
                              "awarded_points",
                              event.target.value
                            )
                          }
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-600">
                          Feedback
                        </label>

                        <input
                          type="text"
                          className={INPUT_CLASS}
                          placeholder="Enter category feedback (optional)"
                          value={entry?.feedback ?? ""}
                          onChange={(event) =>
                            updateScore(
                              category.id,
                              "feedback",
                              event.target.value
                            )
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-slate-100 p-5">
              <label className="text-sm font-semibold text-slate-700">
                Overall Remarks
              </label>

              <textarea
                rows={3}
                className={INPUT_CLASS}
                placeholder="Enter overall student performance remarks..."
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Calculated Weighted Score
                  </p>

                  <p className="mt-1 text-2xl font-extrabold text-violet-700">
                    {weightedScore.toFixed(2)}%
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={saving || selectedPeriod?.status !== "ACTIVE"}
                    onClick={() => saveScore(false)}
                    className={`${BUTTON_CLASS} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
                  >
                    {saving && !publishing
                      ? "Saving..."
                      : "Save as Draft"}
                  </button>

                  <button
                    type="button"
                    disabled={saving || selectedPeriod?.status !== "ACTIVE"}
                    onClick={() => saveScore(true)}
                    className={`${BUTTON_CLASS} bg-violet-700 text-white hover:bg-violet-800`}
                  >
                    {saving && publishing
                      ? "Publishing..."
                      : "Save & Publish"}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {!selectedStudent && periodId && !loadingStudents && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <h3 className="font-bold text-slate-700">
              No student selected
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              {students.length
                ? "Select an eligible student to begin evaluation."
                : "No eligible students are currently available for this period."}
            </p>
          </div>
        )}

        {!batchId && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <h3 className="font-bold text-slate-700">
              Select a batch to begin
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              Your assigned batches will appear in the selection above.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
