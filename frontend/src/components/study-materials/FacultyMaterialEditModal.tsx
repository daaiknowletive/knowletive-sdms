"use client";

import { useState } from "react";

export type EditableMaterial = {
  id: string;
  title: string;
  description: string | null;
  subject: string | null;
  topic: string | null;
  category: string;
  original_filename: string;
  submission_deadline?: string | null;
  max_marks?: number | null;
  allow_late_submission?: boolean;
  allow_resubmission?: boolean;
};

type Props = {
  material: EditableMaterial | null;
  onClose: () => void;
  onSaved: (message: string) => void;
};

function toLocalDateTimeInput(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function FacultyMaterialEditModal({
  material,
  onClose,
  onSaved,
}: Props) {
  const [title, setTitle] = useState(material?.title ?? "");
  const [subject, setSubject] = useState(material?.subject ?? "");
  const [topic, setTopic] = useState(material?.topic ?? "");
  const [description, setDescription] = useState(material?.description ?? "");
  const [deadline, setDeadline] = useState(
    toLocalDateTimeInput(material?.submission_deadline)
  );
  const [maxMarks, setMaxMarks] = useState(
    material?.max_marks != null ? String(material.max_marks) : ""
  );
  const [allowLate, setAllowLate] = useState(
    Boolean(material?.allow_late_submission)
  );
  const [allowResubmit, setAllowResubmit] = useState(
    Boolean(material?.allow_resubmission)
  );
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!material) return null;

  async function handleSave() {
    if (!material) return;
    setError("");
    if (!title.trim()) {
      setError("Material title cannot be empty.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        subject: subject.trim() || null,
        topic: topic.trim() || null,
        description: description.trim() || null,
      };

      if (material.category === "ASSIGNMENTS") {
        payload.submission_deadline = deadline
          ? new Date(deadline).toISOString()
          : null;
        if (maxMarks.trim()) {
          const num = Number(maxMarks);
          if (Number.isNaN(num) || num <= 0) {
            throw new Error("Maximum marks must be greater than zero.");
          }
          payload.max_marks = num;
        }
        payload.allow_late_submission = allowLate;
        payload.allow_resubmission = allowResubmit;
      }

      const patchRes = await fetch(
        `/api/study-materials/${encodeURIComponent(material.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const patchData = await patchRes.json().catch(() => ({}));
      if (!patchRes.ok) {
        throw new Error(
          typeof patchData.detail === "string"
            ? patchData.detail
            : "Failed to update study material."
        );
      }

      if (replacementFile) {
        const fd = new FormData();
        fd.append("uploaded_file", replacementFile);
        const fileRes = await fetch(
          `/api/study-materials/${encodeURIComponent(material.id)}/file`,
          {
            method: "PUT",
            body: fd,
          }
        );
        const fileData = await fileRes.json().catch(() => ({}));
        if (!fileRes.ok) {
          throw new Error(
            typeof fileData.detail === "string"
              ? fileData.detail
              : "Failed to replace material file."
          );
        }
      }

      onSaved(
        replacementFile
          ? "Material and attachment updated. Enrolled students have been notified."
          : "Material details updated."
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update material."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Study Material"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-[#0e2a6b] via-[#1d4ed8] to-[#38bdf8] px-6 py-4 text-white">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-100">
              Update Resource
            </p>
            <h3 className="text-lg font-extrabold">{material.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 font-bold hover:bg-white/25"
          >
            ✕
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-6 text-sm">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Topic
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Description / Instructions
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
            />
          </div>

          {material.category === "ASSIGNMENTS" && (
            <div className="space-y-3 rounded-2xl border border-violet-200 bg-violet-50/50 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Submission Deadline
                  </label>
                  <input
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Maximum Marks
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-violet-500"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-5 text-xs font-semibold text-slate-700">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowLate}
                    onChange={(e) => setAllowLate(e.target.checked)}
                    className="h-4 w-4 accent-violet-600"
                  />
                  Allow Late Submission
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowResubmit}
                    onChange={(e) => setAllowResubmit(e.target.checked)}
                    className="h-4 w-4 accent-violet-600"
                  />
                  Allow Resubmission
                </label>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Replace Attachment (optional — current: {material.original_filename})
            </label>
            <input
              type="file"
              onChange={(e) => setReplacementFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 py-1.5 file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:opacity-95 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
