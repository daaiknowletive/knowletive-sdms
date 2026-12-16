
"use client";

import { useCallback, useEffect, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  sender_profile_pic_url?: string | null;
  message: string;
  created_at: string;
};

type Conversation = {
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
};

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || "Something went wrong.");
  }

  return data as T;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function FacultyCommunicationPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);

    try {
      setError("");

      const response = await fetch("/api/communication/conversations", {
        cache: "no-store",
      });

      const data = await readResponse<{
        items: Conversation[];
        total: number;
      }>(response);

      setConversations(data.items || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load conversations."
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  const openConversation = async (id: string) => {
    try {
      setError("");

      const response = await fetch(
        `/api/communication/conversations/${encodeURIComponent(id)}`,
        { cache: "no-store" }
      );

      const data = await readResponse<Conversation>(response);

      setSelected(data);

      setConversations((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, unread_count: 0 } : item
        )
      );

      await loadConversations(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to open conversation."
      );
    }
  };

  useEffect(() => {
    loadConversations(true);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadConversations(false);
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, [loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selected?.messages?.length]);

  useEffect(() => {
    if (!selected?.id) return;

    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(
          `/api/communication/conversations/${encodeURIComponent(selected.id)}`,
          { cache: "no-store" }
        );

        const data = await readResponse<Conversation>(response);
        setSelected(data);
      } catch {
        // Keep the current conversation visible if a refresh fails.
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, [selected?.id]);

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selected || !reply.trim()) return;

    setSending(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/communication/conversations/${encodeURIComponent(
          selected.id
        )}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: reply.trim() }),
        }
      );

      await readResponse<Message>(response);

      setReply("");
      setSuccess("Message sent successfully.");

      await openConversation(selected.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setSending(false);
    }
  };

  const totalUnread = conversations.reduce(
    (total, item) => total + item.unread_count,
    0
  );

  return (
    <main className="min-h-screen bg-[#f4f7fc] px-4 py-8 text-[#17243a] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/faculty/dashboard"
              className="mb-3 inline-flex text-sm font-semibold text-blue-700 hover:text-blue-900"
            >
              ← Back to Dashboard
            </Link>

            <h1 className="text-3xl font-bold tracking-tight">
              Faculty Communication
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Communicate with students from your assigned batches.
            </p>
          </div>

          <button
            onClick={() => loadConversations(true)}
            disabled={loading}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            {success}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Conversations</p>
            <p className="mt-2 text-3xl font-bold text-blue-700">
              {loading ? "—" : conversations.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Unread Messages</p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {loading ? "—" : totalUnread}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Assigned Batch Conversations</p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {loading ? "—" : conversations.length}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Student Conversations</h2>

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                {conversations.length}
              </span>
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Loading conversations...
              </p>
            ) : conversations.length === 0 ? (
              <div className="rounded-xl bg-slate-50 px-4 py-10 text-center">
                <p className="font-semibold">No conversations yet</p>
                <p className="mt-2 text-sm text-slate-500">
                  Conversations from your assigned batches will appear here
                  when students open them.
                </p>
              </div>
            ) : (
              <div className="max-h-[650px] space-y-3 overflow-y-auto">
                {conversations.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => openConversation(item.id)}
                    className={`w-full rounded-xl border p-4 text-left transition hover:border-blue-300 hover:bg-blue-50/40 ${
                      selected?.id === item.id
                        ? "border-blue-500 bg-blue-50"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          src={item.student_profile_pic_url ?? item.profile_pic_url ?? item.profile_photo_url}
                          name={item.student_name}
                          size="md"
                          fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-bold">
                            {item.student_name}
                          </p>

                          <p className="mt-1 text-xs text-slate-500">
                            {item.batch_name}
                          </p>
                        </div>
                      </div>

                      {item.unread_count > 0 && (
                        <span className="grid min-h-6 min-w-6 place-items-center rounded-full bg-blue-700 px-2 text-xs font-bold text-white">
                          {item.unread_count}
                        </span>
                      )}
                    </div>

                    <p className="mt-3 line-clamp-2 text-sm text-slate-600">
                      {item.last_message || "No messages yet. Open conversation."}
                    </p>

                    {item.last_message_at && (
                      <p className="mt-2 text-[11px] text-slate-400">
                        {formatDate(item.last_message_at)}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-3">
            {!selected ? (
              <div className="flex min-h-[500px] flex-col items-center justify-center p-8 text-center">
                <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-xl font-bold text-blue-700">
                  FC
                </div>

                <h2 className="text-lg font-bold">Communication Centre</h2>

                <p className="mt-2 max-w-sm text-sm text-slate-500">
                  Select a student conversation to view messages and respond.
                </p>
              </div>
            ) : (
              <>
                <div className="border-b border-slate-200 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        src={selected.student_profile_pic_url ?? selected.profile_pic_url ?? selected.profile_photo_url}
                        name={selected.student_name}
                        size="lg"
                        fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                      />
                      <div>
                        <h2 className="text-lg font-bold">
                          {selected.student_name}
                        </h2>

                        <p className="mt-1 text-sm text-slate-500">
                          Batch: {selected.batch_name}
                        </p>
                      </div>
                    </div>

                    <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                      Active Conversation
                    </span>
                  </div>

                  <div className="mt-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                      Assigned Faculty
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {selected.faculty_names.map((name) => (
                        <span
                          key={name}
                          className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="h-[400px] space-y-4 overflow-y-auto bg-[#f8fafd] p-4 sm:p-6">
                  {!selected.messages?.length ? (
                    <p className="py-16 text-center text-sm text-slate-500">
                      No messages yet. Send the first message to this student.
                    </p>
                  ) : (
                    selected.messages.map((item) => {
                      const mine =
                        item.sender_role.toUpperCase() === "FACULTY";
                      const isStudentSender =
                        item.sender_role.toUpperCase() === "STUDENT";
                      const senderAvatar =
                        item.sender_profile_pic_url ??
                        (isStudentSender
                          ? selected.student_profile_pic_url ??
                            selected.profile_pic_url ??
                            selected.profile_photo_url
                          : null);

                      return (
                        <div
                          key={item.id}
                          className={`flex items-end gap-2.5 ${
                            mine ? "flex-row-reverse" : "flex-row"
                          }`}
                        >
                          <UserAvatar
                            src={senderAvatar}
                            name={item.sender_name}
                            size="md"
                            className="shadow-sm ring-2 ring-white"
                            fallbackClassName={
                              mine
                                ? "bg-gradient-to-br from-blue-500 to-blue-700 font-bold text-white shadow-sm ring-2 ring-white"
                                : "bg-gradient-to-br from-emerald-500 to-teal-600 font-bold text-white shadow-sm ring-2 ring-white"
                            }
                          />
                          <div
                            className={`max-w-[82%] rounded-2xl border p-4 shadow-sm sm:max-w-[72%] ${
                              mine
                                ? "border-blue-700 bg-[#173b70] text-white"
                                : "border-slate-200 bg-white text-slate-800"
                            }`}
                          >
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold">
                                {item.sender_name}
                              </span>

                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  mine
                                    ? "bg-white/15 text-white"
                                    : "bg-blue-50 text-blue-700"
                                }`}
                              >
                                {item.sender_role.replaceAll("_", " ")}
                              </span>
                            </div>

                            <p className="whitespace-pre-wrap break-words text-sm leading-6">
                              {item.message}
                            </p>

                            <p
                              className={`mt-3 text-right text-[10px] ${
                                mine ? "text-blue-100" : "text-slate-400"
                              }`}
                            >
                              {formatDate(item.created_at)}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}

                  <div ref={bottomRef} />
                </div>

                <div className="border-t border-slate-200 p-4 sm:p-5">
                  <form onSubmit={sendMessage} className="space-y-3">
                    <label className="block text-sm font-semibold">
                      Reply to Student
                    </label>

                    <textarea
                      required
                      maxLength={5000}
                      rows={3}
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder="Write your response..."
                      className="w-full resize-y rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-400">
                        {reply.length}/5000 characters
                      </p>

                      <button
                        type="submit"
                        disabled={sending || !reply.trim()}
                        className="rounded-xl bg-[#173b70] px-6 py-3 text-sm font-semibold text-white hover:bg-[#102d58] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {sending ? "Sending..." : "Send Message"}
                      </button>
                    </div>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
