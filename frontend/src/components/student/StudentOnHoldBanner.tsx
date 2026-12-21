"use client";

import { useEffect, useState } from "react";

interface ActiveHold {
  id: string;
  hold_type: string;
  reason: string;
  remarks: string | null;
  hold_start_date: string;
  expected_return_date: string | null;
  previous_batch_name: string | null;
  target_batch_name: string | null;
  target_batch_start_date: string | null;
  status: string;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

export default function StudentOnHoldBanner() {
  const [hold, setHold] = useState<ActiveHold | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/student-holds/me", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as ActiveHold | null;
        if (active && data && data.status === "ON_HOLD") {
          setHold(data);
        }
      } catch {
        // Ignore transient network errors
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!hold) return null;

  return (
    <section
      role="status"
      aria-label="Internship On Hold Notice"
      className="mb-5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 p-4 shadow-sm sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              ON HOLD
            </span>
            <h2 className="text-sm font-bold text-amber-950 sm:text-base">
              Your Internship Is Temporarily On Hold
            </h2>
          </div>

          <p className="text-xs leading-relaxed text-amber-900 sm:text-sm">
            <strong>Reason:</strong> {hold.reason}
          </p>

          <p className="text-xs text-amber-800/90">
            Daily attendance tracking and new daily work submissions are paused during your hold period (On Hold days are never counted as absences). Your previously submitted assignments, marks, and records remain available in read-only mode.
          </p>
        </div>

        <div className="shrink-0 space-y-1 rounded-xl border border-amber-200/80 bg-white/80 px-3.5 py-2.5 text-xs text-slate-700">
          <p>
            <span className="font-semibold text-slate-500">Current Batch:</span>{" "}
            <strong className="text-slate-900">
              {hold.previous_batch_name || "—"}
            </strong>
          </p>
          <p>
            <span className="font-semibold text-slate-500">Hold Since:</span>{" "}
            <strong className="text-slate-900">
              {formatDate(hold.hold_start_date)}
            </strong>
          </p>
          {hold.expected_return_date && (
            <p>
              <span className="font-semibold text-slate-500">Expected Return:</span>{" "}
              <strong className="text-slate-900">
                {formatDate(hold.expected_return_date)}
              </strong>
            </p>
          )}
          {hold.target_batch_name && (
            <p className="pt-0.5 text-blue-700">
              <span className="font-semibold">Upcoming Batch:</span>{" "}
              <strong>
                {hold.target_batch_name}
                {hold.target_batch_start_date
                  ? ` (${formatDate(hold.target_batch_start_date)})`
                  : ""}
              </strong>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
