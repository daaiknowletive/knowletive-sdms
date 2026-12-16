"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import FacultySubmissionsModal from "@/components/study-materials/FacultySubmissionsModal";
import FacultyMaterialEditModal, {
  type EditableMaterial,
} from "@/components/study-materials/FacultyMaterialEditModal";
import {
  CategoryUnreadBadge,
  StudyMaterialNotificationBell,
  type StudyMaterialNotificationItem,
  useStudyMaterialNotifications,
} from "@/components/study-materials/StudyMaterialNotificationBell";

type Batch = {
  assignment_id: string;
  batch_id: string;
  batch_name: string;
  batch_code: string | null;
};

type Material = {
  id: string;
  title: string;
  description: string | null;
  subject: string | null;
  topic: string | null;
  category: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  original_filename: string;
  content_type: string | null;
  file_extension: string;
  file_size: number;
  download_count: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  batch_ids: string[];
  uploader_name: string | null;
  issue_date?: string | null;
  submission_deadline?: string | null;
  max_marks?: number | null;
  allowed_file_types?: string[];
  max_submission_file_size_mb?: number | null;
  allow_late_submission?: boolean;
  allow_resubmission?: boolean;
  submission_count?: number;
};

type MaterialList = {
  items: Material[];
  total: number;
  page: number;
  page_size: number;
};

const categories = [
  "NOTES",
  "ASSIGNMENTS",
  "PRESENTATIONS",
  "PRACTICALS",
  "REFERENCE",
  "QUESTION_PAPERS",
  "OTHER",
];

const allowedExtensions = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx",
  ".ppt", ".pptx", ".txt", ".csv", ".zip",
  ".rar", ".jpg", ".jpeg", ".png", ".webp",
];

const submissionFormatOptions = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx",
  ".ppt", ".pptx", ".zip", ".jpg", ".jpeg", ".png",
];

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100";

const labelClass = "mb-1.5 block text-xs font-semibold text-slate-600";

const BRAND_FONT = "font-[family-name:var(--font-brand)]";

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "The request could not be completed."
    );
  }

  return data as T;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileLabel(extension: string) {
  return extension.replace(".", "").toUpperCase();
}

type IconName =
  | "book"
  | "search"
  | "refresh"
  | "dashboard"
  | "download"
  | "calendar"
  | "alert"
  | "close"
  | "check"
  | "folder"
  | "clipboard"
  | "monitor"
  | "flask"
  | "bookmark"
  | "filetext"
  | "cap"
  | "sparkles"
  | "bolt"
  | "star"
  | "upload"
  | "archive"
  | "trash"
  | "send"
  | "users"
  | "plus"
  | "undo"
  | "list"
  | "grid";

const ICON_PATHS: Record<IconName, ReactNode> = {
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
      <path d="M4 19a2 2 0 0 1 2-2h13" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v12M7 11l5 5 5-5" />
      <path d="M4 18v1a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5v.01" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </>
  ),
  folder: (
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4h6v3H9zM9 12h6M9 16h4" />
    </>
  ),
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  flask: (
    <>
      <path d="M9 3h6M10 3v6L4.5 18a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9V3" />
      <path d="M7.5 14h9" />
    </>
  ),
  bookmark: <path d="M6 3h12v18l-6-4-6 4V3Z" />,
  filetext: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  cap: (
    <>
      <path d="m2 9 10-5 10 5-10 5L2 9Z" />
      <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6" />
    </>
  ),
  sparkles: (
    <>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </>
  ),
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  star: (
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
  ),
  upload: (
    <>
      <path d="M12 16V4M7 9l5-5 5 5" />
      <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </>
  ),
  archive: (
    <>
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13M10 11v5M14 11v5" />
    </>
  ),
  send: (
    <>
      <path d="m21 3-9.5 9.5" />
      <path d="m21 3-6.5 18-3-8-8-3L21 3Z" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </>
  ),
  list: (
    <>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
};

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

const CATEGORY_META: Record<
  string,
  { icon: IconName; grad: string; chip: string; shadow: string }
> = {
  NOTES: {
    icon: "book",
    grad: "from-blue-500 to-cyan-400",
    chip: "bg-blue-50 text-blue-700 ring-blue-200/70",
    shadow: "shadow-blue-500/30",
  },
  ASSIGNMENTS: {
    icon: "clipboard",
    grad: "from-violet-500 to-fuchsia-500",
    chip: "bg-violet-50 text-violet-700 ring-violet-200/70",
    shadow: "shadow-violet-500/30",
  },
  PRESENTATIONS: {
    icon: "monitor",
    grad: "from-orange-500 to-amber-400",
    chip: "bg-orange-50 text-orange-700 ring-orange-200/70",
    shadow: "shadow-orange-500/30",
  },
  PRACTICALS: {
    icon: "flask",
    grad: "from-sky-500 to-indigo-400",
    chip: "bg-blue-50 text-blue-700 ring-blue-200/70",
    shadow: "shadow-blue-500/30",
  },
  REFERENCE: {
    icon: "bookmark",
    grad: "from-indigo-500 to-blue-500",
    chip: "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
    shadow: "shadow-indigo-500/30",
  },
  QUESTION_PAPERS: {
    icon: "filetext",
    grad: "from-rose-500 to-pink-400",
    chip: "bg-rose-50 text-rose-700 ring-rose-200/70",
    shadow: "shadow-rose-500/30",
  },
  OTHER: {
    icon: "folder",
    grad: "from-slate-500 to-zinc-400",
    chip: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    shadow: "shadow-slate-500/30",
  },
};

function categoryMeta(key: string) {
  return CATEGORY_META[key] ?? CATEGORY_META.OTHER;
}

const AVATAR_COLORS = [
  "from-indigo-500 to-violet-500",
  "from-blue-500 to-sky-400",
  "from-rose-500 to-orange-400",
  "from-amber-500 to-yellow-400",
  "from-violet-500 to-fuchsia-500",
  "from-sky-500 to-cyan-400",
];

function avatarColor(name: string) {
  const sum = Array.from(name).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function fileTone(extension: string) {
  const ext = (extension || "").replace(".", "").toLowerCase();

  if (ext === "pdf") return "bg-rose-50 text-rose-600 ring-rose-200/70";
  if (["doc", "docx", "txt", "rtf"].includes(ext))
    return "bg-blue-50 text-blue-600 ring-blue-200/70";
  if (["ppt", "pptx"].includes(ext))
    return "bg-orange-50 text-orange-600 ring-orange-200/70";
  if (["xls", "xlsx", "csv"].includes(ext))
    return "bg-emerald-50 text-emerald-600 ring-emerald-200/70";
  if (["zip", "rar", "7z"].includes(ext))
    return "bg-violet-50 text-violet-600 ring-violet-200/70";
  if (["jpg", "jpeg", "png", "webp"].includes(ext))
    return "bg-pink-50 text-pink-600 ring-pink-200/70";
  return "bg-slate-100 text-slate-600 ring-slate-200";
}

function StatusPill({ status }: { status: string }) {
  const tone =
    status === "PUBLISHED"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
      : status === "DRAFT"
        ? "bg-amber-50 text-amber-700 ring-amber-200/70"
        : "bg-slate-100 text-slate-600 ring-slate-200";
  const dot =
    status === "PUBLISHED"
      ? "bg-emerald-500"
      : status === "DRAFT"
        ? "bg-amber-500"
        : "bg-slate-400";

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ring-1 ${tone}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}

function CountUp({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const duration = 900;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{display.toLocaleString()}</>;
}

const ANIMATION_CSS = `
@keyframes sm-fade-up {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: none; }
}
@keyframes sm-float {
  0%, 100% { transform: rotate(2deg) translateY(0); }
  50% { transform: rotate(2deg) translateY(-10px); }
}
.sm-fade { animation: sm-fade-up 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
.sm-float { animation: sm-float 6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .sm-fade, .sm-float { animation: none; }
}
`;

export default function FacultyStudyMaterialsPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [showUploadForm, setShowUploadForm] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState("NOTES");
  const [selectedBatches, setSelectedBatches] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Assignment-specific upload state (only active when category === "ASSIGNMENTS")
  const [issueDate, setIssueDate] = useState("");
  const [submissionDeadline, setSubmissionDeadline] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [allowedSubmissionTypes, setAllowedSubmissionTypes] = useState<string[]>(
    submissionFormatOptions
  );
  const [maxSubmissionSizeMb, setMaxSubmissionSizeMb] = useState("10");
  const [allowLateSubmission, setAllowLateSubmission] = useState(false);
  const [allowResubmission, setAllowResubmission] = useState(false);

  const [reviewMaterial, setReviewMaterial] = useState<Material | null>(null);
  const [editMaterial, setEditMaterial] = useState<EditableMaterial | null>(null);

  const {
    counts: notifCounts,
    totalUnread,
    notifications,
    loadingList: loadingNotifications,
    refreshSummary: refreshNotificationSummary,
    loadNotifications,
    markRead,
  } = useStudyMaterialNotifications(10000);

  const handleFacultyNotificationSelect = (
    item: StudyMaterialNotificationItem
  ) => {
    setFilterCategory(item.category || "");
    if (!item.is_read) {
      void markRead({ notification_id: item.id });
    }
    if (item.category === "ASSIGNMENTS") {
      setReviewMaterial({
        id: item.material_id,
        title: item.material_title,
        description: null,
        subject: item.subject ?? null,
        topic: item.topic ?? null,
        category: item.category,
        status: "PUBLISHED",
        original_filename: "",
        content_type: null,
        file_extension: ".pdf",
        file_size: 0,
        download_count: 0,
        created_at: item.created_at,
        updated_at: item.created_at,
        published_at: item.created_at,
        batch_ids: [],
        uploader_name: null,
      });
    }
  };

  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [view, setView] = useState<"list" | "grid">("list");

  const loadBatches = useCallback(async () => {
    const response = await fetch("/api/faculty/me/assignments", {
      cache: "no-store",
    });

    const data = await readResponse<Batch[]>(response);
    setBatches(Array.isArray(data) ? data : []);
  }, []);

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: "1",
        page_size: "100",
      });

      if (search.trim()) params.set("search", search.trim());
      if (filterCategory) params.set("category", filterCategory);
      if (filterStatus) params.set("status", filterStatus);

      const response = await fetch(
        `/api/study-materials?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await readResponse<MaterialList>(response);
      setMaterials(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load study materials."
      );
      setMaterials([]);
    } finally {
      setLoading(false);
    }
  }, [search, filterCategory, filterStatus]);

  useEffect(() => {
    void loadBatches().catch((err) => {
      setError(
        err instanceof Error ? err.message : "Unable to load assigned batches."
      );
    });
  }, [loadBatches]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMaterials();
    }, 250);

    return () => clearTimeout(timer);
  }, [loadMaterials]);

  function toggleBatch(batchId: string) {
    setSelectedBatches((current) =>
      current.includes(batchId)
        ? current.filter((id) => id !== batchId)
        : [...current, batchId]
    );
  }

  function toggleSubmissionType(ext: string) {
    setAllowedSubmissionTypes((current) =>
      current.includes(ext)
        ? current.length > 1
          ? current.filter((item) => item !== ext)
          : current
        : [...current, ext]
    );
  }

  async function submitMaterialUpload(publishImmediately: boolean) {
    setError("");
    setNotice("");

    if (!title.trim()) {
      setError("Please enter a title.");
      return;
    }

    if (!selectedFile) {
      setError("Please select a file to upload.");
      return;
    }

    if (selectedBatches.length === 0) {
      setError("Please select at least one assigned batch.");
      return;
    }

    const extension = `.${selectedFile.name.split(".").pop()?.toLowerCase()}`;

    if (!allowedExtensions.includes(extension)) {
      setError("This file format is not supported.");
      return;
    }

    if (selectedFile.size > 25 * 1024 * 1024) {
      setError("File size must not exceed 25 MB.");
      return;
    }

    if (category === "ASSIGNMENTS") {
      if (maxMarks.trim() && Number(maxMarks) <= 0) {
        setError("Maximum marks must be greater than zero.");
        return;
      }
      const parsedSizeMb = Number(maxSubmissionSizeMb || "10");
      if (Number.isNaN(parsedSizeMb) || parsedSizeMb < 1 || parsedSizeMb > 25) {
        setError("Maximum submission file size must be between 1 and 25 MB.");
        return;
      }
      if (
        issueDate &&
        submissionDeadline &&
        new Date(submissionDeadline) < new Date(issueDate)
      ) {
        setError("Submission deadline cannot be earlier than the issue date.");
        return;
      }
    }

    setSaving(true);

    try {
      const formData = new FormData();

      formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("subject", subject.trim());
      formData.append("topic", topic.trim());
      formData.append("category", category);
      formData.append("batch_ids", selectedBatches.join(","));

      if (category === "ASSIGNMENTS") {
        if (issueDate) {
          formData.append("issue_date", new Date(issueDate).toISOString());
        }
        if (submissionDeadline) {
          formData.append(
            "submission_deadline",
            new Date(submissionDeadline).toISOString()
          );
        }
        if (maxMarks.trim()) {
          formData.append("max_marks", maxMarks.trim());
        }
        formData.append(
          "allowed_file_types",
          allowedSubmissionTypes.join(",")
        );
        formData.append(
          "max_submission_file_size_mb",
          maxSubmissionSizeMb || "10"
        );
        formData.append(
          "allow_late_submission",
          String(allowLateSubmission)
        );
        formData.append(
          "allow_resubmission",
          String(allowResubmission)
        );
      }

      formData.append("uploaded_file", selectedFile);

      const response = await fetch("/api/study-materials", {
        method: "POST",
        body: formData,
      });

      const created = await readResponse<Material>(response);

      if (publishImmediately && created.id) {
        const pubResponse = await fetch(
          `/api/study-materials/${encodeURIComponent(created.id)}/status`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "PUBLISHED" }),
          }
        );
        await readResponse<Material>(pubResponse);
      }

      setTitle("");
      setDescription("");
      setSubject("");
      setTopic("");
      setCategory("NOTES");
      setSelectedBatches([]);
      setSelectedFile(null);
      setIssueDate("");
      setSubmissionDeadline("");
      setMaxMarks("100");
      setAllowedSubmissionTypes(submissionFormatOptions);
      setMaxSubmissionSizeMb("10");
      setAllowLateSubmission(false);
      setAllowResubmission(false);
      setShowUploadForm(false);

      const fileInput = document.getElementById(
        "material-file"
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = "";

      setNotice(
        publishImmediately
          ? "Assignment uploaded and published to students."
          : "Study material uploaded successfully as a draft."
      );
      await loadMaterials();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to upload study material."
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitMaterialUpload(false);
  }

  async function changeStatus(
    material: Material,
    status: "PUBLISHED" | "ARCHIVED" | "DRAFT"
  ) {
    const confirmed = window.confirm(
      `Change "${material.title}" status to ${status}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/study-materials/${encodeURIComponent(material.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );

      await readResponse<Material>(response);

      setNotice(`Material status changed to ${status}.`);
      await loadMaterials();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update material status."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteMaterial(material: Material) {
    const confirmed = window.confirm(
      `Delete "${material.title}" permanently? This will also delete its stored file.`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/study-materials/${encodeURIComponent(material.id)}`,
        { method: "DELETE" }
      );

      await readResponse<unknown>(response);

      setNotice("Study material deleted successfully.");
      await loadMaterials();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete study material."
      );
    } finally {
      setSaving(false);
    }
  }

  function getBatchNames(material: Material) {
    return material.batch_ids
      .map((id) => batches.find((batch) => batch.batch_id === id)?.batch_name)
      .filter(Boolean)
      .join(", ") || "Assigned batches";
  }

  const hasFilters = Boolean(search || filterCategory || filterStatus);

  const publishedCount = materials.filter(
    (item) => item.status === "PUBLISHED"
  ).length;

  const totalDownloads = materials.reduce(
    (sum, item) => sum + (item.download_count || 0),
    0
  );

  const draftCount = materials.filter((item) => item.status === "DRAFT").length;
  const archivedCount = materials.filter(
    (item) => item.status === "ARCHIVED"
  ).length;
  const pct = (value: number) =>
    materials.length ? (value / materials.length) * 100 : 0;

  const heroStats = [
    { label: "Assigned batches", value: batches.length, icon: "users" as IconName },
    { label: "Total materials shown", value: materials.length, icon: "folder" as IconName },
    { label: "Published materials shown", value: publishedCount, icon: "check" as IconName },
    { label: "Total downloads", value: totalDownloads, icon: "download" as IconName },
  ];

  const statusTabs = [
    { label: "All", value: "" },
    { label: "Draft", value: "DRAFT" },
    { label: "Published", value: "PUBLISHED" },
    { label: "Archived", value: "ARCHIVED" },
  ];

  function openUploadForm() {
    setShowUploadForm(true);
    setTimeout(() => {
      document
        .getElementById("upload-section")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] px-4 py-5 font-[family-name:var(--font-body)] text-[#17243a] antialiased sm:px-8">
      <style>{ANIMATION_CSS}</style>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-blue-300/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl"
      />

      <div className="relative mx-auto max-w-[1280px] space-y-6">
        {/* TOP BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-500 shadow-sm"
          >
            <span>Knowletive</span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-800">Faculty Portal</span>
          </nav>

          <div className="flex items-center gap-2.5">
            <StudyMaterialNotificationBell
              totalUnread={totalUnread}
              notifications={notifications}
              loadingList={loadingNotifications}
              onOpenPanel={() => void loadNotifications()}
              onSelectNotification={handleFacultyNotificationSelect}
              onMarkSingleRead={(id) => void markRead({ notification_id: id })}
              onMarkAllRead={() => void markRead({ mark_all: true })}
              accent="blue"
            />

            <Link
              href="/faculty/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:text-blue-700"
            >
              <Icon name="dashboard" className="h-4 w-4" />
              Back to dashboard
            </Link>
          </div>
        </div>

        {/* HERO */}
        <header className="sm-fade relative overflow-hidden rounded-[2rem] border border-white bg-white bg-[radial-gradient(60%_90%_at_0%_0%,#dbeafe_0%,transparent_60%),radial-gradient(50%_80%_at_100%_100%,#e0f2fe_0%,transparent_65%),radial-gradient(35%_60%_at_85%_0%,#e0e7ff_0%,transparent_70%)] p-6 shadow-[0_30px_70px_-40px_rgba(29,78,216,0.45)] sm:p-10">
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-blue-700 ring-1 ring-blue-100">
                <Icon name="sparkles" className="h-3.5 w-3.5" />
                FACULTY CONTENT STUDIO
              </span>

              <h1
                className={`${BRAND_FONT} mt-5 text-4xl font-extrabold leading-[1.05] tracking-[-0.05em] sm:text-6xl`}
              >
                <span className="bg-gradient-to-r from-[#0e2a6b] via-[#1d4ed8] to-[#38bdf8] bg-clip-text text-transparent">
                  Study
                </span>
                <br />
                <span className="text-slate-900">Materials</span>
              </h1>

              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-600">
                Upload, organize and publish learning resources for your
                batches &mdash; all in one place.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={openUploadForm}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl"
                >
                  <Icon name="upload" className="h-4 w-4" />
                  Upload material
                </button>

                <span className="max-w-[220px] text-xs leading-relaxed text-slate-500">
                  Files are saved as drafts until you publish them.
                </span>
              </div>
            </div>

            {/* OVERVIEW CARD */}
            <div className="flex justify-center lg:justify-end">
              <div className="sm-float relative w-full max-w-md overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e2a6b] via-[#1d4ed8] to-[#38bdf8] p-5 text-white shadow-[0_30px_60px_-25px_rgba(29,78,216,0.8)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-white/20 shadow-[0_0_0_26px_rgba(255,255,255,0.05)]"
                />

                <p className="relative mb-4 flex items-center gap-2 text-[11px] font-extrabold tracking-[0.18em] text-emerald-100">
                  <Icon name="bolt" className="h-4 w-4 text-amber-300" />
                  LIVE OVERVIEW
                </p>

                <div className="relative grid grid-cols-2 gap-3">
                  {heroStats.map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/20"
                    >
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15">
                        <Icon name={stat.icon} className="h-[18px] w-[18px]" />
                      </span>
                      <p
                        className={`${BRAND_FONT} mt-3 text-3xl font-bold tabular-nums tracking-[-0.04em]`}
                      >
                        <CountUp value={stat.value} />
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium leading-snug text-emerald-50/90">
                        {stat.label}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="relative mt-5">
                  <p className="mb-2 text-[11px] font-bold tracking-wider text-emerald-100">
                    STATUS SPLIT
                  </p>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="bg-emerald-300 transition-all duration-700"
                      style={{ width: `${pct(publishedCount)}%` }}
                    />
                    <div
                      className="bg-amber-300 transition-all duration-700"
                      style={{ width: `${pct(draftCount)}%` }}
                    />
                    <div
                      className="bg-white/50 transition-all duration-700"
                      style={{ width: `${pct(archivedCount)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-emerald-50/90">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-300" />
                      Published {publishedCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-amber-300" />
                      Drafts {draftCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-white/50" />
                      Archived {archivedCount}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* ALERTS */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 shadow-sm"
          >
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-700 shadow-sm"
          >
            <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* UPLOAD */}
        <section
          id="upload-section"
          className="sm-fade scroll-mt-6 overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_18px_40px_-28px_rgba(29,78,216,0.35)]"
          style={{ animationDelay: "0.08s" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-lg shadow-blue-600/30">
                <Icon name="upload" className="h-6 w-6" />
              </span>
              <div>
                <h2
                  className={`${BRAND_FONT} text-lg font-bold tracking-[-0.03em]`}
                >
                  Upload study material
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Supported file formats · Maximum file size 25 MB
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowUploadForm((value) => !value)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-700/25 transition hover:-translate-y-0.5 hover:shadow-xl"
            >
              <Icon
                name={showUploadForm ? "close" : "plus"}
                className="h-4 w-4"
              />
              {showUploadForm ? "Close form" : "Upload material"}
            </button>
          </div>

          {showUploadForm && (
            <form
              onSubmit={uploadMaterial}
              className="grid gap-6 border-t border-slate-100 bg-gradient-to-br from-blue-50/50 via-white to-sky-50/40 p-5 sm:grid-cols-2 sm:p-7"
            >
              <div className="sm:col-span-2">
                <h3 className={`${BRAND_FONT} font-bold tracking-[-0.02em]`}>
                  New study material
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Uploaded files are saved as drafts. Publish them when ready
                  for students.
                </p>
              </div>

              <StepTitle n={1} title="Material details" />

              <div>
                <label className={labelClass} htmlFor="material-title">
                  Material title *
                </label>
                <input
                  id="material-title"
                  className={inputClass}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  maxLength={255}
                  placeholder="e.g. Python Programming Notes"
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="material-category">
                  Category *
                </label>
                <select
                  id="material-category"
                  className={inputClass}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  required
                >
                  {categories.map((item) => (
                    <option key={item} value={item}>
                      {item.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="material-subject">
                  Subject
                </label>
                <input
                  id="material-subject"
                  className={inputClass}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={150}
                  placeholder="e.g. Python"
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="material-topic">
                  Topic
                </label>
                <input
                  id="material-topic"
                  className={inputClass}
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  maxLength={200}
                  placeholder="e.g. Functions and Loops"
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="material-description">
                  {category === "ASSIGNMENTS"
                    ? "Assignment Description / Instructions"
                    : "Description"}
                </label>
                <textarea
                  id="material-description"
                  className={inputClass}
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={
                    category === "ASSIGNMENTS"
                      ? "Provide assignment instructions and evaluation criteria"
                      : "Describe the learning material"
                  }
                />
              </div>

              {category === "ASSIGNMENTS" && (
                <div className="sm:col-span-2 rounded-2xl border border-violet-200 bg-violet-50/50 p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-violet-950">
                        Assignment Submission Settings
                      </h4>
                      <p className="text-xs text-violet-700">
                        Configure deadline, marks, and student file upload rules for this assignment.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className={labelClass} htmlFor="assignment-issue-date">
                        Issue Date
                      </label>
                      <input
                        id="assignment-issue-date"
                        type="datetime-local"
                        className={inputClass}
                        value={issueDate}
                        onChange={(e) => setIssueDate(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="assignment-deadline">
                        Submission Deadline
                      </label>
                      <input
                        id="assignment-deadline"
                        type="datetime-local"
                        className={inputClass}
                        value={submissionDeadline}
                        onChange={(e) => setSubmissionDeadline(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="assignment-max-marks">
                        Maximum Marks
                      </label>
                      <input
                        id="assignment-max-marks"
                        type="number"
                        min="1"
                        max="10000"
                        step="0.5"
                        className={inputClass}
                        value={maxMarks}
                        onChange={(e) => setMaxMarks(e.target.value)}
                        placeholder="100"
                      />
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="assignment-max-size">
                        Max Submission Size (MB)
                      </label>
                      <input
                        id="assignment-max-size"
                        type="number"
                        min="1"
                        max="25"
                        className={inputClass}
                        value={maxSubmissionSizeMb}
                        onChange={(e) => setMaxSubmissionSizeMb(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <span className={labelClass}>
                      Allowed Submission File Types
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {submissionFormatOptions.map((ext) => {
                        const active = allowedSubmissionTypes.includes(ext);
                        return (
                          <button
                            key={ext}
                            type="button"
                            onClick={() => toggleSubmissionType(ext)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase transition ring-1 ${
                              active
                                ? "bg-violet-600 text-white ring-violet-600"
                                : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {ext.replace(".", "")}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-6">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={allowLateSubmission}
                        onChange={(e) => setAllowLateSubmission(e.target.checked)}
                        className="h-4 w-4 accent-violet-600"
                      />
                      Allow Late Submission (marked as Late)
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={allowResubmission}
                        onChange={(e) => setAllowResubmission(e.target.checked)}
                        className="h-4 w-4 accent-violet-600"
                      />
                      Allow Student Resubmission
                    </label>
                  </div>
                </div>
              )}

              <StepTitle n={2} title="Assign to batches *" />

              <div className="sm:col-span-2">
                {batches.length === 0 ? (
                  <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    <Icon name="alert" className="h-4 w-4 shrink-0" />
                    No currently assigned batches are available.
                  </p>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {batches.map((batch) => {
                      const checked = selectedBatches.includes(batch.batch_id);

                      return (
                        <label
                          key={batch.batch_id}
                          className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-sm transition ${
                            checked
                              ? "border-blue-400 bg-blue-50 ring-2 ring-blue-100"
                              : "border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBatch(batch.batch_id)}
                            className="h-4 w-4 accent-blue-600"
                          />
                          <span className="font-medium text-slate-800">
                            {batch.batch_name}
                            {batch.batch_code ? ` (${batch.batch_code})` : ""}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <p className="mt-2 text-xs text-slate-500">
                  Selected batches:{" "}
                  <span className="font-bold text-blue-700">
                    {selectedBatches.length}
                  </span>
                </p>
              </div>

              <StepTitle n={3} title="Select file *" />

              <div className="sm:col-span-2">
                <label className="sr-only" htmlFor="material-file">
                  Select file *
                </label>

                <div className="rounded-3xl border-2 border-dashed border-blue-200 bg-white/70 p-5 transition hover:border-blue-400 hover:bg-blue-50/50">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                      <Icon name="upload" className="h-6 w-6" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <input
                        id="material-file"
                        type="file"
                        className="block w-full text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-blue-700"
                        accept={allowedExtensions.join(",")}
                        onChange={(event) =>
                          setSelectedFile(event.target.files?.[0] ?? null)
                        }
                        required
                      />

                      <p className="mt-2 text-xs leading-5 text-slate-500">
                        PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, ZIP,
                        RAR, JPG, JPEG, PNG and WEBP.
                      </p>
                    </div>
                  </div>

                  {selectedFile && (
                    <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800 ring-1 ring-blue-100">
                      <Icon name="check" className="h-4 w-4" />
                      Selected: {selectedFile.name} ·{" "}
                      {formatSize(selectedFile.size)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={
                    saving ||
                    batches.length === 0 ||
                    selectedBatches.length === 0
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                >
                  <Icon name="upload" className="h-4 w-4" />
                  {saving
                    ? "Uploading..."
                    : category === "ASSIGNMENTS"
                      ? "Save as draft"
                      : "Upload as draft"}
                </button>

                {category === "ASSIGNMENTS" && (
                  <button
                    type="button"
                    disabled={
                      saving ||
                      batches.length === 0 ||
                      selectedBatches.length === 0
                    }
                    onClick={() => void submitMaterialUpload(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                  >
                    <Icon name="send" className="h-4 w-4" />
                    {saving ? "Publishing..." : "Publish assignment"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowUploadForm(false)}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>

        {/* UPLOADED MATERIALS */}
        <section
          className="sm-fade rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_18px_40px_-28px_rgba(29,78,216,0.35)] sm:p-7"
          style={{ animationDelay: "0.16s" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/30">
                <Icon name="folder" className="h-6 w-6" />
              </span>
              <div>
                <h2
                  className={`${BRAND_FONT} text-lg font-bold tracking-[-0.03em]`}
                >
                  Uploaded materials
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Manage your study resources and their publication status.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFilterCategory("");
                    setFilterStatus("");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                >
                  <Icon name="close" className="h-3.5 w-3.5" />
                  Clear filters
                </button>
              )}

              <div
                role="group"
                aria-label="Change layout"
                className="inline-flex rounded-full bg-slate-100 p-1"
              >
                {(
                  [
                    ["list", "List view"],
                    ["grid", "Grid view"],
                  ] as ["list" | "grid", string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-label={label}
                    aria-pressed={view === mode}
                    onClick={() => setView(mode)}
                    className={`grid h-8 w-8 place-items-center rounded-full transition ${
                      view === mode
                        ? "bg-white text-blue-700 shadow-sm"
                        : "text-slate-400 hover:text-slate-700"
                    }`}
                  >
                    <Icon name={mode} className="h-4 w-4" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void loadMaterials()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
              >
                <Icon
                  name="refresh"
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
          </div>

          {/* FILTERS */}
          <div className="mt-6 space-y-4 rounded-2xl bg-slate-50/80 p-4">
            <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
              <div>
                <label className={labelClass} htmlFor="material-search">
                  Search
                </label>
                <div className="relative">
                  <Icon
                    name="search"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="material-search"
                    className={`${inputClass} pl-10`}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search title or subject"
                  />
                </div>
              </div>

              <div>
                <span className={labelClass}>Status</span>
                <div
                  role="tablist"
                  aria-label="Filter by status"
                  className="inline-flex rounded-xl bg-slate-200/60 p-1"
                >
                  {statusTabs.map((tab) => (
                    <button
                      key={tab.label}
                      type="button"
                      role="tab"
                      aria-selected={filterStatus === tab.value}
                      onClick={() => setFilterStatus(tab.value)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                        filterStatus === tab.value
                          ? "bg-white text-blue-700 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <span className={labelClass}>Category</span>
              <div
                role="group"
                aria-label="Filter by category"
                className="flex flex-wrap gap-2"
              >
                {[
                  { label: "All categories", value: "" },
                  ...categories.map((item) => ({
                    label: item.replaceAll("_", " "),
                    value: item,
                  })),
                ].map((chip) => {
                  const active = filterCategory === chip.value;
                  const meta = chip.value ? categoryMeta(chip.value) : null;
                  const unreadCount = chip.value
                    ? notifCounts[chip.value] || 0
                    : 0;

                  return (
                    <button
                      key={chip.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setFilterCategory(chip.value);
                        if (chip.value && unreadCount > 0) {
                          void loadNotifications(chip.value);
                        }
                      }}
                      className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                        active
                          ? "bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-md shadow-blue-700/25"
                          : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-blue-700 hover:ring-blue-300"
                      }`}
                    >
                      {meta && <Icon name={meta.icon} className="h-3.5 w-3.5" />}
                      {chip.label}
                      <CategoryUnreadBadge
                        count={unreadCount}
                        className="absolute -right-1.5 -top-1.5 z-10"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {loading ? (
            <div role="status" className="mt-6 space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex animate-pulse items-start gap-4 rounded-2xl border border-slate-100 p-5"
                >
                  <div className="h-14 w-14 rounded-2xl bg-slate-100" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-1/3 rounded bg-slate-100" />
                    <div className="h-3 w-1/4 rounded bg-slate-100" />
                    <div className="h-3 w-2/3 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
              <span className="sr-only">Loading study materials...</span>
            </div>
          ) : materials.length === 0 ? (
            <div className="mt-6 rounded-3xl border-2 border-dashed border-blue-200 bg-blue-50/30 px-6 py-16 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-lg shadow-blue-600/30">
                <Icon name="folder" className="h-8 w-8" />
              </div>
              <h3
                className={`${BRAND_FONT} mt-5 text-lg font-bold tracking-[-0.02em]`}
              >
                No study materials found
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
                Upload your first study material or change your filters.
              </p>
              <button
                type="button"
                onClick={openUploadForm}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <Icon name="upload" className="h-4 w-4" />
                Upload material
              </button>
            </div>
          ) : (
            <div
              className={
                view === "grid"
                  ? "mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3"
                  : "mt-6 space-y-4"
              }
            >
              {materials.map((material, index) => {
                const meta = categoryMeta(material.category);
                const accent =
                  material.status === "PUBLISHED"
                    ? "from-emerald-500 to-emerald-400"
                    : material.status === "DRAFT"
                      ? "from-amber-400 to-orange-400"
                      : "from-slate-400 to-slate-500";

                return (
                  <article
                    key={material.id}
                    style={{ animationDelay: `${Math.min(index, 9) * 50}ms` }}
                    className="sm-fade group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_24px_48px_-26px_rgba(29,78,216,0.4)]"
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${accent}`}
                    />

                    <div className={`flex h-full flex-col gap-5 p-5 pl-7 ${
                      view === "list"
                        ? "lg:flex-row lg:items-start lg:justify-between"
                        : ""
                    }`}>
                      <div className="flex min-w-0 gap-4">
                        <span
                          className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xs font-extrabold tracking-wide ring-1 transition duration-300 group-hover:scale-105 ${fileTone(material.file_extension)}`}
                        >
                          {fileLabel(material.file_extension)}
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className={`${BRAND_FONT} break-words text-base font-bold tracking-[-0.02em]`}
                            >
                              {material.title}
                            </h3>
                            <StatusPill status={material.status} />
                          </div>

                          <p className="mt-1 break-all text-xs text-slate-400">
                            {material.original_filename}
                          </p>

                          {material.description && (
                            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                              {material.description}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-bold tracking-wide ring-1 ${meta.chip}`}
                            >
                              <Icon name={meta.icon} className="h-3 w-3" />
                              {material.category.replaceAll("_", " ")}
                            </span>

                            {material.subject && (
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                                Subject: {material.subject}
                              </span>
                            )}

                            {material.topic && (
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                                Topic: {material.topic}
                              </span>
                            )}

                            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                              Size: {formatSize(material.file_size)}
                            </span>

                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 ring-1 ring-orange-100">
                              <Icon name="download" className="h-3 w-3" />
                              Downloads: {material.download_count}
                            </span>

                            {material.category === "ASSIGNMENTS" &&
                              material.max_marks != null && (
                                <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-100">
                                  Max Marks: {material.max_marks}
                                </span>
                              )}

                            {material.category === "ASSIGNMENTS" &&
                              material.submission_deadline && (
                                <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-100">
                                  Deadline: {formatDate(material.submission_deadline)}
                                </span>
                              )}
                          </div>

                          <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
                            <Icon
                              name="users"
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500"
                            />
                            <span>Batches: {getBatchNames(material)}</span>
                          </p>

                          <p className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
                            <Icon
                              name="calendar"
                              className="h-3.5 w-3.5 shrink-0"
                            />
                            Uploaded: {formatDate(material.created_at)}
                          </p>
                        </div>
                      </div>

                      <div className={`flex shrink-0 flex-wrap gap-2 ${
                        view === "list"
                          ? "lg:max-w-[260px] lg:justify-end"
                          : "mt-auto border-t border-dashed border-slate-200 pt-4"
                      }`}>
                        <a
                          href={`/api/study-materials/${encodeURIComponent(material.id)}/download`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-700 to-sky-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-blue-700/25 transition hover:-translate-y-0.5"
                        >
                          <Icon name="download" className="h-3.5 w-3.5" />
                          Download
                        </a>

                        {material.category === "ASSIGNMENTS" && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewMaterial(material);
                              void markRead({ material_id: material.id });
                            }}
                            className="relative inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-700 ring-1 ring-violet-200 transition hover:bg-violet-100"
                          >
                            <Icon name="users" className="h-3.5 w-3.5" />
                            Submissions ({material.submission_count ?? 0})
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setEditMaterial(material)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-50"
                        >
                          Edit
                        </button>

                        {material.status === "DRAFT" && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void changeStatus(material, "PUBLISHED")
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <Icon name="send" className="h-3.5 w-3.5" />
                            Publish
                          </button>
                        )}

                        {material.status === "PUBLISHED" && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void changeStatus(material, "ARCHIVED")
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Icon name="archive" className="h-3.5 w-3.5" />
                            Archive
                          </button>
                        )}

                        {material.status === "ARCHIVED" && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void changeStatus(material, "PUBLISHED")
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <Icon name="undo" className="h-3.5 w-3.5" />
                            Republish
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void deleteMaterial(material)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100 disabled:opacity-50"
                        >
                          <Icon name="trash" className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-400">
            Showing up to 100 materials. Use search and filters to narrow the
            list.
          </p>
        </section>

        <p className="pb-2 text-center text-xs font-medium text-slate-400">
          Knowletive SDMS · Faculty Study Materials
        </p>
      </div>

      <FacultySubmissionsModal
        materialId={reviewMaterial?.id ?? null}
        materialTitle={reviewMaterial?.title ?? ""}
        onClose={() => setReviewMaterial(null)}
        onSubmissionUpdated={() => {
          void loadMaterials();
          void refreshNotificationSummary();
        }}
      />

      <FacultyMaterialEditModal
        key={editMaterial?.id ?? "closed"}
        material={editMaterial}
        onClose={() => setEditMaterial(null)}
        onSaved={(msg) => {
          setNotice(msg);
          void loadMaterials();
          void refreshNotificationSummary();
        }}
      />
    </main>
  );
}

function StepTitle({ n, title }: { n: number; title: string }) {
  return (
    <div className="flex items-center gap-3 sm:col-span-2">
      <span
        className={`${BRAND_FONT} grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-xs font-bold text-white shadow-md shadow-blue-600/30`}
      >
        {n}
      </span>
      <h4 className="text-sm font-bold text-slate-800">{title}</h4>
      <span className="h-px flex-1 bg-gradient-to-r from-blue-200 to-transparent" />
    </div>
  );
}