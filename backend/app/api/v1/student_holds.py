from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import desc, func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import get_current_user, require_roles
from app.core.roles import RoleCode
from app.db.session import get_db
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.identity import User
from app.models.organization import Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.models.project_development import Project, ProjectMember, ProjectReview
from app.models.scoring import ScoringPeriod, StudentScore
from app.models.student_hold import StudentHold, StudentHoldHistory
from app.models.work_submissions import WorkAssignment, WorkSubmission
from app.schemas.student_hold import (
    BatchOptionRead,
    FacultyOnHoldStudentItem,
    PlaceStudentOnHoldRequest,
    PreviousBatchAssessmentItem,
    PreviousBatchAssignmentItem,
    PreviousBatchAttendanceSummary,
    PreviousBatchHistoryItem,
    PreviousBatchProjectItem,
    RejoinStudentRequest,
    StudentHoldContextResponse,
    StudentHoldHistoryRead,
    StudentHoldRead,
    TransferStudentRequest,
    UpdateStudentHoldRequest,
)
from app.services.leaderboard_service import invalidate_leaderboard_cache


router = APIRouter(
    prefix="/student-holds",
    tags=["Student Holds & Transfers"],
)

_ADMIN_ROLES = (RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
_FACULTY_OR_ADMIN_ROLES = (
    RoleCode.SUPER_ADMIN.value,
    RoleCode.ADMIN.value,
    RoleCode.FACULTY.value,
    RoleCode.COLLEGE_FACULTY.value,
)


def _get_student_active_enrollment(
    db: Session,
    student_id: UUID,
) -> StudentEnrollment | None:
    return (
        db.query(StudentEnrollment)
        .filter(
            StudentEnrollment.student_id == student_id,
            StudentEnrollment.status == "ACTIVE",
        )
        .order_by(
            StudentEnrollment.enrollment_date.desc(),
            StudentEnrollment.created_at.desc(),
        )
        .first()
    )


def _serialize_history(item: StudentHoldHistory) -> StudentHoldHistoryRead:
    return StudentHoldHistoryRead(
        id=item.id,
        hold_id=item.hold_id,
        action=item.action,
        details=item.details,
        previous_batch_id=item.previous_batch_id,
        previous_batch_name=(
            item.previous_batch.name if item.previous_batch else None
        ),
        new_batch_id=item.new_batch_id,
        new_batch_name=item.new_batch.name if item.new_batch else None,
        performed_by=item.performed_by,
        performed_by_name=item.performer.full_name if item.performer else None,
        performed_at=item.performed_at,
    )


def _serialize_hold(hold: StudentHold) -> StudentHoldRead:
    return StudentHoldRead(
        id=hold.id,
        student_id=hold.student_id,
        user_id=hold.user_id,
        student_name=hold.user.full_name if hold.user else "",
        student_email=hold.user.email if hold.user else "",
        student_code=hold.student.student_code if hold.student else "",
        previous_batch_id=hold.previous_batch_id,
        previous_batch_name=(
            hold.previous_batch.name if hold.previous_batch else None
        ),
        target_batch_id=hold.target_batch_id,
        target_batch_name=(
            hold.target_batch.name if hold.target_batch else None
        ),
        target_batch_start_date=(
            hold.target_batch.start_date if hold.target_batch else None
        ),
        hold_type=hold.hold_type,
        reason=hold.reason,
        remarks=hold.remarks,
        hold_start_date=hold.hold_start_date,
        expected_return_date=hold.expected_return_date,
        actual_return_date=hold.actual_return_date,
        status=hold.status,
        created_by=hold.created_by,
        created_by_name=hold.creator.full_name if hold.creator else None,
        resolved_by=hold.resolved_by,
        resolved_by_name=hold.resolver.full_name if hold.resolver else None,
        resolved_at=hold.resolved_at,
        resolution_remarks=hold.resolution_remarks,
        created_at=hold.created_at,
        updated_at=hold.updated_at,
        history=[_serialize_history(h) for h in (hold.history or [])],
    )


def _load_hold_with_relations(db: Session, hold_id: UUID) -> StudentHold | None:
    return (
        db.query(StudentHold)
        .options(
            joinedload(StudentHold.student),
            joinedload(StudentHold.user),
            joinedload(StudentHold.previous_batch),
            joinedload(StudentHold.target_batch),
            joinedload(StudentHold.creator),
            joinedload(StudentHold.resolver),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.performer),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.previous_batch),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.new_batch),
        )
        .filter(StudentHold.id == hold_id)
        .first()
    )


def _get_available_batches(
    db: Session,
    *,
    exclude_batch_id: UUID | None = None,
) -> list[BatchOptionRead]:
    batches = (
        db.query(Batch)
        .filter(Batch.is_active.is_(True))
        .order_by(Batch.start_date.asc().nullslast(), Batch.name.asc())
        .all()
    )
    if exclude_batch_id:
        batches = [b for b in batches if b.id != exclude_batch_id]

    if not batches:
        return []

    batch_ids = [b.id for b in batches]
    counts = (
        db.query(
            StudentEnrollment.batch_id,
            func.count(func.distinct(StudentEnrollment.student_id)),
        )
        .join(Student, Student.id == StudentEnrollment.student_id)
        .filter(
            StudentEnrollment.batch_id.in_(batch_ids),
            StudentEnrollment.status == "ACTIVE",
            Student.status.in_(("ACTIVE", "ON_HOLD")),
        )
        .group_by(StudentEnrollment.batch_id)
        .all()
    )
    enrolled_map = {bid: int(cnt) for bid, cnt in counts}

    options: list[BatchOptionRead] = []
    for batch in batches:
        enrolled = enrolled_map.get(batch.id, 0)
        avail = (
            max(0, batch.capacity - enrolled)
            if batch.capacity is not None
            else None
        )
        options.append(
            BatchOptionRead(
                id=batch.id,
                name=batch.name,
                code=batch.code,
                course_id=batch.course_id,
                academic_year_id=batch.academic_year_id,
                start_date=batch.start_date,
                end_date=batch.end_date,
                capacity=batch.capacity,
                enrolled_count=enrolled,
                available_capacity=avail,
                is_active=batch.is_active,
            )
        )
    return options


def _apply_on_hold_attendance_for_period(
    db: Session,
    *,
    student_id: UUID,
    batch_id: UUID | None,
    hold_start_date: date,
) -> None:
    """Apply ON_HOLD status to attendance sessions on or after hold_start_date (never altering earlier history)."""
    if batch_id is None:
        return
    sessions = (
        db.query(AttendanceSession)
        .filter(
            AttendanceSession.batch_id == batch_id,
            AttendanceSession.attendance_date >= hold_start_date,
        )
        .all()
    )
    for session in sessions:
        existing = (
            db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.session_id == session.id,
                AttendanceRecord.student_id == student_id,
            )
            .first()
        )
        if existing:
            existing.status = "ON_HOLD"
            existing.late_minutes = None
            existing.remarks = existing.remarks or "Student on hold"
        else:
            db.add(
                AttendanceRecord(
                    session_id=session.id,
                    student_id=student_id,
                    status="ON_HOLD",
                    late_minutes=None,
                    remarks="Student on hold",
                )
            )
    db.flush()


# ---------------------------------------------------------
# Student Read-Only Endpoint
# ---------------------------------------------------------

@router.get("/me", response_model=StudentHoldRead | None)
def get_my_active_hold(
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the logged-in student's active On Hold details, or null if not on hold."""
    response.headers["Cache-Control"] = "no-store"
    if not current_user.role or current_user.role.code.upper() != RoleCode.STUDENT.value:
        return None
    hold = (
        db.query(StudentHold)
        .options(
            joinedload(StudentHold.student),
            joinedload(StudentHold.user),
            joinedload(StudentHold.previous_batch),
            joinedload(StudentHold.target_batch),
            joinedload(StudentHold.creator),
            joinedload(StudentHold.resolver),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.performer),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.previous_batch),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.new_batch),
        )
        .filter(
            StudentHold.user_id == current_user.id,
            StudentHold.status == "ON_HOLD",
        )
        .first()
    )
    return _serialize_hold(hold) if hold else None


@router.get("/me/previous-batches", response_model=list[PreviousBatchHistoryItem])
def get_my_previous_batches(
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return read-only historical records for a student's previous/transferred batches."""
    response.headers["Cache-Control"] = "no-store"
    if not current_user.role or current_user.role.code.upper() != RoleCode.STUDENT.value:
        return []

    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if student is None:
        return []

    archived_enrollments = (
        db.query(StudentEnrollment, Batch, Course)
        .join(Batch, Batch.id == StudentEnrollment.batch_id)
        .outerjoin(Course, Course.id == Batch.course_id)
        .filter(
            StudentEnrollment.student_id == student.id,
            StudentEnrollment.status != "ACTIVE",
        )
        .order_by(
            StudentEnrollment.end_date.desc().nullslast(),
            StudentEnrollment.enrollment_date.desc(),
        )
        .all()
    )

    items: list[PreviousBatchHistoryItem] = []
    for enr, batch, course in archived_enrollments:
        # 1. Attendance scoped to this enrollment's batch & date range
        sess_filters = [
            AttendanceSession.batch_id == batch.id,
            AttendanceSession.is_submitted.is_(True),
        ]
        if enr.start_date is not None:
            sess_filters.append(AttendanceSession.attendance_date >= enr.start_date)
        if enr.end_date is not None:
            sess_filters.append(AttendanceSession.attendance_date <= enr.end_date)

        total_sessions = (
            db.query(func.count(func.distinct(AttendanceSession.id)))
            .filter(*sess_filters)
            .scalar()
            or 0
        )
        on_hold_count = (
            db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
            .filter(
                *sess_filters,
                AttendanceRecord.student_id == student.id,
                AttendanceRecord.status == "ON_HOLD",
            )
            .scalar()
            or 0
        )
        absent_count = (
            db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
            .filter(
                *sess_filters,
                AttendanceRecord.student_id == student.id,
                AttendanceRecord.status == "ABSENT",
            )
            .scalar()
            or 0
        )
        effective_total = max(0, int(total_sessions) - int(on_hold_count))
        present_days = max(0, effective_total - int(absent_count))
        att_pct = (
            round((present_days / effective_total) * 100, 1)
            if effective_total > 0
            else 0.0
        )

        # 2. Assignments & latest submission per assignment in this batch
        assignments = (
            db.query(WorkAssignment)
            .filter(
                WorkAssignment.batch_id == batch.id,
                WorkAssignment.status.in_(("PUBLISHED", "CLOSED")),
            )
            .order_by(WorkAssignment.due_at.desc().nullslast())
            .all()
        )
        assignment_ids = [a.id for a in assignments]
        latest_sub_map: dict[UUID, WorkSubmission] = {}
        if assignment_ids:
            subs = (
                db.query(WorkSubmission)
                .filter(
                    WorkSubmission.student_id == student.id,
                    WorkSubmission.assignment_id.in_(assignment_ids),
                )
                .order_by(
                    WorkSubmission.assignment_id.asc(),
                    WorkSubmission.attempt_number.desc(),
                )
                .all()
            )
            for s in subs:
                if s.assignment_id not in latest_sub_map:
                    latest_sub_map[s.assignment_id] = s

        assignment_items = [
            PreviousBatchAssignmentItem(
                assignment_id=a.id,
                title=a.title,
                due_at=a.due_at,
                max_marks=float(a.max_marks) if a.max_marks is not None else None,
                submission_status=(
                    latest_sub_map[a.id].status
                    if a.id in latest_sub_map
                    else "NOT_SUBMITTED"
                ),
                attempt_number=(
                    latest_sub_map[a.id].attempt_number
                    if a.id in latest_sub_map
                    else None
                ),
                submitted_at=(
                    latest_sub_map[a.id].submitted_at
                    if a.id in latest_sub_map
                    else None
                ),
                marks_obtained=(
                    float(latest_sub_map[a.id].marks_obtained)
                    if a.id in latest_sub_map
                    and latest_sub_map[a.id].marks_obtained is not None
                    else None
                ),
                feedback=(
                    latest_sub_map[a.id].feedback
                    if a.id in latest_sub_map
                    else None
                ),
            )
            for a in assignments
        ]

        # 3. Published assessment scores in this batch
        score_rows = (
            db.query(StudentScore, ScoringPeriod)
            .join(ScoringPeriod, ScoringPeriod.id == StudentScore.period_id)
            .filter(
                StudentScore.student_id == student.id,
                ScoringPeriod.batch_id == batch.id,
                StudentScore.status == "PUBLISHED",
            )
            .order_by(ScoringPeriod.end_date.desc())
            .all()
        )
        assessment_items = [
            PreviousBatchAssessmentItem(
                period_name=period.name,
                total_score=float(score.total_score),
                status=score.status,
                remarks=score.remarks,
                evaluated_at=score.evaluated_at,
            )
            for score, period in score_rows
        ]

        # 4. Project evaluations in this batch
        proj_rows = (
            db.query(Project, ProjectReview)
            .join(ProjectMember, ProjectMember.project_id == Project.id)
            .outerjoin(ProjectReview, ProjectReview.project_id == Project.id)
            .filter(
                Project.batch_id == batch.id,
                ProjectMember.student_id == student.id,
            )
            .order_by(
                Project.id.asc(),
                ProjectReview.revision_number.desc().nullslast(),
            )
            .all()
        )
        seen_proj: set[UUID] = set()
        project_items: list[PreviousBatchProjectItem] = []
        for proj, rev in proj_rows:
            if proj.id in seen_proj:
                continue
            seen_proj.add(proj.id)
            project_items.append(
                PreviousBatchProjectItem(
                    project_id=proj.id,
                    project_title=proj.title,
                    marks_obtained=(
                        float(rev.marks_obtained)
                        if rev and rev.marks_obtained is not None
                        else None
                    ),
                    max_marks=(
                        float(rev.max_marks)
                        if rev and rev.max_marks is not None
                        else None
                    ),
                    feedback=rev.feedback if rev else None,
                    reviewed_at=rev.reviewed_at if rev else None,
                )
            )

        items.append(
            PreviousBatchHistoryItem(
                enrollment_id=enr.id,
                batch_id=batch.id,
                batch_name=batch.name,
                batch_code=batch.code,
                course_name=course.name if course else None,
                enrollment_status=enr.status,
                enrollment_date=enr.enrollment_date,
                start_date=enr.start_date,
                end_date=enr.end_date,
                attendance=PreviousBatchAttendanceSummary(
                    total_lectures=effective_total,
                    present_days=present_days,
                    absent_count=int(absent_count),
                    on_hold_count=int(on_hold_count),
                    attendance_percent=att_pct,
                ),
                assignments=assignment_items,
                assessments=assessment_items,
                projects=project_items,
            )
        )

    return items


# ---------------------------------------------------------
# Faculty Read-Only View
# ---------------------------------------------------------

@router.get("/faculty/on-hold-students", response_model=list[FacultyOnHoldStudentItem])
def list_on_hold_students_for_faculty(
    response: Response,
    batch_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_FACULTY_OR_ADMIN_ROLES)),
):
    """List students currently On Hold (scoped to assigned batches for faculty)."""
    response.headers["Cache-Control"] = "no-store"
    role = current_user.role.code.upper() if current_user.role else ""

    query = (
        db.query(StudentHold)
        .options(
            joinedload(StudentHold.student),
            joinedload(StudentHold.user),
            joinedload(StudentHold.previous_batch),
            joinedload(StudentHold.target_batch),
        )
        .filter(StudentHold.status == "ON_HOLD")
    )

    if batch_id is not None:
        query = query.filter(StudentHold.previous_batch_id == batch_id)

    if role == RoleCode.FACULTY.value:
        faculty = db.query(Faculty).filter(Faculty.user_id == current_user.id).first()
        if faculty is None:
            return []
        assigned_batch_ids = [
            row[0]
            for row in db.query(FacultyBatchAssignment.batch_id)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.is_active.is_(True),
            )
            .all()
        ]
        if not assigned_batch_ids:
            return []
        query = query.filter(StudentHold.previous_batch_id.in_(assigned_batch_ids))

    holds = query.order_by(desc(StudentHold.hold_start_date)).all()
    return [
        FacultyOnHoldStudentItem(
            hold_id=h.id,
            student_id=h.student_id,
            user_id=h.user_id,
            student_name=h.user.full_name if h.user else "",
            student_code=h.student.student_code if h.student else "",
            batch_id=h.previous_batch_id,
            batch_name=h.previous_batch.name if h.previous_batch else None,
            hold_type=h.hold_type,
            reason=h.reason,
            hold_start_date=h.hold_start_date,
            expected_return_date=h.expected_return_date,
            target_batch_name=h.target_batch.name if h.target_batch else None,
        )
        for h in holds
    ]


# ---------------------------------------------------------
# Admin / Super Admin Endpoints
# ---------------------------------------------------------

@router.get("/admin/users-status-map")
def get_admin_users_student_status_map(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ROLES)),
):
    """Map user_id -> student status and active hold summary for User Management."""
    _ = current_user
    students = db.query(Student.id, Student.user_id, Student.status).all()
    active_holds = (
        db.query(StudentHold)
        .options(
            joinedload(StudentHold.previous_batch),
            joinedload(StudentHold.target_batch),
        )
        .filter(StudentHold.status == "ON_HOLD")
        .all()
    )
    hold_by_user = {h.user_id: h for h in active_holds}

    result: dict[str, dict] = {}
    for student_id, user_id, stu_status in students:
        hold = hold_by_user.get(user_id)
        result[str(user_id)] = {
            "student_id": str(student_id),
            "student_status": stu_status,
            "is_on_hold": hold is not None or stu_status == "ON_HOLD",
            "active_hold_id": str(hold.id) if hold else None,
            "hold_type": hold.hold_type if hold else None,
            "hold_start_date": hold.hold_start_date.isoformat() if hold else None,
            "expected_return_date": (
                hold.expected_return_date.isoformat()
                if hold and hold.expected_return_date
                else None
            ),
            "reason": hold.reason if hold else None,
            "previous_batch_name": (
                hold.previous_batch.name
                if hold and hold.previous_batch
                else None
            ),
            "target_batch_name": (
                hold.target_batch.name
                if hold and hold.target_batch
                else None
            ),
        }
    return result


@router.get("/admin/list", response_model=list[StudentHoldRead])
def list_student_holds_admin(
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ROLES)),
):
    """List student holds with complete history for Admin/Super Admin management."""
    _ = current_user
    query = (
        db.query(StudentHold)
        .options(
            joinedload(StudentHold.student),
            joinedload(StudentHold.user),
            joinedload(StudentHold.previous_batch),
            joinedload(StudentHold.target_batch),
            joinedload(StudentHold.creator),
            joinedload(StudentHold.resolver),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.performer),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.previous_batch),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.new_batch),
        )
    )
    if status_filter and status_filter.upper() != "ALL":
        query = query.filter(StudentHold.status == status_filter.upper())

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.join(User, User.id == StudentHold.user_id).filter(
            or_(User.full_name.ilike(term), User.email.ilike(term))
        )

    holds = query.order_by(desc(StudentHold.created_at)).all()
    return [_serialize_hold(h) for h in holds]


@router.get(
    "/admin/students/{user_id}/context",
    response_model=StudentHoldContextResponse,
)
def get_student_hold_context(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ROLES)),
):
    """Fetch student auto-fill data, active hold, upcoming batches, and hold history."""
    _ = current_user
    user = db.query(User).filter(User.id == user_id).first()
    if user is None or not user.role or user.role.code.upper() != RoleCode.STUDENT.value:
        raise HTTPException(404, "Student account not found.")

    student = db.query(Student).filter(Student.user_id == user_id).first()
    if student is None:
        raise HTTPException(404, "Student profile not found.")

    enrollment = _get_student_active_enrollment(db, student.id)
    current_batch = (
        db.query(Batch).filter(Batch.id == enrollment.batch_id).first()
        if enrollment
        else None
    )

    holds = (
        db.query(StudentHold)
        .options(
            joinedload(StudentHold.student),
            joinedload(StudentHold.user),
            joinedload(StudentHold.previous_batch),
            joinedload(StudentHold.target_batch),
            joinedload(StudentHold.creator),
            joinedload(StudentHold.resolver),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.performer),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.previous_batch),
            joinedload(StudentHold.history).joinedload(StudentHoldHistory.new_batch),
        )
        .filter(StudentHold.student_id == student.id)
        .order_by(desc(StudentHold.created_at))
        .all()
    )
    active_hold = next((h for h in holds if h.status == "ON_HOLD"), None)

    return StudentHoldContextResponse(
        user_id=user.id,
        student_id=student.id,
        student_name=user.full_name,
        student_email=user.email,
        student_code=student.student_code,
        student_status=student.status,
        current_batch_id=current_batch.id if current_batch else None,
        current_batch_name=current_batch.name if current_batch else None,
        active_hold=_serialize_hold(active_hold) if active_hold else None,
        available_batches=_get_available_batches(
            db,
            exclude_batch_id=current_batch.id if current_batch else None,
        ),
        history=[_serialize_hold(h) for h in holds],
    )


@router.post(
    "/admin/place-on-hold",
    response_model=StudentHoldRead,
    status_code=status.HTTP_201_CREATED,
)
def place_student_on_hold(
    payload: PlaceStudentOnHoldRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ROLES)),
):
    """Place an active student On Hold without deactivating their account or deleting data."""
    user = db.query(User).filter(User.id == payload.user_id).first()
    if user is None or not user.role or user.role.code.upper() != RoleCode.STUDENT.value:
        raise HTTPException(400, "Only student accounts can be placed On Hold.")

    student = db.query(Student).filter(Student.user_id == user.id).first()
    if student is None:
        raise HTTPException(404, "Student profile not found.")

    existing_active = (
        db.query(StudentHold)
        .filter(
            StudentHold.student_id == student.id,
            StudentHold.status == "ON_HOLD",
        )
        .first()
    )
    if existing_active is not None:
        raise HTTPException(
            409,
            "This student is already On Hold. Resolve the existing hold before creating another.",
        )

    enrollment = _get_student_active_enrollment(db, student.id)
    previous_batch_id = enrollment.batch_id if enrollment else None

    target_batch_id = payload.target_batch_id
    if target_batch_id is not None:
        target_batch = (
            db.query(Batch)
            .filter(Batch.id == target_batch_id, Batch.is_active.is_(True))
            .first()
        )
        if target_batch is None:
            raise HTTPException(404, "Selected target batch not found or inactive.")
        if target_batch.id == previous_batch_id:
            raise HTTPException(
                400,
                "Target batch for transfer must be different from the student's current batch.",
            )

    hold = StudentHold(
        student_id=student.id,
        user_id=user.id,
        previous_batch_id=previous_batch_id,
        target_batch_id=(
            target_batch_id if payload.hold_type == "BATCH_TRANSFER" else None
        ),
        hold_type=payload.hold_type,
        reason=payload.reason.strip(),
        remarks=payload.remarks.strip() if payload.remarks else None,
        hold_start_date=payload.hold_start_date,
        expected_return_date=payload.expected_return_date,
        status="ON_HOLD",
        created_by=current_user.id,
    )
    db.add(hold)
    db.flush()

    student.status = "ON_HOLD"

    details = (
        f"Placed On Hold ({payload.hold_type.replace('_', ' ').title()}) "
        f"starting {payload.hold_start_date.isoformat()}. Reason: {hold.reason}"
    )
    if payload.expected_return_date:
        details += f" | Expected return: {payload.expected_return_date.isoformat()}"

    db.add(
        StudentHoldHistory(
            hold_id=hold.id,
            student_id=student.id,
            action="PLACED_ON_HOLD",
            details=details,
            previous_batch_id=previous_batch_id,
            new_batch_id=hold.target_batch_id,
            performed_by=current_user.id,
        )
    )

    _apply_on_hold_attendance_for_period(
        db,
        student_id=student.id,
        batch_id=previous_batch_id,
        hold_start_date=payload.hold_start_date,
    )

    db.commit()
    invalidate_leaderboard_cache()
    loaded = _load_hold_with_relations(db, hold.id)
    assert loaded is not None
    return _serialize_hold(loaded)


@router.patch("/admin/{hold_id}", response_model=StudentHoldRead)
def update_student_hold(
    hold_id: UUID,
    payload: UpdateStudentHoldRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ROLES)),
):
    """Update expected return date, target batch, hold type, or remarks for an active hold."""
    hold = db.query(StudentHold).filter(StudentHold.id == hold_id).first()
    if hold is None:
        raise HTTPException(404, "Student hold record not found.")
    if hold.status != "ON_HOLD":
        raise HTTPException(400, "Only active On Hold records can be modified.")

    changes = payload.model_dump(exclude_unset=True)
    history_notes: list[str] = []

    if "expected_return_date" in changes:
        new_date = changes["expected_return_date"]
        if new_date is not None and new_date < hold.hold_start_date:
            raise HTTPException(
                400,
                "Expected return date cannot be earlier than hold start date.",
            )
        if new_date != hold.expected_return_date:
            history_notes.append(
                f"Expected return updated: {hold.expected_return_date or 'Not set'} -> {new_date or 'Not set'}"
            )
            hold.expected_return_date = new_date

    if "hold_type" in changes and changes["hold_type"] is not None:
        hold.hold_type = changes["hold_type"]
        if hold.hold_type == "TEMPORARY_BREAK":
            hold.target_batch_id = None

    if "target_batch_id" in changes:
        new_batch_id = changes["target_batch_id"]
        if new_batch_id is not None:
            target_batch = (
                db.query(Batch)
                .filter(Batch.id == new_batch_id, Batch.is_active.is_(True))
                .first()
            )
            if target_batch is None:
                raise HTTPException(404, "Selected target batch not found.")
            if target_batch.id == hold.previous_batch_id:
                raise HTTPException(
                    400,
                    "Target batch must differ from the student's current batch.",
                )
            history_notes.append(f"Target batch set to {target_batch.name}")
        hold.target_batch_id = new_batch_id

    if "remarks" in changes:
        hold.remarks = changes["remarks"].strip() if changes["remarks"] else None

    if history_notes:
        action = (
            "EXPECTED_RETURN_UPDATED"
            if any("Expected return" in n for n in history_notes)
            else "TARGET_BATCH_UPDATED"
        )
        db.add(
            StudentHoldHistory(
                hold_id=hold.id,
                student_id=hold.student_id,
                action=action,
                details=" | ".join(history_notes),
                previous_batch_id=hold.previous_batch_id,
                new_batch_id=hold.target_batch_id,
                performed_by=current_user.id,
            )
        )

    hold.updated_at = datetime.now(timezone.utc)
    db.commit()
    loaded = _load_hold_with_relations(db, hold.id)
    assert loaded is not None
    return _serialize_hold(loaded)


@router.post("/admin/{hold_id}/rejoin", response_model=StudentHoldRead)
def rejoin_same_batch(
    hold_id: UUID,
    payload: RejoinStudentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ROLES)),
):
    """Restore an On Hold student to ACTIVE status in their original batch."""
    hold = db.query(StudentHold).filter(StudentHold.id == hold_id).first()
    if hold is None:
        raise HTTPException(404, "Student hold record not found.")
    if hold.status != "ON_HOLD":
        raise HTTPException(400, "This hold has already been resolved.")
    if payload.actual_return_date < hold.hold_start_date:
        raise HTTPException(
            400,
            "Actual return date cannot be earlier than hold start date.",
        )

    student = db.query(Student).filter(Student.id == hold.student_id).first()
    if student is None:
        raise HTTPException(404, "Student profile not found.")

    now_utc = datetime.now(timezone.utc)
    hold.status = "REJOINED"
    hold.actual_return_date = payload.actual_return_date
    hold.resolved_by = current_user.id
    hold.resolved_at = now_utc
    hold.resolution_remarks = payload.remarks.strip() if payload.remarks else None
    hold.updated_at = now_utc

    student.status = "ACTIVE"

    # Reactivate original batch enrollment without altering start_date/enrollment_date
    # so all previous attendance, assignments, assessments, and projects continue seamlessly.
    if hold.previous_batch_id is not None:
        orig_enrollment = (
            db.query(StudentEnrollment)
            .filter(
                StudentEnrollment.student_id == student.id,
                StudentEnrollment.batch_id == hold.previous_batch_id,
            )
            .order_by(
                StudentEnrollment.enrollment_date.desc(),
                StudentEnrollment.created_at.desc(),
            )
            .first()
        )
        if orig_enrollment is not None:
            orig_enrollment.status = "ACTIVE"
            orig_enrollment.end_date = None

    details = f"Rejoined original batch on {payload.actual_return_date.isoformat()}. Previous progress restored."
    if hold.resolution_remarks:
        details += f" Remarks: {hold.resolution_remarks}"

    db.add(
        StudentHoldHistory(
            hold_id=hold.id,
            student_id=student.id,
            action="REJOINED_SAME_BATCH",
            details=details,
            previous_batch_id=hold.previous_batch_id,
            new_batch_id=hold.previous_batch_id,
            performed_by=current_user.id,
            performed_at=now_utc,
        )
    )

    db.commit()
    invalidate_leaderboard_cache()
    loaded = _load_hold_with_relations(db, hold.id)
    assert loaded is not None
    return _serialize_hold(loaded)


@router.post("/admin/{hold_id}/transfer", response_model=StudentHoldRead)
def transfer_to_new_batch(
    hold_id: UUID,
    payload: TransferStudentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ROLES)),
):
    """Transfer an On Hold student to an upcoming/active batch while preserving all prior records."""
    hold = db.query(StudentHold).filter(StudentHold.id == hold_id).first()
    if hold is None:
        raise HTTPException(404, "Student hold record not found.")
    if hold.status != "ON_HOLD":
        raise HTTPException(400, "This hold has already been resolved.")
    if payload.joining_date < hold.hold_start_date:
        raise HTTPException(
            400,
            "Joining date cannot be earlier than hold start date.",
        )

    target_batch = (
        db.query(Batch)
        .filter(Batch.id == payload.target_batch_id, Batch.is_active.is_(True))
        .first()
    )
    if target_batch is None:
        raise HTTPException(404, "Selected target batch not found or inactive.")
    if target_batch.id == hold.previous_batch_id:
        raise HTTPException(
            400,
            "Target batch must be different from the student's previous batch.",
        )

    if target_batch.capacity is not None:
        enrolled = (
            db.query(func.count(func.distinct(StudentEnrollment.student_id)))
            .join(Student, Student.id == StudentEnrollment.student_id)
            .filter(
                StudentEnrollment.batch_id == target_batch.id,
                StudentEnrollment.status == "ACTIVE",
                Student.status.in_(("ACTIVE", "ON_HOLD")),
            )
            .scalar()
            or 0
        )
        if enrolled >= target_batch.capacity:
            raise HTTPException(
                400,
                f"Batch '{target_batch.name}' has reached its maximum capacity ({target_batch.capacity}).",
            )

    student = db.query(Student).filter(Student.id == hold.student_id).first()
    if student is None:
        raise HTTPException(404, "Student profile not found.")

    # Mark prior active enrollment(s) as TRANSFERRED so historical records remain intact.
    old_enrollments = (
        db.query(StudentEnrollment)
        .filter(
            StudentEnrollment.student_id == student.id,
            StudentEnrollment.status == "ACTIVE",
        )
        .all()
    )
    for old_enr in old_enrollments:
        old_enr.status = "TRANSFERRED"
        old_enr.end_date = payload.joining_date

    # Reactivate if student previously had an enrollment in this target batch, otherwise create new.
    existing_target = (
        db.query(StudentEnrollment)
        .filter(
            StudentEnrollment.student_id == student.id,
            StudentEnrollment.academic_year_id == target_batch.academic_year_id,
            StudentEnrollment.batch_id == target_batch.id,
        )
        .first()
    )
    if existing_target:
        existing_target.status = "ACTIVE"
        existing_target.start_date = payload.joining_date
        existing_target.end_date = None
        existing_target.remarks = payload.remarks or "Transferred from previous batch"
    else:
        db.add(
            StudentEnrollment(
                student_id=student.id,
                academic_year_id=target_batch.academic_year_id,
                batch_id=target_batch.id,
                enrollment_date=payload.joining_date,
                start_date=payload.joining_date,
                status="ACTIVE",
                remarks=payload.remarks or "Transferred from previous batch",
            )
        )

    now_utc = datetime.now(timezone.utc)
    hold.status = "TRANSFERRED"
    hold.hold_type = "BATCH_TRANSFER"
    hold.target_batch_id = target_batch.id
    hold.actual_return_date = payload.joining_date
    hold.resolved_by = current_user.id
    hold.resolved_at = now_utc
    hold.resolution_remarks = payload.remarks.strip() if payload.remarks else None
    hold.updated_at = now_utc

    student.status = "ACTIVE"

    prev_batch_name = (
        hold.previous_batch.name if hold.previous_batch else "Previous Batch"
    )
    details = (
        f"Transferred from {prev_batch_name} to {target_batch.name} "
        f"effective {payload.joining_date.isoformat()}."
    )
    if hold.resolution_remarks:
        details += f" Remarks: {hold.resolution_remarks}"

    db.add(
        StudentHoldHistory(
            hold_id=hold.id,
            student_id=student.id,
            action="TRANSFERRED_TO_BATCH",
            details=details,
            previous_batch_id=hold.previous_batch_id,
            new_batch_id=target_batch.id,
            performed_by=current_user.id,
            performed_at=now_utc,
        )
    )

    db.commit()
    invalidate_leaderboard_cache()
    loaded = _load_hold_with_relations(db, hold.id)
    assert loaded is not None
    return _serialize_hold(loaded)
