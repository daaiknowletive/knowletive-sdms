"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/common/UserAvatar";

type StudentUser = {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  is_verified: boolean;
};

type Student = {
  id: string;
  user_id: string;
  student_code: string;
  roll_number: string | null;
  phone: string | null;
  date_of_birth: string | null;
  admission_date: string | null;
  status: string;
  profile_photo_url: string | null;
  profile_pic_url?: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  created_at: string;
  updated_at: string;
  user: StudentUser;
};

type StudentResponse = {
  items: Student[];
  total: number;
  offset: number;
  limit: number;
};

type AvailableUser = StudentUser;

type AvailableUsersResponse = {
  items: AvailableUser[];
  total: number;
  offset: number;
  limit: number;
};

type Course = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
};

type AcademicYear = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
};

type Batch = {
  id: string;
  course_id: string;
  academic_year_id: string;
  name: string;
  code: string | null;
  capacity: number | null;
  is_active: boolean;
};

type Enrollment = {
  id: string;
  student_id: string;
  academic_year_id: string;
  batch_id: string;
  enrollment_date: string;
  start_date: string | null;
  end_date: string | null;
  status: string;
  remarks: string | null;
  created_at: string;
};

type EnrollmentResponse = {
  items: Enrollment[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

const ENROLLMENT_PAGE_SIZE = 10;

const initialEnrollmentForm = {
  student_id: "",
  academic_year_id: "",
  course_id: "",
  batch_id: "",
  enrollment_date: new Date().toISOString().slice(0, 10),
  start_date: "",
  end_date: "",
  status: "ACTIVE",
  remarks: "",
};

const PAGE_SIZE = 10;

const initialCreateForm = {
  user_id: "",
  student_code: "",
  roll_number: "",
  phone: "",
  date_of_birth: "",
  admission_date: "",
  status: "ACTIVE",
  profile_photo_url: "",
  address: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
};

const initialEditForm = {
  roll_number: "",
  phone: "",
  date_of_birth: "",
  admission_date: "",
  status: "ACTIVE",
  profile_photo_url: "",
  address: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
};

type StudentFormValues = typeof initialEditForm;
type StudentFormField = keyof StudentFormValues;

function renderStudentFields({
  values,
  onChange,
  inputClass,
  includeStatus = false,
}: {
  values: StudentFormValues;
  onChange: (field: StudentFormField, value: string) => void;
  inputClass: string;
  includeStatus?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold text-slate-700">
        Roll number
        <input
          value={values.roll_number}
          maxLength={50}
          onChange={(e) => onChange("roll_number", e.target.value)}
          className={inputClass}
          placeholder="Enter roll number"
        />
      </label>

      <label className="text-sm font-semibold text-slate-700">
        Phone number
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={values.phone}
          maxLength={10}
          onChange={(e) =>
            onChange("phone", e.target.value.replace(/\D/g, "").slice(0, 10))
          }
          className={inputClass}
          placeholder="10-digit mobile number"
        />
      </label>

      <label className="text-sm font-semibold text-slate-700">
        Date of birth
        <input
          type="date"
          value={values.date_of_birth}
          onChange={(e) => onChange("date_of_birth", e.target.value)}
          className={inputClass}
        />
      </label>

      <label className="text-sm font-semibold text-slate-700">
        Admission date
        <input
          type="date"
          value={values.admission_date}
          onChange={(e) => onChange("admission_date", e.target.value)}
          className={inputClass}
        />
      </label>

      {includeStatus && (
        <label className="text-sm font-semibold text-slate-700">
          Profile status
          <select
            value={values.status}
            onChange={(e) => onChange("status", e.target.value)}
            className={inputClass}
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="COMPLETED">Completed</option>
            <option value="ON_HOLD">On Hold</option>
          </select>
        </label>
      )}

      <label className="text-sm font-semibold text-slate-700">
        Profile photo URL
        <input
          type="url"
          maxLength={500}
          value={values.profile_photo_url}
          onChange={(e) => onChange("profile_photo_url", e.target.value)}
          className={inputClass}
          placeholder="https://..."
        />
      </label>

      <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
        Address
        <textarea
          rows={2}
          value={values.address}
          onChange={(e) => onChange("address", e.target.value)}
          className={inputClass}
          placeholder="Enter address"
        />
      </label>

      <label className="text-sm font-semibold text-slate-700">
        Emergency contact name
        <input
          maxLength={150}
          value={values.emergency_contact_name}
          onChange={(e) => onChange("emergency_contact_name", e.target.value)}
          className={inputClass}
          placeholder="Contact person"
        />
      </label>

      <label className="text-sm font-semibold text-slate-700">
        Emergency contact phone
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          value={values.emergency_contact_phone}
          onChange={(e) =>
            onChange(
              "emergency_contact_phone",
              e.target.value.replace(/\D/g, "").slice(0, 10)
            )
          }
          className={inputClass}
          placeholder="10-digit contact number"
        />
      </label>
    </div>
  );
}

function isValidIndianMobileNumber(value: string) {
  return value === "" || /^[6-9]\d{9}$/.test(value);
}


export default function StudentManagementPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [availableUsers, setAvailableUsers] = useState<AvailableUser[]>([]);

  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [verifyingAccount, setVerifyingAccount] = useState(false);
  const [verificationError, setVerificationError] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);

  const [createForm, setCreateForm] = useState(initialCreateForm);
  const [editForm, setEditForm] = useState(initialEditForm);

  const [availableSearch, setAvailableSearch] = useState("");

  const [activeTab, setActiveTab] = useState<"profiles" | "enrollments">("profiles");
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [enrollmentTotal, setEnrollmentTotal] = useState(0);
  const [enrollmentPage, setEnrollmentPage] = useState(1);
  const [enrollmentLoading, setEnrollmentLoading] = useState(false);
  const [enrollmentSaving, setEnrollmentSaving] = useState(false);
  const [enrollmentError, setEnrollmentError] = useState("");
  const [enrollmentSuccess, setEnrollmentSuccess] = useState("");
  const [showEnrollmentForm, setShowEnrollmentForm] = useState(false);
  const [editingEnrollment, setEditingEnrollment] = useState<Enrollment | null>(null);
  const [viewingEnrollment, setViewingEnrollment] = useState<Enrollment | null>(null);
  const [enrollmentForm, setEnrollmentForm] = useState(initialEnrollmentForm);
  const [enrollmentStatusFilter, setEnrollmentStatusFilter] = useState("all");
  const [enrollmentStudentFilter, setEnrollmentStudentFilter] = useState("all");
  const [enrollmentStudents, setEnrollmentStudents] = useState<Student[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [referencesLoading, setReferencesLoading] = useState(false);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  const activeOnPage = students.filter(
    (student) => student.status.toUpperCase() === "ACTIVE"
  ).length;

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100";

  const buttonClass =
    "rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100";

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        offset: String(offset),
        limit: String(PAGE_SIZE),
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await fetch(
        `/api/admin/students?${params.toString()}`,
        { cache: "no-store" }
      );

      const data: StudentResponse = await response.json();

      if (!response.ok) {
        throw new Error(
          (data as unknown as { detail?: string }).detail ||
            "Unable to load students."
        );
      }

      setStudents(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load students."
      );
    } finally {
      setLoading(false);
    }
  }, [offset, search]);

  const loadAvailableUsers = useCallback(async (searchTerm = "") => {
    setLoadingUsers(true);
    setError("");

    try {
      const params = new URLSearchParams({
        offset: "0",
        limit: "100",
      });

      if (searchTerm.trim()) {
        params.set("search", searchTerm.trim());
      }

      const response = await fetch(
        `/api/admin/students/available-users?${params.toString()}`,
        { cache: "no-store" }
      );

      const data: AvailableUsersResponse = await response.json();

      if (!response.ok) {
        throw new Error(
          (data as unknown as { detail?: string }).detail ||
            "Unable to load available student accounts."
        );
      }

      setAvailableUsers(data.items || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load available accounts."
      );
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadStudents();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadStudents]);

  useEffect(() => {
    if (!showCreate) return;

    const timer = window.setTimeout(() => {
      loadAvailableUsers(availableSearch);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [showCreate, availableSearch, loadAvailableUsers]);

  function showMessage(message: string) {
    setSuccess(message);
    setError("");

    window.setTimeout(() => {
      setSuccess("");
    }, 3500);
  }

  function openCreate() {
    setCreateForm(initialCreateForm);
    setAvailableSearch("");
    setError("");
    setShowCreate(true);
  }

  async function createStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !isValidIndianMobileNumber(createForm.phone) ||
      !isValidIndianMobileNumber(createForm.emergency_contact_phone)
    ) {
      setError("Enter a valid 10-digit Indian mobile number (starting with 6–9).");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...createForm,
        roll_number: createForm.roll_number || null,
        phone: createForm.phone || null,
        date_of_birth: createForm.date_of_birth || null,
        admission_date: createForm.admission_date || null,
        profile_photo_url: createForm.profile_photo_url || null,
        address: createForm.address || null,
        emergency_contact_name:
          createForm.emergency_contact_name || null,
        emergency_contact_phone:
          createForm.emergency_contact_phone || null,
      };

      const response = await fetch("/api/admin/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to create student profile.");
      }

      setShowCreate(false);
      setCreateForm(initialCreateForm);
      setAvailableUsers((previous) =>
        previous.filter((user) => user.id !== payload.user_id)
      );
      setOffset(0);

      showMessage("Student profile created successfully.");
      await loadStudents();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create student profile."
      );
    } finally {
      setSaving(false);
    }
  }

  function openEdit(student: Student) {
    setEditingStudent(student);

    setEditForm({
      roll_number: student.roll_number || "",
      phone: student.phone || "",
      date_of_birth: student.date_of_birth || "",
      admission_date: student.admission_date || "",
      status: student.status,
      profile_photo_url: student.profile_photo_url || "",
      address: student.address || "",
      emergency_contact_name: student.emergency_contact_name || "",
      emergency_contact_phone: student.emergency_contact_phone || "",
    });

    setError("");
  }

  async function updateStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingStudent) return;

    if (
      !isValidIndianMobileNumber(editForm.phone) ||
      !isValidIndianMobileNumber(editForm.emergency_contact_phone)
    ) {
      setError("Enter a valid 10-digit Indian mobile number (starting with 6–9).");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...editForm,
        roll_number: editForm.roll_number || null,
        phone: editForm.phone || null,
        date_of_birth: editForm.date_of_birth || null,
        admission_date: editForm.admission_date || null,
        profile_photo_url: editForm.profile_photo_url || null,
        address: editForm.address || null,
        emergency_contact_name:
          editForm.emergency_contact_name || null,
        emergency_contact_phone:
          editForm.emergency_contact_phone || null,
      };

      const response = await fetch(
        `/api/admin/students/${encodeURIComponent(editingStudent.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to update student.");
      }

      setEditingStudent(null);
      showMessage("Student profile updated successfully.");

      await loadStudents();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update student."
      );
    } finally {
      setSaving(false);
    }
  }


  async function verifyStudentAccount() {
    if (!viewingStudent?.user?.id || viewingStudent.user.is_verified) {
      return;
    }

    setVerifyingAccount(true);
    setVerificationError("");

    try {
      const response = await fetch(
        `/api/admin/users/${encodeURIComponent(viewingStudent.user.id)}/verify`,
        {
          method: "PATCH",
          cache: "no-store",
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to verify this student account."
        );
      }

      setViewingStudent((current) =>
        current
          ? {
              ...current,
              user: {
                ...current.user,
                is_verified: true,
              },
            }
          : current
      );

      setStudents((current) =>
        current.map((student) =>
          student.id === viewingStudent.id
            ? {
                ...student,
                user: {
                  ...student.user,
                  is_verified: true,
                },
              }
            : student
        )
      );

      showMessage("Student account verified successfully.");
    } catch (err) {
      setVerificationError(
        err instanceof Error
          ? err.message
          : "Unable to verify this student account."
      );
    } finally {
      setVerifyingAccount(false);
    }
  }

  const loadEnrollmentReferences = useCallback(async () => {
    setReferencesLoading(true);
    setEnrollmentError("");
    try {
      const [studentResponse, courseResponse, yearResponse, batchResponse] =
        await Promise.all([
          fetch("/api/admin/students?offset=0&limit=100", { cache: "no-store" }),
          fetch("/api/admin/courses?offset=0&limit=100", { cache: "no-store" }),
          fetch("/api/admin/academic-years?page=1&page_size=100", { cache: "no-store" }),
          fetch("/api/admin/batches?page=1&page_size=100", { cache: "no-store" }),
        ]);

      const [studentData, courseData, yearData, batchData] = await Promise.all([
        studentResponse.json(),
        courseResponse.json(),
        yearResponse.json(),
        batchResponse.json(),
      ]);

      if (!studentResponse.ok) throw new Error(studentData.detail || "Unable to load students.");
      if (!courseResponse.ok) throw new Error(courseData.detail || "Unable to load courses.");
      if (!yearResponse.ok) throw new Error(yearData.detail || "Unable to load academic years.");
      if (!batchResponse.ok) throw new Error(batchData.detail || "Unable to load batches.");

      setEnrollmentStudents(studentData.items || []);
      setCourses((courseData.items || []).filter((item: Course) => item.is_active));
      setAcademicYears(yearData.items || []);
      setBatches((batchData.items || []).filter((item: Batch) => item.is_active));
    } catch (err) {
      setEnrollmentError(err instanceof Error ? err.message : "Unable to load enrollment reference data.");
    } finally {
      setReferencesLoading(false);
    }
  }, []);

  const loadEnrollments = useCallback(async () => {
    setEnrollmentLoading(true);
    setEnrollmentError("");
    try {
      const params = new URLSearchParams({
        page: String(enrollmentPage),
        page_size: String(ENROLLMENT_PAGE_SIZE),
      });
      if (enrollmentStatusFilter !== "all") params.set("enrollment_status", enrollmentStatusFilter);
      if (enrollmentStudentFilter !== "all") params.set("student_id", enrollmentStudentFilter);

      const response = await fetch(`/api/admin/students/enrollments?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load enrollments.");

      const result = data as EnrollmentResponse;
      setEnrollments(result.items || []);
      setEnrollmentTotal(result.total || 0);
    } catch (err) {
      setEnrollmentError(err instanceof Error ? err.message : "Unable to load enrollments.");
    } finally {
      setEnrollmentLoading(false);
    }
  }, [enrollmentPage, enrollmentStatusFilter, enrollmentStudentFilter]);

  useEffect(() => {
    if (activeTab !== "enrollments") return;
    loadEnrollmentReferences();
  }, [activeTab, loadEnrollmentReferences]);

  useEffect(() => {
    if (activeTab !== "enrollments") return;
    const timer = window.setTimeout(() => loadEnrollments(), 200);
    return () => window.clearTimeout(timer);
  }, [activeTab, loadEnrollments]);

  function showEnrollmentMessage(message: string) {
    setEnrollmentSuccess(message);
    setEnrollmentError("");
    window.setTimeout(() => setEnrollmentSuccess(""), 3500);
  }

  function openCreateEnrollment() {
    setEditingEnrollment(null);
    setEnrollmentForm({
      ...initialEnrollmentForm,
      enrollment_date: new Date().toISOString().slice(0, 10),
    });
    setEnrollmentError("");
    setShowEnrollmentForm(true);
  }

  function openEditEnrollment(enrollment: Enrollment) {
    const batch = batches.find((item) => item.id === enrollment.batch_id);
    setEditingEnrollment(enrollment);
    setEnrollmentForm({
      student_id: enrollment.student_id,
      academic_year_id: enrollment.academic_year_id,
      course_id: batch?.course_id || "",
      batch_id: enrollment.batch_id,
      enrollment_date: enrollment.enrollment_date,
      start_date: enrollment.start_date || "",
      end_date: enrollment.end_date || "",
      status: enrollment.status,
      remarks: enrollment.remarks || "",
    });
    setEnrollmentError("");
    setShowEnrollmentForm(true);
  }

  async function saveEnrollment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollmentForm.student_id || !enrollmentForm.academic_year_id ||
        !enrollmentForm.batch_id || !enrollmentForm.enrollment_date) {
      setEnrollmentError("Student, academic year, batch and enrollment date are required.");
      return;
    }
    if (enrollmentForm.start_date && enrollmentForm.end_date &&
        enrollmentForm.end_date < enrollmentForm.start_date) {
      setEnrollmentError("End date cannot be earlier than start date.");
      return;
    }

    const selectedBatch = batches.find((item) => item.id === enrollmentForm.batch_id);
    if (!editingEnrollment && (!selectedBatch ||
        selectedBatch.course_id !== enrollmentForm.course_id ||
        selectedBatch.academic_year_id !== enrollmentForm.academic_year_id)) {
      setEnrollmentError("Select a batch that belongs to the chosen course and academic year.");
      return;
    }

    setEnrollmentSaving(true);
    setEnrollmentError("");
    try {
      const payload = editingEnrollment
        ? {
            enrollment_date: enrollmentForm.enrollment_date,
            start_date: enrollmentForm.start_date || null,
            end_date: enrollmentForm.end_date || null,
            status: enrollmentForm.status,
            remarks: enrollmentForm.remarks.trim() || null,
          }
        : {
            student_id: enrollmentForm.student_id,
            academic_year_id: enrollmentForm.academic_year_id,
            batch_id: enrollmentForm.batch_id,
            enrollment_date: enrollmentForm.enrollment_date,
            start_date: enrollmentForm.start_date || null,
            end_date: enrollmentForm.end_date || null,
            status: enrollmentForm.status,
            remarks: enrollmentForm.remarks.trim() || null,
          };

      const response = await fetch(
        editingEnrollment
          ? `/api/admin/students/enrollments/${editingEnrollment.id}`
          : "/api/admin/students/enrollments",
        {
          method: editingEnrollment ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save enrollment.");

      setShowEnrollmentForm(false);
      setEditingEnrollment(null);
      setEnrollmentPage(1);
      showEnrollmentMessage(editingEnrollment ? "Enrollment updated successfully." : "Student enrolled successfully.");
      if (enrollmentPage === 1) await loadEnrollments();
    } catch (err) {
      setEnrollmentError(err instanceof Error ? err.message : "Unable to save enrollment.");
    } finally {
      setEnrollmentSaving(false);
    }
  }

  function enrollmentStudentName(studentId: string) {
    const student = enrollmentStudents.find((item) => item.id === studentId);
    return student ? `${student.user?.full_name || "Unknown"} (${student.student_code})` : "Student record unavailable";
  }

  function enrollmentBatchName(batchId: string) {
    const batch = batches.find((item) => item.id === batchId);
    if (!batch) return "Batch unavailable";
    const course = courses.find((item) => item.id === batch.course_id);
    return `${batch.name}${batch.code ? ` (${batch.code})` : ""}${course ? ` · ${course.name}` : ""}`;
  }

  function enrollmentYearName(yearId: string) {
    return academicYears.find((item) => item.id === yearId)?.name || "Academic year unavailable";
  }

  function StatusBadge({ status }: { status: string }) {
    const key = status.toUpperCase();
    const tone =
      key === "ACTIVE"
        ? { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" }
        : key === "COMPLETED"
          ? { pill: "bg-blue-50 text-blue-700 ring-blue-200", dot: "bg-blue-500" }
          : key === "ON_HOLD"
            ? { pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" }
            : { pill: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" };

    return (
      <span
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${tone.pill}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
        {status}
      </span>
    );
  }

  return (
    <main className="min-h-screen bg-[#f3f6fc] bg-[radial-gradient(60rem_30rem_at_90%_-10%,rgba(59,130,246,0.10),transparent),radial-gradient(50rem_30rem_at_0%_35%,rgba(56,189,248,0.07),transparent)] antialiased">
      <style>{`
        @keyframes k-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes k-fade{from{opacity:0}to{opacity:1}}
        @keyframes k-pop{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}
        .k-rise{animation:k-rise .65s cubic-bezier(.22,1,.36,1) both}
        .k-fade{animation:k-fade .2s ease-out both}
        .k-pop{animation:k-pop .3s cubic-bezier(.22,1,.36,1) both}
        @media (prefers-reduced-motion:reduce){.k-rise,.k-fade,.k-pop{animation:none}}
        a:focus-visible,button:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}
      `}</style>
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              Knowletive SDMS
            </p>

            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              Student Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage student profiles and linked user accounts.
            </p>
          </div>

          <Link
            href="/super-admin/dashboard"
            className={`${buttonClass} border border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}
          >
            ← Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8">
        {/* STATISTICS */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              label: "Total student profiles",
              value: total,
              bar: "from-blue-500 to-blue-600",
              chip: "bg-blue-50 text-blue-600 ring-blue-100",
              icon: (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              ),
            },
            {
              label: "Active on this page",
              value: activeOnPage,
              bar: "from-emerald-400 to-emerald-600",
              chip: "bg-emerald-50 text-emerald-600 ring-emerald-100",
              icon: (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="m8.5 12.5 2.5 2.5 4.5-5" />
                </svg>
              ),
            },
            {
              label: "Inactive on this page",
              value: students.length - activeOnPage,
              bar: "from-slate-300 to-slate-500",
              chip: "bg-slate-100 text-slate-600 ring-slate-200",
              icon: (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M10 9v6M14 9v6" />
                </svg>
              ),
            },
          ].map((stat, i) => (
            <div
              key={stat.label}
              style={{ animationDelay: `${i * 70}ms` }}
              className="k-rise group relative overflow-hidden rounded-2xl border border-slate-200/60 bg-white p-5 shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(30,64,140,0.35)]"
            >
              <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.bar}`} />
              <div aria-hidden="true" className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 blur-2xl transition-opacity duration-300 group-hover:opacity-25 ${stat.bar}`} />
              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-500">{stat.label}</p>
                <div className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition group-hover:scale-110 ${stat.chip}`}>
                  {stat.icon}
                </div>
              </div>
              <p className="relative mt-4 text-3xl font-bold tracking-tight text-slate-900">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* ALERTS */}
        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm k-fade">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 shadow-sm k-fade">
            {success}
          </div>
        )}

        {/* MANAGEMENT TABS */}
        <div className="mb-6 inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/70 bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => { setActiveTab("profiles"); setError(""); }}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "profiles" ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Student Profiles
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab("enrollments"); setEnrollmentError(""); }}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "enrollments" ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Enrollments
          </button>
        </div>

        {activeTab === "profiles" && (
          <>
            {/* STUDENT TABLE */}
            <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">All Students</h2>
              <p className="mt-1 text-sm text-slate-500">
                Search and manage registered student profiles.
              </p>
            </div>

            <button
              onClick={openCreate}
              className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
            >
              + Add Student
            </button>
          </div>

          <div className="border-b border-slate-100 p-5">
            <div className="relative sm:max-w-xl">
              <svg aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
              placeholder="Search by name, email, student code or roll number..."
              className={`${inputClass} mt-0 pl-10`}
            />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                <tr>
                  <th className="px-5 py-4">Student</th>
                  <th className="px-5 py-4">Student code</th>
                  <th className="px-5 py-4">Roll number</th>
                  <th className="px-5 py-4">Phone</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-slate-500"
                    >
                      Loading students...
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-slate-500"
                    >
                      No student profiles found.
                    </td>
                  </tr>
                ) : (
                  students.map((student) => (
                    <tr key={student.id} className="transition hover:bg-blue-50/40">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            src={student.profile_pic_url ?? student.profile_photo_url}
                            name={student.user?.full_name || "?"}
                            sizeClass="h-10 w-10"
                            className="shadow-md shadow-blue-600/25 ring-2 ring-blue-100"
                            fallbackClassName="bg-gradient-to-br from-blue-500 to-blue-700 text-sm font-bold text-white shadow-md shadow-blue-600/25 ring-2 ring-blue-100"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {student.user?.full_name || "Unknown user"}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {student.user?.email || "No email"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 font-medium text-slate-700">
                        {student.student_code}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {student.roll_number || "—"}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {student.phone || "—"}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={student.status} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setViewingStudent(student)}
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            View
                          </button>

                          <button
                            onClick={() => openEdit(student)}
                            className="rounded-md border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          <div className="flex flex-col justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-500">
              Page {currentPage} of {totalPages} · {total} students
            </p>

            <div className="flex gap-2">
              <button
                disabled={offset === 0 || loading}
                onClick={() =>
                  setOffset(Math.max(0, offset - PAGE_SIZE))
                }
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Previous
              </button>

              <button
                disabled={offset + PAGE_SIZE >= total || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Next
              </button>
            </div>
          </div>
            </section>
          </>
        )}

        {activeTab === "enrollments" && (
          <section className="k-rise overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-[0_1px_2px_rgba(15,28,51,0.04),0_12px_32px_-16px_rgba(30,64,140,0.16)]">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-bold text-slate-900">Student Enrollments</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enroll existing student profiles into an active batch.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateEnrollment}
                disabled={referencesLoading || enrollmentStudents.length === 0 || courses.length === 0 || academicYears.length === 0}
                className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
              >
                + New Enrollment
              </button>
            </div>

            {enrollmentError && (
              <div className="mx-5 mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {enrollmentError}
              </div>
            )}
            {enrollmentSuccess && (
              <div className="mx-5 mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                {enrollmentSuccess}
              </div>
            )}

            <div className="grid gap-3 border-b border-slate-200 p-5 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Filter by student
                <select
                  value={enrollmentStudentFilter}
                  onChange={(e) => { setEnrollmentStudentFilter(e.target.value); setEnrollmentPage(1); }}
                  className={inputClass}
                >
                  <option value="all">All students</option>
                  {enrollmentStudents.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.user?.full_name || "Unknown"} · {student.student_code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Filter by enrollment status
                <select
                  value={enrollmentStatusFilter}
                  onChange={(e) => { setEnrollmentStatusFilter(e.target.value); setEnrollmentPage(1); }}
                  className={inputClass}
                >
                  <option value="all">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="WITHDRAWN">Withdrawn</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </label>
            </div>

            {referencesLoading ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">Loading enrollment reference data...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                    <tr>
                      <th className="px-5 py-4">Student</th>
                      <th className="px-5 py-4">Academic year</th>
                      <th className="px-5 py-4">Batch / course</th>
                      <th className="px-5 py-4">Enrollment date</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {enrollmentLoading ? (
                      <tr><td colSpan={6} className="px-5 py-12 text-center text-slate-500">Loading enrollments...</td></tr>
                    ) : enrollments.length === 0 ? (
                      <tr><td colSpan={6} className="px-5 py-12 text-center text-slate-500">No enrollments found. Use “New Enrollment” to enroll a student.</td></tr>
                    ) : (
                      enrollments.map((enrollment) => (
                        <tr key={enrollment.id} className="transition hover:bg-blue-50/40">
                          <td className="px-5 py-4 font-semibold text-slate-800">{enrollmentStudentName(enrollment.student_id)}</td>
                          <td className="px-5 py-4 text-slate-600">{enrollmentYearName(enrollment.academic_year_id)}</td>
                          <td className="px-5 py-4 text-slate-600">{enrollmentBatchName(enrollment.batch_id)}</td>
                          <td className="px-5 py-4 text-slate-600">{enrollment.enrollment_date}</td>
                          <td className="px-5 py-4"><StatusBadge status={enrollment.status} /></td>
                          <td className="px-5 py-4">
                            <div className="flex justify-end gap-2">
                              <button type="button" onClick={() => setViewingEnrollment(enrollment)} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">View</button>
                              <button type="button" onClick={() => openEditEnrollment(enrollment)} className="rounded-md border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">Edit</button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-col justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-sm text-slate-500">
                Page {enrollmentPage} of {Math.max(1, Math.ceil(enrollmentTotal / ENROLLMENT_PAGE_SIZE))} · {enrollmentTotal} enrollments
              </p>
              <div className="flex gap-2">
                <button type="button" disabled={enrollmentPage <= 1 || enrollmentLoading} onClick={() => setEnrollmentPage((p) => Math.max(1, p - 1))} className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}>Previous</button>
                <button type="button" disabled={enrollmentPage >= Math.max(1, Math.ceil(enrollmentTotal / ENROLLMENT_PAGE_SIZE)) || enrollmentLoading} onClick={() => setEnrollmentPage((p) => p + 1)} className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}>Next</button>
              </div>
            </div>
          </section>
        )}

        {showEnrollmentForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
            <form onSubmit={saveEnrollment} className="my-8 w-full max-w-3xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">{editingEnrollment ? "Edit Enrollment" : "New Student Enrollment"}</h2>
                  <p className="mt-1 text-sm text-slate-500">Choose a student, academic year and matching batch.</p>
                </div>
                <button type="button" onClick={() => setShowEnrollmentForm(false)} className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">×</button>
              </div>

              {enrollmentError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{enrollmentError}</div>}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Student *
                  <select required disabled={Boolean(editingEnrollment)} value={enrollmentForm.student_id} onChange={(e) => setEnrollmentForm((f) => ({ ...f, student_id: e.target.value }))} className={inputClass}>
                    <option value="">Select student profile</option>
                    {enrollmentStudents.map((student) => <option key={student.id} value={student.id}>{student.user?.full_name || "Unknown"} · {student.student_code}</option>)}
                  </select>
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Academic year *
                  <select required disabled={Boolean(editingEnrollment)} value={enrollmentForm.academic_year_id} onChange={(e) => setEnrollmentForm((f) => ({ ...f, academic_year_id: e.target.value, batch_id: "" }))} className={inputClass}>
                    <option value="">Select academic year</option>
                    {academicYears.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? " (Current)" : ""}</option>)}
                  </select>
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Course *
                  <select required disabled={Boolean(editingEnrollment)} value={enrollmentForm.course_id} onChange={(e) => setEnrollmentForm((f) => ({ ...f, course_id: e.target.value, batch_id: "" }))} className={inputClass}>
                    <option value="">Select course</option>
                    {courses.map((course) => <option key={course.id} value={course.id}>{course.name} ({course.code})</option>)}
                  </select>
                </label>

                <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Batch *
                  <select required disabled={Boolean(editingEnrollment) || !enrollmentForm.course_id || !enrollmentForm.academic_year_id} value={enrollmentForm.batch_id} onChange={(e) => setEnrollmentForm((f) => ({ ...f, batch_id: e.target.value }))} className={inputClass}>
                    <option value="">Select matching batch</option>
                    {batches.filter((batch) => batch.course_id === enrollmentForm.course_id && batch.academic_year_id === enrollmentForm.academic_year_id).map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.name}{batch.code ? ` (${batch.code})` : ""}{batch.capacity ? ` · Capacity ${batch.capacity}` : ""}</option>
                    ))}
                  </select>
                  {!editingEnrollment && enrollmentForm.course_id && enrollmentForm.academic_year_id && batches.filter((batch) => batch.course_id === enrollmentForm.course_id && batch.academic_year_id === enrollmentForm.academic_year_id).length === 0 && <span className="mt-1 block text-xs text-amber-700">No active batch exists for this course and academic year.</span>}
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Enrollment date *
                  <input required type="date" value={enrollmentForm.enrollment_date} onChange={(e) => setEnrollmentForm((f) => ({ ...f, enrollment_date: e.target.value }))} className={inputClass} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Status
                  <select value={enrollmentForm.status} onChange={(e) => setEnrollmentForm((f) => ({ ...f, status: e.target.value }))} className={inputClass}>
                    <option value="ACTIVE">Active</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="WITHDRAWN">Withdrawn</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  Start date
                  <input type="date" value={enrollmentForm.start_date} onChange={(e) => setEnrollmentForm((f) => ({ ...f, start_date: e.target.value }))} className={inputClass} />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  End date
                  <input type="date" min={enrollmentForm.start_date || undefined} value={enrollmentForm.end_date} onChange={(e) => setEnrollmentForm((f) => ({ ...f, end_date: e.target.value }))} className={inputClass} />
                </label>
                <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Remarks
                  <textarea rows={3} maxLength={2000} value={enrollmentForm.remarks} onChange={(e) => setEnrollmentForm((f) => ({ ...f, remarks: e.target.value }))} className={inputClass} placeholder="Optional enrollment notes" />
                </label>
              </div>

              <div className="mt-7 flex justify-end gap-3">
                <button type="button" onClick={() => setShowEnrollmentForm(false)} className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}>Cancel</button>
                <button disabled={enrollmentSaving || referencesLoading} className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}>{enrollmentSaving ? "Saving..." : editingEnrollment ? "Save Changes" : "Create Enrollment"}</button>
              </div>
            </form>
          </div>
        )}

        {viewingEnrollment && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
            <div className="my-8 w-full max-w-2xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8">
              <div className="flex items-start justify-between">
                <div><h2 className="text-xl font-bold tracking-tight text-slate-900">Enrollment Details</h2><p className="mt-1 text-sm text-slate-500">Student course enrollment information.</p></div>
                <button type="button" onClick={() => setViewingEnrollment(null)} className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">×</button>
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {[
                  ["Student", enrollmentStudentName(viewingEnrollment.student_id)],
                  ["Academic year", enrollmentYearName(viewingEnrollment.academic_year_id)],
                  ["Batch / course", enrollmentBatchName(viewingEnrollment.batch_id)],
                  ["Enrollment date", viewingEnrollment.enrollment_date],
                  ["Start date", viewingEnrollment.start_date],
                  ["End date", viewingEnrollment.end_date],
                  ["Status", viewingEnrollment.status],
                  ["Remarks", viewingEnrollment.remarks],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-blue-100 hover:bg-blue-50/40">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{label}</p>
                    <p className="mt-1 break-words text-sm font-medium text-slate-800">{value || "Not provided"}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex justify-end"><button type="button" onClick={() => setViewingEnrollment(null)} className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}>Close</button></div>
            </div>
          </div>
        )}
      </div>

      {/* CREATE STUDENT MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
          <form
            onSubmit={createStudent}
            className="my-8 w-full max-w-3xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Create Student Profile
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Link an existing STUDENT account to a new profile.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <div className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                Select student account
                <input
                  type="search"
                  value={availableSearch}
                  onChange={(e) => setAvailableSearch(e.target.value)}
                  className={inputClass}
                  placeholder="Search available student accounts..."
                />

                <select
                  required
                  value={createForm.user_id}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      user_id: e.target.value,
                    })
                  }
                  className={inputClass}
                >
                  <option value="">Select a student account</option>

                  {availableUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.full_name} ({user.email})
                    </option>
                  ))}
                </select>

                {loadingUsers && (
                  <span className="mt-1 block text-xs text-slate-500">
                    Loading available accounts...
                  </span>
                )}

                {!loadingUsers && availableUsers.length === 0 && (
                  <span className="mt-1 block text-xs text-amber-700">
                    No eligible student accounts found.
                  </span>
                )}
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-700">
                  Student code *
                  <input
                    required
                    minLength={1}
                    maxLength={50}
                    value={createForm.student_code}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        student_code: e.target.value,
                      })
                    }
                    className={inputClass}
                    placeholder="e.g. KN-2026-002"
                  />
                </label>

                <label className="text-sm font-semibold text-slate-700">
                  Initial profile status
                  <select
                    value={createForm.status}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        status: e.target.value,
                      })
                    }
                    className={inputClass}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </label>
              </div>

              {renderStudentFields({
                values: {
                  ...initialEditForm,
                  ...createForm,
                },
                inputClass,
                onChange: (field, value) =>
                  setCreateForm((previous) => ({
                    ...previous,
                    [field]: value,
                  })),
              })}
            </div>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Cancel
              </button>

              <button
                disabled={saving || loadingUsers || !createForm.user_id}
                className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
              >
                {saving ? "Creating..." : "Create Student"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT STUDENT MODAL */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
          <form
            onSubmit={updateStudent}
            className="my-8 w-full max-w-3xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8"
          >
            <h2 className="mb-2 text-xl font-bold tracking-tight text-slate-900">
              Edit Student Profile
            </h2>

            <p className="mb-5 text-sm text-slate-500">
              {editingStudent.user?.full_name} ·{" "}
              {editingStudent.student_code}
            </p>

            {renderStudentFields({
              values: editForm,
              includeStatus: true,
              inputClass,
              onChange: (field, value) =>
                setEditForm((previous) => ({
                  ...previous,
                  [field]: value,
                })),
            })}

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Cancel
              </button>

              <button
                disabled={saving}
                className={`${buttonClass} bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STUDENT DETAILS MODAL */}
      {viewingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm k-fade">
          <div className="my-8 w-full max-w-2xl k-pop rounded-3xl border border-white/60 bg-white p-6 shadow-[0_30px_80px_-20px_rgba(15,28,51,0.45)] sm:p-8">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  src={viewingStudent.profile_pic_url ?? viewingStudent.profile_photo_url}
                  name={viewingStudent.user?.full_name || "Student"}
                  size="xl"
                  className="shadow-md shadow-blue-600/20 ring-2 ring-blue-100"
                  fallbackClassName="bg-gradient-to-br from-blue-500 to-blue-700 font-bold text-white shadow-md shadow-blue-600/20 ring-2 ring-blue-100"
                />
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    Student Details
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Profile and linked user account information.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setViewingStudent(null)}
                className="grid h-9 w-9 place-items-center rounded-full text-2xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Full name", viewingStudent.user?.full_name],
                ["Email", viewingStudent.user?.email],
                ["Student code", viewingStudent.student_code],
                ["Roll number", viewingStudent.roll_number],
                ["Phone", viewingStudent.phone],
                ["Date of birth", viewingStudent.date_of_birth],
                ["Admission date", viewingStudent.admission_date],
                ["Profile status", viewingStudent.status],
                ["Emergency contact", viewingStudent.emergency_contact_name],
                ["Emergency phone", viewingStudent.emergency_contact_phone],
                ["Address", viewingStudent.address],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-blue-100 hover:bg-blue-50/40"
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    {label}
                  </p>

                  <p className="mt-1 break-words text-sm font-medium text-slate-800">
                    {value || "Not provided"}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-lg border border-slate-100 p-4">
              <h3 className="font-semibold text-slate-800">
                Linked user account
              </h3>

              <div className="mt-3 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    viewingStudent.user?.is_active
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {viewingStudent.user?.is_active ? "Account active" : "Account inactive"}
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    viewingStudent.user?.is_verified
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {viewingStudent.user?.is_verified
                    ? "Verified"
                    : "Not verified"}
                </span>
              </div>

              {verificationError && (
                <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {verificationError}
                </p>
              )}

              {!viewingStudent.user?.is_verified && (
                <button
                  type="button"
                  onClick={verifyStudentAccount}
                  disabled={verifyingAccount || !viewingStudent.user?.id}
                  className={`${buttonClass} mt-4 bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30`}
                >
                  {verifyingAccount ? "Verifying..." : "Verify Account"}
                </button>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setViewingStudent(null)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}