from datetime import date, timedelta
from types import SimpleNamespace
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.identity import Role, User
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.repositories.attendance_repository import AttendanceRepository
from app.utils.security import create_access_token, hash_password


def _get_or_create_role(db: Session, code: str, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if role is not None:
        return role
    role = Role(code=code, name=name, description=f"Test role {code}")
    db.add(role)
    db.flush()
    return role


@pytest.fixture()
def att_ctx():
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    def override_get_db():
        try:
            yield session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")
    student_role = _get_or_create_role(session, RoleCode.STUDENT.value, "Student")
    faculty_role = _get_or_create_role(session, RoleCode.FACULTY.value, "Faculty")

    course = Course(code=f"AT-{suffix}", name=f"Att Course {suffix}", is_active=True)
    ay = AcademicYear(
        name=f"AY-AT-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    session.add_all([course, ay])
    session.flush()

    batch_a = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Att Batch A {suffix}",
        code=f"ABA-{suffix}",
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Att Batch B {suffix}",
        code=f"ABB-{suffix}",
        is_active=True,
    )
    session.add_all([batch_a, batch_b])
    session.flush()

    faculty_user = User(
        email=f"att_fac_{suffix}@example.com",
        full_name="Att Faculty",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_a1_user = User(
        email=f"att_a1_{suffix}@example.com",
        full_name="Student A1",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_a2_user = User(
        email=f"att_a2_{suffix}@example.com",
        full_name="Student A2",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_b1_user = User(
        email=f"att_b1_{suffix}@example.com",
        full_name="Student B1",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    session.add_all([faculty_user, stu_a1_user, stu_a2_user, stu_b1_user])
    session.flush()

    faculty = Faculty(user_id=faculty_user.id, employee_code=f"AF-{suffix}", is_active=True)
    stu_a1 = Student(user_id=stu_a1_user.id, student_code=f"SA1-{suffix}", status="ACTIVE")
    stu_a2 = Student(user_id=stu_a2_user.id, student_code=f"SA2-{suffix}", status="ACTIVE")
    stu_b1 = Student(user_id=stu_b1_user.id, student_code=f"SB1-{suffix}", status="ACTIVE")
    session.add_all([faculty, stu_a1, stu_a2, stu_b1])
    session.flush()

    session.add_all(
        [
            FacultyBatchAssignment(faculty_id=faculty.id, batch_id=batch_a.id, is_active=True),
            FacultyBatchAssignment(faculty_id=faculty.id, batch_id=batch_b.id, is_active=True),
            StudentEnrollment(
                student_id=stu_a1.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=stu_a2.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=stu_b1.id,
                academic_year_id=ay.id,
                batch_id=batch_b.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
        ]
    )
    session.flush()

    tok_fac, _ = create_access_token(faculty_user.id)
    tok_a1, _ = create_access_token(stu_a1_user.id)
    tok_a2, _ = create_access_token(stu_a2_user.id)
    tok_b1, _ = create_access_token(stu_b1_user.id)

    try:
        yield SimpleNamespace(
            db=session,
            client=TestClient(app),
            batch_a=batch_a,
            batch_b=batch_b,
            stu_a1=stu_a1,
            stu_a2=stu_a2,
            stu_b1=stu_b1,
            h_fac={"Authorization": f"Bearer {tok_fac}"},
            h_a1={"Authorization": f"Bearer {tok_a1}"},
            h_a2={"Authorization": f"Bearer {tok_a2}"},
            h_b1={"Authorization": f"Bearer {tok_b1}"},
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        session.close()
        outer_tx.rollback()
        connection.close()


def _get_student_summary(client: TestClient, headers: dict):
    res_me = client.get("/api/v1/auth/me", headers=headers)
    assert res_me.status_code == 200
    res_stu = client.get("/api/v1/students/me", headers=headers)
    assert res_stu.status_code == 200
    d1, d2 = res_me.json(), res_stu.json()
    for field in (
        "absentCount",
        "totalLectures",
        "presentDays",
        "attendancePercent",
        "attendanceScore",
    ):
        assert d1[field] == d2[field]
    return d1


def test_submission_driven_attendance_lifecycle_draft_submit_edit_and_isolation(att_ctx):
    ctx = att_ctx
    today = date.today()
    day1 = today - timedelta(days=3)
    day2 = today - timedelta(days=2)
    future_day = today + timedelta(days=2)

    # 1. No sheets submitted -> 0 / 0
    s_a1 = _get_student_summary(ctx.client, ctx.h_a1)
    assert s_a1["totalLectures"] == 0
    assert s_a1["absentCount"] == 0
    assert s_a1["presentDays"] == 0
    assert s_a1["attendancePercent"] == 0.0
    assert s_a1["attendanceScore"] == 0.0

    # 2. Save as Draft (is_submitted=False) -> must NOT count toward lectures or absences!
    draft_res = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": str(day1),
            "is_submitted": False,
            "records": [
                {"student_id": str(ctx.stu_a1.id), "status": "ABSENT"},
                {"student_id": str(ctx.stu_a2.id), "status": "PRESENT"},
            ],
        },
    )
    assert draft_res.status_code == 201
    assert draft_res.json()["is_submitted"] is False
    assert draft_res.json()["submitted_at"] is None

    s_a1 = _get_student_summary(ctx.client, ctx.h_a1)
    assert s_a1["totalLectures"] == 0
    assert s_a1["absentCount"] == 0

    # 3. Promote Draft to Submitted via POST/submit (repeated save for same batch+date does NOT duplicate!)
    submit_draft = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": str(day1),
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.stu_a1.id), "status": "ABSENT"},
                {"student_id": str(ctx.stu_a2.id), "status": "PRESENT"},
            ],
        },
    )
    assert submit_draft.status_code == 201
    sheet_1_id = submit_draft.json()["id"]
    assert submit_draft.json()["is_submitted"] is True
    assert submit_draft.json()["submitted_at"] is not None

    # Duplicate POST on already-submitted sheet is rejected with 409 (no duplicate lectures)
    dup_post = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": str(day1),
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.stu_a1.id), "status": "PRESENT"},
                {"student_id": str(ctx.stu_a2.id), "status": "PRESENT"},
            ],
        },
    )
    assert dup_post.status_code == 409

    # Check A1 (1 absent out of 1) vs A2 (0 absent out of 1) vs B1 (different batch: 0 / 0)
    s_a1 = _get_student_summary(ctx.client, ctx.h_a1)
    s_a2 = _get_student_summary(ctx.client, ctx.h_a2)
    s_b1 = _get_student_summary(ctx.client, ctx.h_b1)
    assert s_a1["totalLectures"] == 1 and s_a1["absentCount"] == 1 and s_a1["attendancePercent"] == 0.0
    assert s_a2["totalLectures"] == 1 and s_a2["absentCount"] == 0 and s_a2["attendancePercent"] == 100.0
    assert s_b1["totalLectures"] == 0 and s_b1["absentCount"] == 0

    # 4. Submit second lecture (day2) and a future-dated lecture (future_day -> ignored!)
    res_day2 = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": str(day2),
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.stu_a1.id), "status": "PRESENT"},
                {"student_id": str(ctx.stu_a2.id), "status": "ABSENT"},
            ],
        },
    )
    assert res_day2.status_code == 201

    res_future = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": str(future_day),
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.stu_a1.id), "status": "ABSENT"},
                {"student_id": str(ctx.stu_a2.id), "status": "ABSENT"},
            ],
        },
    )
    assert res_future.status_code == 201

    # Future sheet excluded -> totalLectures == 2, A1: 1 absent (50.0%, score 5.0), A2: 1 absent (50.0%, score 5.0)
    s_a1 = _get_student_summary(ctx.client, ctx.h_a1)
    assert s_a1["totalLectures"] == 2
    assert s_a1["absentCount"] == 1
    assert s_a1["presentDays"] == 1
    assert s_a1["attendancePercent"] == 50.0
    assert s_a1["attendanceScore"] == 5.0

    # 5. Edit sheet 1: change A1 from ABSENT -> PRESENT via PATCH; lecture count stays 2, A1 absences drop to 0
    patch_res = ctx.client.patch(
        f"/api/v1/attendance/{sheet_1_id}",
        headers=ctx.h_fac,
        json={
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.stu_a1.id), "status": "PRESENT"},
                {"student_id": str(ctx.stu_a2.id), "status": "PRESENT"},
            ],
        },
    )
    assert patch_res.status_code == 200

    # Submitted sheet cannot be reverted to draft
    revert_res = ctx.client.patch(
        f"/api/v1/attendance/{sheet_1_id}",
        headers=ctx.h_fac,
        json={
            "is_submitted": False,
            "records": [
                {"student_id": str(ctx.stu_a1.id), "status": "PRESENT"},
                {"student_id": str(ctx.stu_a2.id), "status": "PRESENT"},
            ],
        },
    )
    assert revert_res.status_code == 400

    s_a1 = _get_student_summary(ctx.client, ctx.h_a1)
    s_a2 = _get_student_summary(ctx.client, ctx.h_a2)
    assert s_a1["totalLectures"] == 2
    assert s_a1["absentCount"] == 0
    assert s_a1["presentDays"] == 2
    assert s_a1["attendancePercent"] == 100.0
    assert s_a1["attendanceScore"] == 10.0

    assert s_a2["totalLectures"] == 2
    assert s_a2["absentCount"] == 1
    assert s_a2["attendancePercent"] == 50.0

    # Batch-level aggregation helper matches individual student calculations
    batch_map = AttendanceRepository(ctx.db).get_batch_attendance_summaries(
        ctx.batch_a.id,
        [ctx.stu_a1.id, ctx.stu_a2.id],
    )
    assert batch_map[ctx.stu_a1.id]["attendanceScore"] == 10.0
    assert batch_map[ctx.stu_a2.id]["attendanceScore"] == 5.0
