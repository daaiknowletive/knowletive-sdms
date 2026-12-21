"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY" | "ON_HOLD";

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
  is_submitted?: boolean;
  submitted_by?: string | null;
  submitted_at?: string | null;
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
  is_submitted?: boolean;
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

const STATUS_OPTIONS: AttendanceStatus[] = [
  "PRESENT",
  "ABSENT",
  "LATE",
  "HALF_DAY",
];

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

const COLORS: Record<AttendanceStatus, string> = {
  PRESENT: "#10b981",
  LATE: "#f59e0b",
  HALF_DAY: "#818cf8",
  ABSENT: "#f43f5e",
  ON_HOLD: "#f97316",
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

function getApiErrorMessage(
  detail: unknown,
  fallback: string
): string {
  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return (
      detail
        .map((item) => {
          if (typeof item === "string") return item;

          if (item && typeof item === "object") {
            const error = item as {
              loc?: unknown[];
              msg?: string;
            };

            const location = Array.isArray(error.loc)
              ? error.loc
                  .filter(
                    (part) =>
                      part !== "body" && part !== "query"
                  )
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
    const error = detail as {
      message?: string;
      msg?: string;
    };

    return error.message || error.msg || fallback;
  }

  return fallback;
}

function formatStatus(status: AttendanceStatus) {
  return status.replace("_", " ");
}

export default function AttendanceManagementPage() {
  // --------------------------------------------------
  // STATE
  // --------------------------------------------------

  const [attendanceDate, setAttendanceDate] = useState("");

  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");

  const [students, setStudents] = useState<AttendanceRow[]>([]);
  const [session, setSession] =
    useState<AttendanceSession | null>(null);

  const [sessionRemarks, setSessionRemarks] = useState("");

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showRoster, setShowRoster] = useState(false);

  // Attendance history filters and results
  const [historyStartDate, setHistoryStartDate] = useState("");
  const [historyEndDate, setHistoryEndDate] = useState("");
  const [historyBatchId, setHistoryBatchId] = useState("");
  const [historyItems, setHistoryItems] = useState<HistorySession[]>([]);
  const [overviewItems, setOverviewItems] = useState<HistorySession[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [facultyNameByUserId, setFacultyNameByUserId] = useState<Record<string, string>>({});
  const [onHoldStudents, setOnHoldStudents] = useState<
    {
      hold_id: string;
      student_id: string;
      student_name: string;
      student_code: string;
      hold_start_date: string;
      expected_return_date: string | null;
      hold_type: string;
    }[]
  >([]);

  // --------------------------------------------------
  // INITIALIZE DATE AFTER COMPONENT MOUNTS
  // --------------------------------------------------

  useEffect(() => {
    setAttendanceDate(getTodayLocalDate());
  }, []);

  // --------------------------------------------------
  // ATTENDANCE SUMMARY
  // --------------------------------------------------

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
          ((presentCount +
            lateCount +
            halfDayCount * 0.5) /
            totalStudents) *
          100
        ).toFixed(1)
      : "0.0";

  const selectedBatch = batches.find(
    (batch) => batch.id === selectedBatchId
  );

  // --------------------------------------------------
  // LOAD ACCESSIBLE BATCHES
  // --------------------------------------------------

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
        {
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(
            data.detail,
            "Unable to load batches."
          )
        );
      }

      setBatches(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load batches."
      );
    } finally {
      setLoadingBatches(false);
    }
  }, [attendanceDate]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  // --------------------------------------------------
  // LOAD STUDENTS AND EXISTING ATTENDANCE
  // --------------------------------------------------

  async function loadBatchAttendance(batchId: string) {
    if (!batchId || !attendanceDate) {
      setStudents([]);
      setSession(null);
      setShowRoster(false);
      return;
    }

    setLoadingStudents(true);
    setError("");
    setSuccess("");

    setStudents([]);
    setSession(null);
    setSessionRemarks("");
    setShowRoster(false);

    try {
      const params = new URLSearchParams({
        attendance_date: attendanceDate,
      });

      const [
        studentResponse,
        sessionResponse,
        onHoldResponse,
      ] = await Promise.all([
        fetch(
          `/api/admin/attendance/batches/${batchId}/students?${params.toString()}`,
          {
            cache: "no-store",
          }
        ),

        fetch(
          `/api/admin/attendance/by-batch-date?batch_id=${encodeURIComponent(
            batchId
          )}&attendance_date=${encodeURIComponent(
            attendanceDate
          )}`,
          {
            cache: "no-store",
          }
        ),

        fetch(
          `/api/student-holds/faculty/on-hold-students?batch_id=${encodeURIComponent(
            batchId
          )}`,
          {
            cache: "no-store",
          }
        ).catch(() => null),
      ]);

      const studentData = await studentResponse.json();
      const sessionData = await sessionResponse.json();
      if (onHoldResponse && onHoldResponse.ok) {
        const holdList = await onHoldResponse.json().catch(() => []);
        setOnHoldStudents(Array.isArray(holdList) ? holdList : []);
      } else {
        setOnHoldStudents([]);
      }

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

      const existingSession =
        sessionData as AttendanceSession | null;

      const existingRecords = new Map<
        string,
        AttendanceRecord
      >(
        (existingSession?.records || []).map(
          (record) => [
            record.student_id,
            record,
          ]
        )
      );

      const rows: AttendanceRow[] = (
        studentData || []
      ).map((student: Student) => {
        const record = existingRecords.get(student.id);

        return {
          student_id: student.id,
          student_code: student.student_code,
          roll_number: student.roll_number,
          full_name:
            student.full_name || student.student_code,
          profile_photo_url: student.profile_photo_url ?? null,
          profile_pic_url: student.profile_pic_url ?? student.profile_photo_url ?? null,
          status: record?.status || "ABSENT",
          late_minutes:
            record?.late_minutes != null
              ? String(record.late_minutes)
              : "",
          remarks: record?.remarks || "",
        };
      });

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

  // --------------------------------------------------
  // UPDATE STUDENT ATTENDANCE
  // --------------------------------------------------

  function updateStudent(
    studentId: string,
    changes: Partial<AttendanceRow>
  ) {
    setStudents((current) =>
      current.map((student) =>
        student.student_id === studentId
          ? {
              ...student,
              ...changes,
            }
          : student
      )
    );
  }

  // --------------------------------------------------
  // MARK ALL PRESENT
  // --------------------------------------------------

  function markAllPresent() {
    setStudents((current) =>
      current.map((student) => ({
        ...student,
        status: "PRESENT",
        late_minutes: "",
      }))
    );
  }

  // --------------------------------------------------
  // SUCCESS MESSAGE
  // --------------------------------------------------

  function showSuccess(message: string) {
    setSuccess(message);
    setError("");

    window.setTimeout(() => {
      setSuccess("");
    }, 3500);
  }

  // --------------------------------------------------
  // SAVE OR UPDATE ATTENDANCE
  // --------------------------------------------------

  async function saveAttendance(submitSheet: boolean = true) {
    if (!selectedBatchId || students.length === 0) {
      setError(
        "Select a batch containing enrolled students."
      );
      return;
    }

    if (session?.is_locked) {
      setError(
        "This attendance session is locked."
      );
      return;
    }

    if (!attendanceDate) {
      setError("Please select an attendance date.");
      return;
    }

    // Validate late minutes.
    for (const student of students) {
      if (
        student.status === "LATE" &&
        (
          student.late_minutes.trim() === "" ||
          !Number.isInteger(
            Number(student.late_minutes)
          ) ||
          Number(student.late_minutes) < 0
        )
      ) {
        setError(
          `Enter valid late minutes for ${student.full_name}.`
        );
        return;
      }
    }

    setSaving(true);
    setError("");

    try {
      const records = students.map((student) => ({
        student_id: student.student_id,
        status: student.status,

        late_minutes:
          student.status === "LATE"
            ? Number(student.late_minutes)
            : null,

        remarks:
          student.remarks.trim() || null,
      }));

      const payload = {
        ...(session
          ? {}
          : {
              batch_id: selectedBatchId,
              attendance_date: attendanceDate,
            }),

        remarks: sessionRemarks.trim() || null,
        is_submitted: submitSheet,
        records,
      };

      const response = await fetch(
        session
          ? `/api/admin/attendance/${session.id}`
          : "/api/admin/attendance",
        {
          method: session ? "PATCH" : "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(
            data.detail,
            "Unable to save attendance."
          )
        );
      }

      setSession(data as AttendanceSession);
      setSessionRemarks(data.remarks || "");

      showSuccess(
        !submitSheet
          ? "Draft saved (not yet counted toward lectures)."
          : session?.is_submitted
            ? "Attendance updated successfully."
            : "Attendance submitted successfully."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save attendance."
      );
    } finally {
      setSaving(false);
    }
  }

  // --------------------------------------------------
  // STATUS BADGE
  // --------------------------------------------------

  function StatusBadge({
    value,
  }: {
    value: AttendanceStatus;
  }) {
    const styles: Record<
      AttendanceStatus,
      string
    > = {
      PRESENT: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      ABSENT: "bg-rose-50 text-rose-700 ring-rose-200",
      LATE: "bg-amber-50 text-amber-700 ring-amber-200",
      HALF_DAY: "bg-indigo-50 text-indigo-700 ring-indigo-200",
      ON_HOLD: "bg-orange-50 text-orange-800 ring-orange-200",
    };

    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${styles[value]}`}
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: COLORS[value] }}
        />
        {formatStatus(value)}
      </span>
    );
  }

  // --------------------------------------------------
  // ATTENDANCE HISTORY
  // --------------------------------------------------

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

        // Load every filtered history page for accurate student-wise
        // overall percentages, while keeping the visible history paginated.
        const allSessions: HistorySession[] = [];
        const totalSessions = Number(result.total || 0);

        for (
          let offset = 0;
          offset < totalSessions;
          offset += HISTORY_PAGE_SIZE
        ) {
          if (offset === nextOffset) {
            allSessions.push(
              ...(Array.isArray(result.items) ? result.items : [])
            );
            continue;
          }

          const pageParams = new URLSearchParams({
            offset: String(offset),
            limit: String(HISTORY_PAGE_SIZE),
          });

          if (historyStartDate) {
            pageParams.set("start_date", historyStartDate);
          }
          if (historyEndDate) {
            pageParams.set("end_date", historyEndDate);
          }
          if (historyBatchId) {
            pageParams.set("batch_id", historyBatchId);
          }

          const pageResponse = await fetch(
            `/api/admin/attendance/history?${pageParams.toString()}`,
            { cache: "no-store" }
          );

          const pageData = await pageResponse.json();

          if (!pageResponse.ok) {
            throw new Error(
              getApiErrorMessage(
                pageData.detail,
                "Unable to load all records for the overall attendance summary."
              )
            );
          }

          const pageResult = pageData as HistoryResponse;
          allSessions.push(
            ...(Array.isArray(pageResult.items) ? pageResult.items : [])
          );
        }

        setOverviewItems(allSessions);
      } catch (err) {
        setHistoryError(
          err instanceof Error
            ? err.message
            : "Unable to load attendance history."
        );

        setHistoryItems([]);
        setOverviewItems([]);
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

  // Resolve attendance marker user IDs to faculty display names.
  useEffect(() => {
    let cancelled = false;

    async function loadFacultyNames() {
      try {
        const response = await fetch("/api/admin/faculty", {
          cache: "no-store",
        });
        if (!response.ok) return;

        const data = await response.json();
        const facultyList = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : [];

        const names: Record<string, string> = {};
        for (const faculty of facultyList) {
          const userId = faculty?.user?.id || faculty?.user_id;
          const fullName = faculty?.user?.full_name || faculty?.full_name;
          if (typeof userId === "string" && typeof fullName === "string" && fullName.trim()) {
            names[userId] = fullName.trim();
          }
        }

        if (!cancelled) setFacultyNameByUserId(names);
      } catch {
        // Keep the original marker ID visible if the directory cannot be loaded.
      }
    }

    void loadFacultyNames();
    return () => {
      cancelled = true;
    };
  }, []);

  const getMarkerName = (userId: string) =>
    facultyNameByUserId[userId] || userId || "—";

  const historyBatchName = (batchId: string) =>
    batches.find((batch) => batch.id === batchId)?.name || batchId;

  const historyStatusCounts = (records: HistoryRecord[]) => ({
    present: records.filter((record) => record.status === "PRESENT").length,
    absent: records.filter((record) => record.status === "ABSENT").length,
    late: records.filter((record) => record.status === "LATE").length,
    halfDay: records.filter((record) => record.status === "HALF_DAY").length,
  });

  // Student-wise overall attendance across all sessions matching the
  // currently selected history filters (memoized so typing/toggling never resorts all rows).
  const overallStudentAttendance = useMemo(() => {
    const batchNameMap = new Map(batches.map((b) => [b.id, b.name]));
    const summary = new Map<
      string,
      {
        studentId: string;
        name: string;
        profilePhotoUrl: string | null;
        code: string;
        rollNumber: string;
        batches: Set<string>;
        total: number;
        present: number;
        absent: number;
        late: number;
        halfDay: number;
      }
    >();

    for (const item of overviewItems) {
      if (item.is_submitted === false) continue;
      for (const record of item.records || []) {
        const student = record.student;
        const current = summary.get(record.student_id) || {
          studentId: record.student_id,
          name:
            student?.user?.full_name ||
            student?.full_name ||
            "Name unavailable",
          profilePhotoUrl:
            student?.profile_pic_url || student?.profile_photo_url || null,
          code: student?.student_code || "—",
          rollNumber: student?.roll_number || "—",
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
        current.batches.add(batchNameMap.get(item.batch_id) || item.batch_id);

        if (record.status === "PRESENT") current.present += 1;
        if (record.status === "ABSENT") current.absent += 1;
        if (record.status === "LATE") current.late += 1;
        if (record.status === "HALF_DAY") current.halfDay += 1;

        summary.set(record.student_id, current);
      }
    }

    return Array.from(summary.values())
      .map((student) => ({
        ...student,
        percentage:
          student.total > 0
            ? ((student.present + student.late + student.halfDay * 0.5) /
                student.total) *
              100
            : 0,
      }))
      .sort((a, b) => b.percentage - a.percentage);
  }, [overviewItems, batches]);

  // --------------------------------------------------
  // UI
  // --------------------------------------------------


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
  // ANALYTICS (derived from already-loaded history)
  // --------------------------------------------------

  const analytics = (() => {
    const byDate = new Map<string, TrendPoint>();
    let present = 0;
    let absent = 0;
    let late = 0;
    let half = 0;

    for (const item of overviewItems) {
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

      for (const record of item.records || []) {
        day.total += 1;
        if (record.status === "PRESENT") {
          day.present += 1;
          present += 1;
        } else if (record.status === "ABSENT") {
          day.absent += 1;
          absent += 1;
        } else if (record.status === "LATE") {
          day.late += 1;
          late += 1;
        } else if (record.status === "HALF_DAY") {
          day.half += 1;
          half += 1;
        }
      }

      byDate.set(item.attendance_date, day);
    }

    const points = Array.from(byDate.values())
      .filter((day) => day.total > 0)
      .map((day) => ({
        ...day,
        pct: ((day.present + day.late + day.half * 0.5) / day.total) * 100,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const total = present + absent + late + half;
    const rate = total > 0 ? ((present + late + half * 0.5) / total) * 100 : 0;

    const good = overallStudentAttendance.filter((s) => s.percentage >= 75).length;
    const mid = overallStudentAttendance.filter(
      (s) => s.percentage >= 60 && s.percentage < 75
    ).length;
    const low = overallStudentAttendance.filter((s) => s.percentage < 60).length;

    return { points, present, absent, late, half, total, rate, good, mid, low };
  })();

  const kpis: { label: string; value: string; note: string; icon: IconName }[] = [
    {
      label: "Sessions recorded",
      value: String(historyTotal),
      note: "Matching current filters",
      icon: "layers",
    },
    {
      label: "Students tracked",
      value: String(overallStudentAttendance.length),
      note: "With saved attendance",
      icon: "users",
    },
    {
      label: "Average attendance",
      value: `${analytics.rate.toFixed(1)}%`,
      note: "Present + late + ½ half day",
      icon: "trend",
    },
    {
      label: "Low attendance",
      value: String(analytics.low),
      note: "Students below 60%",
      icon: "alert",
    },
  ];

  const livePct = (value: number) =>
    totalStudents > 0 ? (value / totalStudents) * 100 : 0;

  return (
    <main className={`min-h-screen bg-[#f3f7fc] font-[family-name:var(--font-body)] text-[#0f2438] antialiased`}>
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
              <Icon name="check" className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Knowletive SDMS
              </p>
              <h1 className={`${BRAND} text-lg font-extrabold leading-tight tracking-[-0.04em] sm:text-xl`}>
                Faculty Attendance
              </h1>
            </div>
          </div>

          <Link href="/faculty/dashboard" className={GHOST_BUTTON}>
            <Icon name="back" className="h-4 w-4" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6">
        {/* ALERTS */}
        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 shadow-sm">
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-700 shadow-sm">
            <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{success}</span>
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

        {/* ============ SELECT DATE + BATCH ============ */}
        <section className={`${CARD} at-rise p-5 sm:p-6`} style={{ animationDelay: "0.06s" }}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-lg shadow-rose-500/30">
                <Icon name="calendar" className="h-5 w-5" />
              </span>
              <div>
                <h2 className={`${BRAND} text-lg font-bold tracking-[-0.03em]`}>
                  Mark attendance
                </h2>
                <p className="text-xs text-slate-500">
                  Choose the date and batch to load enrolled students.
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

        {/* ============ STUDENT LOADING ============ */}
        {loadingStudents && (
          <div role="status" className={`${CARD} p-6`}>
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex animate-pulse items-center gap-4">
                  <div className="h-11 w-11 rounded-full bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-1/3 rounded bg-slate-100" />
                    <div className="h-3 w-1/5 rounded bg-slate-100" />
                  </div>
                  <div className="h-10 w-56 rounded-xl bg-slate-100" />
                </div>
              ))}
            </div>
            <span className="sr-only">Loading enrolled students and attendance...</span>
          </div>
        )}

        {/* ============ ROSTER ============ */}
        {showRoster && !loadingStudents && (
          <section className={`${CARD} at-rise overflow-hidden`}>
            <div className="border-b border-slate-100 bg-gradient-to-r from-sky-50/80 via-white to-orange-50/30 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className={`${BRAND} text-xl font-bold tracking-[-0.03em]`}>
                    {selectedBatch?.name || "Selected batch"}
                  </h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                    <Icon name="calendar" className="h-4 w-4 text-sky-500" />
                    {attendanceDate}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {session ? (
                    session.is_submitted === false ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                        <Icon name="clock" className="h-3.5 w-3.5" />
                        Draft (Not Counted)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-sky-200">
                        <Icon name="check" className="h-3.5 w-3.5" />
                        Submitted
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                      <Icon name="clock" className="h-3.5 w-3.5" />
                      Not yet saved
                    </span>
                  )}

                  {!session?.is_locked && (
                    <button
                      type="button"
                      onClick={markAllPresent}
                      className={`${PAGE_BUTTON} border border-emerald-200 bg-emerald-50 text-emerald-700 hover:-translate-y-0.5 hover:bg-emerald-100`}
                    >
                      <Icon name="check" className="h-4 w-4" />
                      Mark all present
                    </button>
                  )}
                </div>
              </div>

              {/* live summary */}
              {onHoldStudents.length > 0 && (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-amber-950">
                      On Hold Students ({onHoldStudents.length}) — Excluded from Daily Attendance Marking
                    </span>
                    <span className="text-[11px] text-amber-800">
                      On Hold days are not counted as Present or Absent
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {onHoldStudents.map((st) => (
                      <span
                        key={st.hold_id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-300"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        {st.student_name} ({st.student_code})
                        {st.expected_return_date
                          ? ` • Est. Return ${shortDate(st.expected_return_date)}`
                          : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  { label: "Total students", value: totalStudents, tone: "text-slate-900", dot: "#2a6fb0" },
                  { label: "Present", value: presentCount, tone: "text-emerald-600", dot: COLORS.PRESENT },
                  { label: "Absent", value: absentCount, tone: "text-rose-600", dot: COLORS.ABSENT },
                  { label: "Late", value: lateCount, tone: "text-amber-600", dot: COLORS.LATE },
                  { label: "Attendance rate", value: `${attendancePercentage}%`, tone: "text-blue-700", dot: "#38bdf8" },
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

              <div className="mt-4">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="transition-all duration-500" style={{ width: `${livePct(presentCount)}%`, background: COLORS.PRESENT }} />
                  <div className="transition-all duration-500" style={{ width: `${livePct(lateCount)}%`, background: COLORS.LATE }} />
                  <div className="transition-all duration-500" style={{ width: `${livePct(halfDayCount)}%`, background: COLORS.HALF_DAY }} />
                  <div className="transition-all duration-500" style={{ width: `${livePct(absentCount)}%`, background: COLORS.ABSENT }} />
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  Half day: {halfDayCount} student(s)
                </p>
              </div>
            </div>

            {session?.is_locked && (
              <div className="mx-5 mt-5 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:mx-6">
                <Icon name="lock" className="h-5 w-5 shrink-0" />
                This attendance session is locked. Editing is disabled.
              </div>
            )}

            {students.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No active students are enrolled in this batch for the selected date.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {students.map((student, index) => (
                  <li
                    key={student.student_id}
                    className="flex flex-col gap-3 px-5 py-4 transition hover:bg-sky-50/30 sm:px-6 lg:flex-row lg:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3 lg:w-[34%]">
                      <span className="w-6 shrink-0 text-center text-xs font-bold tabular-nums text-slate-300">
                        {index + 1}
                      </span>
                      <UserAvatar
                        src={student.profile_pic_url ?? student.profile_photo_url}
                        name={student.full_name}
                        sizeClass="h-11 w-11"
                        initialsMode="two"
                        className="shadow-md"
                        fallbackClassName={`bg-gradient-to-br text-sm font-bold text-white shadow-md ${avatarGrad(student.full_name)}`}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {student.full_name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {student.student_code} · Roll {student.roll_number || "—"}
                        </p>
                      </div>
                    </div>

                    <div className="lg:w-[30%]">
                      {session?.is_locked ? (
                        <StatusBadge value={student.status} />
                      ) : (
                        <div
                          role="radiogroup"
                          aria-label={`Attendance for ${student.full_name}`}
                          className="inline-flex w-full rounded-xl bg-slate-100 p-1 sm:w-auto"
                        >
                          {SEGMENTS.map((option) => {
                            const active = student.status === option.value;

                            return (
                              <button
                                key={option.value}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                title={option.label}
                                onClick={() =>
                                  updateStudent(student.student_id, {
                                    status: option.value,
                                    late_minutes:
                                      option.value === "LATE"
                                        ? student.late_minutes || "1"
                                        : "",
                                  })
                                }
                                className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold transition sm:flex-none ${
                                  active
                                    ? `${option.on} shadow-md`
                                    : "text-slate-500 hover:bg-white hover:text-slate-800"
                                }`}
                              >
                                <span className="sm:hidden">{option.short}</span>
                                <span className="hidden sm:inline">{option.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      {student.status === "LATE" && !session?.is_locked ? (
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-700">
                          Late by
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={student.late_minutes}
                            onChange={(event) =>
                              updateStudent(student.student_id, {
                                late_minutes: event.target.value,
                              })
                            }
                            className="w-20 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-2 text-sm text-slate-800 outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
                          />
                          min
                        </label>
                      ) : student.status === "LATE" ? (
                        <span className="text-xs font-semibold text-amber-700">
                          {student.late_minutes} min late
                        </span>
                      ) : null}

                      {session?.is_locked ? (
                        <span className="text-sm text-slate-600">
                          {student.remarks || "—"}
                        </span>
                      ) : (
                        <input
                          type="text"
                          maxLength={1000}
                          value={student.remarks}
                          onChange={(event) =>
                            updateStudent(student.student_id, {
                              remarks: event.target.value,
                            })
                          }
                          placeholder="Remarks (optional)"
                          className="min-w-0 flex-1 basis-40 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none transition focus:border-sky-500 focus:bg-white focus:ring-4 focus:ring-sky-100"
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* session remarks + save */}
            <div className="border-t border-slate-100 bg-slate-50/60 p-5 sm:p-6">
              <label className="block text-sm font-semibold text-slate-700">
                Session remarks
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={sessionRemarks}
                  onChange={(event) => setSessionRemarks(event.target.value)}
                  disabled={session?.is_locked}
                  placeholder="Optional remarks for this attendance session..."
                  className={INPUT_CLASS}
                />
              </label>

              {!session?.is_locked && students.length > 0 && (
                <div className="mt-5 flex flex-wrap justify-end gap-3">
                  {(!session || session.is_submitted === false) && (
                    <button
                      type="button"
                      onClick={() => void saveAttendance(false)}
                      disabled={saving}
                      className={`${PAGE_BUTTON} border border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:bg-slate-50`}
                    >
                      Save as Draft
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void saveAttendance(true)}
                    disabled={saving}
                    className={`${CORAL_BUTTON} px-7`}
                  >
                    <Icon name="check" className="h-4 w-4" />
                    {saving
                      ? "Saving..."
                      : session?.is_submitted
                        ? "Update Attendance"
                        : "Submit Attendance"}
                  </button>
                </div>
              )}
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
            subtitle="Daily attendance % across all matching sessions"
            icon="trend"
            className="lg:col-span-2"
          >
            {historyLoading ? (
              <div className="h-56 animate-pulse rounded-2xl bg-slate-100" />
            ) : (
              <TrendChart points={analytics.points.slice(-30)} />
            )}
          </ChartCard>

          <ChartCard
            title="Status distribution"
            subtitle="Share of every saved record"
            icon="chart"
          >
            {historyLoading ? (
              <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
            ) : analytics.total === 0 ? (
              <EmptyChart text="No records yet." />
            ) : (
              <DonutChart
                centerValue={`${analytics.rate.toFixed(0)}%`}
                centerLabel="Attendance"
                segments={[
                  { label: "Present", value: analytics.present, color: COLORS.PRESENT },
                  { label: "Late", value: analytics.late, color: COLORS.LATE },
                  { label: "Half day", value: analytics.half, color: COLORS.HALF_DAY },
                  { label: "Absent", value: analytics.absent, color: COLORS.ABSENT },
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
              <StackedBars points={analytics.points.slice(-14)} />
            )}
          </ChartCard>

          <ChartCard
            title="Student health"
            subtitle="Students grouped by overall attendance"
            icon="users"
          >
            {historyLoading ? (
              <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
            ) : overallStudentAttendance.length === 0 ? (
              <EmptyChart text="No student data yet." />
            ) : (
              <div className="space-y-5">
                {[
                  { label: "Good (75%+)", value: analytics.good, color: "bg-emerald-500", text: "text-emerald-700" },
                  { label: "Needs attention (60–75%)", value: analytics.mid, color: "bg-amber-400", text: "text-amber-700" },
                  { label: "Low (below 60%)", value: analytics.low, color: "bg-rose-500", text: "text-rose-700" },
                ].map((band) => {
                  const share = (band.value / overallStudentAttendance.length) * 100;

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
          <div className="border-b border-slate-100 p-5 sm:p-6">
            <h2 className={`${BRAND} text-lg font-bold tracking-[-0.03em]`}>
              Overall Student Attendance
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Student-wise attendance percentage across all sessions matching the
              filters above, ranked from highest to lowest.
            </p>
            <p className="mt-2 inline-block rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 ring-1 ring-slate-100">
              Formula: (Present + Late + Half Day × 0.5) ÷ Total recorded lectures × 100
            </p>
          </div>

          {historyLoading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Calculating overall student attendance...
            </div>
          ) : overallStudentAttendance.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No student attendance records available for this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">#</th>
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-5 py-3.5">Batch</th>
                    <th className="px-5 py-3.5">Lectures</th>
                    <th className="px-5 py-3.5">P</th>
                    <th className="px-5 py-3.5">A</th>
                    <th className="px-5 py-3.5">L</th>
                    <th className="px-5 py-3.5">H</th>
                    <th className="px-5 py-3.5">Overall attendance</th>
                    <th className="px-5 py-3.5">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overallStudentAttendance.map((student, index) => {
                    const percentage = student.percentage;
                    const review =
                      percentage >= 75
                        ? { label: "Good", style: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "bg-emerald-500" }
                        : percentage >= 60
                          ? { label: "Needs attention", style: "bg-amber-50 text-amber-700 ring-amber-200", bar: "bg-amber-400" }
                          : { label: "Low", style: "bg-rose-50 text-rose-700 ring-rose-200", bar: "bg-rose-500" };

                    return (
                      <tr key={student.studentId} className="transition hover:bg-sky-50/30">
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
                                {student.code} · Roll {student.rollNumber}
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
                        <td className="px-5 py-4 font-semibold text-amber-600">{student.late}</td>
                        <td className="px-5 py-4 font-semibold text-indigo-600">{student.halfDay}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="h-2.5 w-28 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${review.bar}`}
                                style={{ width: `${Math.min(100, percentage)}%` }}
                              />
                            </div>
                            <span className="font-bold tabular-nums text-slate-900">
                              {percentage.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${review.style}`}>
                            {review.label}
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
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white transition open:border-sky-200 open:shadow-md"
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
                    </summary>

                    <div className="border-t border-slate-100 p-4">
                      <div className="mb-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                        <p>
                          <strong className="text-slate-800">Marked by:</strong>{" "}
                          {getMarkerName(history.marked_by)}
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