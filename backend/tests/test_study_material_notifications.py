from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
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
def db_session():
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    upload_root = Path(settings.STUDY_MATERIAL_UPLOAD_DIR).resolve()
    upload_root.mkdir(parents=True, exist_ok=True)
    sub_root = upload_root / "assignment_submissions"
    sub_root.mkdir(parents=True, exist_ok=True)

    before_material_files = {p.resolve() for p in upload_root.glob("*") if p.is_file()}
    before_sub_files = {p.resolve() for p in sub_root.glob("*") if p.is_file()}

    def override_get_db():
        try:
            yield session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield session
    finally:
        app.dependency_overrides.pop(get_db, None)
        session.close()
        outer_tx.rollback()
        connection.close()

        for p in upload_root.glob("*"):
            if p.is_file() and p.resolve() not in before_material_files:
                p.unlink(missing_ok=True)
        for p in sub_root.glob("*"):
            if p.is_file() and p.resolve() not in before_sub_files:
                p.unlink(missing_ok=True)


@pytest.fixture()
def notif_ctx(db_session: Session):
    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    student_role = _get_or_create_role(db_session, RoleCode.STUDENT.value, "Student")
    faculty_role = _get_or_create_role(db_session, RoleCode.FACULTY.value, "Faculty")

    course = Course(
        code=f"NTF-{suffix}",
        name=f"Notif Course {suffix}",
        duration_months=6,
        is_active=True,
    )
    academic_year = AcademicYear(
        name=f"AY-N-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    db_session.add_all([course, academic_year])
    db_session.flush()

    batch_a = Batch(
        course_id=course.id,
        academic_year_id=academic_year.id,
        code=f"NBA-{suffix}",
        name=f"Batch A {suffix}",
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=academic_year.id,
        code=f"NBB-{suffix}",
        name=f"Batch B {suffix}",
        is_active=True,
    )
    db_session.add_all([batch_a, batch_b])
    db_session.flush()

    def make_user(tag: str, role_id):
        u = User(
            full_name=f"{tag} {suffix}",
            email=f"{tag.lower()}.{suffix}@example.com",
            password_hash=pw_hash,
            role_id=role_id,
            is_active=True,
            is_verified=True,
        )
        db_session.add(u)
        db_session.flush()
        db_session.refresh(u)
        return u

    fac_a_user = make_user("FacNotifA", faculty_role.id)
    fac_b_user = make_user("FacNotifB", faculty_role.id)
    stu_a1_user = make_user("StuNotifA1", student_role.id)
    stu_a2_user = make_user("StuNotifA2", student_role.id)
    stu_b_user = make_user("StuNotifB", student_role.id)

    fac_a = Faculty(user_id=fac_a_user.id, employee_code=f"NFA-{suffix}", is_active=True)
    fac_b = Faculty(user_id=fac_b_user.id, employee_code=f"NFB-{suffix}", is_active=True)
    stu_a1 = Student(user_id=stu_a1_user.id, student_code=f"NSA1-{suffix}", status="ACTIVE")
    stu_a2 = Student(user_id=stu_a2_user.id, student_code=f"NSA2-{suffix}", status="ACTIVE")
    stu_b = Student(user_id=stu_b_user.id, student_code=f"NSB-{suffix}", status="ACTIVE")
    db_session.add_all([fac_a, fac_b, stu_a1, stu_a2, stu_b])
    db_session.flush()

    db_session.add_all(
        [
            FacultyBatchAssignment(faculty_id=fac_a.id, batch_id=batch_a.id, is_active=True),
            FacultyBatchAssignment(faculty_id=fac_b.id, batch_id=batch_b.id, is_active=True),
            StudentEnrollment(
                student_id=stu_a1.id,
                batch_id=batch_a.id,
                academic_year_id=academic_year.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=stu_a2.id,
                batch_id=batch_a.id,
                academic_year_id=academic_year.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=stu_b.id,
                batch_id=batch_b.id,
                academic_year_id=academic_year.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
        ]
    )
    db_session.flush()

    def headers(user: User) -> dict[str, str]:
        token, _ = create_access_token(user.id)
        return {"Authorization": f"Bearer {token}"}

    return {
        "client": TestClient(app),
        "batch_a": batch_a,
        "batch_b": batch_b,
        "fac_a_user": fac_a_user,
        "fac_b_user": fac_b_user,
        "stu_a1_user": stu_a1_user,
        "stu_a2_user": stu_a2_user,
        "stu_b_user": stu_b_user,
        "headers": headers,
    }


def test_student_and_faculty_study_material_notifications_lifecycle(notif_ctx: dict):
    client: TestClient = notif_ctx["client"]
    headers = notif_ctx["headers"]
    batch_a = notif_ctx["batch_a"]

    fac_a_hdr = headers(notif_ctx["fac_a_user"])
    fac_b_hdr = headers(notif_ctx["fac_b_user"])
    stu_a1_hdr = headers(notif_ctx["stu_a1_user"])
    stu_a2_hdr = headers(notif_ctx["stu_a2_user"])
    stu_b_hdr = headers(notif_ctx["stu_b_user"])

    # 1. Faculty publishes NOTES and ASSIGNMENTS for Batch A
    note_res = client.post(
        "/api/v1/study-materials",
        headers=fac_a_hdr,
        data={
            "title": "DBMS Normalization Notes",
            "description": "1NF to BCNF summary",
            "subject": "DBMS",
            "topic": "Normalization",
            "category": "NOTES",
            "batch_ids": str(batch_a.id),
        },
        files={"uploaded_file": ("dbms.pdf", b"%PDF-1.4\nnotes\n", "application/pdf")},
    )
    assert note_res.status_code == 201
    note_id = note_res.json()["id"]
    assert (
        client.patch(
            f"/api/v1/study-materials/{note_id}/status",
            headers=fac_a_hdr,
            json={"status": "PUBLISHED"},
        ).status_code
        == 200
    )

    deadline_dt = datetime.now(timezone.utc) + timedelta(days=3)
    asgn_res = client.post(
        "/api/v1/study-materials",
        headers=fac_a_hdr,
        data={
            "title": "SQL Joins Assignment",
            "description": "Complete 10 queries",
            "subject": "DBMS",
            "topic": "Joins",
            "category": "ASSIGNMENTS",
            "batch_ids": str(batch_a.id),
            "submission_deadline": deadline_dt.isoformat(),
            "max_marks": "100",
            "allowed_file_types": ".pdf",
            "max_submission_file_size_mb": "5",
            "allow_resubmission": "true",
        },
        files={"uploaded_file": ("sql.pdf", b"%PDF-1.4\nsql\n", "application/pdf")},
    )
    assert asgn_res.status_code == 201
    asgn_id = asgn_res.json()["id"]
    assert (
        client.patch(
            f"/api/v1/study-materials/{asgn_id}/status",
            headers=fac_a_hdr,
            json={"status": "PUBLISHED"},
        ).status_code
        == 200
    )

    # Student A1 sees NOTES=1, ASSIGNMENTS=1; Student B (Batch B) sees 0
    s_a1_sum = client.get("/api/v1/study-materials/notifications/summary", headers=stu_a1_hdr).json()
    assert s_a1_sum["counts"]["NOTES"] == 1
    assert s_a1_sum["counts"]["ASSIGNMENTS"] == 1
    assert s_a1_sum["total_unread"] == 2

    s_b_sum = client.get("/api/v1/study-materials/notifications/summary", headers=stu_b_hdr).json()
    assert s_b_sum["total_unread"] == 0

    # 2. Faculty updates note metadata, replaces note file, and changes assignment deadline
    assert (
        client.patch(
            f"/api/v1/study-materials/{note_id}",
            headers=fac_a_hdr,
            json={"title": "DBMS Normalization Notes v2"},
        ).status_code
        == 200
    )
    assert (
        client.put(
            f"/api/v1/study-materials/{note_id}/file",
            headers=fac_a_hdr,
            files={"uploaded_file": ("dbms_v2.pdf", b"%PDF-1.4\nv2\n", "application/pdf")},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/study-materials/{asgn_id}",
            headers=fac_a_hdr,
            json={"submission_deadline": (deadline_dt + timedelta(days=2)).isoformat()},
        ).status_code
        == 200
    )

    s_a1_list = client.get("/api/v1/study-materials/notifications", headers=stu_a1_hdr).json()
    event_types_a1 = {item["event_type"] for item in s_a1_list["items"]}
    assert "MATERIAL_PUBLISHED" in event_types_a1
    assert "ASSIGNMENT_PUBLISHED" in event_types_a1
    assert "MATERIAL_UPDATED" in event_types_a1
    assert "DEADLINE_CHANGED" in event_types_a1

    # 3. Student A1 submits assignment, adds extra file & clarification comment -> Faculty A notified (Faculty B NOT)
    sub1 = client.post(
        f"/api/v1/study-materials/{asgn_id}/submissions",
        headers=stu_a1_hdr,
        data={"submission_comments": "Initial solution"},
        files={"files": ("sol1.pdf", b"%PDF-1.4\nsol1\n", "application/pdf")},
    )
    assert sub1.status_code == 201
    sub1_id = sub1.json()["id"]

    assert (
        client.post(
            f"/api/v1/study-materials/{asgn_id}/submissions/{sub1_id}/files",
            headers=stu_a1_hdr,
            files={"files": ("extra.pdf", b"%PDF-1.4\nextra\n", "application/pdf")},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/study-materials/{asgn_id}/submissions/{sub1_id}/comments",
            headers=stu_a1_hdr,
            json={"comment": "Added ER diagram in extra.pdf"},
        ).status_code
        == 200
    )

    # 4. Faculty A checks assignment, updates feedback, and requests resubmission
    assert (
        client.post(
            f"/api/v1/study-materials/{asgn_id}/submissions/{sub1_id}/evaluate",
            headers=fac_a_hdr,
            json={"action": "PUBLISH_EVALUATION", "marks_obtained": 85, "faculty_feedback": "Good joins"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/study-materials/{asgn_id}/submissions/{sub1_id}/evaluate",
            headers=fac_a_hdr,
            json={"action": "REQUEST_RESUBMISSION", "faculty_feedback": "Include query 10"},
        ).status_code
        == 200
    )

    # Student A1 submits Attempt 2 -> Faculty A gets STUDENT_RESUBMITTED too
    sub2 = client.post(
        f"/api/v1/study-materials/{asgn_id}/submissions",
        headers=stu_a1_hdr,
        files={"files": ("sol2.pdf", b"%PDF-1.4\nsol2\n", "application/pdf")},
    )
    assert sub2.status_code == 201

    fac_a_notifs = client.get("/api/v1/study-materials/notifications", headers=fac_a_hdr).json()
    fac_events = {item["event_type"] for item in fac_a_notifs["items"]}
    assert "STUDENT_SUBMITTED" in fac_events
    assert "STUDENT_FILES_ADDED" in fac_events
    assert "STUDENT_COMMENTED" in fac_events
    assert "STUDENT_RESUBMITTED" in fac_events
    assert fac_a_notifs["counts"]["ASSIGNMENTS"] >= 2

    fac_b_sum = client.get("/api/v1/study-materials/notifications/summary", headers=fac_b_hdr).json()
    assert fac_b_sum["total_unread"] == 0

    # Student A1 has SUBMISSION_CHECKED / RESUBMISSION_REQUESTED, whereas Student A2 does NOT!
    s_a1_events = {
        item["event_type"]
        for item in client.get("/api/v1/study-materials/notifications", headers=stu_a1_hdr).json()["items"]
    }
    s_a2_events = {
        item["event_type"]
        for item in client.get("/api/v1/study-materials/notifications", headers=stu_a2_hdr).json()["items"]
    }
    assert "SUBMISSION_CHECKED" in s_a1_events
    assert "RESUBMISSION_REQUESTED" in s_a1_events
    assert "SUBMISSION_CHECKED" not in s_a2_events

    # 5. Mark individual read, mark category read, mark all read
    first_notif_id = fac_a_notifs["items"][0]["id"]
    prev_total = fac_a_notifs["total_unread"]
    after_one = client.post(
        "/api/v1/study-materials/notifications/mark-read",
        headers=fac_a_hdr,
        json={"notification_id": first_notif_id},
    ).json()
    assert after_one["total_unread"] == prev_total - 1

    after_all_fac = client.post(
        "/api/v1/study-materials/notifications/mark-read",
        headers=fac_a_hdr,
        json={"mark_all": True},
    ).json()
    assert after_all_fac["total_unread"] == 0

    # Student A1 unread counts remained untouched when Faculty A marked theirs read
    assert (
        client.get("/api/v1/study-materials/notifications/summary", headers=stu_a1_hdr).json()["total_unread"]
        > 0
    )

    after_notes_stu = client.post(
        "/api/v1/study-materials/notifications/mark-read",
        headers=stu_a1_hdr,
        json={"category": "NOTES"},
    ).json()
    assert after_notes_stu["counts"]["NOTES"] == 0
    assert after_notes_stu["counts"]["ASSIGNMENTS"] > 0
