
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { WorkSheet } from "xlsx-js-style";
import { UserAvatar } from "@/components/common/UserAvatar";

type TrackerTask = {
  id: string;
  title: string;
  description?: string | null;
  status: "COMPLETED" | "PENDING";
};

type Student = {
  id: string;
  student_code: string;
  roll_number?: string | null;
  full_name: string;
  email: string;
  profile_photo_url?: string | null;
  profile_pic_url?: string | null;
};

type Tracker = {
  id: string;
  student_id: string;
  tracking_date: string;
  learning_hours: number;
  daily_summary?: string | null;
  achievements?: string | null;
  challenges?: string | null;
  tomorrow_plan?: string | null;
  status: "DRAFT" | "SUBMITTED" | "REVIEWED";
  submitted_at?: string | null;
  faculty_feedback?: string | null;
  tasks: TrackerTask[];
};

type Submission = {
  tracker: Tracker;
  student: Student;
};

type SubmissionResponse = {
  items: Submission[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

const initialData: SubmissionResponse = {
  items: [],
  total: 0,
  page: 1,
  page_size: 10,
  total_pages: 0,
};

export default function FacultyTrackerPage() {
  const [data, setData] = useState<SubmissionResponse>(initialData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");
  const [exporting, setExporting] = useState(false);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/student-tracker/faculty/submissions?page=${page}&page_size=10`,
        {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "Unable to load student submissions."
        );
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading submissions."
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  async function exportAllReviews() {
    setExporting(true);
    setError("");
    setSuccess("");

    try {
      const pageSize = 100;
      const firstResponse = await fetch(
        `/api/student-tracker/faculty/history?page=1&page_size=${pageSize}`,
        {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        }
      );
      const firstResult = await firstResponse.json();

      if (!firstResponse.ok) {
        throw new Error(firstResult.detail || "Unable to export student reviews.");
      }

      const exportData = firstResult as SubmissionResponse;
      const allSubmissions: Submission[] = Array.isArray(exportData.items)
        ? [...exportData.items]
        : [];

      const totalPages = Math.max(1, Number(exportData.total_pages || 1));

      for (let currentPage = 2; currentPage <= totalPages; currentPage += 1) {
        const response = await fetch(
          `/api/student-tracker/faculty/history?page=${currentPage}&page_size=${pageSize}`,
          {
            method: "GET",
            cache: "no-store",
            credentials: "same-origin",
          }
        );
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.detail || `Unable to load review page ${currentPage}.`);
        }

        if (Array.isArray(result.items)) {
          allSubmissions.push(...(result.items as Submission[]));
        }
      }

      if (allSubmissions.length === 0) {
        throw new Error("There are no student reviews available to export.");
      }

      const XLSX = await import("xlsx-js-style");
      const workbook = XLSX.utils.book_new();

      const headerStyle = {
        fill: { patternType: "solid", fgColor: { rgb: "17365D" } },
        font: { bold: true, color: { rgb: "FFFFFF" }, sz: 11 },
        alignment: { horizontal: "center", vertical: "center", wrapText: true },
        border: {
          top: { style: "thin", color: { rgb: "D5DFEA" } },
          bottom: { style: "thin", color: { rgb: "D5DFEA" } },
          left: { style: "thin", color: { rgb: "D5DFEA" } },
          right: { style: "thin", color: { rgb: "D5DFEA" } },
        },
      };
      const cellStyle = {
        font: { color: { rgb: "243247" }, sz: 10 },
        alignment: { vertical: "top", wrapText: true },
        border: {
          top: { style: "thin", color: { rgb: "E5EAF2" } },
          bottom: { style: "thin", color: { rgb: "E5EAF2" } },
          left: { style: "thin", color: { rgb: "E5EAF2" } },
          right: { style: "thin", color: { rgb: "E5EAF2" } },
        },
      };

      const formatSheet = (sheet: WorkSheet, headerRow = 0) => {
        const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:A1");
        for (let column = range.s.c; column <= range.e.c; column += 1) {
          const address = XLSX.utils.encode_cell({ r: headerRow, c: column });
          if (sheet[address]) sheet[address].s = headerStyle;
        }
        for (let row = headerRow + 1; row <= range.e.r; row += 1) {
          for (let column = range.s.c; column <= range.e.c; column += 1) {
            const address = XLSX.utils.encode_cell({ r: row, c: column });
            if (sheet[address]) sheet[address].s = cellStyle;
          }
        }
        sheet["!autofilter"] = { ref: XLSX.utils.encode_range(range) };
        sheet["!freeze"] = { xSplit: 0, ySplit: headerRow + 1 };
        sheet["!rows"] = [{ hpt: 30 }];
      };

      const usedSheetNames = new Set<string>();
      const uniqueStudents = Array.from(
        new Map(
          allSubmissions.map((item) => [item.student?.id || item.tracker.student_id, item])
        ).values()
      );
      for (const item of uniqueStudents) {
        const studentName = item.student?.full_name || "Student";
        const roll = item.student?.roll_number || item.student?.student_code || "";
        let baseName = `${studentName}${roll ? ` ${roll}` : ""}`
          .replace(/[\\/?*:[\]]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 31) || "Student";
        let sheetName = baseName;
        let suffix = 2;
        while (usedSheetNames.has(sheetName)) {
          const ending = ` ${suffix++}`;
          sheetName = `${baseName.slice(0, 31 - ending.length)}${ending}`;
        }
        usedSheetNames.add(sheetName);

        const studentRows = [
          ["STUDENT TRACKER REVIEW REPORT"],
          ["Student Name", studentName],
          ["Student Code", item.student?.student_code || "—"],
          ["Roll Number", item.student?.roll_number || "—"],
          ["Email", item.student?.email || "—"],
          [],
          [
            "Tracking Date", "Status", "Submitted At", "Learning Hours",
            "Daily Summary", "Achievements", "Challenges", "Tomorrow's Plan",
            "Faculty Feedback", "Tasks",
          ],
          ...allSubmissions
            .filter((entry) => entry.student?.id === item.student?.id)
            .sort((a, b) =>
              String(a.tracker?.tracking_date || "").localeCompare(
                String(b.tracker?.tracking_date || "")
              )
            )
            .map((entry) => [
              entry.tracker?.tracking_date || "—",
              entry.tracker?.status || "—",
              entry.tracker?.submitted_at || "—",
              Number(entry.tracker?.learning_hours || 0),
              entry.tracker?.daily_summary || "",
              entry.tracker?.achievements || "",
              entry.tracker?.challenges || "",
              entry.tracker?.tomorrow_plan || "",
              entry.tracker?.faculty_feedback || "",
              (entry.tracker?.tasks || [])
                .map((task) => `${task.title} [${task.status}]${task.description ? ` — ${task.description}` : ""}`)
                .join("\n"),
            ]),
        ];

        const studentSheet = XLSX.utils.aoa_to_sheet(studentRows);
        studentSheet["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }];
        studentSheet["!cols"] = [
          { wch: 16 }, { wch: 16 }, { wch: 22 }, { wch: 14 },
          { wch: 42 }, { wch: 36 }, { wch: 36 }, { wch: 36 },
          { wch: 42 }, { wch: 48 },
        ];
        studentSheet["A1"].s = {
          fill: { patternType: "solid", fgColor: { rgb: "102746" } },
          font: { bold: true, color: { rgb: "FFFFFF" }, sz: 16 },
          alignment: { vertical: "center" },
        };
        studentSheet["!rows"] = [{ hpt: 32 }, { hpt: 22 }, { hpt: 22 }, { hpt: 22 }, { hpt: 22 }, { hpt: 8 }, { hpt: 30 }];
        formatSheet(studentSheet, 6);
        for (let row = 1; row <= 4; row += 1) {
          const labelCell = XLSX.utils.encode_cell({ r: row, c: 0 });
          if (studentSheet[labelCell]) {
            studentSheet[labelCell].s = {
              font: { bold: true, color: { rgb: "17365D" } },
              fill: { patternType: "solid", fgColor: { rgb: "EAF1F8" } },
            };
          }
        }
        XLSX.utils.book_append_sheet(workbook, studentSheet, sheetName);
      }

      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `Knowletive_Student_Tracker_Reviews_${today}.xlsx`);
      setSuccess(`Excel report downloaded successfully (${allSubmissions.length} review submission(s)).`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to export student reviews."
      );
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  function openReview(submission: Submission) {
    setSelected(submission);
    setFeedback("");
    setSuccess("");
  }

  async function submitReview() {
    if (!selected) return;

    if (!feedback.trim()) {
      setError("Please enter faculty feedback before submitting.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/student-tracker/${selected.tracker.id}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({
            faculty_feedback: feedback.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Unable to submit review.");
      }

      setSuccess("Review submitted successfully.");
      setSelected(null);
      setFeedback("");
      await loadSubmissions();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while submitting feedback."
      );
    } finally {
      setSaving(false);
    }
  }

  function formatDate(value?: string | null) {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatDateTime(value?: string | null) {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const cardStyle = {
    background: "#ffffff",
    border: "1px solid #e5eaf2",
    borderRadius: "14px",
    padding: "22px",
    boxShadow: "0 3px 12px rgba(16,39,70,0.04)",
  } as const;

  const primaryButton = {
    background: "#174ea6",
    color: "#ffffff",
    border: "none",
    borderRadius: "8px",
    padding: "10px 16px",
    fontWeight: 600,
    cursor: "pointer",
  } as const;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f4f7fc",
        color: "#172b45",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <header
        style={{
          background: "#102746",
          color: "#ffffff",
          padding: "18px 5%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>
            KNOWLETIVE
          </div>
          <div style={{ fontSize: 12, color: "#c6d5e8" }}>
            Student Development Management System
          </div>
        </div>

        <Link
          href="/faculty/dashboard"
          style={{
            color: "#ffffff",
            textDecoration: "none",
            border: "1px solid #6f86a5",
            padding: "9px 14px",
            borderRadius: 8,
            fontSize: 13,
          }}
        >
          ← Faculty Dashboard
        </Link>
      </header>

      <main
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "32px 20px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16,
            marginBottom: 24,
          }}
        >
          <div>
            <h1 style={{ fontSize: 28, margin: 0, fontWeight: 800 }}>
              Student Tracker Reviews
            </h1>
            <p style={{ color: "#64748b", marginTop: 8 }}>
              Review daily learning activities and provide student feedback.
            </p>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              onClick={exportAllReviews}
              disabled={exporting || loading}
              style={{
                ...primaryButton,
                background: exporting || loading ? "#94a3b8" : "#067647",
                cursor: exporting || loading ? "not-allowed" : "pointer",
              }}
            >
              {exporting ? "Preparing Excel..." : "↓ Download Excel"}
            </button>
            <button
              onClick={loadSubmissions}
              disabled={loading || exporting}
              style={primaryButton}
            >
              {loading ? "Refreshing..." : "↻ Refresh"}
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 16,
            marginBottom: 24,
          }}
        >
          <div style={cardStyle}>
            <div style={{ color: "#64748b", fontSize: 13 }}>
              Pending Submissions
            </div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 8 }}>
              {data.total}
            </div>
          </div>

          <div style={cardStyle}>
            <div style={{ color: "#64748b", fontSize: 13 }}>
              Current Page
            </div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 8 }}>
              {data.total_pages ? `${page}/${data.total_pages}` : "0"}
            </div>
          </div>

          <div style={cardStyle}>
            <div style={{ color: "#64748b", fontSize: 13 }}>
              Records Displayed
            </div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 8 }}>
              {data.items.length}
            </div>
          </div>
        </div>

        {error && (
          <div
            style={{
              background: "#fff1f0",
              border: "1px solid #fecaca",
              color: "#b42318",
              padding: 14,
              borderRadius: 9,
              marginBottom: 18,
            }}
          >
            {error}
          </div>
        )}

        {success && (
          <div
            style={{
              background: "#ecfdf3",
              border: "1px solid #abefc6",
              color: "#067647",
              padding: 14,
              borderRadius: 9,
              marginBottom: 18,
            }}
          >
            {success}
          </div>
        )}

        <section style={cardStyle}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
              marginBottom: 20,
            }}
          >
            <h2 style={{ fontSize: 19, margin: 0 }}>
              Submitted Daily Trackers
            </h2>
            <span style={{ fontSize: 13, color: "#64748b" }}>
              Showing {data.items.length} of {data.total} submissions
            </span>
          </div>

          {loading ? (
            <div style={{ padding: 35, textAlign: "center", color: "#64748b" }}>
              Loading student submissions...
            </div>
          ) : data.items.length === 0 ? (
            <div
              style={{
                padding: 40,
                textAlign: "center",
                background: "#f8fafc",
                borderRadius: 10,
              }}
            >
              <div style={{ fontSize: 38, marginBottom: 10 }}>📋</div>
              <h3 style={{ margin: 0 }}>No pending submissions</h3>
              <p style={{ color: "#64748b", fontSize: 14 }}>
                Student submissions assigned to you will appear here.
              </p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  minWidth: 750,
                  textAlign: "left",
                }}
              >
                <thead>
                  <tr style={{ background: "#f1f5f9" }}>
                    {[
                      "Student",
                      "Student Code",
                      "Tracking Date",
                      "Learning Hours",
                      "Tasks",
                      "Submitted At",
                      "Action",
                    ].map((heading) => (
                      <th
                        key={heading}
                        style={{
                          padding: 13,
                          fontSize: 12,
                          color: "#475569",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {data.items.map((item) => (
                    <tr
                      key={item.tracker.id}
                      style={{ borderBottom: "1px solid #e5eaf2" }}
                    >
                      <td style={{ padding: 13 }}>
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            src={item.student.profile_pic_url ?? item.student.profile_photo_url}
                            name={item.student.full_name}
                            size="sm"
                            fallbackClassName="bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white"
                          />
                          <div>
                            <div style={{ fontWeight: 700 }}>
                              {item.student.full_name}
                            </div>
                            <div style={{ fontSize: 12, color: "#64748b" }}>
                              {item.student.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: 13 }}>
                        {item.student.student_code}
                      </td>

                      <td style={{ padding: 13 }}>
                        {formatDate(item.tracker.tracking_date)}
                      </td>

                      <td style={{ padding: 13 }}>
                        {Number(item.tracker.learning_hours || 0).toFixed(2)} hrs
                      </td>

                      <td style={{ padding: 13 }}>
                        {item.tracker.tasks?.length || 0}
                      </td>

                      <td style={{ padding: 13 }}>
                        {formatDateTime(item.tracker.submitted_at)}
                      </td>

                      <td style={{ padding: 13 }}>
                        <button
                          onClick={() => openReview(item)}
                          style={primaryButton}
                        >
                          View & Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: 12,
              marginTop: 22,
            }}
          >
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => current - 1)}
              style={{
                ...primaryButton,
                background: page <= 1 ? "#cbd5e1" : "#174ea6",
                cursor: page <= 1 ? "not-allowed" : "pointer",
              }}
            >
              Previous
            </button>

            <span style={{ fontSize: 13, color: "#64748b" }}>
              Page {page} of {data.total_pages || 1}
            </span>

            <button
              disabled={page >= data.total_pages || loading}
              onClick={() => setPage((current) => current + 1)}
              style={{
                ...primaryButton,
                background:
                  page >= data.total_pages ? "#cbd5e1" : "#174ea6",
                cursor:
                  page >= data.total_pages ? "not-allowed" : "pointer",
              }}
            >
              Next
            </button>
          </div>
        </section>

        {selected && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(10,25,45,0.65)",
              zIndex: 50,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              padding: 16,
              overflowY: "auto",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: 16,
                width: "100%",
                maxWidth: 760,
                maxHeight: "92vh",
                overflowY: "auto",
                padding: 26,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  alignItems: "center",
                }}
              >
                <h2 style={{ margin: 0, fontSize: 22 }}>
                  Review Student Tracker
                </h2>
                <button
                  onClick={() => setSelected(null)}
                  style={{
                    border: "none",
                    background: "#f1f5f9",
                    borderRadius: 8,
                    padding: "8px 12px",
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>

              <div
                style={{
                  marginTop: 20,
                  padding: 16,
                  background: "#f4f7fc",
                  borderRadius: 10,
                }}
              >
                <h3 style={{ marginTop: 0 }}>
                  {selected.student.full_name}
                </h3>
                <p style={{ margin: "5px 0", color: "#64748b" }}>
                  {selected.student.email}
                </p>
                <p style={{ margin: "5px 0", color: "#64748b" }}>
                  Student Code: {selected.student.student_code}
                  {selected.student.roll_number
                    ? ` | Roll No: ${selected.student.roll_number}`
                    : ""}
                </p>
                <p style={{ margin: "5px 0", color: "#64748b" }}>
                  Tracking Date: {formatDate(selected.tracker.tracking_date)}
                  {" | "}
                  Learning Hours: {selected.tracker.learning_hours}
                </p>
              </div>

              {[
                ["Daily Summary", selected.tracker.daily_summary],
                ["Achievements", selected.tracker.achievements],
                ["Challenges", selected.tracker.challenges],
                ["Tomorrow's Plan", selected.tracker.tomorrow_plan],
              ].map(([heading, content]) => (
                <div key={heading} style={{ marginTop: 20 }}>
                  <h3 style={{ fontSize: 15, marginBottom: 7 }}>
                    {heading}
                  </h3>
                  <div
                    style={{
                      padding: 13,
                      background: "#f8fafc",
                      borderRadius: 8,
                      color: "#475569",
                      whiteSpace: "pre-wrap",
                      minHeight: 42,
                    }}
                  >
                    {content || "Not provided"}
                  </div>
                </div>
              ))}

              <div style={{ marginTop: 20 }}>
                <h3 style={{ fontSize: 15 }}>Daily Tasks</h3>

                {selected.tracker.tasks?.length ? (
                  selected.tracker.tasks.map((task) => (
                    <div
                      key={task.id}
                      style={{
                        padding: 12,
                        border: "1px solid #e5eaf2",
                        borderRadius: 8,
                        marginBottom: 9,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 10,
                          flexWrap: "wrap",
                        }}
                      >
                        <strong>{task.title}</strong>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color:
                              task.status === "COMPLETED"
                                ? "#067647"
                                : "#b54708",
                          }}
                        >
                          {task.status}
                        </span>
                      </div>
                      {task.description && (
                        <p
                          style={{
                            marginBottom: 0,
                            color: "#64748b",
                            fontSize: 13,
                          }}
                        >
                          {task.description}
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <p style={{ color: "#64748b" }}>No tasks added.</p>
                )}
              </div>

              <div style={{ marginTop: 24 }}>
                <label
                  htmlFor="faculty-feedback"
                  style={{
                    display: "block",
                    fontWeight: 700,
                    marginBottom: 9,
                  }}
                >
                  Faculty Feedback *
                </label>

                <textarea
                  id="faculty-feedback"
                  value={feedback}
                  onChange={(event) => setFeedback(event.target.value)}
                  placeholder="Enter your feedback for this student..."
                  rows={5}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    border: "1px solid #cbd5e1",
                    borderRadius: 9,
                    padding: 13,
                    fontSize: 14,
                    resize: "vertical",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginTop: 18,
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={() => setSelected(null)}
                  style={{
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    borderRadius: 8,
                    padding: "10px 16px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>

                <button
                  onClick={submitReview}
                  disabled={saving || !feedback.trim()}
                  style={{
                    ...primaryButton,
                    opacity: saving || !feedback.trim() ? 0.6 : 1,
                  }}
                >
                  {saving ? "Submitting..." : "Submit Review"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
