
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Category {
  id: string;
  code: string;
  name: string;
  weight: number;
  max_points: number;
}

interface ScoreDetail {
  id: string;
  category_id: string;
  awarded_points: number;
  feedback?: string | null;
  category?: Category | null;
}

interface StudentScore {
  id: string;
  student_id: string;
  period_id: string;
  total_score: number;
  remarks?: string | null;
  status: string;
  evaluated_at: string;
  details: ScoreDetail[];
}

interface ResultsResponse {
  items: StudentScore[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
    total_pages: number;
  };
}

export default function StudentScoringPage() {
  const [results, setResults] = useState<StudentScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const fetchResults = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `/api/scoring/scores/my-results?page=${page}&page_size=20`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load academic results."
        );
      }

      const payload = data as ResultsResponse;

      setResults(payload.items || []);
      setTotalPages(payload.pagination?.total_pages || 1);
      setTotalRecords(payload.pagination?.total || 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading results."
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const averageScore =
    results.length > 0
      ? results.reduce(
          (sum, item) => sum + Number(item.total_score),
          0
        ) / results.length
      : 0;

  const getPerformance = (score: number) => {
    if (score >= 90) return "Excellent";
    if (score >= 75) return "Very Good";
    if (score >= 60) return "Good";
    if (score >= 40) return "Average";
    return "Needs Improvement";
  };

  const formatDate = (value: string) => {
    return new Date(value).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-[#17243a]">
      <header className="flex min-h-[82px] items-center justify-between border-b border-[#e6ebf2] bg-white px-5 sm:px-8">
        <div>
          <div className="text-xs text-[#7b8798]">
            Knowletive / Student Portal / Academic Scoring
          </div>
          <h1 className="mt-1 text-xl font-bold">
            My Academic Results
          </h1>
        </div>

        <Link
          href="/student/dashboard"
          className="rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
        >
          ← Dashboard
        </Link>
      </header>

      <div className="mx-auto max-w-[1400px] p-5 sm:p-8">
        <section className="mb-8 overflow-hidden rounded-2xl bg-gradient-to-r from-[#102746] to-[#1e4d85] p-7 text-white shadow-lg">
          <div className="text-xs font-bold tracking-[1.5px] text-blue-200">
            STUDENT PERFORMANCE CENTRE
          </div>

          <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
            My Academic Scoring
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100">
            View your published academic scores, category-wise
            performance and feedback provided by your faculty.
          </p>
        </section>

        {error && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <span>{error}</span>
            <button
              onClick={fetchResults}
              className="font-bold underline"
            >
              Try Again
            </button>
          </div>
        )}

        <section className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <article className="rounded-2xl border border-[#e8edf4] bg-white p-6 shadow-sm">
            <div className="text-sm text-[#718096]">
              Published Evaluations
            </div>
            <div className="mt-4 text-3xl font-bold text-blue-700">
              {loading ? "—" : totalRecords}
            </div>
            <p className="mt-2 text-xs text-[#8995a6]">
              Total published academic records
            </p>
          </article>

          <article className="rounded-2xl border border-[#e8edf4] bg-white p-6 shadow-sm">
            <div className="text-sm text-[#718096]">
              Average Score
            </div>
            <div className="mt-4 text-3xl font-bold text-emerald-600">
              {loading ? "—" : `${averageScore.toFixed(2)}%`}
            </div>
            <p className="mt-2 text-xs text-[#8995a6]">
              Average of results on this page
            </p>
          </article>

          <article className="rounded-2xl border border-[#e8edf4] bg-white p-6 shadow-sm">
            <div className="text-sm text-[#718096]">
              Latest Performance
            </div>
            <div className="mt-4 text-2xl font-bold text-violet-700">
              {loading
                ? "—"
                : results.length > 0
                  ? getPerformance(Number(results[0].total_score))
                  : "Not Available"}
            </div>
            <p className="mt-2 text-xs text-[#8995a6]">
              Based on the latest published result
            </p>
          </article>
        </section>

        <section className="rounded-2xl border border-[#e8edf4] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">
                Published Evaluation Records
              </h3>
              <p className="mt-1 text-xs text-[#8995a6]">
                Your published scores and faculty feedback
              </p>
            </div>

            <button
              onClick={fetchResults}
              disabled={loading}
              className="rounded-lg border border-[#e5eaf2] px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              {loading ? "Loading..." : "Refresh"}
            </button>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-[#8995a6]">
              Loading your academic results...
            </div>
          ) : results.length === 0 && !error ? (
            <div className="py-16 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-2xl font-bold text-blue-700">
                AS
              </div>
              <h4 className="mt-4 font-bold">
                No Published Results Yet
              </h4>
              <p className="mt-2 text-sm text-[#8995a6]">
                Your published academic scores will appear here
                once your faculty releases them.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {results.map((score) => (
                <article
                  key={score.id}
                  className="rounded-xl border border-[#e8edf4] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold tracking-wider text-blue-700">
                        PUBLISHED EVALUATION
                      </div>
                      <h4 className="mt-2 font-bold">
                        Academic Evaluation
                      </h4>
                      <p className="mt-1 text-xs text-[#8995a6]">
                        Evaluated on {formatDate(score.evaluated_at)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-emerald-50 px-5 py-3 text-right">
                      <div className="text-xs text-emerald-700">
                        Total Score
                      </div>
                      <div className="mt-1 text-2xl font-bold text-emerald-700">
                        {Number(score.total_score).toFixed(2)}%
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    <div className="mb-2 flex justify-between text-xs font-semibold">
                      <span>Overall Performance</span>
                      <span className="text-blue-700">
                        {getPerformance(Number(score.total_score))}
                      </span>
                    </div>

                    <div className="h-2.5 overflow-hidden rounded-full bg-[#edf1f7]">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(0, Number(score.total_score))
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-6">
                    <h5 className="mb-3 text-sm font-bold">
                      Category-wise Performance
                    </h5>

                    {score.details.length === 0 ? (
                      <p className="text-xs text-[#8995a6]">
                        No category details available.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[500px] text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#e8edf4] text-xs text-[#718096]">
                              <th className="py-3 pr-3">Category</th>
                              <th className="py-3 pr-3">Marks</th>
                              <th className="py-3 pr-3">Weight</th>
                              <th className="py-3">Feedback</th>
                            </tr>
                          </thead>
                          <tbody>
                            {score.details.map((detail) => (
                              <tr
                                key={detail.id}
                                className="border-b border-[#f0f2f6] last:border-0"
                              >
                                <td className="py-3 pr-3 font-semibold">
                                  {detail.category?.name || "Category"}
                                </td>
                                <td className="py-3 pr-3">
                                  {Number(detail.awarded_points).toFixed(2)}
                                  {" / "}
                                  {Number(
                                    detail.category?.max_points ?? 100
                                  ).toFixed(2)}
                                </td>
                                <td className="py-3 pr-3">
                                  {detail.category?.weight != null
                                    ? `${detail.category.weight}%`
                                    : "—"}
                                </td>
                                <td className="py-3 text-xs text-[#718096]">
                                  {detail.feedback || "No feedback"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {score.remarks && (
                    <div className="mt-5 rounded-xl bg-blue-50 p-4">
                      <div className="text-xs font-bold text-blue-800">
                        FACULTY REMARKS
                      </div>
                      <p className="mt-2 text-sm leading-6 text-blue-900">
                        {score.remarks}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          {!loading && totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-[#e8edf4] pt-5">
              <span className="text-xs text-[#8995a6]">
                Page {page} of {totalPages}
              </span>

              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="rounded-lg border px-4 py-2 text-xs font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  onClick={() =>
                    setPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={page >= totalPages}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>

        <footer className="mt-8 border-t border-[#e6ebf2] pt-5 text-center text-xs text-[#8995a6]">
          © 2026 Knowletive. Student Development & Management System.
        </footer>
      </div>
    </main>
  );
}
