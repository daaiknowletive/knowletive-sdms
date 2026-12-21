from datetime import date, timedelta
from types import SimpleNamespace
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import PermissionCode
from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.identity import Permission, Role, User
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.models.student_hold import StudentHold, StudentHoldHistory
from app.repositories.attendance_repository import AttendanceRepository
from app.utils.security import create_access_token, hash_password


def _ensure_role_with_perms(
    db: Session,
    code: str,
    name: str,
    perm_codes: list[str],
) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if role is None:
        role = Role(code=code, name=name, description=f"Test role {code}")
        db.add(role)
        db.flush()
    existing_codes = {p.code for p in role.permissions}
    for pcode in perm_codes:
        if pcode not in existing_codes:
            perm = db.scalar(select(Permission).where(Permission.code == pcode))
            if perm is None:
                perm = Permission(
                    code=pcode,
                    name=pcode,
                    module="TEST",
                    description=pcode,
                )
                db.add(perm)
                db.flush()
            role.permissions.append(perm)
    db.flush()
    return role


@pytest.fixture()
def hold_ctx():
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    session.query(StudentHoldHistory).delete()
    session.query(StudentHold).delete()
    session.flush()

    def override_get_db():
        try:
            yield session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    admin_role = _ensure_role_with_perms(
        session,
        RoleCode.SUPER_ADMIN.value,
        "Super Admin",
        [
            PermissionCode.ATTENDANCE_VIEW.value,
            PermissionCode.ATTENDANCE_MANAGE.value,
        ],
    )
    faculty_role = _ensure_role_with_perms(
        session,
        RoleCode.FACULTY.value,
        "Faculty",
        [
            PermissionCode.ATTENDANCE_VIEW.value,
            PermissionCode.ATTENDANCE_MANAGE.value,
        ],
    )
    student_role = _ensure_role_with_perms(
        session,
        RoleCode.STUDENT.value,
        "Student",
        [],
    )

    course = Course(code=f"HC-{suffix}", name=f"Hold Course {suffix}", is_active=True)
    ay = AcademicYear(
        name=f"AY-H-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2027, 12, 31),
        is_current=False,
    )
    session.add_all([course, ay])
    session.flush()

    batch_a = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Hold Batch A {suffix}",
        code=f"HBA-{suffix}",
        capacity=10,
        start_date=date(2026, 2, 1),
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Upcoming Batch B {suffix}",
        code=f"HBB-{suffix}",
        capacity=5,
        start_date=date(2027, 1, 10),
        is_active=True,
    )
    session.add_all([batch_a, batch_b])
    session.flush()

    admin_user = User(
        email=f"adm_h_{suffix}@example.com",
        full_name="Hold Admin",
        password_hash=pw_hash,
        role_id=admin_role.id,
        is_active=True,
        is_verified=True,
    )
    fac_user = User(
        email=f"fac_h_{suffix}@example.com",
        full_name="Hold Faculty",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    stu1_user = User(
        email=f"stu1_h_{suffix}@example.com",
        full_name="Priya Student",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    stu2_user = User(
        email=f"stu2_h_{suffix}@example.com",
        full_name="Karan Student",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    session.add_all([admin_user, fac_user, stu1_user, stu2_user])
    session.flush()

    faculty = Faculty(user_id=fac_user.id, employee_code=f"HF-{suffix}", is_active=True)
    stu1 = Student(user_id=stu1_user.id, student_code=f"HS1-{suffix}", status="ACTIVE")
    stu2 = Student(user_id=stu2_user.id, student_code=f"HS2-{suffix}", status="ACTIVE")
    session.add_all([faculty, stu1, stu2])
    session.flush()

    session.add_all(
        [
            FacultyBatchAssignment(faculty_id=faculty.id, batch_id=batch_a.id, is_active=True),
            StudentEnrollment(
                student_id=stu1.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=stu2.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
        ]
    )
    session.flush()

    tok_adm, _ = create_access_token(admin_user.id)
    tok_fac, _ = create_access_token(fac_user.id)
    tok_s1, _ = create_access_token(stu1_user.id)

    try:
        yield SimpleNamespace(
            db=session,
            client=TestClient(app),
            batch_a=batch_a,
            batch_b=batch_b,
            stu1=stu1,
            stu2=stu2,
            stu1_user=stu1_user,
            h_adm={"Authorization": f"Bearer {tok_adm}"},
            h_fac={"Authorization": f"Bearer {tok_fac}"},
            h_s1={"Authorization": f"Bearer {tok_s1}"},
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        session.close()
        outer_tx.rollback()
        connection.close()


def test_student_hold_attendance_exclusion_rejoin_and_transfer(hold_ctx):
    ctx = hold_ctx
    day1 = date.today() - timedelta(days=6)
    day2 = date.today() - timedelta(days=5)
    hold_start = date.today() - timedelta(days=4)
    day3 = date.today() - timedelta(days=3)
    return_day = date.today() - timedelta(days=2)

    # 1. Record historical attendance before hold (day1: stu1 PRESENT, day2: stu1 ABSENT => 50%)
    for d, s1_status in ((day1, "PRESENT"), (day2, "ABSENT")):
        res = ctx.client.post(
            "/api/v1/attendance",
            headers=ctx.h_fac,
            json={
                "batch_id": str(ctx.batch_a.id),
                "attendance_date": d.isoformat(),
                "is_submitted": True,
                "records": [
                    {"student_id": str(ctx.stu1.id), "status": s1_status},
                    {"student_id": str(ctx.stu2.id), "status": "PRESENT"},
                ],
            },
        )
        assert res.status_code == 201, res.text

    # 2. Faculty & Student CANNOT place someone on hold (403)
    for headers in (ctx.h_fac, ctx.h_s1):
        deny = ctx.client.post(
            "/api/v1/student-holds/admin/place-on-hold",
            headers=headers,
            json={
                "user_id": str(ctx.stu1_user.id),
                "reason": "Health break",
                "hold_start_date": hold_start.isoformat(),
                "hold_type": "TEMPORARY_BREAK",
            },
        )
        assert deny.status_code == 403

    # 3. Admin places stu1 On Hold
    hold_res = ctx.client.post(
        "/api/v1/student-holds/admin/place-on-hold",
        headers=ctx.h_adm,
        json={
            "user_id": str(ctx.stu1_user.id),
            "reason": "Medical recovery",
            "hold_start_date": hold_start.isoformat(),
            "expected_return_date": return_day.isoformat(),
            "hold_type": "TEMPORARY_BREAK",
            "remarks": "Approved doctor note",
        },
    )
    assert hold_res.status_code == 201, hold_res.text
    hold_id = hold_res.json()["id"]
    assert hold_res.json()["status"] == "ON_HOLD"

    # Duplicate active hold rejected (409)
    dup_res = ctx.client.post(
        "/api/v1/student-holds/admin/place-on-hold",
        headers=ctx.h_adm,
        json={
            "user_id": str(ctx.stu1_user.id),
            "reason": "Second hold",
            "hold_start_date": hold_start.isoformat(),
            "hold_type": "TEMPORARY_BREAK",
        },
    )
    assert dup_res.status_code == 409

    # Student can still log in & read active hold notice
    me_hold = ctx.client.get("/api/v1/student-holds/me", headers=ctx.h_s1)
    assert me_hold.status_code == 200
    assert me_hold.json()["reason"] == "Medical recovery"

    # Faculty sees stu1 in On Hold list and NOT in active marking roster
    fac_holds = ctx.client.get(
        f"/api/v1/student-holds/faculty/on-hold-students?batch_id={ctx.batch_a.id}",
        headers=ctx.h_fac,
    )
    assert fac_holds.status_code == 200
    assert len(fac_holds.json()) == 1
    assert fac_holds.json()[0]["student_id"] == str(ctx.stu1.id)

    roster_res = ctx.client.get(
        f"/api/v1/attendance/batches/{ctx.batch_a.id}/students?attendance_date={day3.isoformat()}",
        headers=ctx.h_fac,
    )
    assert roster_res.status_code == 200
    roster_ids = {s["id"] for s in roster_res.json()}
    assert str(ctx.stu1.id) not in roster_ids
    assert str(ctx.stu2.id) in roster_ids

    # 4. Faculty marks day3 for active student stu2 only -> stu1 auto-recorded as ON_HOLD
    bad_att = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": day3.isoformat(),
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.stu1.id), "status": "ABSENT"},
                {"student_id": str(ctx.stu2.id), "status": "PRESENT"},
            ],
        },
    )
    assert bad_att.status_code == 400

    ok_att = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": day3.isoformat(),
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.stu2.id), "status": "PRESENT"},
            ],
        },
    )
    assert ok_att.status_code == 201, ok_att.text

    day3_session = (
        ctx.db.query(AttendanceSession)
        .filter(
            AttendanceSession.batch_id == ctx.batch_a.id,
            AttendanceSession.attendance_date == day3,
        )
        .first()
    )
    assert day3_session is not None
    stu1_day3_rec = (
        ctx.db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.session_id == day3_session.id,
            AttendanceRecord.student_id == ctx.stu1.id,
        )
        .first()
    )
    assert stu1_day3_rec is not None
    assert stu1_day3_rec.status == "ON_HOLD"

    # ON_HOLD day MUST be excluded from attendance totals/percentage (still 1 present / 2 lectures = 50.0%)
    summary = AttendanceRepository(ctx.db).get_student_attendance_summary(ctx.stu1_user.id)
    assert summary["totalLectures"] == 2
    assert summary["absentCount"] == 1
    assert summary["presentDays"] == 1
    assert summary["attendancePercent"] == 50.0

    # 5. Rejoin same batch restores ACTIVE status and logs history
    rejoin_res = ctx.client.post(
        f"/api/v1/student-holds/admin/{hold_id}/rejoin",
        headers=ctx.h_adm,
        json={"actual_return_date": return_day.isoformat(), "remarks": "Cleared to resume"},
    )
    assert rejoin_res.status_code == 200, rejoin_res.text
    assert rejoin_res.json()["status"] == "REJOINED"
    assert len(rejoin_res.json()["history"]) >= 2

    ctx.db.refresh(ctx.stu1)
    assert ctx.stu1.status == "ACTIVE"

    # 6. Place On Hold again and transfer to Upcoming Batch B
    hold2_res = ctx.client.post(
        "/api/v1/student-holds/admin/place-on-hold",
        headers=ctx.h_adm,
        json={
            "user_id": str(ctx.stu1_user.id),
            "reason": "Switching cohort",
            "hold_start_date": date.today().isoformat(),
            "hold_type": "BATCH_TRANSFER",
            "target_batch_id": str(ctx.batch_b.id),
        },
    )
    assert hold2_res.status_code == 201
    hold2_id = hold2_res.json()["id"]

    tr_res = ctx.client.post(
        f"/api/v1/student-holds/admin/{hold2_id}/transfer",
        headers=ctx.h_adm,
        json={
            "target_batch_id": str(ctx.batch_b.id),
            "joining_date": date.today().isoformat(),
            "remarks": "Moved to Batch B",
        },
    )
    assert tr_res.status_code == 200, tr_res.text
    assert tr_res.json()["status"] == "TRANSFERRED"

    ctx.db.refresh(ctx.stu1)
    assert ctx.stu1.status == "ACTIVE"

    # Previous enrollment preserved as TRANSFERRED, new active enrollment in Batch B
    enrollments = (
        ctx.db.query(StudentEnrollment)
        .filter(StudentEnrollment.student_id == ctx.stu1.id)
        .all()
    )
    status_by_batch = {e.batch_id: e.status for e in enrollments}
    assert status_by_batch[ctx.batch_a.id] == "TRANSFERRED"
    assert status_by_batch[ctx.batch_b.id] == "ACTIVE"

    # 7. Active attendance summary in Batch B starts fresh (0 lectures, not Batch A's history)
    fresh_summary = AttendanceRepository(ctx.db).get_student_attendance_summary(
        ctx.stu1_user.id
    )
    assert fresh_summary["totalLectures"] == 0
    assert fresh_summary["absentCount"] == 0

    # 8. Previous Batch History endpoint exposes Batch A read-only archive
    prev_res = ctx.client.get(
        "/api/v1/student-holds/me/previous-batches",
        headers=ctx.h_s1,
    )
    assert prev_res.status_code == 200, prev_res.text
    prev_items = prev_res.json()
    assert len(prev_items) == 1
    assert prev_items[0]["batch_id"] == str(ctx.batch_a.id)
    assert prev_items[0]["enrollment_status"] == "TRANSFERRED"
    assert prev_items[0]["attendance"]["total_lectures"] >= 1
