
from uuid import UUID
from io import BytesIO
from collections import defaultdict

from fastapi import (
    APIRouter,
    Depends,
    Query,
)
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy.orm import Session
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.identity import User

from app.schemas.student_tracker import (
    StudentTrackerCreate,
    StudentTrackerUpdate,
    StudentTrackerResponse,
    StudentTrackerListResponse,
    StudentTrackerReview,
    FacultyTrackerSubmissionListResponse,
)

from app.services.student_tracker_service import StudentTrackerService


router = APIRouter(
    prefix="/student-tracker",
    tags=["Student Tracker"],
)


# ============================================================
# CREATE STUDENT TRACKER
# ============================================================

@router.post(
    "",
    response_model=StudentTrackerResponse,
    status_code=201,
)
def create_tracker(
    payload: StudentTrackerCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).create_tracker(
        payload,
        current_user,
    )


# ============================================================
# STUDENT: GET MY TRACKERS
# ============================================================

@router.get(
    "/my",
    response_model=StudentTrackerListResponse,
)
def get_my_trackers(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).list_my_trackers(
        current_user,
        page,
        page_size,
    )


# ============================================================
# FACULTY: GET ASSIGNED STUDENTS' SUBMISSIONS
# ============================================================

@router.get(
    "/faculty/submissions",
    response_model=FacultyTrackerSubmissionListResponse,
)
def get_faculty_submissions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).list_faculty_submissions(
        current_user,
        page,
        page_size,
    )


# ============================================================
# FACULTY: GET SUBMITTED + REVIEWED TRACKER HISTORY
# ============================================================

@router.get(
    "/faculty/history",
    response_model=FacultyTrackerSubmissionListResponse,
)
def get_faculty_tracker_history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).list_faculty_history(
        current_user,
        page,
        page_size,
    )


# ============================================================
# COLLEGE FACULTY: AUTHORIZED BATCH LIST
# Keep this route before /{tracker_id}
# ============================================================

@router.get(
    "/college-faculty/batches",
)
def get_college_faculty_batches(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).list_college_faculty_batches(
        current_user
    )


# ============================================================
# COLLEGE FACULTY: READ-ONLY TRACKERS WITH BATCH FILTER
# ============================================================

@router.get(
    "/college-faculty",
    response_model=FacultyTrackerSubmissionListResponse,
)
def get_college_faculty_trackers(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=150),
    batch_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).list_college_faculty_trackers(
        current_user,
        page,
        page_size,
        status_filter,
        search,
        batch_id,
    )


# ============================================================
# COLLEGE FACULTY: EXPORT ALL MATCHING TRACKER DATA
# This returns JSON data for the Excel workbook generation step.
# ============================================================

@router.get(
    "/college-faculty/export-data",
)
def export_college_faculty_tracker_data(
    batch_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=150),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = StudentTrackerService(db).export_college_faculty_trackers(
        current_user,
        batch_id,
        status_filter,
        search,
    )

    return JSONResponse(
        content=[
            {
                "tracker": {
                    "id": str(row["tracker"].id),
                    "student_id": str(row["tracker"].student_id),
                    "tracking_date": (
                        row["tracker"].tracking_date.isoformat()
                        if row["tracker"].tracking_date
                        else None
                    ),
                    "learning_hours": float(
                        row["tracker"].learning_hours or 0
                    ),
                    "daily_summary": row["tracker"].daily_summary,
                    "achievements": row["tracker"].achievements,
                    "challenges": row["tracker"].challenges,
                    "tomorrow_plan": row["tracker"].tomorrow_plan,
                    "status": row["tracker"].status,
                    "submitted_at": (
                        row["tracker"].submitted_at.isoformat()
                        if row["tracker"].submitted_at
                        else None
                    ),
                    "faculty_feedback": row["tracker"].faculty_feedback,
                    "reviewed_at": (
                        row["tracker"].reviewed_at.isoformat()
                        if row["tracker"].reviewed_at
                        else None
                    ),
                    "created_at": (
                        row["tracker"].created_at.isoformat()
                        if row["tracker"].created_at
                        else None
                    ),
                    "tasks": [
                        {
                            "id": str(task.id),
                            "title": task.title,
                            "description": task.description,
                            "status": task.status,
                        }
                        for task in row["tracker"].tasks
                    ],
                },
                "student": {
                    "id": str(row["student"]["id"]),
                    "student_code": row["student"]["student_code"],
                    "roll_number": row["student"]["roll_number"],
                    "full_name": row["student"]["full_name"],
                    "email": row["student"]["email"],
                },
                "batch": {
                    "id": str(row["batch"]["id"]),
                    "name": row["batch"]["name"],
                    "code": row["batch"]["code"],
                },
                "reviewer_name": row["reviewer_name"],
            }
            for row in rows
        ]
    )


# ============================================================
# COLLEGE FACULTY: DOWNLOAD ALL MATCHING TRACKERS AS EXCEL
# ============================================================

def _excel_safe_value(value):
    """Convert values to Excel-safe text without interpreting formulas."""
    if value is None:
        return ""
    if hasattr(value, "value"):
        value = value.value
    if isinstance(value, (str, int, float, bool)):
        if isinstance(value, str) and value.startswith(("=", "+", "-", "@")):
            return "'" + value
        return value
    return str(value)


def _unique_sheet_name(name: str, used_names: set[str]) -> str:
    """Return a valid, unique Excel worksheet name (maximum 31 characters)."""
    invalid = set(r'[]:*?/\\')
    cleaned = "".join("_" if char in invalid else char for char in (name or "Student"))
    cleaned = cleaned.strip("'")[:31] or "Student"
    candidate = cleaned
    counter = 2
    while candidate.lower() in used_names:
        suffix = f"_{counter}"
        candidate = f"{cleaned[:31 - len(suffix)]}{suffix}"
        counter += 1
    used_names.add(candidate.lower())
    return candidate


def _style_worksheet(ws):
    header_fill = PatternFill("solid", fgColor="1F4E78")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    for column_cells in ws.columns:
        max_length = max(
            (len(str(cell.value)) for cell in column_cells if cell.value is not None),
            default=10,
        )
        width = min(max(max_length + 2, 12), 45)
        ws.column_dimensions[get_column_letter(column_cells[0].column)].width = width
    ws.row_dimensions[1].height = 30


@router.get("/college-faculty/export")
def export_college_faculty_trackers_excel(
    batch_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=150),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Download every tracker matching the caller's authorized batch and filters.
    The service/repository enforce College Faculty access; this route does not
    broaden the caller's data permissions.
    """
    rows = StudentTrackerService(db).export_college_faculty_trackers(
        current_user,
        batch_id,
        status_filter,
        search,
    )

    workbook = Workbook()
    summary = workbook.active
    summary.title = "Summary"

    summary.append(["College Faculty Progress Tracker Export"])
    summary.append(["Generated records", len(rows)])
    summary.append(["Unique students", len({str(row["student"]["id"]) for row in rows})])
    summary.append([
        "Total learning hours",
        round(sum(float(row["tracker"].learning_hours or 0) for row in rows), 2),
    ])
    summary.append(["Batch filter", str(batch_id) if batch_id else "All authorized batches"])
    summary.append(["Status filter", status_filter or "All statuses"])
    summary.append(["Search filter", search or "None"])
    summary.append([])
    summary.append([
        "Student Name", "Student Code", "Roll Number", "Batch", "Tracker Date",
        "Learning Hours", "Status", "Daily Summary", "Achievements", "Challenges",
        "Tomorrow Plan", "Submitted At", "Reviewer", "Reviewed At",
        "Faculty Feedback", "Tasks",
    ])

    grouped = defaultdict(list)
    status_counts = defaultdict(int)

    for row in rows:
        tracker = row["tracker"]
        student = row["student"]
        batch = row["batch"]
        tasks = tracker.tasks or []
        task_text = "\n".join(
            f"{task.title or ''} [{_excel_safe_value(task.status)}]"
            + (f": {task.description}" if task.description else "")
            for task in tasks
        )
        values = [
            student.get("full_name"),
            student.get("student_code"),
            student.get("roll_number"),
            batch.get("name"),
            tracker.tracking_date,
            float(tracker.learning_hours or 0),
            tracker.status,
            tracker.daily_summary,
            tracker.achievements,
            tracker.challenges,
            tracker.tomorrow_plan,
            tracker.submitted_at,
            row.get("reviewer_name"),
            tracker.reviewed_at,
            tracker.faculty_feedback,
            task_text,
        ]
        safe_values = [_excel_safe_value(value) for value in values]
        summary.append(safe_values)
        grouped[str(student["id"])].append((student, batch, tracker, row.get("reviewer_name")))
        status_counts[str(_excel_safe_value(tracker.status) or "Unknown")] += 1

    # Add status totals to the Summary sheet.
    summary.append([])
    summary.append(["Status", "Tracker Count"])
    for status_name, count in sorted(status_counts.items()):
        summary.append([status_name, count])

    # One worksheet per student, containing all their matching tracker entries.
    used_names = {"summary"}
    for student_rows in grouped.values():
        student = student_rows[0][0]
        student_name = student.get("full_name") or student.get("student_code") or "Student"
        sheet_name = _unique_sheet_name(str(student_name), used_names)
        ws = workbook.create_sheet(title=sheet_name)
        ws.append([
            "Student Name", "Student Code", "Roll Number", "Batch", "Tracker Date",
            "Learning Hours", "Status", "Daily Summary", "Achievements", "Challenges",
            "Tomorrow Plan", "Submitted At", "Reviewer", "Reviewed At",
            "Faculty Feedback", "Task Title", "Task Description", "Task Status",
        ])

        for _student, batch, tracker, reviewer_name in student_rows:
            tasks = tracker.tasks or []
            if not tasks:
                ws.append([
                    _excel_safe_value(student.get("full_name")),
                    _excel_safe_value(student.get("student_code")),
                    _excel_safe_value(student.get("roll_number")),
                    _excel_safe_value(batch.get("name")),
                    _excel_safe_value(tracker.tracking_date),
                    float(tracker.learning_hours or 0),
                    _excel_safe_value(tracker.status),
                    _excel_safe_value(tracker.daily_summary),
                    _excel_safe_value(tracker.achievements),
                    _excel_safe_value(tracker.challenges),
                    _excel_safe_value(tracker.tomorrow_plan),
                    _excel_safe_value(tracker.submitted_at),
                    _excel_safe_value(reviewer_name),
                    _excel_safe_value(tracker.reviewed_at),
                    _excel_safe_value(tracker.faculty_feedback),
                    "", "", "",
                ])
            else:
                for task in tasks:
                    ws.append([
                        _excel_safe_value(student.get("full_name")),
                        _excel_safe_value(student.get("student_code")),
                        _excel_safe_value(student.get("roll_number")),
                        _excel_safe_value(batch.get("name")),
                        _excel_safe_value(tracker.tracking_date),
                        float(tracker.learning_hours or 0),
                        _excel_safe_value(tracker.status),
                        _excel_safe_value(tracker.daily_summary),
                        _excel_safe_value(tracker.achievements),
                        _excel_safe_value(tracker.challenges),
                        _excel_safe_value(tracker.tomorrow_plan),
                        _excel_safe_value(tracker.submitted_at),
                        _excel_safe_value(reviewer_name),
                        _excel_safe_value(tracker.reviewed_at),
                        _excel_safe_value(tracker.faculty_feedback),
                        _excel_safe_value(task.title),
                        _excel_safe_value(task.description),
                        _excel_safe_value(task.status),
                    ])
        _style_worksheet(ws)

    if not grouped:
        summary.append(["No tracker records matched the selected filters."])

    # Style the summary header row and keep its title/metrics readable.
    for cell in summary[9]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F4E78")
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    summary.freeze_panes = "A10"
    summary.column_dimensions["A"].width = 28
    summary.column_dimensions["B"].width = 24
    for column in range(3, 17):
        summary.column_dimensions[get_column_letter(column)].width = 22
    summary.row_dimensions[9].height = 32
    summary.auto_filter.ref = f"A9:P{8 + len(rows)}"

    output = BytesIO()
    workbook.save(output)
    output.seek(0)

    filename = "college_faculty_progress_trackers.xlsx"
    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"'
    }
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers,
    )


# ============================================================
# GET TRACKER BY ID
# ============================================================

@router.get(
    "/{tracker_id}",
    response_model=StudentTrackerResponse,
)
def get_tracker(
    tracker_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).get_tracker(
        tracker_id,
        current_user,
    )


# ============================================================
# UPDATE STUDENT TRACKER
# ============================================================

@router.patch(
    "/{tracker_id}",
    response_model=StudentTrackerResponse,
)
def update_tracker(
    tracker_id: UUID,
    payload: StudentTrackerUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).update_tracker(
        tracker_id,
        payload,
        current_user,
    )


# ============================================================
# SUBMIT STUDENT TRACKER
# ============================================================

@router.post(
    "/{tracker_id}/submit",
    response_model=StudentTrackerResponse,
)
def submit_tracker(
    tracker_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).submit_tracker(
        tracker_id,
        current_user,
    )


# ============================================================
# FACULTY: REVIEW STUDENT TRACKER
# ============================================================

@router.post(
    "/{tracker_id}/review",
    response_model=StudentTrackerResponse,
)
def review_tracker(
    tracker_id: UUID,
    payload: StudentTrackerReview,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentTrackerService(db).review_tracker(
        tracker_id,
        payload.faculty_feedback,
        current_user,
    )
