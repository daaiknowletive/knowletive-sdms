"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";

interface Suggestion {
  id: number | string;
  category: string;
  subject: string;
  description: string;
  created_at: string;
  submitted_by_name?: string;

  // Super Admin reply details
  admin_reply?: string | null;
  replied_by_id?: string | null;
  replied_at?: string | null;
  replied_by_name?: string | null;
}

const categories = [
  "Academic",
  "Student Development",
  "Faculty Development",
  "Infrastructure",
  "Placement",
  "Technical",
  "Other",
];

export default function CollegeFacultySuggestionsPage() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [category, setCategory] = useState("Academic");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/suggestions?page=1&page_size=100",
        {
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load suggestions."
        );
      }

      const rows = Array.isArray(data)
        ? data
        : data.items ?? data.suggestions ?? data.results ?? [];

      setSuggestions(rows);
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
    loadSuggestions();
  }, [loadSuggestions]);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/suggestions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          category,
          subject: subject.trim(),
          description: description.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to submit suggestion."
        );
      }

      setSubject("");
      setDescription("");
      setSuccess(
        "Your suggestion has been submitted successfully."
      );

      await loadSuggestions();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const repliedCount = suggestions.filter((item) =>
    Boolean(item.admin_reply?.trim()),
  ).length;
  const awaitingCount = suggestions.length - repliedCount;

  const ico = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  const fieldClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  function formatDate(date?: string | null) {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "";
    }

    return parsedDate.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const stats = [
    { label: "Total Submitted", value: String(suggestions.length), note: "Suggestions you have sent", tone: "bg-blue-50 text-blue-600", icon: "M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z" },
    { label: "Reply Received", value: String(repliedCount), note: "Answered by Super Admin", tone: "bg-emerald-50 text-emerald-600", icon: "M5 12.5l4.5 4.5L19 7.5" },
    { label: "Awaiting Response", value: String(awaitingCount), note: "Pending a reply", tone: "bg-amber-50 text-amber-600", icon: "M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z" },
  ];

  return (
    <main className="min-h-screen bg-[#f3f6fc] text-slate-800">
      <style>{`
        @keyframes sg-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes sg-live { 0%,100% { box-shadow: 0 0 0 0 rgba(74,222,128,.55); } 50% { box-shadow: 0 0 0 6px rgba(74,222,128,0); } }
        .sg-rise { animation: sg-rise .55s cubic-bezier(.2,.7,.2,1) both; }
        .sg-live { animation: sg-live 2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .sg-rise, .sg-live { animation: none !important; } }
      `}</style>

      <div className="flex min-h-screen">
        {/* COLLEGE FACULTY SIDEBAR */}
        <CollegeFacultySidebar
          fullName={"College Faculty"}
          activePath="/college-faculty/suggestions"
        />

        {/* MAIN PORTAL CONTENT */}
        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-400">
                Knowletive <span className="mx-1 text-slate-300">/</span> College Faculty{" "}
                <span className="mx-1 text-slate-300">/</span>{" "}
                <span className="font-semibold text-blue-600">Suggestions</span>
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">
                Suggestions & Feedback
              </h1>
            </div>

            <Link
              href="/college-faculty/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
            >
              ← Dashboard
            </Link>
          </header>

          <div className="mx-auto max-w-[1450px] p-5 sm:p-8">
            {/* BANNER */}
            <section className="sg-rise relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2159] via-[#0f3a8f] to-blue-600 p-7 text-white shadow-xl shadow-blue-900/10 sm:p-10">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-[0.12]"
                style={{
                  backgroundImage: "radial-gradient(circle, #fff 1px, transparent 1.4px)",
                  backgroundSize: "22px 22px",
                }}
              />
              <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-sky-300/25 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-orange-300/15 blur-3xl" />
              <div className="pointer-events-none absolute -right-14 -top-16 h-64 w-64 rounded-full border border-white/20" />
              <div className="pointer-events-none absolute -right-6 -top-8 h-64 w-64 rounded-full border border-white/10" />

              <div className="relative flex flex-wrap items-end justify-between gap-6">
                <div className="max-w-2xl">
                  <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-blue-100">
                    <span className="sg-live h-2 w-2 rounded-full bg-green-400" />
                    YOUR VOICE MATTERS
                  </p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                    Share Ideas, Get Answers
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-blue-100">
                    Send your ideas, feedback and recommendations to the
                    Knowletive administration, and track the Super Admin&apos;s
                    replies in one place.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[`${suggestions.length} submitted`, `${repliedCount} replied`].map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-blue-50 backdrop-blur"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* SUMMARY */}
            <div className="mb-7 grid gap-4 sm:grid-cols-3">
              {stats.map((stat, i) => (
                <article
                  key={stat.label}
                  className="sg-rise group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-900/5"
                  style={{ animationDelay: `${80 + i * 70}ms` }}
                >
                  <div className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-blue-600 to-sky-400 transition-transform duration-500 group-hover:scale-x-100" />
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-500">{stat.label}</p>
                      <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                        {loading ? "–" : stat.value}
                      </p>
                    </div>
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${stat.tone}`}>
                      <svg {...ico} className="h-5 w-5">
                        <path d={stat.icon} />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{stat.note}</p>
                </article>
              ))}
            </div>

            <div className="grid gap-7 lg:grid-cols-[0.9fr_1.1fr]">
              {/* SUBMIT SUGGESTION */}
              <section
                className="sg-rise h-fit rounded-2xl border border-slate-200/70 bg-white p-6 shadow-sm sm:p-8 lg:sticky lg:top-24"
                style={{ animationDelay: "300ms" }}
              >
                <div className="mb-6">
                  <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-orange-400 to-orange-500 text-white shadow-md shadow-orange-500/25">
                    <svg {...ico} className="h-6 w-6">
                      <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z" />
                    </svg>
                  </div>

                  <h2 className="text-xl font-bold text-slate-900">Submit a Suggestion</h2>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Share your ideas, feedback, and recommendations with the
                    Knowletive administration.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className={fieldClass}
                    >
                      {categories.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="block text-sm font-semibold text-slate-700">Subject</label>
                      <span className="text-[11px] text-slate-400">{subject.length}/255</span>
                    </div>
                    <input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      required
                      maxLength={255}
                      placeholder="Enter suggestion subject"
                      className={fieldClass}
                    />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="block text-sm font-semibold text-slate-700">Description</label>
                      <span className="text-[11px] text-slate-400">{description.length}/5000</span>
                    </div>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      required
                      minLength={10}
                      maxLength={5000}
                      rows={6}
                      placeholder="Explain your suggestion in detail..."
                      className={`${fieldClass} resize-y`}
                    />
                  </div>

                  {error && (
                    <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      <svg {...ico} strokeWidth={2} className="mt-0.5 h-4 w-4 shrink-0">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 8v5M12 16.5v.01" />
                      </svg>
                      {error}
                    </p>
                  )}

                  {success && (
                    <p className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                      <svg {...ico} strokeWidth={2} className="mt-0.5 h-4 w-4 shrink-0">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                      {success}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !subject.trim() || !description.trim()}
                    className="w-full rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? "Submitting..." : "Submit Suggestion →"}
                  </button>
                </form>
              </section>

              {/* MY SUGGESTIONS */}
              <section
                className="sg-rise rounded-2xl border border-slate-200/70 bg-white p-6 shadow-sm sm:p-8"
                style={{ animationDelay: "360ms" }}
              >
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="h-9 w-1 rounded-full bg-gradient-to-b from-blue-600 to-sky-400" />
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">My Suggestions</h2>
                      <p className="mt-0.5 text-sm text-slate-500">
                        Track your suggestions and Super Admin responses.
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={loadSuggestions}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700 disabled:opacity-50"
                  >
                    <svg {...ico} strokeWidth={2} className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}>
                      <path d="M21 12a9 9 0 11-3-6.7M21 4v5h-5" />
                    </svg>
                    Refresh
                  </button>
                </div>

                {loading ? (
                  <div className="space-y-4" aria-busy="true">
                    {[0, 1].map((n) => (
                      <div key={n} className="animate-pulse rounded-xl border border-slate-100 p-5">
                        <div className="h-5 w-32 rounded-full bg-slate-100" />
                        <div className="mt-4 h-4 w-2/3 rounded bg-slate-100" />
                        <div className="mt-3 h-3 w-full rounded bg-slate-100" />
                        <div className="mt-2 h-3 w-5/6 rounded bg-slate-100" />
                      </div>
                    ))}
                    <p className="text-center text-sm text-slate-500">Loading your suggestions...</p>
                  </div>
                ) : suggestions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-5 py-14 text-center">
                    <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-sky-100 text-blue-600">
                      <svg {...ico} strokeWidth={1.8} className="h-7 w-7">
                        <path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9l-6-6zM14 3v6h6M8 13h8M8 17h5" />
                      </svg>
                    </div>

                    <h3 className="font-semibold text-slate-800">No suggestions yet</h3>

                    <p className="mt-2 text-sm text-slate-500">
                      Your submitted suggestions will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {suggestions.map((item) => {
                      const hasReply = Boolean(item.admin_reply?.trim());

                      return (
                        <article
                          key={item.id}
                          className="group relative overflow-hidden rounded-xl border border-slate-200 p-5 transition hover:border-blue-200 hover:shadow-md hover:shadow-blue-900/5"
                        >
                          <span
                            aria-hidden
                            className={`absolute inset-y-0 left-0 w-1 ${
                              hasReply
                                ? "bg-gradient-to-b from-emerald-500 to-emerald-300"
                                : "bg-gradient-to-b from-amber-500 to-amber-300"
                            }`}
                          />

                          {/* SUGGESTION DETAILS */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/15">
                              {item.category}
                            </span>

                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
                                hasReply
                                  ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                                  : "bg-amber-50 text-amber-700 ring-amber-600/20"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${hasReply ? "bg-emerald-500" : "bg-amber-500"}`}
                              />
                              {hasReply ? "Reply Received" : "Awaiting Response"}
                            </span>
                          </div>

                          <div className="mt-3 text-xs text-slate-400">
                            Submitted: {formatDate(item.created_at)}
                          </div>

                          <h3 className="mt-3 font-bold text-slate-900">{item.subject}</h3>

                          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                            {item.description}
                          </p>

                          {/* SUPER ADMIN REPLY */}
                          <div
                            className={`mt-5 rounded-xl border p-4 ${
                              hasReply
                                ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white"
                                : "border-amber-200 bg-gradient-to-br from-amber-50 to-white"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`grid h-8 w-8 place-items-center rounded-lg ${
                                    hasReply ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                                  }`}
                                >
                                  <svg {...ico} className="h-4 w-4">
                                    {hasReply ? (
                                      <path d="M21 12a8 8 0 01-11.5 7.2L4 20l1-4.5A8 8 0 1121 12z" />
                                    ) : (
                                      <path d="M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z" />
                                    )}
                                  </svg>
                                </span>

                                <h4
                                  className={`text-sm font-bold ${
                                    hasReply ? "text-emerald-800" : "text-amber-800"
                                  }`}
                                >
                                  Super Admin Response
                                </h4>
                              </div>

                              {hasReply && (
                                <span className="text-xs text-emerald-700">
                                  {formatDate(item.replied_at)}
                                </span>
                              )}
                            </div>

                            {hasReply ? (
                              <>
                                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-emerald-950">
                                  {item.admin_reply}
                                </p>

                                <div className="mt-3 border-t border-emerald-200 pt-3 text-xs text-emerald-700">
                                  Replied by:{" "}
                                  <span className="font-semibold">
                                    {item.replied_by_name || "Super Admin"}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <p className="mt-3 text-sm leading-6 text-amber-800">
                                Your suggestion has been submitted successfully. The
                                Super Admin has not replied yet. Please check again
                                later.
                              </p>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}