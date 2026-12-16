"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import CollegeFacultySidebar from "@/components/college-faculty/CollegeFacultySidebar";
import { UserAvatar } from "@/components/common/UserAvatar";
import type { WorkSheet } from "xlsx-js-style";

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY";

type Batch = {
  id: string;
  name: string;
  code?: string | null;
};

type Student = {
  id: string;
  student_code: string;
  roll_number?: string | null;
  full_name?: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
};

type AttendanceRecord = {
  id: string;
  student_id: string;
  status: AttendanceStatus;
  late_minutes?: number | null;
  remarks?: string | null;
};

type AttendanceSession = {
  id: string;
  batch_id: string;
  attendance_date: string;
  remarks?: string | null;
  is_locked: boolean;
  records: AttendanceRecord[];
};

type HistorySession = AttendanceSession & {
  records: AttendanceRecord[];
};

type HistoryResponse = {
  total: number;
  items: HistorySession[];
};

type StudentRow = Student & {
  status: AttendanceStatus | null;
  late_minutes?: number | null;
  remarks?: string | null;
};

const PAGE_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

const GHOST_BUTTON = `${PAGE_BUTTON} border border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-sky-300 hover:text-blue-700`;

const CORAL_BUTTON = `${PAGE_BUTTON} bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-lg shadow-rose-500/30 hover:-translate-y-0.5 disabled:hover:translate-y-0`;

const BRAND = "font-[family-name:var(--font-brand)]";

const CARD =
  "rounded-3xl border border-slate-200/70 bg-white shadow-[0_18px_40px_-30px_rgba(42,111,176,0.45)]";

const INPUT_CLASS =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition hover:border-slate-300 focus:border-sky-500 focus:bg-white focus:ring-4 focus:ring-sky-100 disabled:cursor-not-allowed disabled:opacity-60";

const HISTORY_PAGE_SIZE = 10;

const COLORS = {
  PRESENT: "#10b981",
  LATE: "#f59e0b",
  HALF_DAY: "#818cf8",
  ABSENT: "#f43f5e",
};

const SEGMENTS: {
  value: AttendanceStatus;
  label: string;
  short: string;
  on: string;
}[] = [
  { value: "PRESENT", label: "Present", short: "P", on: "bg-emerald-500 text-white shadow-emerald-500/30" },
  { value: "ABSENT", label: "Absent", short: "A", on: "bg-rose-500 text-white shadow-rose-500/30" },
  { value: "LATE", label: "Late", short: "L", on: "bg-amber-500 text-white shadow-amber-500/30" },
  { value: "HALF_DAY", label: "Half day", short: "H", on: "bg-indigo-500 text-white shadow-indigo-500/30" },
];

const AVATARS = [
  "from-sky-500 to-blue-500",
  "from-orange-500 to-rose-500",
  "from-cyan-500 to-blue-500",
  "from-amber-500 to-orange-400",
  "from-rose-500 to-pink-400",
  "from-blue-500 to-indigo-400",
];

function avatarGrad(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[hash % AVATARS.length];
}

function shortDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

type TrendPoint = {
  date: string;
  present: number;
  absent: number;
  late: number;
  half: number;
  total: number;
  pct: number;
};

type IconName =
  | "calendar"
  | "users"
  | "check"
  | "chart"
  | "download"
  | "refresh"
  | "alert"
  | "back"
  | "clock"
  | "lock"
  | "layers"
  | "trend";

const ICONS: Record<IconName, ReactNode> = {
  calendar: (<><rect x="3" y="4" width="18" height="18" rx="3" /><path d="M16 2v4M8 2v4M3 10h18" /></>),
  users: (<><path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9.5" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>),
  check: (<><circle cx="12" cy="12" r="9.5" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></>),
  chart: (<><path d="M3 3v18h18" /><path d="M7 15V10M12 15V6M17 15v-3" /></>),
  download: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></>),
  refresh: (<><path d="M21 12a9 9 0 0 0-15.5-6.2L3 8M3 3v5h5M3 12a9 9 0 0 0 15.5 6.2L21 16M21 21v-5h-5" /></>),
  alert: (<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>),
  back: (<><path d="M19 12H5M12 19l-7-7 7-7" /></>),
  clock: (<><circle cx="12" cy="12" r="9.5" /><path d="M12 7v5l3 2" /></>),
  lock: (<><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>),
  layers: (<><path d="m12 2 10 5-10 5L2 7l10-5Z" /><path d="m2 17 10 5 10-5M2 12l10 5 10-5" /></>),
  trend: (<><path d="m3 17 6-6 4 4 8-8" /><path d="M14 7h7v7" /></>),
};

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

function ChartCard({
  title,
  subtitle,
  icon,
  className = "",
  children,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`${CARD} p-5 ${className}`}>
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-blue-600 ring-1 ring-sky-100">
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <div>
          <h3 className={`${BRAND} text-base font-bold tracking-[-0.02em] text-[#0f2438]`}>
            {title}
          </h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="grid h-48 place-items-center rounded-2xl border-2 border-dashed border-sky-100 bg-sky-50/30 px-4 text-center text-sm text-slate-500">
      {text}
    </div>
  );
}

function TrendChart({ points }: { points: TrendPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);

  if (points.length === 0) {
    return <EmptyChart text="No sessions to chart for this filter." />;
  }

  const W = 640;
  const H = 250;
  const pad = { l: 38, r: 14, t: 14, b: 30 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = points.length;
  const x = (i: number) => pad.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
  const y = (v: number) => pad.t + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;

  const line = points
    .map((p, i) => {
      if (i === 0) return `M ${x(i)} ${y(p.pct)}`;
      const cx = (x(i - 1) + x(i)) / 2;
      return `C ${cx} ${y(points[i - 1].pct)}, ${cx} ${y(p.pct)}, ${x(i)} ${y(p.pct)}`;
    })
    .join(" ");
  const area = `${line} L ${x(n - 1)} ${pad.t + ih} L ${x(0)} ${pad.t + ih} Z`;

  const labelIdx = Array.from(new Set([0, Math.floor((n - 1) / 2), n - 1]));
  const active = hover !== null ? points[hover] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Attendance percentage trend by date"
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="trendLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#2a6fb0" />
            <stop offset="100%" stopColor="#7dd3fc" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" strokeDasharray={tick === 0 ? "0" : "3 4"} />
            <text x={pad.l - 8} y={y(tick) + 3.5} textAnchor="end" fontSize="10" fill="#94a3b8">
              {tick}%
            </text>
          </g>
        ))}

        <line x1={pad.l} x2={W - pad.r} y1={y(75)} y2={y(75)} stroke="#fb7185" strokeWidth="1.2" strokeDasharray="6 4" />
        <text x={W - pad.r} y={y(75) - 5} textAnchor="end" fontSize="10" fontWeight="600" fill="#e11d48">
          75% target
        </text>

        <path d={area} fill="url(#trendFill)" />
        <path d={line} fill="none" stroke="url(#trendLine)" strokeWidth="3" strokeLinecap="round" />

        {points.map((p, i) => (
          <g key={p.date}>
            <rect
              x={x(i) - iw / Math.max(n, 1) / 2}
              y={pad.t}
              width={iw / Math.max(n, 1)}
              height={ih}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
            {(hover === i || n <= 14) && (
              <circle
                cx={x(i)}
                cy={y(p.pct)}
                r={hover === i ? 5.5 : 3.5}
                fill="#fff"
                stroke="#2a6fb0"
                strokeWidth="2.5"
              />
            )}
          </g>
        ))}

        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="#2a6fb0" strokeOpacity="0.3" />
        )}

        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="10" fill="#94a3b8">
            {shortDate(points[i].date)}
          </text>
        ))}
      </svg>

      {active && hover !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 w-40 -translate-x-1/2 rounded-xl bg-[#0b3a6e] px-3 py-2 text-xs text-white shadow-xl"
          style={{ left: `${Math.min(80, Math.max(20, (x(hover) / W) * 100))}%` }}
        >
          <p className="font-semibold">{shortDate(active.date)}</p>
          <p className="mt-0.5 text-lg font-extrabold tabular-nums">{active.pct.toFixed(1)}%</p>
          <p className="text-[10px] text-sky-100">
            P {active.present} · A {active.absent} · L {active.late} · H {active.half}
          </p>
        </div>
      )}
    </div>
  );
}

function DonutChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: { label: string; value: number; color: string }[];
  centerValue: string;
  centerLabel: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const R = 42;
  const C = 2 * Math.PI * R;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label="Attendance status distribution">
          <circle cx="50" cy="50" r={R} fill="none" stroke="#f1f5f9" strokeWidth="13" />
          {total > 0 &&
            segments.map((s) => {
              const len = (s.value / total) * C;
              const el = (
                <circle
                  key={s.label}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="13"
                  strokeDasharray={`${Math.max(len - 1.2, 0)} ${C}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className={`${BRAND} text-3xl font-extrabold tabular-nums tracking-[-0.05em] text-[#0f2438]`}>
              {centerValue}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {centerLabel}
            </p>
          </div>
        </div>
      </div>

      <ul className="w-full space-y-2.5 text-sm">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="font-bold tabular-nums text-slate-800">
              {s.value}
              <span className="ml-1.5 text-xs font-medium text-slate-400">
                {total ? ((s.value / total) * 100).toFixed(0) : 0}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StackedBars({ points }: { points: TrendPoint[] }) {
  if (points.length === 0) {
    return <EmptyChart text="No daily records to chart for this filter." />;
  }

  const max = Math.max(...points.map((p) => p.total), 1);

  return (
    <div>
      <div className="flex h-52 items-end gap-1.5 border-b border-slate-200 pb-0.5 sm:gap-2.5">
        {points.map((p) => {
          const seg = [
            { v: p.present, c: COLORS.PRESENT, l: "Present" },
            { v: p.late, c: COLORS.LATE, l: "Late" },
            { v: p.half, c: COLORS.HALF_DAY, l: "Half day" },
            { v: p.absent, c: COLORS.ABSENT, l: "Absent" },
          ];

          return (
            <div
              key={p.date}
              className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
              title={`${shortDate(p.date)} — Present ${p.present}, Late ${p.late}, Half day ${p.half}, Absent ${p.absent}`}
            >
              <div
                className="flex flex-col-reverse overflow-hidden rounded-t-lg transition group-hover:opacity-85"
                style={{ height: `${(p.total / max) * 100}%` }}
              >
                {seg.map((s) =>
                  s.v > 0 ? (
                    <div key={s.l} style={{ height: `${(s.v / p.total) * 100}%`, background: s.c }} />
                  ) : null
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex gap-1.5 sm:gap-2.5">
        {points.map((p, i) => (
          <span
            key={p.date}
            className="min-w-0 flex-1 truncate text-center text-[9px] font-medium text-slate-400 sm:text-[10px]"
          >
            {points.length > 10 && i % 2 === 1 ? "" : shortDate(p.date)}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
        {[
          ["Present", COLORS.PRESENT],
          ["Late", COLORS.LATE],
          ["Half day", COLORS.HALF_DAY],
          ["Absent", COLORS.ABSENT],
        ].map(([label, color]) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}


const inputClass = INPUT_CLASS.replace("mt-1.5 ", "");

function todayLocal() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getError(data: any, fallback: string) {
  if (typeof data?.detail === "string") return data.detail;
  return fallback;
}

function StatusBadge({ status }: { status: AttendanceStatus | null }) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        Not marked
      </span>
    );
  }

  const styles: Record<AttendanceStatus, string> = {
    PRESENT: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    ABSENT: "bg-rose-50 text-rose-700 ring-rose-200",
    LATE: "bg-amber-50 text-amber-700 ring-amber-200",
    HALF_DAY: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${styles[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: COLORS[status] }} />
      {status.replace("_", " ")}
    </span>
  );
}

export default function CollegeFacultyAttendancePage() {
  const [date, setDate] = useState("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState("");
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [history, setHistory] = useState<HistorySession[]>([]);
  const [historyStudents, setHistoryStudents] = useState<
    Record<string, Record<string, Student>>
  >({});
  const [historyTotal, setHistoryTotal] = useState(0);

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");

  const loadBatches = useCallback(async () => {
    setLoadingBatches(true);
    setError("");

    try {
      const params = new URLSearchParams({
        attendance_date: date,
      });

      const response = await fetch(
        `/api/admin/attendance?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(getError(data, "Unable to load authorized batches."));
      }

      setBatches(Array.isArray(data) ? data : []);
      setSelectedBatch("");
      setStudents([]);
      setSession(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load batches.");
      setBatches([]);
    } finally {
      setLoadingBatches(false);
    }
  }, [date]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);

    try {
      const params = new URLSearchParams({
        offset: "0",
        limit: "200",
      });

      if (selectedBatch) {
        params.set("batch_id", selectedBatch);
      }

      const response = await fetch(
        `/api/admin/attendance/history?${params.toString()}`,
        { cache: "no-store" }
      );

      const data: HistoryResponse = await response.json();

      if (!response.ok) {
        throw new Error("Unable to load attendance history.");
      }

      const sessions: HistorySession[] = Array.isArray(data.items) ? data.items : [];
      setHistory(sessions);
      setHistoryTotal(Number(data.total || 0));

      // Resolve student names once per unique (batch_id, attendance_date) pair
      // rather than repeating identical HTTP calls per session.
      const uniqueBatchDates = new Map<
        string,
        { batch_id: string; attendance_date: string }
      >();
      sessions.forEach((item) => {
        const key = `${item.batch_id}::${item.attendance_date}`;
        if (!uniqueBatchDates.has(key)) {
          uniqueBatchDates.set(key, {
            batch_id: item.batch_id,
            attendance_date: item.attendance_date,
          });
        }
      });

      const batchDateEntries = await Promise.all(
        Array.from(uniqueBatchDates.entries()).map(
          async ([key, { batch_id, attendance_date }]) => {
            try {
              const queryParams = new URLSearchParams({ attendance_date });
              const res = await fetch(
                `/api/admin/attendance/batches/${encodeURIComponent(batch_id)}/students?${queryParams}`,
                { cache: "no-store" }
              );
              if (!res.ok) return [key, {}] as const;

              const rows: Student[] = await res.json();
              const byId: Record<string, Student> = {};
              (Array.isArray(rows) ? rows : []).forEach((student) => {
                byId[student.id] = student;
              });
              return [key, byId] as const;
            } catch {
              return [key, {}] as const;
            }
          }
        )
      );

      const byBatchDate = new Map(batchDateEntries);
      const lookup: Record<string, Record<string, Student>> = {};
      sessions.forEach((item) => {
        const key = `${item.batch_id}::${item.attendance_date}`;
        lookup[item.id] = byBatchDate.get(key) || {};
      });
      setHistoryStudents(lookup);
    } catch (err) {
      setHistory([]);
      setHistoryStudents({});
      setHistoryTotal(0);
      setError(err instanceof Error ? err.message : "Unable to load history.");
    } finally {
      setLoadingHistory(false);
    }
  }, [selectedBatch]);

  async function loadBatchDetails(batchId: string) {
    setSelectedBatch(batchId);
    setStudents([]);
    setSession(null);
    setError("");

    if (!batchId) return;

    setLoadingStudents(true);

    try {
      const params = new URLSearchParams({
        attendance_date: date,
      });

      const [studentResponse, sessionResponse] = await Promise.all([
        fetch(
          `/api/admin/attendance/batches/${encodeURIComponent(batchId)}/students?${params}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/admin/attendance/by-batch-date?batch_id=${encodeURIComponent(batchId)}&attendance_date=${encodeURIComponent(date)}`,
          { cache: "no-store" }
        ),
      ]);

      const studentData = await studentResponse.json();
      const sessionData = await sessionResponse.json();

      if (!studentResponse.ok) {
        throw new Error(getError(studentData, "Unable to load students."));
      }

      if (!sessionResponse.ok) {
        throw new Error(getError(sessionData, "Unable to load attendance."));
      }

      const existingSession = sessionData as AttendanceSession | null;
      const records = new Map<string, AttendanceRecord>(
        (existingSession?.records || []).map((record) => [
          record.student_id,
          record,
        ])
      );

      const rows: StudentRow[] = (Array.isArray(studentData) ? studentData : []).map(
        (student: Student) => {
          const record = records.get(student.id);

          return {
            ...student,
            status: record?.status ?? null,
            late_minutes: record?.late_minutes,
            remarks: record?.remarks,
          };
        }
      );

      setStudents(rows);
      setSession(existingSession);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load batch attendance."
      );
    } finally {
      setLoadingStudents(false);
    }
  }

  useEffect(() => {
    setDate(todayLocal());
    }, []);

  useEffect(() => {
    if (date) {
        void loadBatches();
    }
  }, [date, loadBatches]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function exportAttendanceWorkbook() {
    if (history.length === 0) return;

    type ExportRow = {
      date: string;
      batch: string;
      batchId: string;
      studentId: string;
      studentName: string;
      studentCode: string;
      rollNumber: string;
      status: AttendanceStatus;
      lateMinutes: number | string;
      studentRemarks: string;
      sessionRemarks: string;
    };

    const allRows: ExportRow[] = [];
    const batchNames = new Map(
      batches.map((batch) => [batch.id, batch.name || batch.code || batch.id])
    );

    history.forEach((item) => {
      const batchName = batchNames.get(item.batch_id) || item.batch_id;
      const studentsById = historyStudents[item.id] || {};

      item.records.forEach((record) => {
        const student = studentsById[record.student_id];
        allRows.push({
          date: item.attendance_date,
          batch: batchName,
          batchId: item.batch_id,
          studentId: record.student_id,
          studentName: student?.full_name || "Student name unavailable",
          studentCode: student?.student_code || "",
          rollNumber: student?.roll_number || "",
          status: record.status,
          lateMinutes: record.late_minutes ?? "",
          studentRemarks: record.remarks || "",
          sessionRemarks: item.remarks || "",
        });
      });
    });

    if (allRows.length === 0) return;

    const byStudent = new Map<string, ExportRow[]>();
    allRows.forEach((row) => {
      const existing = byStudent.get(row.studentId) || [];
      existing.push(row);
      byStudent.set(row.studentId, existing);
    });

    const summarize = (rows: ExportRow[]) => {
      const presentCount = rows.filter((row) => row.status === "PRESENT").length;
      const absentCount = rows.filter((row) => row.status === "ABSENT").length;
      const lateCount = rows.filter((row) => row.status === "LATE").length;
      const halfDayCount = rows.filter((row) => row.status === "HALF_DAY").length;
      const totalLectures = rows.length;
      const percentage = totalLectures
        ? ((presentCount + lateCount + halfDayCount * 0.5) / totalLectures) * 100
        : 0;

      return {
        totalLectures,
        presentCount,
        absentCount,
        lateCount,
        halfDayCount,
        percentage: Number(percentage.toFixed(2)),
        performance:
          percentage >= 75
            ? "Good attendance"
            : percentage >= 60
              ? "Needs attention"
              : "Low attendance",
      };
    };

    const XLSX = await import("xlsx-js-style");
    const workbook = XLSX.utils.book_new();

    const applyReportStyles = (
      sheet: WorkSheet,
      titleRows: number[],
      subtitleRows: number[],
      headerRows: number[],
      dataStartRow: number,
      dataEndRow: number,
      columnCount: number
    ) => {
      const titleStyle = {
        font: { name: "Aptos Display", sz: 18, bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "17365D" } },
        alignment: { horizontal: "left", vertical: "center" },
      };
      const subtitleStyle = {
        font: { name: "Aptos", sz: 11, bold: true, color: { rgb: "1F2937" } },
        fill: { fgColor: { rgb: "DCE6F1" } },
        alignment: { horizontal: "left", vertical: "center" },
      };
      const headerStyle = {
        font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "245B91" } },
        alignment: { horizontal: "center", vertical: "center", wrapText: true },
        border: { bottom: { style: "medium", color: { rgb: "17365D" } } },
      };
      const bodyStyle = {
        font: { name: "Aptos", sz: 10, color: { rgb: "243247" } },
        alignment: { vertical: "center", wrapText: true },
        border: { bottom: { style: "hair", color: { rgb: "DCE3EC" } } },
      };

      titleRows.forEach((row) => {
        for (let col = 0; col < columnCount; col += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r: row - 1, c: col })];
          if (cell) (cell as any).s = titleStyle;
        }
      });
      subtitleRows.forEach((row) => {
        for (let col = 0; col < columnCount; col += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r: row - 1, c: col })];
          if (cell) (cell as any).s = subtitleStyle;
        }
      });
      headerRows.forEach((row) => {
        for (let col = 0; col < columnCount; col += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r: row - 1, c: col })];
          if (cell) (cell as any).s = headerStyle;
        }
      });
      for (let row = dataStartRow; row <= dataEndRow; row += 1) {
        for (let col = 0; col < columnCount; col += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r: row - 1, c: col })];
          if (cell) {
            (cell as any).s = {
              ...bodyStyle,
              fill: { fgColor: { rgb: row % 2 === 0 ? "F3F7FB" : "FFFFFF" } },
            };
          }
        }
      }
    };

    const reportDate = new Date().toLocaleDateString("en-IN");
    const selectedBatchLabel = selectedBatch
      ? batchNames.get(selectedBatch) || "Selected batch"
      : "All authorized batches";

    const setupPrint = (sheet: WorkSheet, orientation: "landscape" | "portrait") => {
      sheet["!pageSetup"] = {
        orientation,
        paperSize: 9,
        fitToWidth: 1,
        fitToHeight: 0,
      };
      sheet["!margins"] = {
        left: 0.25,
        right: 0.25,
        top: 0.5,
        bottom: 0.5,
        header: 0.2,
        footer: 0.2,
      };
    };

    // SHEET 1: one consolidated, date-wise report for every accessible batch.
    const sortedRows = [...allRows].sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      const batchCompare = a.batch.localeCompare(b.batch);
      if (batchCompare !== 0) return batchCompare;
      return (a.rollNumber || "").localeCompare(b.rollNumber || "", undefined, {
        numeric: true,
      });
    });

    const uniqueDates = Array.from(new Set(sortedRows.map((row) => row.date)));
    const batchSheetRows: (string | number | null)[][] = [
      ["KNOWLETIVE SDMS"],
      ["BATCH-WISE ATTENDANCE REGISTER"],
      ["Report scope", selectedBatchLabel],
      ["Generated on", reportDate],
      ["Sessions included", history.length],
      ["Student attendance entries", allRows.length],
      [],
      [
        "Attendance Date",
        "Batch",
        "Student Name",
        "Student Code",
        "Roll Number",
        "Attendance Status",
        "Late Minutes",
        "Student Remarks",
        "Session Remarks",
      ],
      ...sortedRows.map((row) => [
        row.date,
        row.batch,
        row.studentName,
        row.studentCode,
        row.rollNumber,
        row.status.replace("_", " "),
        row.lateMinutes === "" ? null : Number(row.lateMinutes),
        row.studentRemarks,
        row.sessionRemarks,
      ]),
      [],
      ["ATTENDANCE CALCULATION"],
      ["Present", "1.0 attendance credit"],
      ["Late", "1.0 attendance credit"],
      ["Half Day", "0.5 attendance credit"],
      ["Absent", "0 attendance credit"],
      ["Formula", "(Present + Late + Half Day × 0.5) ÷ Total recorded sessions × 100"],
      ["Note", "Percentages are calculated only from the attendance sessions included in this exported report."],
    ];

    const batchSheet = XLSX.utils.aoa_to_sheet(batchSheetRows);
    batchSheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
    ];
    batchSheet["!cols"] = [
      { wch: 16 }, { wch: 24 }, { wch: 28 }, { wch: 18 },
      { wch: 14 }, { wch: 19 }, { wch: 14 }, { wch: 30 }, { wch: 30 },
    ];
    batchSheet["!freeze"] = { xSplit: 0, ySplit: 8 };
    batchSheet["!autofilter"] = {
      ref: `A8:I${8 + sortedRows.length}`,
    };
    batchSheet["!printArea"] = `A1:I${8 + sortedRows.length}`;
    setupPrint(batchSheet, "landscape");
    batchSheet["!rows"] = [{ hpt: 30 }, { hpt: 24 }];
    applyReportStyles(
      batchSheet,
      [1],
      [2],
      [8],
      9,
      8 + sortedRows.length,
      9
    );
    XLSX.utils.book_append_sheet(workbook, batchSheet, "Batch Attendance");

    // SHEET 2 onward: one complete, self-contained report for each student.
    const safeSheetName = (rawName: string, used: Set<string>) => {
      const base =
        (rawName || "Student")
          .replace(/[\\/?*:[\]]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 24) || "Student";
      let name = base;
      let suffix = 2;
      while (used.has(name.toLowerCase())) {
        name = `${base.slice(0, 24 - String(suffix).length)} ${suffix}`;
        suffix += 1;
      }
      used.add(name.toLowerCase());
      return name;
    };

    const usedNames = new Set(["batch attendance"]);
    const studentEntries = Array.from(byStudent.entries()).sort((a, b) => {
      const aName = a[1][0]?.studentName || "";
      const bName = b[1][0]?.studentName || "";
      return aName.localeCompare(bName);
    });

    studentEntries.forEach(([, unsortedRows]) => {
      const rows = [...unsortedRows].sort((a, b) => a.date.localeCompare(b.date));
      const first = rows[0];
      const summary = summarize(rows);
      const batchesForStudent = Array.from(new Set(rows.map((row) => row.batch))).join(", ");
      const sheetName = safeSheetName(
        `${first.studentName} ${first.studentCode || ""}`.trim(),
        usedNames
      );

      const studentSheetRows: (string | number | null)[][] = [
        ["KNOWLETIVE SDMS"],
        ["INDIVIDUAL STUDENT ATTENDANCE REPORT"],
        ["Student Name", first.studentName],
        ["Student Code", first.studentCode || "—"],
        ["Roll Number", first.rollNumber || "—"],
        ["Batch(es)", batchesForStudent],
        [],
        ["OVERALL ATTENDANCE SUMMARY"],
        ["Total Recorded Sessions", summary.totalLectures],
        ["Present", summary.presentCount],
        ["Absent", summary.absentCount],
        ["Late", summary.lateCount],
        ["Half Day", summary.halfDayCount],
        ["Overall Attendance", `${summary.percentage.toFixed(2)}%`],
        ["Review Status", summary.performance],
        ["Calculation", "(Present + Late + Half Day × 0.5) ÷ Total recorded sessions × 100"],
        [],
        ["DATE-WISE ATTENDANCE DETAILS"],
        ["Date", "Batch", "Status", "Late Minutes", "Student Remarks", "Session Remarks"],
        ...rows.map((row) => [
          row.date,
          row.batch,
          row.status.replace("_", " "),
          row.lateMinutes === "" ? null : Number(row.lateMinutes),
          row.studentRemarks,
          row.sessionRemarks,
        ]),
        [],
        ["REPORT NOTE", "This report includes only the attendance sessions loaded by the selected history filters."],
      ];

      const studentSheet = XLSX.utils.aoa_to_sheet(studentSheetRows);
      studentSheet["!merges"] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
      ];
      studentSheet["!cols"] = [
        { wch: 22 }, { wch: 26 }, { wch: 19 },
        { wch: 15 }, { wch: 30 }, { wch: 30 },
      ];
      studentSheet["!freeze"] = { xSplit: 0, ySplit: 19 };
      studentSheet["!autofilter"] = {
        ref: `A19:F${19 + rows.length}`,
      };
      studentSheet["!printArea"] = `A1:F${21 + rows.length}`;
      setupPrint(studentSheet, "portrait");
      studentSheet["!pageSetup"].fitToHeight = 1;
      studentSheet["!rows"] = [{ hpt: 30 }, { hpt: 24 }];
      applyReportStyles(
        studentSheet,
        [1],
        [2, 8, 18],
        [19],
        20,
        19 + rows.length,
        6
      );
      const percentageCell = studentSheet["B14"];
      if (percentageCell) {
        (percentageCell as any).s = {
          font: { name: "Aptos", sz: 14, bold: true, color: { rgb: summary.percentage >= 75 ? "16803C" : summary.percentage >= 60 ? "B7791F" : "C53030" } },
          fill: { fgColor: { rgb: summary.percentage >= 75 ? "E7F6EC" : summary.percentage >= 60 ? "FFF7E0" : "FDECEC" } },
          alignment: { horizontal: "left", vertical: "center" },
        };
      }
      XLSX.utils.book_append_sheet(workbook, studentSheet, sheetName);
    });

    workbook.Props = {
      Title: "Knowletive SDMS Attendance Report",
      Subject: "Batch-wise and individual student attendance",
      Author: "Knowletive SDMS",
      Company: "Knowletive",
    };

    XLSX.writeFile(
      workbook,
      `Knowletive_Attendance_Report${selectedBatch ? "_Selected_Batch" : "_All_Authorized_Batches"}.xlsx`
    );
  }

  const studentAttendanceOverview = (() => {
    const aggregates = new Map<
      string,
      {
        studentId: string;
        name: string;
        profilePhotoUrl: string | null;
        code: string;
        batches: Set<string>;
        total: number;
        present: number;
        absent: number;
        late: number;
        halfDay: number;
      }
    >();

    history.forEach((item) => {
      const studentsById = historyStudents[item.id] || {};
      const batchName =
        batches.find((batch) => batch.id === item.batch_id)?.name || item.batch_id;

      item.records.forEach((record) => {
        const student = studentsById[record.student_id];
        const current = aggregates.get(record.student_id) || {
          studentId: record.student_id,
          name: student?.full_name || "Student name unavailable",
          profilePhotoUrl:
            student?.profile_pic_url || student?.profile_photo_url || null,
          code: student?.student_code || "",
          batches: new Set<string>(),
          total: 0,
          present: 0,
          absent: 0,
          late: 0,
          halfDay: 0,
        };
        if (!current.profilePhotoUrl && (student?.profile_pic_url || student?.profile_photo_url)) {
          current.profilePhotoUrl =
            student.profile_pic_url || student.profile_photo_url || null;
        }

        current.total += 1;
        current.batches.add(batchName);
        if (record.status === "PRESENT") current.present += 1;
        if (record.status === "ABSENT") current.absent += 1;
        if (record.status === "LATE") current.late += 1;
        if (record.status === "HALF_DAY") current.halfDay += 1;
        aggregates.set(record.student_id, current);
      });
    });

    return Array.from(aggregates.values())
      .map((student) => {
        const percentage = student.total
          ? ((student.present + student.late + student.halfDay * 0.5) /
              student.total) *
            100
          : 0;

        return {
          ...student,
          percentage: Number(percentage.toFixed(1)),
          review:
            percentage >= 75
              ? "Good"
              : percentage >= 60
                ? "Needs attention"
                : "Low",
        };
      })
      .sort((a, b) => b.percentage - a.percentage);
  })();

  const present = students.filter((s) => s.status === "PRESENT").length;
  const absent = students.filter((s) => s.status === "ABSENT").length;
  const late = students.filter((s) => s.status === "LATE").length;
  const halfDay = students.filter((s) => s.status === "HALF_DAY").length;
  const marked = present + absent + late + halfDay;

  const selectedBatchName =
    batches.find((batch) => batch.id === selectedBatch)?.name || "";

  // --------------------------------------------------
  // CHART DATA (derived from the loaded history)
  // --------------------------------------------------

  const chartDays: TrendPoint[] = (() => {
    const byDate = new Map<string, TrendPoint>();

    history.forEach((item) => {
      const day =
        byDate.get(item.attendance_date) ||
        ({
          date: item.attendance_date,
          present: 0,
          absent: 0,
          late: 0,
          half: 0,
          total: 0,
          pct: 0,
        } as TrendPoint);

      item.records.forEach((record) => {
        day.total += 1;
        if (record.status === "PRESENT") day.present += 1;
        else if (record.status === "ABSENT") day.absent += 1;
        else if (record.status === "LATE") day.late += 1;
        else if (record.status === "HALF_DAY") day.half += 1;
      });

      byDate.set(item.attendance_date, day);
    });

    return Array.from(byDate.values())
      .filter((day) => day.total > 0)
      .map((day) => ({
        ...day,
        pct: ((day.present + day.late + day.half * 0.5) / day.total) * 100,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  })();

  const histTotals = chartDays.reduce(
    (sum, day) => ({
      present: sum.present + day.present,
      absent: sum.absent + day.absent,
      late: sum.late + day.late,
      half: sum.half + day.half,
      total: sum.total + day.total,
    }),
    { present: 0, absent: 0, late: 0, half: 0, total: 0 }
  );

  const histRate =
    histTotals.total > 0
      ? ((histTotals.present + histTotals.late + histTotals.half * 0.5) /
          histTotals.total) *
        100
      : 0;

  const bandGood = studentAttendanceOverview.filter((s) => s.percentage >= 75).length;
  const bandMid = studentAttendanceOverview.filter(
    (s) => s.percentage >= 60 && s.percentage < 75
  ).length;
  const bandLow = studentAttendanceOverview.filter((s) => s.percentage < 60).length;

  const bestDay = chartDays.reduce<TrendPoint | null>(
    (best, day) => (!best || day.pct > best.pct ? day : best),
    null
  );
  const lowestDay = chartDays.reduce<TrendPoint | null>(
    (low, day) => (!low || day.pct < low.pct ? day : low),
    null
  );

  const kpis: { label: string; value: string; note: string; icon: IconName }[] = [
    { label: "Sessions recorded", value: String(historyTotal), note: "Across authorized batches", icon: "layers" },
    { label: "Students tracked", value: String(studentAttendanceOverview.length), note: "With saved attendance", icon: "users" },
    { label: "Overall attendance", value: `${histRate.toFixed(1)}%`, note: "Present + late + ½ half day", icon: "trend" },
    { label: "Low attendance", value: String(bandLow), note: "Students below 60%", icon: "alert" },
  ];

  const selectedRate =
    marked > 0 ? ((present + late + halfDay * 0.5) / marked) * 100 : 0;

  return (
    <div className="flex min-h-screen bg-[#f3f7fc]">
      <CollegeFacultySidebar
        fullName="College Faculty"
        activePath="/college-faculty/attendance"
      />
      <main className="min-h-screen min-w-0 flex-1 bg-[#f3f7fc] font-[family-name:var(--font-body)] text-[#0f2438] antialiased">
      <style>{`
        @keyframes at-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        .at-rise { animation: at-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
        details > summary::-webkit-details-marker { display: none; }
        details[open] .at-chevron { transform: rotate(180deg); }
        @media (prefers-reduced-motion: reduce) { .at-rise { animation: none; } }
      `}</style>

      {/* ============ TOP BAR ============ */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-400 text-white shadow-lg shadow-blue-600/30">
              <Icon name="chart" className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Knowletive / College Faculty
              </p>
              <h1 className={`${BRAND} text-lg font-extrabold leading-tight tracking-[-0.04em] sm:text-xl`}>
                Attendance Monitoring
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-[11px] font-bold tracking-wider text-blue-700 ring-1 ring-sky-100 sm:inline-flex">
              <Icon name="lock" className="h-3.5 w-3.5" />
              VIEW ONLY
            </span>
            <Link href="/college-faculty/dashboard" className={GHOST_BUTTON}>
              <Icon name="back" className="h-4 w-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6">
        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 shadow-sm">
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* ============ KPI BAND ============ */}
        <section className="at-rise overflow-hidden rounded-3xl bg-gradient-to-r from-[#0b3a6e] via-[#2a6fb0] to-[#38bdf8] text-white shadow-[0_30px_60px_-30px_rgba(42,111,176,0.7)]">
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 xl:divide-x xl:divide-white/15">
            {kpis.map((kpi) => (
              <article key={kpi.label} className="p-5 sm:p-6">
                <div className="flex items-center gap-2 text-sky-100">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15">
                    <Icon name={kpi.icon} className="h-4 w-4" />
                  </span>
                  <p className="text-xs font-semibold">{kpi.label}</p>
                </div>
                <p className={`${BRAND} mt-4 text-4xl font-extrabold tabular-nums leading-none tracking-[-0.05em]`}>
                  {loadingHistory ? (
                    <span className="inline-block h-9 w-16 animate-pulse rounded bg-white/20" />
                  ) : (
                    kpi.value
                  )}
                </p>
                <p className="mt-2 text-[11px] text-sky-50/80">{kpi.note}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ============ DATE + BATCH ============ */}
        <section className={`${CARD} at-rise p-5 sm:p-6`} style={{ animationDelay: "0.06s" }}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-lg shadow-rose-500/30">
                <Icon name="calendar" className="h-5 w-5" />
              </span>
              <div>
                <h2 className={`${BRAND} text-lg font-bold tracking-[-0.03em]`}>
                  Institutional Attendance
                </h2>
                <p className="text-xs text-slate-500">
                  Read-only access. Attendance cannot be marked or edited here.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadBatches()}
              disabled={loadingBatches}
              className={GHOST_BUTTON}
            >
              <Icon name="refresh" className={`h-4 w-4 ${loadingBatches ? "animate-spin" : ""}`} />
              {loadingBatches ? "Refreshing..." : "Refresh batches"}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Attendance date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={`${inputClass} mt-2`}
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Authorized batch
              <select
                value={selectedBatch}
                onChange={(event) => void loadBatchDetails(event.target.value)}
                className={`${inputClass} mt-2`}
                disabled={loadingBatches}
              >
                <option value="">
                  {loadingBatches ? "Loading batches..." : "Select a batch"}
                </option>

                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                    {batch.code ? ` (${batch.code})` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            {batches.length} authorized batch(es)
          </p>
        </section>

        {/* ============ SELECTED BATCH ============ */}
        {selectedBatch && (
          <section className={`${CARD} at-rise overflow-hidden`}>
            <div className="border-b border-slate-100 bg-gradient-to-r from-sky-50/80 via-white to-orange-50/30 p-5 sm:p-6">
              <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[10.5px] font-bold tracking-[0.16em] ring-1 ${
                        session
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-slate-100 text-slate-600 ring-slate-200"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${session ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {session ? "ATTENDANCE AVAILABLE" : "NO ATTENDANCE RECORDED"}
                    </span>
                    <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                      {marked} / {students.length} marked
                    </span>
                    {session?.is_locked && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                        <Icon name="lock" className="h-3.5 w-3.5" />
                        Locked
                      </span>
                    )}
                  </div>

                  <h2 className={`${BRAND} mt-3 text-2xl font-bold tracking-[-0.04em] sm:text-3xl`}>
                    {selectedBatchName || "Selected batch"}
                  </h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                    <Icon name="calendar" className="h-4 w-4 text-sky-500" />
                    Attendance for {date}
                  </p>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                      { label: "Total students", value: students.length, tone: "text-slate-900", dot: "#2a6fb0" },
                      { label: "Present", value: present, tone: "text-emerald-600", dot: COLORS.PRESENT },
                      { label: "Absent", value: absent, tone: "text-rose-600", dot: COLORS.ABSENT },
                      { label: "Late", value: late, tone: "text-amber-600", dot: COLORS.LATE },
                      { label: "Half day", value: halfDay, tone: "text-indigo-600", dot: COLORS.HALF_DAY },
                    ].map((item) => (
                      <div key={item.label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-100">
                        <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
                          <span className="h-2 w-2 rounded-full" style={{ background: item.dot }} />
                          {item.label}
                        </p>
                        <p className={`${BRAND} mt-1.5 text-3xl font-extrabold tabular-nums tracking-[-0.05em] ${item.tone}`}>
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {marked > 0 && (
                  <div className="mx-auto w-full max-w-[340px]">
                    <DonutChart
                      centerValue={`${selectedRate.toFixed(0)}%`}
                      centerLabel="Rate"
                      segments={[
                        { label: "Present", value: present, color: COLORS.PRESENT },
                        { label: "Late", value: late, color: COLORS.LATE },
                        { label: "Half day", value: halfDay, color: COLORS.HALF_DAY },
                        { label: "Absent", value: absent, color: COLORS.ABSENT },
                      ]}
                    />
                  </div>
                )}
              </div>
            </div>

            {loadingStudents ? (
              <div role="status" className="space-y-3 p-6">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-4">
                    <div className="h-10 w-10 rounded-full bg-slate-100" />
                    <div className="h-4 flex-1 rounded bg-slate-100" />
                    <div className="h-7 w-24 rounded-full bg-slate-100" />
                  </div>
                ))}
                <span className="sr-only">Loading students and attendance...</span>
              </div>
            ) : students.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">
                No active enrolled students found in this batch.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">#</th>
                      <th className="px-5 py-3.5">Student</th>
                      <th className="px-5 py-3.5">Student code</th>
                      <th className="px-5 py-3.5">Roll number</th>
                      <th className="px-5 py-3.5">Attendance</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {students.map((student, index) => (
                      <tr key={student.id} className="transition hover:bg-sky-50/40">
                        <td className="px-5 py-4 text-xs font-bold tabular-nums text-slate-300">
                          {index + 1}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              src={student.profile_pic_url ?? student.profile_photo_url}
                              name={student.full_name || "Student"}
                              sizeClass="h-10 w-10"
                              initialsMode="two"
                              className="shadow-md"
                              fallbackClassName={`bg-gradient-to-br text-xs font-bold text-white shadow-md ${avatarGrad(student.full_name || "Student")}`}
                            />
                            <span className="font-semibold text-slate-900">
                              {student.full_name || "Student"}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className="inline-flex rounded-lg bg-sky-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-700 ring-1 ring-sky-100">
                            {student.student_code}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          {student.roll_number || "—"}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={student.status} />
                          {student.status === "LATE" && student.late_minutes != null && (
                            <span className="ml-2 text-xs font-semibold text-amber-700">
                              {student.late_minutes} min
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {session && (
              <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 text-xs text-slate-500 sm:px-6">
                Session date: {session.attendance_date}
                {session.is_locked ? " · Locked" : ""}
                {session.remarks ? ` · ${session.remarks}` : ""}
              </div>
            )}
          </section>
        )}

        {/* ============ CHARTS ============ */}
        <div className="grid gap-6 lg:grid-cols-3">
          <ChartCard
            title="Attendance trend"
            subtitle="Daily attendance % across all loaded sessions"
            icon="trend"
            className="lg:col-span-2"
          >
            {loadingHistory ? (
              <div className="h-56 animate-pulse rounded-2xl bg-slate-100" />
            ) : (
              <>
                <TrendChart points={chartDays.slice(-30)} />
                {bestDay && lowestDay && (
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700">
                        Best day
                      </p>
                      <p className={`${BRAND} text-xl font-extrabold tracking-[-0.04em]`}>
                        {bestDay.pct.toFixed(0)}%
                      </p>
                      <p className="text-[11px] text-slate-500">{bestDay.date}</p>
                    </div>
                    <div className="rounded-2xl border border-rose-100 bg-rose-50/70 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-rose-700">
                        Lowest day
                      </p>
                      <p className={`${BRAND} text-xl font-extrabold tracking-[-0.04em]`}>
                        {lowestDay.pct.toFixed(0)}%
                      </p>
                      <p className="text-[11px] text-slate-500">{lowestDay.date}</p>
                    </div>
                  </div>
                )}
              </>
            )}
          </ChartCard>

          <ChartCard
            title="Status distribution"
            subtitle="Share of every attendance record"
            icon="chart"
          >
            {loadingHistory ? (
              <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
            ) : histTotals.total === 0 ? (
              <EmptyChart text="No records yet." />
            ) : (
              <DonutChart
                centerValue={`${histRate.toFixed(0)}%`}
                centerLabel="Attendance"
                segments={[
                  { label: "Present", value: histTotals.present, color: COLORS.PRESENT },
                  { label: "Late", value: histTotals.late, color: COLORS.LATE },
                  { label: "Half day", value: histTotals.half, color: COLORS.HALF_DAY },
                  { label: "Absent", value: histTotals.absent, color: COLORS.ABSENT },
                ]}
              />
            )}
          </ChartCard>

          <ChartCard
            title="Daily breakdown"
            subtitle="Present, late, half-day and absent counts per day (latest 14)"
            icon="layers"
            className="lg:col-span-2"
          >
            {loadingHistory ? (
              <div className="h-56 animate-pulse rounded-2xl bg-slate-100" />
            ) : (
              <StackedBars points={chartDays.slice(-14)} />
            )}
          </ChartCard>

          <ChartCard
            title="Student health"
            subtitle="Students grouped by attendance %"
            icon="users"
          >
            {loadingHistory ? (
              <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
            ) : studentAttendanceOverview.length === 0 ? (
              <EmptyChart text="No student data yet." />
            ) : (
              <div className="space-y-5">
                {[
                  { label: "Good (75%+)", value: bandGood, color: "bg-emerald-500", text: "text-emerald-700" },
                  { label: "Needs attention (60–75%)", value: bandMid, color: "bg-amber-400", text: "text-amber-700" },
                  { label: "Low (below 60%)", value: bandLow, color: "bg-rose-500", text: "text-rose-700" },
                ].map((band) => {
                  const share = (band.value / studentAttendanceOverview.length) * 100;

                  return (
                    <div key={band.label}>
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-600">{band.label}</span>
                        <span className={`font-bold tabular-nums ${band.text}`}>
                          {band.value}
                          <span className="ml-1.5 text-xs font-medium text-slate-400">
                            {share.toFixed(0)}%
                          </span>
                        </span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${band.color}`}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>
        </div>

        {/* ============ OVERALL STUDENT ATTENDANCE ============ */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
            <div>
              <h2 className={`${BRAND} text-lg font-bold tracking-[-0.03em]`}>
                Overall Student Attendance
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Each student&apos;s attendance percentage across the loaded
                attendance history, ranked highest to lowest.
              </p>
              <p className="mt-2 inline-block rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 ring-1 ring-slate-100">
                Formula: (Present + Late + Half Day × 0.5) ÷ recorded lectures × 100
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-sky-100">
              {studentAttendanceOverview.length} students
            </span>
          </div>

          {loadingHistory ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Calculating student attendance...
            </p>
          ) : studentAttendanceOverview.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No attendance records available for the selected filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">#</th>
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-5 py-3.5">Batch</th>
                    <th className="px-5 py-3.5">Lectures</th>
                    <th className="px-5 py-3.5">Present</th>
                    <th className="px-5 py-3.5">Absent</th>
                    <th className="px-5 py-3.5">Attendance %</th>
                    <th className="px-5 py-3.5">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentAttendanceOverview.map((student, index) => {
                    const tone =
                      student.review === "Good"
                        ? { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "bg-emerald-500" }
                        : student.review === "Needs attention"
                          ? { pill: "bg-amber-50 text-amber-700 ring-amber-200", bar: "bg-amber-400" }
                          : { pill: "bg-rose-50 text-rose-700 ring-rose-200", bar: "bg-rose-500" };

                    return (
                      <tr key={student.studentId} className="transition hover:bg-sky-50/40">
                        <td className="px-5 py-4 text-xs font-bold tabular-nums text-slate-300">
                          {index + 1}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              src={student.profilePhotoUrl}
                              name={student.name}
                              size="md"
                              initialsMode="two"
                              fallbackClassName={`bg-gradient-to-br text-xs font-bold text-white ${avatarGrad(student.name)}`}
                            />
                            <div>
                              <p className="font-semibold text-slate-900">{student.name}</p>
                              <p className="text-xs text-slate-500">
                                {student.code || "Student code unavailable"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          {Array.from(student.batches).join(", ")}
                        </td>
                        <td className="px-5 py-4 font-medium text-slate-700">{student.total}</td>
                        <td className="px-5 py-4 font-semibold text-emerald-600">{student.present}</td>
                        <td className="px-5 py-4 font-semibold text-rose-600">{student.absent}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="h-2.5 w-28 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${tone.bar}`}
                                style={{ width: `${Math.min(student.percentage, 100)}%` }}
                              />
                            </div>
                            <span className="font-bold tabular-nums text-slate-900">
                              {student.percentage}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${tone.pill}`}>
                            {student.review}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* ============ HISTORY ============ */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
            <div>
              <h2 className={`${BRAND} text-lg font-bold tracking-[-0.03em]`}>
                Attendance History
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Previously saved attendance sessions. Expand a date to see each
                student and their status.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Workbook includes an overall summary, all attendance records,
                separate batch sheets, and an individual sheet for every student.
                Up to 200 history sessions are loaded per filter.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-sky-100">
                {historyTotal} sessions
              </span>
              <button
                type="button"
                onClick={exportAttendanceWorkbook}
                disabled={history.length === 0}
                className={CORAL_BUTTON}
              >
                <Icon name="download" className="h-4 w-4" />
                Download Excel Workbook (.xlsx)
              </button>
            </div>
          </div>

          {loadingHistory ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Loading attendance history...
            </p>
          ) : history.length === 0 ? (
            <div className="m-5 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/30 p-10 text-center text-sm text-slate-500">
              No attendance history found.
            </div>
          ) : (
            <div className="space-y-3 p-4 sm:p-5">
              {history.map((item) => {
                const batchName =
                  batches.find((batch) => batch.id === item.batch_id)?.name ||
                  item.batch_id;

                const counts = {
                  present: item.records.filter((r) => r.status === "PRESENT").length,
                  absent: item.records.filter((r) => r.status === "ABSENT").length,
                  late: item.records.filter((r) => r.status === "LATE").length,
                  halfDay: item.records.filter((r) => r.status === "HALF_DAY").length,
                };
                const countTotal = Math.max(
                  1,
                  counts.present + counts.absent + counts.late + counts.halfDay
                );

                return (
                  <details
                    key={item.id}
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white transition open:border-sky-300 open:shadow-md"
                  >
                    <summary className="cursor-pointer list-none p-4 transition hover:bg-sky-50/40">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white shadow-md shadow-blue-600/25">
                            <Icon name="calendar" className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900">{batchName}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.attendance_date} · {item.records.length} student records
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-emerald-200">
                            Present {counts.present}
                          </span>
                          <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700 ring-1 ring-rose-200">
                            Absent {counts.absent}
                          </span>
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700 ring-1 ring-amber-200">
                            Late {counts.late}
                          </span>
                          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-indigo-700 ring-1 ring-indigo-200">
                            Half day {counts.halfDay}
                          </span>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="at-chevron h-4 w-4 text-slate-400 transition" aria-hidden="true">
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </div>
                      </div>

                      <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                        {[
                          { n: counts.present, c: COLORS.PRESENT },
                          { n: counts.late, c: COLORS.LATE },
                          { n: counts.halfDay, c: COLORS.HALF_DAY },
                          { n: counts.absent, c: COLORS.ABSENT },
                        ].map((seg) => (
                          <div
                            key={seg.c}
                            className="h-full"
                            style={{ background: seg.c, width: `${(seg.n / countTotal) * 100}%` }}
                          />
                        ))}
                      </div>
                    </summary>

                    <div className="border-t border-slate-100 p-4">
                      <div className="overflow-x-auto rounded-xl ring-1 ring-slate-100">
                        <table className="w-full min-w-[720px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="px-4 py-3">#</th>
                              <th className="px-4 py-3">Student name</th>
                              <th className="px-4 py-3">Student code</th>
                              <th className="px-4 py-3">Roll number</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3">Late minutes</th>
                              <th className="px-4 py-3">Remarks</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {item.records.map((record, index) => {
                              const student = historyStudents[item.id]?.[record.student_id];
                              return (
                                <tr key={record.id} className="hover:bg-slate-50/60">
                                  <td className="px-4 py-3 text-xs font-bold tabular-nums text-slate-300">
                                    {index + 1}
                                  </td>
                                  <td className="px-4 py-3 font-semibold text-slate-900">
                                    {student?.full_name || "Student name unavailable"}
                                  </td>
                                  <td className="px-4 py-3 text-slate-600">
                                    {student?.student_code || "—"}
                                  </td>
                                  <td className="px-4 py-3 text-slate-600">
                                    {student?.roll_number || "—"}
                                  </td>
                                  <td className="px-4 py-3">
                                    <StatusBadge status={record.status} />
                                  </td>
                                  <td className="px-4 py-3 text-slate-600">
                                    {record.late_minutes != null ? `${record.late_minutes} min` : "—"}
                                  </td>
                                  <td className="px-4 py-3 text-slate-600">
                                    {record.remarks || "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </section>

        <footer className="pb-2 pt-2 text-center text-xs text-slate-400">
          Knowletive SDMS · College Faculty Attendance Monitoring · Read Only
        </footer>
      </div>
      </main>
    </div>
  );
}