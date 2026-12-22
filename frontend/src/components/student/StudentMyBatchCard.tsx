"use client";

import { useEffect, useState } from "react";

type AssignedBatch = {
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
  course_name: string | null;
  academic_year_name: string | null;
  status: "Active" | "Upcoming" | "Completed" | string;
};

function statusPillClasses(status: string) {
  const s = status.toUpperCase();
  if (s === "ACTIVE") return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (s === "UPCOMING") return "bg-blue-50 text-blue-700 ring-blue-200";
  if (s === "COMPLETED") return "bg-indigo-50 text-indigo-700 ring-indigo-200";
  return "bg-slate-100 text-slate-600 ring-slate-200";
}

export default function StudentMyBatchCard() {
  const [batches, setBatches] = useState<AssignedBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/student/my-batches", {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: AssignedBatch[] };
        if (active && Array.isArray(data?.items)) {
          setBatches(data.items);
        }
      } catch {
        // Ignore transient network errors cleanly.
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      id="my-batch"
      className="mt-5 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_30px_-18px_rgba(30,64,140,0.16)]"
    >
      <div className="px-5 py-3.5">
        {loading ? (
          <p className="py-1 text-xs text-slate-500">
            Loading your batch information...
          </p>
        ) : batches.length === 0 ? (
          <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m12 3 9 5-9 5-9-5 9-5Z" />
                <path d="m3 13 9 5 9-5" />
              </svg>
            </span>
            <span>
              No batch has been assigned to your account yet. Please contact your administrator.
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {batches.map((batch) => (
              <div
                key={batch.batch_id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
                      <path d="m3 13 9 5 9-5" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                        My Batch
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${statusPillClasses(
                          batch.status
                        )}`}
                      >
                        {batch.status}
                      </span>
                    </div>
                    <h4 className="truncate text-sm font-bold text-slate-900">
                      {batch.batch_name}
                    </h4>
                    <p className="truncate text-xs text-slate-500">
                      {batch.course_name || "Course not specified"}
                      {batch.academic_year_name ? ` • ${batch.academic_year_name}` : ""}
                    </p>
                  </div>
                </div>

                {batch.batch_code && (
                  <span className="shrink-0 rounded-lg bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                    {batch.batch_code}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
