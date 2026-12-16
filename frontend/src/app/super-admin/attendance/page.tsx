"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY";

type Batch = {
  id: string;
  name: string;
  code: string | null;
  course_id: string;
  academic_year_id: string;
  start_date: string | null;
  end_date: string | null;
};

type Student = {
  id: string;
  student_code: string;
  roll_number: string | null;
  full_name: string | null;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
};

type AttendanceRecord = {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  late_minutes: number | null;
  remarks: string | null;
};

type AttendanceSession = {
  id: string;
  batch_id: string;
  attendance_date: string;
  marked_by: string;
  remarks: string | null;
  is_locked: boolean;
  records: AttendanceRecord[];
};

type HistoryRecord = {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  late_minutes: number | null;
  remarks: string | null;
  student?: {
    full_name?: string | null;
    student_code?: string | null;
    roll_number?: string | null;
    profile_photo_url?: string | null;
    profile_pic_url?: string | null;
    user?: {
      full_name?: string | null;
    } | null;
  } | null;
};

type HistorySession = {
  id: string;
  batch_id: string;
  attendance_date: string;
  marked_by: string;
  remarks: string | null;
  is_locked: boolean;
  records: HistoryRecord[];
};

type HistoryResponse = {
  total: number;
  offset: number;
  limit: number;
  items: HistorySession[];
};

type AttendanceRow = {
  student_id: string;
  student_code: string;
  roll_number: string | null;
  full_name: string;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
  status: AttendanceStatus;
  late_minutes: string;
  remarks: string;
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

function getTodayLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getApiErrorMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return (
      detail
        .map((item) => {
          if (typeof item === "string") return item;

          if (item && typeof item === "object") {
            const error = item as { loc?: unknown[]; msg?: string };

            const location = Array.isArray(error.loc)
              ? error.loc
                  .filter((part) => part !== "body" && part !== "query")
                  .join(" → ")
              : "";

            return location
              ? `${location}: ${error.msg || "Invalid value"}`
              : error.msg || "Invalid value";
          }

          return String(item);
        })
        .filter(Boolean)
        .join("; ") || fallback
    );
  }

  if (detail && typeof detail === "object") {
    const error = detail as { message?: string; msg?: string };
    return error.message || error.msg || fallback;
  }

  return fallback;
}

function formatStatus(status: AttendanceStatus) {
  return status.replace("_", " ");
}

function StatusBadge({ value }: { value: AttendanceStatus }) {
  const styles: Record<AttendanceStatus, { pill: string; dot: string }> = {
    PRESENT: { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
    ABSENT: { pill: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
    LATE: { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
    HALF_DAY: { pill: "bg-indigo-50 text-indigo-700 ring-indigo-200", dot: "bg-indigo-400" },
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${styles[value].pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles[value].dot}`} />
      {formatStatus(value)}
    </span>
  );
}

export default function AttendanceManagementPage() {
  const [attendanceDate, setAttendanceDate] = useState("");

  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");

  const [students, setStudents] = useState<AttendanceRow[]>([]);
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [sessionRemarks, setSessionRemarks] = useState("");

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [error, setError] = useState("");
  const [showRoster, setShowRoster] = useState(false);

  // Attendance history filters and results
  const [historyStartDate, setHistoryStartDate] = useState("");
  const [historyEndDate, setHistoryEndDate] = useState("");
  const [historyBatchId, setHistoryBatchId] = useState("");
  const [historyItems, setHistoryItems] = useState<HistorySession[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setAttendanceDate(getTodayLocalDate());
  }, []);

  const totalStudents = students.length;

  const presentCount = students.filter(
    (student) => student.status === "PRESENT"
  ).length;

  const absentCount = students.filter(
    (student) => student.status === "ABSENT"
  ).length;

  const lateCount = students.filter(
    (student) => student.status === "LATE"
  ).length;

  const halfDayCount = students.filter(
    (student) => student.status === "HALF_DAY"
  ).length;

  const attendancePercentage =
    totalStudents > 0
      ? (
          ((presentCount + lateCount + halfDayCount * 0.5) /
            totalStudents) *
          100
        ).toFixed(1)
      : "0.0";

  const selectedBatch = batches.find(
    (batch) => batch.id === selectedBatchId
  );

  // Load batches accessible to Super Admin.
  const loadBatches = useCallback(async () => {
    if (!attendanceDate) {
      setLoadingBatches(false);
      return;
    }

    setLoadingBatches(true);
    setError("");

    setBatches([]);
    setSelectedBatchId("");
    setStudents([]);
    setSession(null);
    setSessionRemarks("");
    setShowRoster(false);

    try {
      const params = new URLSearchParams({
        attendance_date: attendanceDate,
      });

      const response = await fetch(
        `/api/admin/attendance?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(data.detail, "Unable to load batches.")
        );
      }

      setBatches(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load batches."
      );
    } finally {
      setLoadingBatches(false);
    }
  }, [attendanceDate]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  // Load students and existing attendance for selected batch.
  async function loadBatchAttendance(batchId: string) {
    if (!batchId || !attendanceDate) {
      setStudents([]);
      setSession(null);
      setShowRoster(false);
      return;
    }

    setLoadingStudents(true);
    setError("");

    setStudents([]);
    setSession(null);
    setSessionRemarks("");
    setShowRoster(false);

    try {
      const params = new URLSearchParams({
        attendance_date: attendanceDate,
      });

      const [studentResponse, sessionResponse] = await Promise.all([
        fetch(
          `/api/admin/attendance/batches/${batchId}/students?${params.toString()}`,
          { cache: "no-store" }
        ),

        fetch(
          `/api/admin/attendance/by-batch-date?batch_id=${encodeURIComponent(
            batchId
          )}&attendance_date=${encodeURIComponent(attendanceDate)}`,
          { cache: "no-store" }
        ),
      ]);

      const studentData = await studentResponse.json();
      const sessionData = await sessionResponse.json();

      if (!studentResponse.ok) {
        throw new Error(
          getApiErrorMessage(
            studentData.detail,
            "Unable to load enrolled students."
          )
        );
      }

      if (!sessionResponse.ok) {
        throw new Error(
          getApiErrorMessage(
            sessionData.detail,
            "Unable to check existing attendance."
          )
        );
      }

      const existingSession = sessionData as AttendanceSession | null;

      const existingRecords = new Map<string, AttendanceRecord>(
        (existingSession?.records || []).map((record) => [
          record.student_id,
          record,
        ])
      );

      const rows: AttendanceRow[] = (studentData || []).map(
        (student: Student) => {
          const record = existingRecords.get(student.id);

          return {
            student_id: student.id,
            student_code: student.student_code,
            roll_number: student.roll_number,
            full_name: student.full_name || student.student_code,
            profile_photo_url: student.profile_photo_url ?? null,
            profile_pic_url: student.profile_pic_url ?? student.profile_photo_url ?? null,
            status: record?.status || "PRESENT",
            late_minutes:
              record?.late_minutes != null
                ? String(record.late_minutes)
                : "",
            remarks: record?.remarks || "",
          };
        }
      );

      setStudents(rows);
      setSession(existingSession);
      setSessionRemarks(existingSession?.remarks || "");
      setShowRoster(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load attendance information."
      );
    } finally {
      setLoadingStudents(false);
    }
  }

  // Load date-wise attendance history.
  const loadAttendanceHistory = useCallback(
    async (nextOffset = 0) => {
      setHistoryLoading(true);
      setHistoryError("");

      try {
        const params = new URLSearchParams({
          offset: String(nextOffset),
          limit: String(HISTORY_PAGE_SIZE),
        });

        if (historyStartDate) {
          params.set("start_date", historyStartDate);
        }

        if (historyEndDate) {
          params.set("end_date", historyEndDate);
        }

        if (historyBatchId) {
          params.set("batch_id", historyBatchId);
        }

        const response = await fetch(
          `/api/admin/attendance/history?${params.toString()}`,
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            getApiErrorMessage(
              data.detail,
              "Unable to load attendance history."
            )
          );
        }

        const result = data as HistoryResponse;

        setHistoryItems(
          Array.isArray(result.items) ? result.items : []
        );

        setHistoryTotal(Number(result.total || 0));
        setHistoryOffset(nextOffset);
      } catch (err) {
        setHistoryError(
          err instanceof Error
            ? err.message
            : "Unable to load attendance history."
        );

        setHistoryItems([]);
        setHistoryTotal(0);
      } finally {
        setHistoryLoading(false);
      }
    },
    [historyStartDate, historyEndDate, historyBatchId]
  );

  useEffect(() => {
    loadAttendanceHistory(0);
  }, [loadAttendanceHistory]);

  const historyBatchName = (batchId: string) =>
    batches.find((batch) => batch.id === batchId)?.name || batchId;

  const historyStatusCounts = (records: HistoryRecord[]) => ({
    present: records.filter((record) => record.status === "PRESENT").length,
    absent: records.filter((record) => record.status === "ABSENT").length,
    late: records.filter((record) => record.status === "LATE").length,
    halfDay: records.filter((record) => record.status === "HALF_DAY").length,
  });

  // Overall attendance graph (memoized from loaded history sessions)
  const { trendPoints, studentAttendanceSummary } = useMemo(() => {
    const batchNameMap = new Map(batches.map((b) => [b.id, b.name]));
    const countStatus = (records: AttendanceRecord[]) => ({
      present: records.filter((r) => r.status === "PRESENT").length,
      absent: records.filter((r) => r.status === "ABSENT").length,
      late: records.filter((r) => r.status === "LATE").length,
      halfDay: records.filter((r) => r.status === "HALF_DAY").length,
    });

    const points = [...historyItems]
      .sort((a, b) => a.attendance_date.localeCompare(b.attendance_date))
      .map((item) => {
        const c = countStatus(item.records || []);
        const total = c.present + c.absent + c.late + c.halfDay;

        return {
          id: item.id,
          date: item.attendance_date,
          batch: batchNameMap.get(item.batch_id) || item.batch_id,
          total,
          ...c,
          rate:
            total > 0
              ? ((c.present + c.late + c.halfDay * 0.5) / total) * 100
              : 0,
        };
      })
      .filter((point) => point.total > 0);

    const summary = new Map<string, {
      studentId: string;
      name: string;
      profilePhotoUrl: string | null;
      studentCode: string;
      rollNumber: string;
      present: number;
      absent: number;
      late: number;
      halfDay: number;
      total: number;
    }>();

    historyItems.forEach((history) => {
      (history.records || []).forEach((record) => {
        const studentId = record.student_id;
        if (!studentId) return;

        const current = summary.get(studentId) || {
          studentId,
          name: record.student?.user?.full_name || record.student?.full_name || "Name unavailable",
          profilePhotoUrl:
            record.student?.profile_pic_url || record.student?.profile_photo_url || null,
          studentCode: record.student?.student_code || "—",
          rollNumber: record.student?.roll_number || "—",
          present: 0,
          absent: 0,
          late: 0,
          halfDay: 0,
          total: 0,
        };
        if (
          !current.profilePhotoUrl &&
          (record.student?.profile_pic_url || record.student?.profile_photo_url)
        ) {
          current.profilePhotoUrl =
            record.student.profile_pic_url || record.student.profile_photo_url || null;
        }

        current.total += 1;
        if (record.status === "PRESENT") current.present += 1;
        if (record.status === "ABSENT") current.absent += 1;
        if (record.status === "LATE") current.late += 1;
        if (record.status === "HALF_DAY") current.halfDay += 1;
        summary.set(studentId, current);
      });
    });

    const summaryList = Array.from(summary.values())
      .map((student) => ({
        ...student,
        percentage: student.total > 0
          ? ((student.present + student.late + student.halfDay * 0.5) / student.total) * 100
          : 0,
      }))
      .sort((a, b) => b.percentage - a.percentage || a.name.localeCompare(b.name));

    return { trendPoints: points, studentAttendanceSummary: summaryList };
  }, [historyItems, batches]);

  const chartW = 640;
  const chartH = 220;
  const chartPadL = 40;
  const chartPadR = 16;
  const chartPadT = 16;
  const chartPadB = 32;

  const chartX = (index: number) =>
    trendPoints.length <= 1
      ? (chartPadL + (chartW - chartPadR)) / 2
      : chartPadL +
        (index * (chartW - chartPadL - chartPadR)) / (trendPoints.length - 1);

  const chartY = (rate: number) =>
    chartPadT + (1 - rate / 100) * (chartH - chartPadT - chartPadB);

  const trendLine = trendPoints
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${chartX(index).toFixed(1)} ${chartY(point.rate).toFixed(1)}`
    )
    .join(" ");

  const trendArea =
    trendPoints.length > 1
      ? `${trendLine} L${chartX(trendPoints.length - 1).toFixed(1)} ${chartH - chartPadB} L${chartX(0).toFixed(1)} ${chartH - chartPadB} Z`
      : "";

  const trendTotals = trendPoints.reduce(
    (sum, point) => ({
      present: sum.present + point.present,
      late: sum.late + point.late,
      halfDay: sum.halfDay + point.halfDay,
      absent: sum.absent + point.absent,
      total: sum.total + point.total,
    }),
    { present: 0, late: 0, halfDay: 0, absent: 0, total: 0 }
  );

  const trendOverallRate =
    trendTotals.total > 0
      ? ((trendTotals.present +
          trendTotals.late +
          trendTotals.halfDay * 0.5) /
          trendTotals.total) *
        100
      : 0;

  const trendBest = trendPoints.reduce(
    (best, point) => (best === null || point.rate > best.rate ? point : best),
    null as (typeof trendPoints)[number] | null
  );

  const trendLowest = trendPoints.reduce(
    (low, point) => (low === null || point.rate < low.rate ? point : low),
    null as (typeof trendPoints)[number] | null
  );


  async function exportAttendanceWorkbook() {
    setExporting(true);
    setHistoryError("");

    try {
      const allSessions: HistorySession[] = [];
      const firstParams = new URLSearchParams({ offset: "0", limit: String(HISTORY_PAGE_SIZE) });
      if (historyStartDate) firstParams.set("start_date", historyStartDate);
      if (historyEndDate) firstParams.set("end_date", historyEndDate);
      if (historyBatchId) firstParams.set("batch_id", historyBatchId);

      const firstResponse = await fetch(`/api/admin/attendance/history?${firstParams.toString()}`, { cache: "no-store" });
      const firstData = await firstResponse.json();
      if (!firstResponse.ok) {
        throw new Error(getApiErrorMessage(firstData.detail, "Unable to load attendance records for export."));
      }

      const firstResult = firstData as HistoryResponse;
      const totalSessions = Number(firstResult.total || 0);
      allSessions.push(...(Array.isArray(firstResult.items) ? firstResult.items : []));

      for (let offset = HISTORY_PAGE_SIZE; offset < totalSessions; offset += HISTORY_PAGE_SIZE) {
        const params = new URLSearchParams({ offset: String(offset), limit: String(HISTORY_PAGE_SIZE) });
        if (historyStartDate) params.set("start_date", historyStartDate);
        if (historyEndDate) params.set("end_date", historyEndDate);
        if (historyBatchId) params.set("batch_id", historyBatchId);

        const response = await fetch(`/api/admin/attendance/history?${params.toString()}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(getApiErrorMessage(data.detail, "Unable to load all attendance pages for export."));
        }
        const result = data as HistoryResponse;
        allSessions.push(...(Array.isArray(result.items) ? result.items : []));
      }

      const allRecords = allSessions.flatMap((item) =>
        (item.records || []).map((record) => ({
          session: item,
          record,
          studentId: record.student_id,
          name: record.student?.user?.full_name || record.student?.full_name || "Name unavailable",
          code: record.student?.student_code || "—",
          roll: record.student?.roll_number || "—",
          batch: batches.find((batch) => batch.id === item.batch_id)?.name || item.batch_id,
        }))
      );

      if (allRecords.length === 0) {
        window.alert("No attendance records found for the selected filters.");
        return;
      }

      const XLSX = await import("xlsx-js-style");
      const workbook = XLSX.utils.book_new();
      const sortedRecords = [...allRecords].sort((a, b) =>
        a.session.attendance_date.localeCompare(b.session.attendance_date) ||
        a.batch.localeCompare(b.batch) ||
        a.name.localeCompare(b.name)
      );

      const registerRows: (string | number)[][] = [
        ["KNOWLETIVE SDMS", "", "", "", "", "", "", "", ""],
        ["BATCH-WISE ATTENDANCE REGISTER", "", "", "", "", "", "", "", ""],
        [`Generated on: ${new Date().toLocaleString()}`, "", "", "", "", "", "", "", ""],
        [`Date filter: ${historyStartDate || "All"} to ${historyEndDate || "All"}`, "", "", "", "", "", "", "", ""],
        [`Batch filter: ${historyBatchId ? (batches.find((b) => b.id === historyBatchId)?.name || historyBatchId) : "All batches"}`, "", "", "", "", "", "", "", ""],
        [],
        ["Attendance Date", "Batch", "Roll Number", "Student Code", "Student Name", "Status", "Late Minutes", "Student Remarks", "Session Remarks"],
        ...sortedRecords.map(({ session: item, record, name, code, roll, batch }) => [
          item.attendance_date,
          batch,
          roll,
          code,
          name,
          record.status.replace("_", " "),
          record.late_minutes ?? "",
          record.remarks || "",
          item.remarks || "",
        ])
      ];

      const registerSheet = XLSX.utils.aoa_to_sheet(registerRows);
      registerSheet["!cols"] = [
        { wch: 16 }, { wch: 24 }, { wch: 14 }, { wch: 18 }, { wch: 28 },
        { wch: 16 }, { wch: 14 }, { wch: 32 }, { wch: 32 },
      ];
      registerSheet["!autofilter"] = { ref: `A7:I${registerRows.length}` };
      registerSheet["!freeze"] = { xSplit: 0, ySplit: 7 };
      XLSX.utils.book_append_sheet(workbook, registerSheet, "Batch Register");

      const studentMap = new Map<string, typeof allRecords>();
      for (const row of allRecords) {
        if (!studentMap.has(row.studentId)) studentMap.set(row.studentId, []);
        studentMap.get(row.studentId)!.push(row);
      }

      const usedSheetNames = new Set<string>(["Batch Register"]);
      const makeSheetName = (name: string) => {
        const base = (name || "Student").replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 24) || "Student";
        let candidate = base;
        let suffix = 1;
        while (usedSheetNames.has(candidate)) {
          candidate = `${base.slice(0, 24 - String(suffix).length - 1)} ${suffix++}`;
        }
        usedSheetNames.add(candidate);
        return candidate;
      };

      const statusFill: Record<string, string> = {
        PRESENT: "DCFCE7", ABSENT: "FEE2E2", LATE: "FEF3C7", HALF_DAY: "DBEAFE",
      };

      for (const [studentId, rows] of studentMap.entries()) {
        const first = rows[0];
        const counts = {
          present: rows.filter((r) => r.record.status === "PRESENT").length,
          absent: rows.filter((r) => r.record.status === "ABSENT").length,
          late: rows.filter((r) => r.record.status === "LATE").length,
          half: rows.filter((r) => r.record.status === "HALF_DAY").length,
        };
        const total = rows.length;
        const percentage = total ? ((counts.present + counts.late + counts.half * 0.5) / total) * 100 : 0;
        const studentRows: (string | number)[][] = [
          ["KNOWLETIVE SDMS - STUDENT ATTENDANCE REPORT", "", "", "", "", "", ""],
          ["Student Name", first.name, "", "Student Code", first.code, "", ""],
          ["Roll Number", first.roll, "", "Batch(es)", Array.from(new Set(rows.map((r) => r.batch))).join(", "), "", ""],
          ["Overall Attendance", `${percentage.toFixed(2)}%`, "", "Total Lectures", total, "", ""],
          ["Present", counts.present, "Absent", counts.absent, "Late", counts.late, "Half Day: " + counts.half],
          [],
          ["Date", "Batch", "Status", "Late Minutes", "Student Remarks", "Session Remarks", "Session Locked"],
          ...rows.sort((a, b) => a.session.attendance_date.localeCompare(b.session.attendance_date)).map(({ session: item, record, batch }) => [
            item.attendance_date, batch, record.status.replace("_", " "), record.late_minutes ?? "",
            record.remarks || "", item.remarks || "", item.is_locked ? "Yes" : "No",
          ]),
        ];

        const sheet = XLSX.utils.aoa_to_sheet(studentRows);
        sheet["!cols"] = [{ wch: 16 }, { wch: 24 }, { wch: 16 }, { wch: 14 }, { wch: 32 }, { wch: 32 }, { wch: 16 }];
        sheet["!freeze"] = { xSplit: 0, ySplit: 7 };
        sheet["!autofilter"] = { ref: `A7:G${studentRows.length}` };
        XLSX.utils.book_append_sheet(workbook, sheet, makeSheetName(first.name));
      }

      const applyCellStyle = (sheet: any, address: string, style: Record<string, unknown>) => {
        if (sheet[address]) (sheet[address] as any).s = style;
      };
      const titleStyle = { font: { bold: true, color: { rgb: "FFFFFF" }, sz: 16 }, fill: { fgColor: { rgb: "17365D" } }, alignment: { vertical: "center" } };
      const subTitleStyle = { font: { bold: true, color: { rgb: "FFFFFF" }, sz: 12 }, fill: { fgColor: { rgb: "1F4E78" } } };
      const headerStyle = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "4472C4" } }, alignment: { horizontal: "center", vertical: "center", wrapText: true }, border: { bottom: { style: "thin", color: { rgb: "1F1F1F" } } } };
      const bodyStyle = { font: { color: { rgb: "243247" }, sz: 10 }, alignment: { vertical: "center", wrapText: true }, border: { bottom: { style: "hair", color: { rgb: "D9E2F3" } } } };

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:A1");
        for (let c = range.s.c; c <= range.e.c; c++) {
          applyCellStyle(sheet, XLSX.utils.encode_cell({ r: 6, c }), headerStyle);
        }
        for (let r = 0; r <= range.e.r; r++) {
          for (let c = 0; c <= range.e.c; c++) {
            const address = XLSX.utils.encode_cell({ r, c });
            if (r >= 7 && sheet[address]) applyCellStyle(sheet, address, bodyStyle);
            if (r >= 7 && sheet[address]) {
              const statusColumn = sheetName === "Batch Register" ? 5 : 2;
              if (c === statusColumn) {
                const statusText = String(sheet[address].v || "").toUpperCase().replace(" ", "_");
                const fill = statusFill[statusText];
                if (fill) applyCellStyle(sheet, address, { ...bodyStyle, font: { bold: true, color: { rgb: "243247" } }, fill: { fgColor: { rgb: fill } }, alignment: { horizontal: "center", vertical: "center" } });
              }
            }
          }
        }
        applyCellStyle(sheet, "A1", titleStyle);
        if (sheetName === "Batch Register") {
          applyCellStyle(sheet, "A2", subTitleStyle);
        } else {
          applyCellStyle(sheet, "A1", titleStyle);
          for (const address of ["A2", "D2", "A3", "D3", "A4", "D4", "A5", "C5", "E5"]) {
            applyCellStyle(sheet, address, { font: { bold: true, color: { rgb: "1F4E78" } }, fill: { fgColor: { rgb: "D9EAF7" } } });
          }
        }
      }

      const fileDate = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `Knowletive_Attendance_Report_${fileDate}.xlsx`);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Unable to export attendance workbook.");
    } finally {
      setExporting(false);
    }
  }

  // --------------------------------------------------
  // CHART DATA (derived from the sessions already loaded)
  // --------------------------------------------------

  const chartDays: TrendPoint[] = (() => {
    const byDate = new Map<string, TrendPoint>();

    for (const point of trendPoints) {
      const day =
        byDate.get(point.date) ||
        ({
          date: point.date,
          present: 0,
          absent: 0,
          late: 0,
          half: 0,
          total: 0,
          pct: 0,
        } as TrendPoint);

      day.present += point.present;
      day.absent += point.absent;
      day.late += point.late;
      day.half += point.halfDay;
      day.total += point.total;
      byDate.set(point.date, day);
    }

    return Array.from(byDate.values())
      .map((day) => ({
        ...day,
        pct: ((day.present + day.late + day.half * 0.5) / day.total) * 100,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  })();

  const bandGood = studentAttendanceSummary.filter((s) => s.percentage >= 75).length;
  const bandMid = studentAttendanceSummary.filter(
    (s) => s.percentage >= 60 && s.percentage < 75
  ).length;
  const bandLow = studentAttendanceSummary.filter((s) => s.percentage < 60).length;

  const kpis: { label: string; value: string; note: string; icon: IconName }[] = [
    { label: "Sessions recorded", value: String(historyTotal), note: "Matching current filters", icon: "layers" },
    { label: "Records analysed", value: String(trendTotals.total), note: "In the sessions loaded below", icon: "users" },
    { label: "Overall attendance", value: `${trendOverallRate.toFixed(1)}%`, note: "Present + late + ½ half day", icon: "trend" },
    { label: "Low attendance", value: String(bandLow), note: "Students below 60%", icon: "alert" },
  ];

  return (
    <main className="min-h-screen bg-[#f3f7fc] font-[family-name:var(--font-body)] text-[#0f2438] antialiased">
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
                Knowletive SDMS · Super Admin
              </p>
              <h1 className={`${BRAND} text-lg font-extrabold leading-tight tracking-[-0.04em] sm:text-xl`}>
                Attendance Overview
              </h1>
            </div>
          </div>

          <Link href="/super-admin/dashboard" className={GHOST_BUTTON}>
            <Icon name="back" className="h-4 w-4" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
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
                  {historyLoading ? (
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
                  Select attendance details
                </h2>
                <p className="text-xs text-slate-500">
                  Choose a date and batch to view attendance records.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadBatches}
              disabled={loadingBatches || !attendanceDate}
              className={GHOST_BUTTON}
            >
              <Icon name="refresh" className={`h-4 w-4 ${loadingBatches ? "animate-spin" : ""}`} />
              Refresh batches
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Attendance date
              <input
                type="date"
                value={attendanceDate}
                onChange={(event) => setAttendanceDate(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Batch
              <select
                value={selectedBatchId}
                onChange={(event) => {
                  const batchId = event.target.value;
                  setSelectedBatchId(batchId);
                  loadBatchAttendance(batchId);
                }}
                className={INPUT_CLASS}
                disabled={loadingBatches || !attendanceDate}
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
            {loadingBatches
              ? "Loading available batches..."
              : `${batches.length} accessible batch(es)`}
          </p>
        </section>

        {/* ============ ROSTER LOADING ============ */}
        {loadingStudents && (
          <div role="status" className={`${CARD} p-6`}>
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex animate-pulse items-center gap-4">
                  <div className="h-10 w-10 rounded-full bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-1/3 rounded bg-slate-100" />
                    <div className="h-3 w-1/5 rounded bg-slate-100" />
                  </div>
                  <div className="h-7 w-24 rounded-full bg-slate-100" />
                </div>
              ))}
            </div>
            <span className="sr-only">Loading enrolled students and attendance...</span>
          </div>
        )}

        {/* ============ SELECTED BATCH ============ */}
        {showRoster && !loadingStudents && (
          <section className={`${CARD} at-rise overflow-hidden`}>
            <div className="border-b border-slate-100 bg-gradient-to-r from-sky-50/80 via-white to-orange-50/30 p-5 sm:p-6">
              <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
                <div>
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[10.5px] font-bold tracking-[0.16em] ring-1 ${
                      session
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-slate-200"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${session ? "bg-emerald-500" : "bg-slate-400"}`}
                    />
                    {session ? "ATTENDANCE AVAILABLE" : "NO ATTENDANCE RECORDED"}
                  </span>

                  <h2 className={`${BRAND} mt-3 text-2xl font-bold tracking-[-0.04em] sm:text-3xl`}>
                    {selectedBatch?.name || "Selected batch"}
                  </h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                    <Icon name="calendar" className="h-4 w-4 text-sky-500" />
                    Attendance date: {attendanceDate}
                    {session?.is_locked && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                        <Icon name="lock" className="h-3 w-3" />
                        Locked
                      </span>
                    )}
                  </p>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                      { label: "Total students", value: totalStudents, tone: "text-slate-900", dot: "#2a6fb0" },
                      { label: "Present", value: presentCount, tone: "text-emerald-600", dot: COLORS.PRESENT },
                      { label: "Absent", value: absentCount, tone: "text-rose-600", dot: COLORS.ABSENT },
                      { label: "Late", value: lateCount, tone: "text-amber-600", dot: COLORS.LATE },
                      { label: "Attendance rate", value: session ? `${attendancePercentage}%` : "—", tone: "text-blue-700", dot: "#38bdf8" },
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

                {session && totalStudents > 0 && (
                  <div className="mx-auto w-full max-w-[340px]">
                    <DonutChart
                      centerValue={`${attendancePercentage}%`}
                      centerLabel="Rate"
                      segments={[
                        { label: "Present", value: presentCount, color: COLORS.PRESENT },
                        { label: "Late", value: lateCount, color: COLORS.LATE },
                        { label: "Half day", value: halfDayCount, color: COLORS.HALF_DAY },
                        { label: "Absent", value: absentCount, color: COLORS.ABSENT },
                      ]}
                    />
                  </div>
                )}
              </div>
            </div>

            {students.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No active students are enrolled in this batch for the selected date.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">#</th>
                      <th className="px-5 py-3.5">Student</th>
                      <th className="px-5 py-3.5">Roll number</th>
                      <th className="px-5 py-3.5">Student code</th>
                      <th className="px-5 py-3.5">Attendance status</th>
                      <th className="px-5 py-3.5">Late minutes</th>
                      <th className="px-5 py-3.5">Remarks</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {students.map((student, index) => (
                      <tr key={student.student_id} className="transition hover:bg-sky-50/40">
                        <td className="px-5 py-4 text-xs font-bold tabular-nums text-slate-300">
                          {index + 1}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              src={student.profile_pic_url ?? student.profile_photo_url}
                              name={student.full_name}
                              sizeClass="h-10 w-10"
                              initialsMode="two"
                              className="shadow-md"
                              fallbackClassName={`bg-gradient-to-br text-xs font-bold text-white shadow-md ${avatarGrad(student.full_name)}`}
                            />
                            <span className="font-semibold text-slate-900">
                              {student.full_name}
                            </span>
                          </div>
                        </td>

                        <td className="px-5 py-4 text-slate-600">
                          {student.roll_number || "—"}
                        </td>

                        <td className="px-5 py-4">
                          <span className="inline-flex rounded-lg bg-sky-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-700 ring-1 ring-sky-100">
                            {student.student_code}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          {session ? (
                            <StatusBadge value={student.status} />
                          ) : (
                            <span className="text-slate-400">Not marked</span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-slate-600">
                          {session && student.status === "LATE"
                            ? `${student.late_minutes || "—"} min`
                            : "—"}
                        </td>

                        <td className="px-5 py-4 text-slate-600">
                          {session ? student.remarks || "—" : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="border-t border-slate-100 bg-slate-50/60 p-5 sm:p-6">
              <h3 className="text-sm font-semibold text-slate-700">Session remarks</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                {sessionRemarks || "No session remarks available."}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                Half day: {session ? halfDayCount : "—"} student(s)
              </p>
            </div>
          </section>
        )}

        {/* ============ FILTERS ============ */}
        <section className={`${CARD} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-50 text-blue-600 ring-1 ring-sky-100">
                <Icon name="chart" className="h-5 w-5" />
              </span>
              <div>
                <h2 className={`${BRAND} text-lg font-bold tracking-[-0.03em]`}>
                  Attendance analytics
                </h2>
                <p className="text-xs text-slate-500">
                  Filter saved sessions — charts, rankings and history update together.
                </p>
              </div>
            </div>

            <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-sky-100">
              {historyTotal} session(s)
            </span>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">
              From date
              <input
                type="date"
                value={historyStartDate}
                onChange={(event) => setHistoryStartDate(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              To date
              <input
                type="date"
                value={historyEndDate}
                onChange={(event) => setHistoryEndDate(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Batch
              <select
                value={historyBatchId}
                onChange={(event) => setHistoryBatchId(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">All accessible batches</option>

                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                    {batch.code ? ` (${batch.code})` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadAttendanceHistory(0)}
              disabled={historyLoading}
              className={`${PAGE_BUTTON} bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 text-white shadow-lg shadow-blue-700/25 hover:-translate-y-0.5`}
            >
              {historyLoading ? "Loading..." : "Apply filters"}
            </button>

            <button
              type="button"
              onClick={() => {
                setHistoryStartDate("");
                setHistoryEndDate("");
                setHistoryBatchId("");
              }}
              disabled={historyLoading}
              className={GHOST_BUTTON}
            >
              Clear filters
            </button>

            <button
              type="button"
              onClick={() => loadAttendanceHistory(historyOffset)}
              disabled={historyLoading}
              className={GHOST_BUTTON}
            >
              <Icon name="refresh" className={`h-4 w-4 ${historyLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={exportAttendanceWorkbook}
              disabled={exporting || historyLoading}
              className={`${CORAL_BUTTON} sm:ml-auto`}
            >
              <Icon name="download" className="h-4 w-4" />
              {exporting ? "Preparing Excel..." : "Download Excel"}
            </button>
          </div>

          {historyError && (
            <div role="alert" className="mt-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{historyError}</span>
            </div>
          )}
        </section>

        {/* ============ CHARTS ============ */}
        <div className="grid gap-6 lg:grid-cols-3">
          <ChartCard
            title="Attendance trend"
            subtitle="Daily attendance % across the sessions loaded below"
            icon="trend"
            className="lg:col-span-2"
          >
            {historyLoading ? (
              <div className="h-56 animate-pulse rounded-2xl bg-slate-100" />
            ) : (
              <>
                <TrendChart points={chartDays.slice(-30)} />
                {trendBest && trendLowest && (
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700">
                        Best session
                      </p>
                      <p className={`${BRAND} text-xl font-extrabold tracking-[-0.04em]`}>
                        {trendBest.rate.toFixed(0)}%
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {trendBest.date} · {trendBest.batch}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-rose-100 bg-rose-50/70 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-rose-700">
                        Lowest session
                      </p>
                      <p className={`${BRAND} text-xl font-extrabold tracking-[-0.04em]`}>
                        {trendLowest.rate.toFixed(0)}%
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {trendLowest.date} · {trendLowest.batch}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </ChartCard>

          <ChartCard
            title="Status distribution"
            subtitle="Share of every record in view"
            icon="chart"
          >
            {historyLoading ? (
              <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
            ) : trendTotals.total === 0 ? (
              <EmptyChart text="No records yet." />
            ) : (
              <DonutChart
                centerValue={`${trendOverallRate.toFixed(0)}%`}
                centerLabel="Attendance"
                segments={[
                  { label: "Present", value: trendTotals.present, color: COLORS.PRESENT },
                  { label: "Late", value: trendTotals.late, color: COLORS.LATE },
                  { label: "Half day", value: trendTotals.halfDay, color: COLORS.HALF_DAY },
                  { label: "Absent", value: trendTotals.absent, color: COLORS.ABSENT },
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
            {historyLoading ? (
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
            {historyLoading ? (
              <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
            ) : studentAttendanceSummary.length === 0 ? (
              <EmptyChart text="No student data yet." />
            ) : (
              <div className="space-y-5">
                {[
                  { label: "Good (75%+)", value: bandGood, color: "bg-emerald-500", text: "text-emerald-700" },
                  { label: "Needs attention (60–75%)", value: bandMid, color: "bg-amber-400", text: "text-amber-700" },
                  { label: "Low (below 60%)", value: bandLow, color: "bg-rose-500", text: "text-rose-700" },
                ].map((band) => {
                  const share = (band.value / studentAttendanceSummary.length) * 100;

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

        {/* ============ STUDENT-WISE PERCENTAGE ============ */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
            <div>
              <h2 className={`${BRAND} text-lg font-bold tracking-[-0.03em]`}>
                Student-wise attendance percentage
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Calculated from each student&apos;s records in the currently loaded
                history page. Present and late count as 1; half day counts as 0.5.
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-sky-100">
              {studentAttendanceSummary.length} student(s)
            </span>
          </div>

          {studentAttendanceSummary.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No student attendance records are available for these sessions.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">#</th>
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-5 py-3.5">Roll number</th>
                    <th className="px-5 py-3.5">Student code</th>
                    <th className="px-5 py-3.5">Sessions</th>
                    <th className="px-5 py-3.5">Present</th>
                    <th className="px-5 py-3.5">Absent</th>
                    <th className="px-5 py-3.5">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentAttendanceSummary.map((student, index) => {
                    const bar =
                      student.percentage >= 75
                        ? "bg-emerald-500"
                        : student.percentage >= 60
                          ? "bg-amber-400"
                          : "bg-rose-500";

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
                            <span className="font-semibold text-slate-900">{student.name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-slate-600">{student.rollNumber}</td>
                        <td className="px-5 py-4 font-mono text-xs text-slate-600">{student.studentCode}</td>
                        <td className="px-5 py-4 text-slate-600">{student.total}</td>
                        <td className="px-5 py-4 font-semibold text-emerald-600">
                          {student.present + student.late}
                        </td>
                        <td className="px-5 py-4 font-semibold text-rose-600">{student.absent}</td>
                        <td className="px-5 py-4">
                          <div className="flex min-w-[150px] items-center gap-3">
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${bar}`}
                                style={{ width: `${Math.min(100, student.percentage)}%` }}
                              />
                            </div>
                            <span className="w-14 text-right font-bold tabular-nums text-slate-900">
                              {student.percentage.toFixed(1)}%
                            </span>
                          </div>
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
                Review saved attendance sessions and student-wise records. This
                section is read-only.
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-sky-100">
              {historyTotal} session(s)
            </span>
          </div>

          {historyLoading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Loading attendance history...
            </div>
          ) : historyItems.length === 0 ? (
            <div className="m-5 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/30 p-10 text-center text-sm text-slate-500">
              No attendance history found for the selected filters.
            </div>
          ) : (
            <div className="space-y-3 p-4 sm:p-5">
              {historyItems.map((history) => {
                const counts = historyStatusCounts(history.records || []);

                return (
                  <details
                    key={history.id}
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white transition open:border-sky-300 open:shadow-md"
                  >
                    <summary className="cursor-pointer list-none p-4 transition hover:bg-sky-50/40">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white shadow-md shadow-blue-600/25">
                            <Icon name="calendar" className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900">
                              {historyBatchName(history.batch_id)}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {history.attendance_date} · {history.records?.length || 0} student record(s)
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
                            style={{
                              background: seg.c,
                              width: `${
                                (seg.n /
                                  Math.max(
                                    1,
                                    counts.present + counts.absent + counts.late + counts.halfDay
                                  )) *
                                100
                              }%`,
                            }}
                          />
                        ))}
                      </div>
                    </summary>

                    <div className="border-t border-slate-100 p-4">
                      <div className="mb-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                        <p>
                          <strong className="text-slate-800">Marked by:</strong>{" "}
                          {history.marked_by || "—"}
                        </p>
                        <p>
                          <strong className="text-slate-800">Session:</strong>{" "}
                          {history.is_locked ? "Locked" : "Unlocked"}
                        </p>
                        <p className="sm:col-span-2">
                          <strong className="text-slate-800">Session remarks:</strong>{" "}
                          {history.remarks || "—"}
                        </p>
                      </div>

                      <div className="overflow-x-auto rounded-xl ring-1 ring-slate-100">
                        <table className="w-full min-w-[800px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="px-3 py-3">Student Name</th>
                              <th className="px-3 py-3">Roll Number</th>
                              <th className="px-3 py-3">Student Code</th>
                              <th className="px-3 py-3">Status</th>
                              <th className="px-3 py-3">Late Minutes</th>
                              <th className="px-3 py-3">Remarks</th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {(history.records || []).map((record) => (
                              <tr key={record.id} className="hover:bg-slate-50/60">
                                <td className="px-3 py-3 font-semibold text-slate-900">
                                  {record.student?.user?.full_name || record.student?.full_name || "Name unavailable"}
                                </td>
                                <td className="px-3 py-3 text-slate-600">
                                  {record.student?.roll_number || "—"}
                                </td>
                                <td className="px-3 py-3 text-slate-600">
                                  {record.student?.student_code || "—"}
                                </td>
                                <td className="px-3 py-3">
                                  <StatusBadge value={record.status} />
                                </td>
                                <td className="px-3 py-3 text-slate-600">
                                  {record.status === "LATE"
                                    ? `${record.late_minutes ?? "—"} min`
                                    : "—"}
                                </td>
                                <td className="px-3 py-3 text-slate-600">
                                  {record.remarks || "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4">
            <p className="text-sm text-slate-500">
              Showing {historyTotal === 0 ? 0 : historyOffset + 1}–
              {Math.min(historyOffset + historyItems.length, historyTotal)} of{" "}
              {historyTotal}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  loadAttendanceHistory(Math.max(0, historyOffset - HISTORY_PAGE_SIZE))
                }
                disabled={historyLoading || historyOffset === 0}
                className={GHOST_BUTTON}
              >
                Previous
              </button>

              <button
                type="button"
                onClick={() =>
                  loadAttendanceHistory(historyOffset + HISTORY_PAGE_SIZE)
                }
                disabled={
                  historyLoading ||
                  historyOffset + historyItems.length >= historyTotal
                }
                className={GHOST_BUTTON}
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <footer className="pb-2 pt-2 text-center text-xs text-slate-400">
          © 2026 Knowletive. Student Development & Management System.
        </footer>
      </div>
    </main>
  );
}