"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

interface Message {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  sender_profile_pic_url?: string | null;
  message: string;
  created_at: string;
}

interface Conversation {
  id: string;
  student_id: string;
  student_name: string;
  student_profile_pic_url?: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  batch_id: string;
  batch_name: string;
  faculty_names: string[];
  unread_count: number;
  last_message: string | null;
  last_message_at: string | null;
  created_at: string;
  messages?: Message[];
}

interface ConversationListResponse {
  items: Conversation[];
  total: number;
}

function formatDate(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function SuperAdminCommunicationPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadConversations = useCallback(async () => {
    try {
      const response = await fetch("/api/communication/conversations", {
        cache: "no-store",
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.detail || "Unable to load conversations.");
      }

      const result = data as ConversationListResponse;
      setConversations(result.items || []);

      if (result.items?.length) {
        setSelectedId((prev) => prev || result.items[0].id);
      }

      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load conversations."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    try {
      const response = await fetch(
        `/api/communication/conversations/${id}`,
        { cache: "no-store" }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.detail || "Unable to load this conversation.");
      }

      setSelected(data as Conversation);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load conversation."
      );
    }
  }, []);

  useEffect(() => {
    void loadConversations();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadConversations();
      }
    }, 10000);

    return () => window.clearInterval(timer);
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setSelected(null);
      return;
    }

    void loadConversation(selectedId);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadConversation(selectedId);
      }
    }, 10000);

    return () => window.clearInterval(timer);
  }, [selectedId, loadConversation]);

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedId || !message.trim() || sending) return;

    setSending(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/communication/conversations/${selectedId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: message.trim() }),
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.detail || "Unable to send message.");
      }

      setMessage("");
      setNotice("Message sent successfully.");

      await loadConversation(selectedId);
      await loadConversations();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setSending(false);
    }
  }

  const totalUnread = conversations.reduce(
    (total, item) => total + (item.unread_count || 0),
    0
  );

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] text-[#17243a] antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade{animation:none}}
        a:focus-visible,button:focus-visible,textarea:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>

      <div className="mx-auto max-w-[1500px] p-4 sm:p-7">
        {/* HERO */}
        <header className="k-rise relative flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#2f86f0] p-6 pb-24 text-white shadow-[0_30px_60px_-30px_rgba(29,78,216,0.7)] sm:p-10 sm:pb-28">
          <div aria-hidden="true" className="pointer-events-none absolute -left-10 bottom-0 h-56 w-56 rounded-full bg-violet-400/30 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-sky-300/30 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/15 shadow-[0_0_0_40px_rgba(255,255,255,0.04),0_0_0_90px_rgba(255,255,255,0.03)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_65%)]" />
          <svg className="pointer-events-none absolute -bottom-8 right-28 hidden h-64 w-64 -rotate-6 text-white/10 md:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={0.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>

          <div className="relative max-w-2xl">
            <Link
              href="/super-admin/dashboard"
              className="text-xs font-semibold text-sky-100/90 transition hover:text-white"
            >
              ← Back to Dashboard
            </Link>

            <span className="mt-4 flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10.5px] font-bold tracking-[0.18em] text-sky-100 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
              COMMUNICATION HUB
            </span>

            <h1 className="mt-4 text-3xl font-bold tracking-[-0.04em] sm:text-5xl">
              Institution-wide Communication
            </h1>

            <p className="mt-3 text-sm leading-6 text-blue-100/90">
              View and participate in student and faculty conversations across all batches.
            </p>
          </div>

          <div className="relative flex flex-wrap items-center gap-2.5">
            <Link
              href="/super-admin/communication/email-notifications"
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              Email History
            </Link>
            <button
              onClick={() => {
                void loadConversations();
                if (selectedId) void loadConversation(selectedId);
              }}
              className="rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              ↻ Refresh
            </button>
          </div>
        </header>

        {/* STATS (overlap the hero) */}
        <section className="relative z-10 -mt-14 mb-6 grid gap-4 px-2 sm:grid-cols-3 sm:px-6">
          {[
            {
              label: "Total Conversations",
              value: conversations.length,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              big: true,
              icon: <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>,
            },
            {
              label: "Unread Messages",
              value: totalUnread,
              bar: "from-amber-400 to-orange-500",
              chip: "bg-amber-50 text-amber-600 ring-amber-100",
              big: true,
              icon: <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>,
            },
            {
              label: "Access Level",
              value: "All Batches",
              bar: "from-violet-500 to-indigo-500",
              chip: "bg-violet-50 text-violet-600 ring-violet-100",
              big: false,
              icon: <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
            },
          ].map((stat, i) => (
            <article
              key={stat.label}
              style={{ animationDelay: `${i * 70}ms` }}
              className="k-rise group relative overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]"
            >
              <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.bar}`} />
              <div aria-hidden="true" className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${stat.bar}`} />

              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-500">{stat.label}</p>
                <div className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${stat.chip}`}>
                  {stat.icon}
                </div>
              </div>

              <p className={`relative mt-4 font-bold tracking-tight text-slate-900 ${stat.big ? "text-3xl" : "text-2xl"}`}>
                {stat.value}
              </p>
            </article>
          ))}
        </section>

        {error && (
          <div className="k-fade mb-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700 shadow-sm">
            {error}
          </div>
        )}

        {notice && (
          <div className="k-fade mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-700 shadow-sm">
            {notice}
          </div>
        )}

        {/* CHAT WORKSPACE */}
        <section className="grid min-h-[650px] gap-5 lg:h-[740px] lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Conversation list */}
          <aside className="k-rise flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold tracking-tight text-slate-900">
                  All Student Conversations
                </h2>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
                  {conversations.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Select a student to open the conversation.
              </p>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {loading ? (
                <p className="p-4 text-sm text-slate-500">Loading conversations...</p>
              ) : conversations.length === 0 ? (
                <div className="grid place-items-center p-8 text-center">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-500">
                    <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-700">No conversations found</p>
                  <p className="mt-1 text-xs text-slate-500">Student conversations will appear here.</p>
                </div>
              ) : (
                conversations.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setNotice("");
                    }}
                    className={`relative flex w-full items-start gap-3 overflow-hidden rounded-xl border p-3 pl-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                      selectedId === item.id
                        ? "border-blue-300 bg-blue-50/70 shadow-md"
                        : "border-slate-100 bg-white hover:border-blue-200"
                    }`}
                  >
                    {selectedId === item.id && (
                      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-blue-500 to-indigo-500" />
                    )}

                    <UserAvatar
                      src={item.student_profile_pic_url ?? item.profile_pic_url ?? item.profile_photo_url}
                      name={item.student_name || "?"}
                      sizeClass="h-11 w-11"
                      className="shadow-md shadow-blue-600/25 ring-2 ring-white"
                      fallbackClassName="bg-gradient-to-br from-blue-500 to-blue-700 text-sm font-bold text-white shadow-md shadow-blue-600/25 ring-2 ring-white"
                    />

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {item.student_name}
                        </span>

                        {item.unread_count > 0 && (
                          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gradient-to-r from-blue-600 to-blue-500 px-1.5 text-[10px] font-bold text-white shadow-sm shadow-blue-600/30">
                            {item.unread_count}
                          </span>
                        )}
                      </span>

                      <span className="mt-1 inline-flex max-w-full rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        <span className="truncate">{item.batch_name}</span>
                      </span>

                      <span className="mt-2 line-clamp-2 block text-xs leading-5 text-slate-600">
                        {item.last_message || "No messages yet"}
                      </span>

                      <span className="mt-1.5 block text-[10px] text-slate-400">
                        {formatDate(item.last_message_at)}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Conversation panel */}
          <section className="k-rise flex min-h-[560px] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
            {!selected ? (
              <div className="grid flex-1 place-items-center p-8 text-center">
                <div>
                  <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-xl shadow-blue-600/25 ring-8 ring-blue-50">
                    <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>
                  </div>
                  <h2 className="mt-5 text-lg font-bold tracking-tight text-slate-900">
                    Your conversations
                  </h2>
                  <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-500">
                    Select a conversation to view its messages.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        src={selected.student_profile_pic_url ?? selected.profile_pic_url ?? selected.profile_photo_url}
                        name={selected.student_name || "?"}
                        size="lg"
                        className="shadow-md shadow-blue-600/25 ring-4 ring-blue-100"
                        fallbackClassName="bg-gradient-to-br from-blue-500 to-blue-700 text-base font-bold text-white shadow-md shadow-blue-600/25 ring-4 ring-blue-100"
                      />

                      <div>
                        <h2 className="font-bold tracking-tight text-slate-900">
                          {selected.student_name}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Batch: {selected.batch_name}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1.5 text-[10px] font-bold tracking-wide text-violet-700 ring-1 ring-violet-200">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
                      SUPER ADMIN ACCESS
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Assigned Faculty
                    </span>

                    {selected.faculty_names?.length ? (
                      selected.faculty_names.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200"
                        >
                          <span className="grid h-5 w-5 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-[10px] font-bold text-white">
                            {(name || "?").charAt(0).toUpperCase()}
                          </span>
                          {name}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">
                        No faculty assigned
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto bg-slate-50/70 bg-[radial-gradient(#dbe4f3_1px,transparent_1px)] [background-size:20px_20px] p-4 sm:p-6">
                  {selected.messages?.length ? (
                    selected.messages.map((item) => {
                      const isAdmin = item.sender_role
                        .toUpperCase()
                        .includes("SUPER");

                      const isStudent = item.sender_role
                        .toUpperCase()
                        .includes("STUDENT");

                      return (
                        <div
                          key={item.id}
                          className={`flex items-end gap-2.5 ${
                            isAdmin ? "flex-row-reverse" : "flex-row"
                          }`}
                        >
                          <UserAvatar
                            src={
                              item.sender_profile_pic_url ??
                              (isStudent
                                ? selected.student_profile_pic_url ??
                                  selected.profile_pic_url ??
                                  selected.profile_photo_url
                                : null)
                            }
                            name={item.sender_name || "?"}
                            size="sm"
                            className="shadow-md ring-2 ring-white"
                            fallbackClassName={`text-xs font-bold text-white shadow-md ring-2 ring-white ${
                              isAdmin
                                ? "bg-gradient-to-br from-violet-500 to-indigo-600"
                                : isStudent
                                  ? "bg-gradient-to-br from-blue-500 to-blue-700"
                                  : "bg-gradient-to-br from-emerald-500 to-teal-600"
                            }`}
                          />

                          <article
                            className={`max-w-[85%] rounded-2xl p-3.5 shadow-sm sm:max-w-[70%] ${
                              isAdmin
                                ? "rounded-br-md bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/20"
                                : isStudent
                                  ? "rounded-bl-md border border-blue-100 bg-white"
                                  : "rounded-bl-md border border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                              <span>{item.sender_name}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[9px] uppercase tracking-wider ${
                                  isAdmin
                                    ? "bg-white/20 text-white"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {item.sender_role}
                              </span>
                            </div>

                            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                              {item.message}
                            </p>

                            <p
                              className={`mt-2 text-right text-[10px] ${
                                isAdmin ? "text-violet-100" : "text-slate-400"
                              }`}
                            >
                              {formatDate(item.created_at)}
                            </p>
                          </article>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-16 text-center">
                      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
                        <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" /></svg>
                      </div>
                      <p className="mt-3 text-sm font-medium text-slate-500">
                        No messages in this conversation yet.
                      </p>
                    </div>
                  )}
                </div>

                <form
                  onSubmit={sendMessage}
                  className="border-t border-slate-100 bg-white p-4 sm:p-5"
                >
                  <label className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    Send a Message as Super Admin
                  </label>

                  <textarea
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    maxLength={5000}
                    rows={3}
                    placeholder="Write your message to the student and assigned faculty..."
                    className="mt-2 w-full resize-y rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
                      {message.length}/5000 characters
                    </span>

                    <button
                      type="submit"
                      disabled={!message.trim() || sending}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-600/25 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                    >
                      {sending ? "Sending..." : "Send Message"}
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7Z" /><path d="M22 2 11 13" /></svg>
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}