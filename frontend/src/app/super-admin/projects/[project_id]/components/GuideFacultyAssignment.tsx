"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface FacultyOption {
  id: string;
  is_active: boolean;
  user?: {
    full_name?: string;
    email?: string;
  };
}

interface GuideFacultyAssignmentProps {
  projectId: string;
  faculty: FacultyOption[];
  currentFacultyId: string | null;
  currentFacultyName: string | null;
}

export default function GuideFacultyAssignment({
  projectId,
  faculty,
  currentFacultyId,
  currentFacultyName,
}: GuideFacultyAssignmentProps) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(currentFacultyId ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function saveGuide() {
    if (!selectedId) {
      setMessage("Please select a faculty member.");
      setIsError(true);
      return;
    }

    setSaving(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/guide`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ faculty_id: selectedId }),
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : `Unable to assign guide (HTTP ${response.status}).`
        );
      }

      setMessage("Guide faculty assigned successfully.");
      setIsError(false);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to assign guide."
      );
      setIsError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-bold text-slate-900">Guide Faculty Assignment</h2>
          <p className="mt-1 text-sm text-slate-500">
            Current Guide:{" "}
            <span className="font-semibold text-slate-700">
              {currentFacultyName || "Not assigned"}
            </span>
          </p>
        </div>
        <span className="text-xs text-slate-400">
          Select an active faculty member for this project
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <select
          value={selectedId}
          onChange={(event) => {
            setSelectedId(event.target.value);
            setMessage("");
          }}
          disabled={saving || faculty.length === 0}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
        >
          <option value="">Select Guide Faculty</option>
          {faculty.map((member) => (
            <option key={member.id} value={member.id}>
              {member.user?.full_name || member.user?.email || member.id}
              {member.user?.email ? ` (${member.user.email})` : ""}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={saveGuide}
          disabled={
            saving ||
            !selectedId ||
            selectedId === currentFacultyId ||
            faculty.length === 0
          }
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Assign Guide"}
        </button>
      </div>

      {faculty.length === 0 && (
        <p className="mt-3 text-sm text-amber-700">
          No active faculty members could be loaded. Refresh the page or check
          your Faculty View permission.
        </p>
      )}

      {message && (
        <p
          role="status"
          className={`mt-3 text-sm ${
            isError ? "text-red-600" : "text-green-700"
          }`}
        >
          {message}
        </p>
      )}
    </section>
  );
}
