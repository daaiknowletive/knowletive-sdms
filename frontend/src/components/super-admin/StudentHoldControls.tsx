"use client";

import { useEffect, useState } from "react";

export type StudentHoldStatusEntry = {
  student_id: string;
  student_status: string;
  is_on_hold: boolean;
  active_hold_id: string | null;
  hold_type: string | null;
  hold_start_date: string | null;
  expected_return_date: string | null;
  reason: string | null;
  previous_batch_name: string | null;
  target_batch_name: string | null;
};

type BatchOption = {
  id: string;
  name: string;
  code: string | null;
  start_date: string | null;
  end_date: string | null;
  capacity: number | null;
  enrolled_count: number;
  available_capacity: number | null;
};

type HoldHistoryItem = {
  id: string;
  action: string;
  details: string | null;
  previous_batch_name: string | null;
  new_batch_name: string | null;
  performed_by_name: string | null;
  performed_at: string;
};

export type StudentHoldRecord = {
  id: string;
  student_id: string;
  user_id: string;
  student_name: string;
  student_email: string;
  student_code: string;
  previous_batch_id: string | null;
  previous_batch_name: string | null;
  target_batch_id: string | null;
  target_batch_name: string | null;
  target_batch_start_date: string | null;
  hold_type: "TEMPORARY_BREAK" | "BATCH_TRANSFER" | string;
  reason: string;
  remarks: string | null;
  hold_start_date: string;
  expected_return_date: string | null;
  actual_return_date: string | null;
  status: "ON_HOLD" | "REJOINED" | "TRANSFERRED" | string;
  created_by_name: string | null;
  resolved_by_name: string | null;
  resolved_at: string | null;
  resolution_remarks: string | null;
  created_at: string;
  history: HoldHistoryItem[];
};

type HoldContextResponse = {
  user_id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  student_code: string;
  student_status: string;
  current_batch_id: string | null;
  current_batch_name: string | null;
  active_hold: StudentHoldRecord | null;
  available_batches: BatchOption[];
  history: StudentHoldRecord[];
};

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function holdTypeLabel(type: string) {
  if (type === "BATCH_TRANSFER") return "Batch Transfer";
  return "Temporary Break";
}

async function reqJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail;
    if (Array.isArray(detail)) {
      throw new Error(
        detail
          .map((d: { msg?: string }) => d?.msg || "")
          .filter(Boolean)
          .join(" ") || "Request failed."
      );
    }
    throw new Error(typeof detail === "string" ? detail : "Request failed.");
  }
  return data as T;
}

export function StudentHoldModal({
  userId,
  onClose,
  onChanged,
}: {
  userId: string;
  onClose: () => void;
  onChanged: (message: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ctx, setCtx] = useState<HoldContextResponse | null>(null);

  // Place On Hold form
  const [reason, setReason] = useState("");
  const [holdStartDate, setHoldStartDate] = useState(todayIso());
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [holdType, setHoldType] = useState<"TEMPORARY_BREAK" | "BATCH_TRANSFER">(
    "TEMPORARY_BREAK"
  );
  const [targetBatchId, setTargetBatchId] = useState("");
  const [remarks, setRemarks] = useState("");

  // Resolve / Manage active hold form
  const [returnDate, setReturnDate] = useState(todayIso());
  const [transferBatchId, setTransferBatchId] = useState("");
  const [resolutionRemarks, setResolutionRemarks] = useState("");
  const [editExpectedReturn, setEditExpectedReturn] = useState("");
  const [confirmAction, setConfirmAction] = useState<"REJOIN" | "TRANSFER" | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await reqJson<HoldContextResponse>(
          `/api/student-holds/admin/students/${userId}/context`
        );
        if (!active) return;
        setCtx(data);
        if (data.active_hold) {
          setEditExpectedReturn(data.active_hold.expected_return_date || "");
          setTransferBatchId(data.active_hold.target_batch_id || "");
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load student hold details."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  async function handlePlaceOnHold(e: React.FormEvent) {
    e.preventDefault();
    if (!ctx || saving) return;
    if (!reason.trim() || reason.trim().length < 3) {
      setError("Please enter a clear reason for placing the student on hold.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await reqJson("/api/student-holds/admin/place-on-hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: ctx.user_id,
          reason: reason.trim(),
          hold_start_date: holdStartDate,
          expected_return_date: expectedReturnDate || null,
          hold_type: holdType,
          target_batch_id:
            holdType === "BATCH_TRANSFER" && targetBatchId ? targetBatchId : null,
          remarks: remarks.trim() || null,
        }),
      });
      onChanged(`${ctx.student_name} has been placed On Hold.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to place student on hold."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateExpectedReturn() {
    if (!ctx?.active_hold || saving) return;
    setSaving(true);
    setError("");
    try {
      await reqJson(`/api/student-holds/admin/${ctx.active_hold.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_return_date: editExpectedReturn || null,
        }),
      });
      onChanged(`Updated expected return date for ${ctx.student_name}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update return date."
      );
    } finally {
      setSaving(false);
    }
  }

  function requestRejoinConfirmation() {
    if (!ctx?.active_hold || saving) return;
    setError("");
    setConfirmAction("REJOIN");
  }

  async function executeRejoin() {
    if (!ctx?.active_hold || saving) return;
    setSaving(true);
    setError("");
    try {
      await reqJson(`/api/student-holds/admin/${ctx.active_hold.id}/rejoin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actual_return_date: returnDate,
          remarks: resolutionRemarks.trim() || null,
        }),
      });
      setConfirmAction(null);
      onChanged(
        `${ctx.student_name} has rejoined their original batch with previous progress restored.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to rejoin student."
      );
    } finally {
      setSaving(false);
    }
  }

  function requestTransferConfirmation() {
    if (!ctx?.active_hold || saving) return;
    if (!transferBatchId) {
      setError(
        "Please select an upcoming/active batch to transfer the student into."
      );
      return;
    }
    setError("");
    setConfirmAction("TRANSFER");
  }

  async function executeTransfer() {
    if (!ctx?.active_hold || saving || !transferBatchId) return;
    const targetName =
      ctx.available_batches.find((b) => b.id === transferBatchId)?.name ||
      "selected batch";
    setSaving(true);
    setError("");
    try {
      await reqJson(`/api/student-holds/admin/${ctx.active_hold.id}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_batch_id: transferBatchId,
          joining_date: returnDate,
          remarks: resolutionRemarks.trim() || null,
        }),
      });
      setConfirmAction(null);
      onChanged(
        `${ctx.student_name} has been transferred to ${targetName} with a fresh batch start. Previous batch records are preserved.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to transfer student."
      );
    } finally {
      setSaving(false);
    }
  }

  const fieldCls =
    "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-100";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {ctx?.active_hold
                ? "Manage Student On Hold Status"
                : "Place Student On Hold"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              On Hold pauses attendance and new submissions without deleting records or deactivating the account.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Close
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {loading || !ctx ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Loading student details...
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {/* Auto-filled Student Summary */}
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="font-semibold text-slate-400">Student Name</p>
                <p className="mt-0.5 font-bold text-slate-900">{ctx.student_name}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-400">Student Email</p>
                <p className="mt-0.5 truncate font-semibold text-slate-700">
                  {ctx.student_email}
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-400">Current Batch</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {ctx.current_batch_name || "No active batch"}
                </p>
              </div>
            </div>

            {!ctx.active_hold ? (
              <form onSubmit={handlePlaceOnHold} className="space-y-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Reason for Hold *
                  <input
                    type="text"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Health issue, personal emergency, college exams"
                    className={fieldCls}
                  />
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Hold Start Date *
                    <input
                      type="date"
                      required
                      value={holdStartDate}
                      onChange={(e) => setHoldStartDate(e.target.value)}
                      className={fieldCls}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-slate-700">
                    Expected Return Date (Optional)
                    <input
                      type="date"
                      value={expectedReturnDate}
                      onChange={(e) => setExpectedReturnDate(e.target.value)}
                      className={fieldCls}
                    />
                  </label>
                </div>

                <label className="block text-xs font-semibold text-slate-700">
                  Hold Type *
                  <select
                    value={holdType}
                    onChange={(e) =>
                      setHoldType(
                        e.target.value as "TEMPORARY_BREAK" | "BATCH_TRANSFER"
                      )
                    }
                    className={fieldCls}
                  >
                    <option value="TEMPORARY_BREAK">
                      Temporary Break – Rejoin the same batch
                    </option>
                    <option value="BATCH_TRANSFER">
                      Batch Transfer – Join another upcoming batch
                    </option>
                  </select>
                </label>

                {holdType === "BATCH_TRANSFER" && (
                  <label className="block text-xs font-semibold text-slate-700">
                    Target Upcoming Batch (Optional now, can confirm later)
                    <select
                      value={targetBatchId}
                      onChange={(e) => setTargetBatchId(e.target.value)}
                      className={fieldCls}
                    >
                      <option value="">Select later when confirming transfer</option>
                      {ctx.available_batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                          {b.start_date ? ` • Starts ${formatDate(b.start_date)}` : ""}
                          {b.available_capacity !== null
                            ? ` • ${b.available_capacity} seats left`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block text-xs font-semibold text-slate-700">
                  Additional Remarks (Optional)
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Any supporting notes for faculty or future follow-up..."
                    className={fieldCls}
                  />
                </label>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Confirm On Hold"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800 ring-1 ring-amber-300">
                      ON HOLD • {holdTypeLabel(ctx.active_hold.hold_type)}
                    </span>
                    <span className="text-amber-900">
                      Since {formatDate(ctx.active_hold.hold_start_date)}
                    </span>
                  </div>
                  <p className="mt-2 font-semibold text-amber-950">
                    Reason: {ctx.active_hold.reason}
                  </p>
                  {ctx.active_hold.remarks && (
                    <p className="mt-1 text-amber-900/90">
                      Remarks: {ctx.active_hold.remarks}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="text-[11px] font-semibold text-amber-900">
                      Expected Return Date
                      <input
                        type="date"
                        value={editExpectedReturn}
                        onChange={(e) => setEditExpectedReturn(e.target.value)}
                        className="mt-1 block rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleUpdateExpectedReturn()}
                      disabled={saving}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      Save Return Date
                    </button>
                  </div>
                </div>

                {/* Rejoin / Transfer controls */}
                <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Resume Internship
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Actual Return / New Joining Date *
                      <input
                        type="date"
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        className={fieldCls}
                      />
                    </label>

                    <label className="block text-xs font-semibold text-slate-700">
                      Resolution Remarks (Optional)
                      <input
                        type="text"
                        value={resolutionRemarks}
                        onChange={(e) => setResolutionRemarks(e.target.value)}
                        placeholder="Approved by admin..."
                        className={fieldCls}
                      />
                    </label>
                  </div>

                  <div className="pt-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Select Batch for Transfer
                      <select
                        value={transferBatchId}
                        onChange={(e) => setTransferBatchId(e.target.value)}
                        className={fieldCls}
                      >
                        <option value="">Choose upcoming/active batch...</option>
                        {ctx.available_batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                            {b.start_date ? ` • Starts ${formatDate(b.start_date)}` : ""}
                            {b.available_capacity !== null
                              ? ` • ${b.available_capacity} seats left`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={requestRejoinConfirmation}
                      disabled={saving}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Rejoin Same Batch
                    </button>
                    <button
                      type="button"
                      onClick={requestTransferConfirmation}
                      disabled={saving || !transferBatchId}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      Transfer to New Batch
                    </button>
                  </div>

                  {confirmAction === "REJOIN" && (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
                      <h4 className="font-bold text-emerald-950">
                        Rejoin Same Batch – Resume Previous Progress
                      </h4>
                      <dl className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        <div>
                          <dt className="font-semibold text-emerald-700">Student Name</dt>
                          <dd className="font-bold text-slate-900">{ctx.student_name}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-emerald-700">Previous Batch</dt>
                          <dd className="font-bold text-slate-900">
                            {ctx.active_hold.previous_batch_name || "Original Batch"}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-emerald-700">Hold Start Date</dt>
                          <dd className="font-semibold text-slate-800">
                            {formatDate(ctx.active_hold.hold_start_date)}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-emerald-700">Rejoining Date</dt>
                          <dd className="font-semibold text-slate-800">
                            {formatDate(returnDate)}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-3 rounded-lg bg-white/80 px-3 py-2 text-emerald-900 ring-1 ring-emerald-200">
                        All previous attendance, submitted assignments, marks, assessments, project evaluations, and pending activities will be restored so the student resumes from where they stopped. On Hold days remain excluded from absences.
                      </p>
                      <div className="mt-3 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          disabled={saving}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void executeRejoin()}
                          disabled={saving}
                          className="rounded-lg bg-emerald-600 px-4 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {saving ? "Restoring..." : "Confirm Rejoin"}
                        </button>
                      </div>
                    </div>
                  )}

                  {confirmAction === "TRANSFER" && (() => {
                    const selectedBatch = ctx.available_batches.find(
                      (b) => b.id === transferBatchId
                    );
                    return (
                      <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs">
                        <h4 className="font-bold text-blue-950">
                          Transfer to New Batch – Start Fresh
                        </h4>
                        <dl className="mt-2.5 grid gap-2 sm:grid-cols-2">
                          <div>
                            <dt className="font-semibold text-blue-700">Student Name</dt>
                            <dd className="font-bold text-slate-900">{ctx.student_name}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-blue-700">Previous Batch</dt>
                            <dd className="font-bold text-slate-900">
                              {ctx.active_hold.previous_batch_name || "Previous Batch"}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-blue-700">New Batch</dt>
                            <dd className="font-bold text-slate-900">
                              {selectedBatch?.name || "Selected Batch"}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-blue-700">New Batch Start Date</dt>
                            <dd className="font-semibold text-slate-800">
                              {formatDate(returnDate)}
                            </dd>
                          </div>
                        </dl>
                        <ul className="mt-3 space-y-1 rounded-lg bg-white/80 px-3 py-2 text-blue-900 ring-1 ring-blue-200">
                          <li>• The new batch dashboard, attendance, assignments, assessments, projects, and leaderboard will start fresh.</li>
                          <li>• Previous batch records will NOT be deleted and will remain accessible under Previous Batch History in read-only mode.</li>
                        </ul>
                        <div className="mt-3 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            disabled={saving}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void executeTransfer()}
                            disabled={saving}
                            className="rounded-lg bg-blue-600 px-4 py-1.5 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {saving ? "Transferring..." : "Confirm Transfer"}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Hold Audit History */}
            {ctx.history.length > 0 && (
              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Hold History
                </h3>
                <ul className="mt-2 space-y-2">
                  {ctx.history.flatMap((h) =>
                    h.history.map((ev) => (
                      <li
                        key={ev.id}
                        className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">
                            {ev.action.replace(/_/g, " ")}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(ev.performed_at)}
                            {ev.performed_by_name ? ` • ${ev.performed_by_name}` : ""}
                          </span>
                        </div>
                        {ev.details && (
                          <p className="mt-1 text-slate-600">{ev.details}</p>
                        )}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function StudentHoldManagementSection({
  holds,
  onManage,
}: {
  holds: StudentHoldRecord[];
  onManage: (userId: string) => void;
}) {
  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            On Hold &amp; Internship Break History
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Track active student holds, reasons, return dates, batch transfers, and approval audit logs.
          </p>
        </div>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
          {holds.filter((h) => h.status === "ON_HOLD").length} Active Hold(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Batch</th>
              <th className="px-4 py-3">Dates</th>
              <th className="px-4 py-3">Hold Type &amp; Reason</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Audit</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {holds.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No student holds recorded yet.
                </td>
              </tr>
            ) : (
              holds.map((hold) => (
                <tr key={hold.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">
                      {hold.student_name}
                    </p>
                    <p className="text-slate-500">{hold.student_email}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    <p>{hold.previous_batch_name || "—"}</p>
                    {hold.target_batch_name && (
                      <p className="text-[11px] font-semibold text-blue-700">
                        → {hold.target_batch_name}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <p>Start: {formatDate(hold.hold_start_date)}</p>
                    <p>Return: {formatDate(hold.expected_return_date)}</p>
                    {hold.actual_return_date && (
                      <p className="font-medium text-emerald-700">
                        Actual: {formatDate(hold.actual_return_date)}
                      </p>
                    )}
                  </td>
                  <td className="max-w-[240px] px-4 py-3">
                    <p className="font-semibold text-slate-800">
                      {holdTypeLabel(hold.hold_type)}
                    </p>
                    <p className="truncate text-slate-600" title={hold.reason}>
                      {hold.reason}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 font-bold ${
                        hold.status === "ON_HOLD"
                          ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                          : hold.status === "TRANSFERRED"
                            ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                            : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      }`}
                    >
                      {hold.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    <p>By: {hold.created_by_name || "Admin"}</p>
                    {hold.resolved_by_name && (
                      <p>Resolved: {hold.resolved_by_name}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onManage(hold.user_id)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      {hold.status === "ON_HOLD" ? "Manage Hold" : "View History"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
