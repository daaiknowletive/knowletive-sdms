
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Suggestion {
  id: string;
  submitted_by_id: string;
  submitted_by_name: string;
  category: string;
  subject: string;
  description: string;
  created_at: string;
  admin_reply: string | null;
  replied_by_id: string | null;
  replied_at: string | null;
  replied_by_name: string | null;
}

interface SuggestionListResponse {
  items: Suggestion[];
  total: number;
  page: number;
  page_size: number;
}

export default function SuperAdminSuggestionsPage() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState("");

  const fetchSuggestions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "/api/suggestions?page=1&page_size=50",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load suggestions."
        );
      }

      const result = data as SuggestionListResponse;

      setSuggestions(result.items || []);

      // Populate reply editor with previously saved replies.
      const existingReplies: Record<string, string> = {};

      (result.items || []).forEach((item) => {
        existingReplies[item.id] = item.admin_reply || "";
      });

      setReplies(existingReplies);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSuggestions();
  }, [fetchSuggestions]);

  const handleReplyChange = (
    suggestionId: string,
    value: string
  ) => {
    setReplies((previous) => ({
      ...previous,
      [suggestionId]: value,
    }));

    setSuccessMessage("");
  };

  const submitReply = async (suggestionId: string) => {
    const reply = (replies[suggestionId] || "").trim();

    if (reply.length < 2) {
      setError("Please enter a reply of at least 2 characters.");
      return;
    }

    if (reply.length > 5000) {
      setError("Reply cannot exceed 5000 characters.");
      return;
    }

    try {
      setSavingId(suggestionId);
      setError("");
      setSuccessMessage("");

      const response = await fetch(
        `/api/suggestions/${encodeURIComponent(suggestionId)}/reply`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            admin_reply: reply,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to submit reply."
        );
      }

      setSuggestions((previous) =>
        previous.map((item) =>
          item.id === suggestionId
            ? { ...item, ...data }
            : item
        )
      );

      setSuccessMessage(
        "Reply saved successfully. College Faculty will be notified."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit reply."
      );
    } finally {
      setSavingId(null);
    }
  };

  const formatDate = (date: string) =>
    new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const repliedCount = suggestions.filter(
    (item) => Boolean(item.admin_reply)
  ).length;

  const pendingCount = suggestions.length - repliedCount;

  return (
    <main className="min-h-screen bg-[#f3f6fc] p-4 text-slate-800 sm:p-8">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/super-admin/dashboard"
              className="mb-3 inline-flex text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              ← Back to Dashboard
            </Link>

            <p className="text-xs text-slate-400">
              Knowletive / Administration
            </p>

            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Suggestions Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Review College Faculty suggestions and respond to them.
            </p>
          </div>

          <button
            onClick={fetchSuggestions}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-blue-600 shadow-sm transition hover:bg-blue-50 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {/* SUMMARY */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Suggestions
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {suggestions.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Awaiting Reply
            </p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {pendingCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Replied
            </p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {repliedCount}
            </p>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <span>{error}</span>
            <button
              onClick={() => setError("")}
              className="font-bold"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {/* SUCCESS */}
        {successMessage && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
            {successMessage}
          </div>
        )}

        {/* SUGGESTIONS */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-900">
                All College Faculty Suggestions
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                View details and send an official response.
              </p>
            </div>

            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              {suggestions.length} Records
            </span>
          </div>

          {loading ? (
            <div className="p-14 text-center text-sm text-slate-500">
              Loading suggestions...
            </div>
          ) : suggestions.length === 0 ? (
            <div className="p-14 text-center">
              <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-blue-50 text-3xl">
                💡
              </div>

              <h3 className="font-semibold text-slate-800">
                No suggestions found
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Suggestions submitted by College Faculty will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {suggestions.map((suggestion) => {
                const hasReply = Boolean(suggestion.admin_reply);

                return (
                  <article
                    key={suggestion.id}
                    className="p-5 transition hover:bg-slate-50/70 sm:p-7"
                  >
                    {/* SUGGESTION HEADER */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                            {suggestion.category}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              hasReply
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {hasReply ? "Replied" : "Awaiting Reply"}
                          </span>
                        </div>

                        <h3 className="mt-3 text-lg font-bold text-slate-900">
                          {suggestion.subject}
                        </h3>
                      </div>

                      <span className="text-xs text-slate-400">
                        {formatDate(suggestion.created_at)}
                      </span>
                    </div>

                    {/* SUBMITTER */}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                      <span className="font-semibold text-slate-700">
                        Submitted by:
                      </span>
                      <span>{suggestion.submitted_by_name}</span>
                    </div>

                    {/* DESCRIPTION */}
                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Suggestion Description
                      </p>

                      <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
                        {suggestion.description}
                      </p>
                    </div>

                    {/* EXISTING REPLY */}
                    {hasReply && (
                      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                            Previous Super Admin Reply
                          </p>

                          {suggestion.replied_at && (
                            <span className="text-xs text-emerald-700">
                              {formatDate(suggestion.replied_at)}
                            </span>
                          )}
                        </div>

                        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-emerald-900">
                          {suggestion.admin_reply}
                        </p>

                        {suggestion.replied_by_name && (
                          <p className="mt-2 text-xs text-emerald-700">
                            Replied by: {suggestion.replied_by_name}
                          </p>
                        )}
                      </div>
                    )}

                    {/* REPLY EDITOR */}
                    <div className="mt-5">
                      <label
                        htmlFor={`reply-${suggestion.id}`}
                        className="mb-2 block text-sm font-bold text-slate-800"
                      >
                        {hasReply
                          ? "Update Super Admin Reply"
                          : "Write Super Admin Reply"}
                      </label>

                      <textarea
                        id={`reply-${suggestion.id}`}
                        value={replies[suggestion.id] || ""}
                        onChange={(event) =>
                          handleReplyChange(
                            suggestion.id,
                            event.target.value
                          )
                        }
                        rows={4}
                        maxLength={5000}
                        placeholder="Write your official response to this suggestion..."
                        className="w-full resize-y rounded-xl border border-slate-300 bg-white p-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-400">
                          {(replies[suggestion.id] || "").length}/5000 characters
                        </span>

                        <button
                          onClick={() => submitReply(suggestion.id)}
                          disabled={savingId === suggestion.id}
                          className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {savingId === suggestion.id
                            ? "Saving Reply..."
                            : hasReply
                              ? "Update Reply"
                              : "Submit Reply"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-xs text-slate-400">
          Knowletive SDMS · Suggestion Management
        </p>
      </div>
    </main>
  );
}
