
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type TaskStatus = "COMPLETED" | "PENDING";
type TrackerStatus = "DRAFT" | "SUBMITTED" | "REVIEWED";

interface TrackerTask {
  id?: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
}

interface DailyTracker {
  id: string;
  tracking_date: string;
  learning_hours: number;
  daily_summary?: string | null;
  achievements?: string | null;
  challenges?: string | null;
  tomorrow_plan?: string | null;
  status: TrackerStatus;
  faculty_feedback?: string | null;
  tasks: TrackerTask[];
}

interface TrackerForm {
  learning_hours: string;
  daily_summary: string;
  achievements: string;
  challenges: string;
  tomorrow_plan: string;
  tasks: TrackerTask[];
}

const emptyForm: TrackerForm = {
  learning_hours: "0",
  daily_summary: "",
  achievements: "",
  challenges: "",
  tomorrow_plan: "",
  tasks: [
    { title: "", description: "", status: "PENDING" },
  ],
};

// Called only inside useEffect, not during prerendering.
function getToday(): string {
  const date = new Date();
  const offset = date.getTimezoneOffset();

  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
}

function getTrackerList(data: unknown): DailyTracker[] {
  if (Array.isArray(data)) {
    return data as DailyTracker[];
  }

  if (data && typeof data === "object") {
    const result = data as {
      items?: DailyTracker[];
      trackers?: DailyTracker[];
      data?: DailyTracker[];
    };

    return result.items ?? result.trackers ?? result.data ?? [];
  }

  return [];
}

async function readError(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data = await response.json();
    return data.detail || data.message || fallback;
  } catch {
    return fallback;
  }
}

export default function StudentTrackerPage() {
  const [tracker, setTracker] = useState<DailyTracker | null>(null);
  const [form, setForm] = useState<TrackerForm>(emptyForm);

  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Calculate today's date only after the browser mounts.
  useEffect(() => {
    setToday(getToday());
  }, []);

  const updateField = <K extends keyof TrackerForm>(
    field: K,
    value: TrackerForm[K]
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  // Load the student's tracker for today.
  const loadTracker = useCallback(async () => {
    if (!today) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/student-tracker/my", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Your session has expired. Please log in again."
            : await readError(response, "Unable to load your tracker.")
        );
      }

      const data: unknown = await response.json();
      const trackers = getTrackerList(data);

      const todayTracker = trackers.find(
        (item) => item.tracking_date?.slice(0, 10) === today
      );

      if (todayTracker) {
        setTracker(todayTracker);

        setForm({
          learning_hours: String(todayTracker.learning_hours ?? 0),
          daily_summary: todayTracker.daily_summary ?? "",
          achievements: todayTracker.achievements ?? "",
          challenges: todayTracker.challenges ?? "",
          tomorrow_plan: todayTracker.tomorrow_plan ?? "",
          tasks:
            todayTracker.tasks?.length > 0
              ? todayTracker.tasks.map((task) => ({ ...task }))
              : [
                  {
                    title: "",
                    description: "",
                    status: "PENDING",
                  },
                ],
        });
      } else {
        setTracker(null);
        setForm(emptyForm);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, [today]);

  // Load only after the date is available.
  useEffect(() => {
    if (today) {
      void loadTracker();
    }
  }, [today, loadTracker]);

  // Add a task.
  const addTask = () => {
    updateField("tasks", [
      ...form.tasks,
      {
        title: "",
        description: "",
        status: "PENDING",
      },
    ]);
  };

  // Update a task.
  const updateTask = (
    index: number,
    field: keyof TrackerTask,
    value: string
  ) => {
    const updated = [...form.tasks];

    updated[index] = {
      ...updated[index],
      [field]: value,
    };

    updateField("tasks", updated);
  };

  // Remove a task.
  const removeTask = (index: number) => {
    updateField(
      "tasks",
      form.tasks.filter((_, taskIndex) => taskIndex !== index)
    );
  };

  // Save draft or submit tracker.
  const saveTracker = async (submit: boolean) => {
    setError("");
    setMessage("");

    if (!today) {
      setError("Today's date is not available. Please try again.");
      return;
    }

    if (!form.daily_summary.trim()) {
      setError("Please enter your daily work summary.");
      return;
    }

    if (form.tasks.some((task) => !task.title.trim())) {
      setError(
        "Please enter a title for every task or remove empty tasks."
      );
      return;
    }

    const hours = Number(form.learning_hours);

    if (!Number.isFinite(hours) || hours < 0 || hours > 24) {
      setError("Learning hours must be between 0 and 24.");
      return;
    }

    const payload = {
      tracking_date: today,
      learning_hours: hours,
      daily_summary: form.daily_summary,
      achievements: form.achievements,
      challenges: form.challenges,
      tomorrow_plan: form.tomorrow_plan,
      tasks: form.tasks.map((task) => ({
        title: task.title.trim(),
        description: task.description ?? "",
        status: task.status,
      })),
    };

    setSaving(true);

    try {
      let currentTracker = tracker;

      // Update existing draft.
      if (currentTracker) {
        if (currentTracker.status !== "DRAFT") {
          throw new Error(
            "This tracker has already been submitted and cannot be edited."
          );
        }

        const updateResponse = await fetch(
          `/api/student-tracker/${currentTracker.id}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          }
        );

        if (!updateResponse.ok) {
          throw new Error(
            await readError(
              updateResponse,
              "Unable to update tracker."
            )
          );
        }

        currentTracker = await updateResponse.json();
        setTracker(currentTracker);
      } else {
        // Create a new tracker.
        const createResponse = await fetch(
          "/api/student-tracker",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          }
        );

        if (!createResponse.ok) {
          throw new Error(
            await readError(
              createResponse,
              "Unable to create tracker."
            )
          );
        }

        currentTracker = await createResponse.json();
        setTracker(currentTracker);
      }

      // Submit after successfully saving.
      if (submit && currentTracker) {
        const submitResponse = await fetch(
          `/api/student-tracker/${currentTracker.id}/submit`,
          {
            method: "POST",
          }
        );

        if (!submitResponse.ok) {
          throw new Error(
            await readError(
              submitResponse,
              "Unable to submit tracker."
            )
          );
        }

        setMessage(
          "Your daily tracker has been submitted successfully."
        );
      } else {
        setMessage("Your daily tracker draft has been saved.");
      }

      await loadTracker();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  const isReadOnly =
    tracker !== null && tracker.status !== "DRAFT";

  // Loading screen.
  if (loading || !today) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-5xl rounded-2xl bg-white p-8 shadow-sm">
          <p className="text-slate-600">
            Loading your daily tracker...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">

        {/* PAGE HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/student/dashboard"
              className="text-sm font-semibold text-blue-700 hover:underline"
            >
              ← Back to Student Dashboard
            </Link>

            <h1 className="mt-3 text-3xl font-bold text-slate-900">
              Daily Student Tracker
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Record your daily learning activities and progress.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
            <p className="text-xs text-slate-500">
              Tracking date
            </p>

            <p className="font-semibold text-slate-800">
              {today}
            </p>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* SUCCESS */}
        {message && (
          <div
            role="status"
            className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {message}
          </div>
        )}

        {/* TRACKER STATUS */}
        {tracker && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-sm font-medium text-slate-600">
              Submission status:
            </span>

            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
              {tracker.status}
            </span>

            {tracker.faculty_feedback && (
              <p className="w-full text-sm text-slate-700">
                <strong>Faculty feedback:</strong>{" "}
                {tracker.faculty_feedback}
              </p>
            )}
          </div>
        )}

        {/* LEARNING SUMMARY */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Learning Summary
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Tell your faculty what you worked on today.
          </p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Learning hours
              </label>

              <input
                type="number"
                min="0"
                max="24"
                step="0.5"
                disabled={isReadOnly}
                value={form.learning_hours}
                onChange={(e) =>
                  updateField("learning_hours", e.target.value)
                }
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Date
              </label>

              <input
                type="date"
                value={today}
                disabled
                className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3"
              />
            </div>
          </div>

          <div className="mt-5 space-y-5">

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Daily Work Summary *
              </label>

              <textarea
                rows={4}
                disabled={isReadOnly}
                value={form.daily_summary}
                onChange={(e) =>
                  updateField("daily_summary", e.target.value)
                }
                placeholder="Describe the work and learning activities you completed today..."
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Achievements
              </label>

              <textarea
                rows={3}
                disabled={isReadOnly}
                value={form.achievements}
                onChange={(e) =>
                  updateField("achievements", e.target.value)
                }
                placeholder="What did you accomplish today?"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Challenges or Difficulties
              </label>

              <textarea
                rows={3}
                disabled={isReadOnly}
                value={form.challenges}
                onChange={(e) =>
                  updateField("challenges", e.target.value)
                }
                placeholder="Mention any problems or difficulties you faced..."
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Tomorrow's Plan
              </label>

              <textarea
                rows={3}
                disabled={isReadOnly}
                value={form.tomorrow_plan}
                onChange={(e) =>
                  updateField("tomorrow_plan", e.target.value)
                }
                placeholder="What do you plan to complete tomorrow?"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>
          </div>
        </section>

        {/* TASKS */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Today's Tasks
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Add the individual tasks you worked on today.
              </p>
            </div>

            {!isReadOnly && (
              <button
                type="button"
                onClick={addTask}
                className="rounded-xl bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
              >
                + Add Task
              </button>
            )}
          </div>

          <div className="mt-5 space-y-4">
            {form.tasks.map((task, index) => (
              <div
                key={task.id ?? index}
                className="rounded-xl border border-slate-200 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-slate-800">
                    Task {index + 1}
                  </h3>

                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => removeTask(index)}
                      className="text-sm font-medium text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input
                    value={task.title}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      updateTask(index, "title", e.target.value)
                    }
                    placeholder="Task title"
                    className="rounded-xl border border-slate-300 px-4 py-3 disabled:bg-slate-100"
                  />

                  <select
                    value={task.status}
                    disabled={isReadOnly}
                    onChange={(e) =>
                      updateTask(index, "status", e.target.value)
                    }
                    className="rounded-xl border border-slate-300 px-4 py-3 disabled:bg-slate-100"
                  >
                    <option value="PENDING">Pending</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </div>

                <textarea
                  rows={2}
                  value={task.description ?? ""}
                  disabled={isReadOnly}
                  onChange={(e) =>
                    updateTask(index, "description", e.target.value)
                  }
                  placeholder="Task description (optional)"
                  className="mt-3 w-full rounded-xl border border-slate-300 px-4 py-3 disabled:bg-slate-100"
                />
              </div>
            ))}
          </div>
        </section>

        {/* ACTIONS */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <div>
            <p className="font-semibold text-slate-800">
              {isReadOnly
                ? "Tracker submitted"
                : "Ready to save your work?"}
            </p>

            <p className="mt-1 text-sm text-slate-500">
              {isReadOnly
                ? "Your tracker is read-only while it is submitted or reviewed."
                : "Save a draft or submit your completed daily tracker to faculty."}
            </p>
          </div>

          {!isReadOnly && (
            <div className="flex flex-wrap gap-3">

              <button
                type="button"
                disabled={saving}
                onClick={() => void saveTracker(false)}
                className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Draft"}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => void saveTracker(true)}
                className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {saving ? "Processing..." : "Submit to Faculty"}
              </button>

            </div>
          )}
        </section>

      </div>
    </main>
  );
}
