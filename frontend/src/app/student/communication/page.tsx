
"use client";

import { useCallback, useEffect, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useStudentProfile } from "@/components/student/StudentProfileContext";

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

export default function StudentCommunicationPage() {
  const studentProfile = useStudentProfile();
  const profilePhotoUrl = studentProfile?.profilePhotoUrl ?? null;
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const conversationIdRef = useRef<string | null>(null);

  const loadConversation = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);

    try {
      setError("");

      let targetId = conversationIdRef.current;
      if (!targetId) {
        const createResponse = await fetch("/api/communication/conversations", {
          method: "POST",
          cache: "no-store",
        });

        const created = await readResponse<Conversation>(createResponse);
        targetId = created.id;
        conversationIdRef.current = targetId;
      }

      const detailResponse = await fetch(
        `/api/communication/conversations/${encodeURIComponent(targetId)}`,
        { cache: "no-store" }
      );

      const detail = await readResponse<Conversation>(detailResponse);
      setConversation(detail);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load communication."
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversation(true);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadConversation(false);
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, [loadConversation]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation?.messages?.length]);

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!conversation || !message.trim()) return;

    setSending(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/communication/conversations/${encodeURIComponent(
          conversation.id
        )}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: message.trim() }),
        }
      );

      await readResponse<Message>(response);

      setMessage("");
      setSuccess("Message sent successfully.");

      await loadConversation(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f4f7fc] px-4 py-8 text-[#17243a] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/student/dashboard"
              className="mb-3 inline-flex text-sm font-semibold text-blue-700 hover:text-blue-900"
            >
              ← Back to Dashboard
            </Link>

            <h1 className="text-3xl font-bold tracking-tight">
              Faculty Communication
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Communicate directly with all faculty assigned to your batch.
            </p>
          </div>

          <button
            onClick={() => loadConversation(true)}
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

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading your communication...
          </div>
        ) : !conversation ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <h2 className="font-bold">Conversation unavailable</h2>
            <p className="mt-2 text-sm text-slate-500">
              An active batch enrollment is required to use faculty communication.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold">
                    {conversation.batch_name}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Shared batch conversation
                  </p>
                </div>

                <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                  {conversation.messages?.length || 0} Messages
                </span>
              </div>

              <div className="mt-5">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Assigned Faculty
                </p>

                <div className="flex flex-wrap gap-2">
                  {conversation.faculty_names.length ? (
                    conversation.faculty_names.map((name) => (
                      <span
                        key={name}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700"
                      >
                        {name}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-slate-500">
                      No faculty currently assigned.
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="h-[480px] space-y-4 overflow-y-auto bg-[#f8fafd] p-4 sm:p-6">
              {!conversation.messages?.length ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-blue-100 text-xl font-bold text-blue-700">
                    FC
                  </div>

                  <h3 className="font-bold">Start a conversation</h3>

                  <p className="mt-2 max-w-sm text-sm text-slate-500">
                    Send your first message. All currently assigned faculty
                    members will be able to see and reply.
                  </p>
                </div>
              ) : (
                conversation.messages.map((item) => {
                  const mine = item.sender_role.toUpperCase() === "STUDENT";
                  const avatarSrc =
                    item.sender_profile_pic_url ??
                    (mine ? profilePhotoUrl ?? conversation.student_profile_pic_url : null);

                  return (
                    <div
                      key={item.id}
                      className={`flex items-end gap-2.5 ${mine ? "flex-row-reverse" : "flex-row"}`}
                    >
                      <UserAvatar
                        src={avatarSrc}
                        name={item.sender_name}
                        sizeClass="h-9 w-9 text-xs"
                        className="ring-1 ring-slate-200/80 shadow-sm"
                        fallbackClassName={
                          mine
                            ? "bg-gradient-to-br from-blue-600 to-blue-700 font-bold text-white shadow-sm"
                            : "bg-gradient-to-br from-slate-600 to-slate-800 font-bold text-white shadow-sm"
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

            <div className="border-t border-slate-200 bg-white p-4 sm:p-5">
              <form onSubmit={sendMessage} className="space-y-3">
                <label className="block text-sm font-semibold">
                  Send a Message
                </label>

                <textarea
                  required
                  maxLength={5000}
                  rows={3}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Write your message to faculty..."
                  className="w-full resize-y rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-400">
                    {message.length}/5000 characters
                  </p>

                  <button
                    type="submit"
                    disabled={sending || !message.trim()}
                    className="rounded-xl bg-[#173b70] px-6 py-3 text-sm font-semibold text-white hover:bg-[#102d58] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? "Sending..." : "Send Message"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
