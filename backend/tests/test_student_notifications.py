from datetime import date
from types import SimpleNamespace
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.communication import CommunicationConversation
from app.models.identity import Role, User
from app.models.notification import Announcement, Notification
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.models.student_issues import StudentIssue
from app.services.communication_service import CommunicationService
from app.services.notification_service import NotificationService
from app.services.student_issue_service import StudentIssueService
from app.services.student_notification_service import (
    STUDENT_SIDEBAR_MODULES,
    StudentNotificationService,
)
from app.services.study_material_service import StudyMaterialService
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
    """Provide an isolated transactional PostgreSQL session rolled back after each test."""
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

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


@pytest.fixture()
def test_context(db_session: Session):
    """Create isolated Course, AcademicYear, Batch A/B, Faculty, SuperAdmin, and Students A/B."""
    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    student_role = _get_or_create_role(db_session, RoleCode.STUDENT.value, "Student")
    faculty_role = _get_or_create_role(db_session, RoleCode.FACULTY.value, "Faculty")
    admin_role = _get_or_create_role(
        db_session, RoleCode.SUPER_ADMIN.value, "Super Admin"
    )

    course = Course(
        code=f"TST-{suffix}",
        name=f"Test Course {suffix}",
        duration_months=6,
        is_active=True,
    )
    academic_year = AcademicYear(
        name=f"AY-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    db_session.add_all([course, academic_year])
    db_session.flush()

    batch_a = Batch(
        course_id=course.id,
        academic_year_id=academic_year.id,
        name=f"Batch A {suffix}",
        code=f"BA-{suffix}",
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=academic_year.id,
        name=f"Batch B {suffix}",
        code=f"BB-{suffix}",
        is_active=True,
    )
    db_session.add_all([batch_a, batch_b])
    db_session.flush()

    admin_user = User(
        email=f"admin_{suffix}@example.com",
        full_name="Test Super Admin",
        password_hash=pw_hash,
        role_id=admin_role.id,
        is_active=True,
        is_verified=True,
    )
    faculty_user = User(
        email=f"faculty_{suffix}@example.com",
        full_name="Test Faculty",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    student_a_user = User(
        email=f"student_a_{suffix}@example.com",
        full_name="Student Alpha",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    student_b_user = User(
        email=f"student_b_{suffix}@example.com",
        full_name="Student Beta",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    db_session.add_all([admin_user, faculty_user, student_a_user, student_b_user])
    db_session.flush()

    # Load relationship role onto users cleanly
    for u in (admin_user, faculty_user, student_a_user, student_b_user):
        db_session.refresh(u)

    faculty = Faculty(
        user_id=faculty_user.id,
        employee_code=f"EMP-{suffix}",
        is_active=True,
    )
    student_a = Student(
        user_id=student_a_user.id,
        student_code=f"STU-A-{suffix}",
        status="ACTIVE",
    )
    student_b = Student(
        user_id=student_b_user.id,
        student_code=f"STU-B-{suffix}",
        status="ACTIVE",
    )
    db_session.add_all([faculty, student_a, student_b])
    db_session.flush()

    db_session.add_all(
        [
            FacultyBatchAssignment(
                faculty_id=faculty.id,
                batch_id=batch_a.id,
                is_active=True,
            ),
            FacultyBatchAssignment(
                faculty_id=faculty.id,
                batch_id=batch_b.id,
                is_active=True,
            ),
            StudentEnrollment(
                student_id=student_a.id,
                academic_year_id=academic_year.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=student_b.id,
                academic_year_id=academic_year.id,
                batch_id=batch_b.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
        ]
    )
    db_session.flush()

    token_a, _ = create_access_token(student_a_user.id)
    token_b, _ = create_access_token(student_b_user.id)
    token_faculty, _ = create_access_token(faculty_user.id)

    client = TestClient(app)

    return SimpleNamespace(
        db=db_session,
        client=client,
        batch_a=batch_a,
        batch_b=batch_b,
        admin_user=admin_user,
        faculty_user=faculty_user,
        student_a_user=student_a_user,
        student_b_user=student_b_user,
        student_a=student_a,
        student_b=student_b,
        headers_a={"Authorization": f"Bearer {token_a}"},
        headers_b={"Authorization": f"Bearer {token_b}"},
        headers_faculty={"Authorization": f"Bearer {token_faculty}"},
    )


def test_sidebar_badges_auth_and_initial_zero_counts(test_context):
    ctx = test_context

    # Unauthenticated request rejected
    unauth = ctx.client.get("/api/v1/student/sidebar-badges")
    assert unauth.status_code == 401

    # Non-student role rejected
    forbidden = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_faculty
    )
    assert forbidden.status_code == 403

    # Authenticated student sees all 10 module keys with zero counts
    res = ctx.client.get("/api/v1/student/sidebar-badges", headers=ctx.headers_a)
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["total_unread"] == 0
    assert set(body["counts"].keys()) == set(STUDENT_SIDEBAR_MODULES)
    assert all(v == 0 for v in body["counts"].values())


def test_study_material_batch_scoping_multiple_uploads_idempotency_and_clear(
    test_context,
):
    ctx = test_context
    material_service = StudyMaterialService(ctx.db)

    # Upload and publish 5 study materials to Batch A only
    material_ids = []
    for idx in range(5):
        created = material_service.create_material(
            payload={
                "title": f"Batch A Notes {idx + 1}",
                "category": "NOTES",
                "batch_ids": [ctx.batch_a.id],
            },
            file_data={
                "original_filename": f"notes_{idx}.pdf",
                "stored_filename": f"stored_{uuid.uuid4().hex}.pdf",
                "storage_path": f"/tmp/stored_{idx}.pdf",
                "content_type": "application/pdf",
                "file_extension": ".pdf",
                "file_size": 1024,
            },
            current_user=ctx.faculty_user,
        )
        material_service.update_status(created["id"], "PUBLISHED", ctx.faculty_user)
        material_ids.append(created["id"])

    # Attempt duplicate notification insertion for the same resource -> ignored
    StudentNotificationService.notify_students_for_batches(
        ctx.db,
        batch_ids=[ctx.batch_a.id],
        module_slug="study-materials",
        notification_type="UPLOAD",
        title="Duplicate attempt",
        message="Should be deduplicated",
        reference_id=material_ids[0],
        reference_type="STUDY_MATERIAL",
        exclude_user_id=ctx.faculty_user.id,
    )
    ctx.db.commit()

    # Student A (Batch A) has 5 unread; Student B (Batch B) has 0
    res_a = ctx.client.get("/api/v1/student/sidebar-badges", headers=ctx.headers_a)
    res_b = ctx.client.get("/api/v1/student/sidebar-badges", headers=ctx.headers_b)
    assert res_a.status_code == 200
    assert res_a.json()["counts"]["study-materials"] == 5
    assert res_a.json()["total_unread"] == 5
    assert res_b.json()["counts"]["study-materials"] == 0
    assert res_b.json()["total_unread"] == 0

    # Student A visits study-materials -> mark-read clears to 0
    mark_res = ctx.client.post(
        "/api/v1/student/sidebar-badges/mark-read",
        json={"module": "study-materials"},
        headers=ctx.headers_a,
    )
    assert mark_res.status_code == 200
    assert mark_res.json()["success"] is True
    assert mark_res.json()["unread_count"] == 0
    assert mark_res.json()["total_unread"] == 0

    # Re-calling mark-read is idempotent
    mark_again = ctx.client.post(
        "/api/v1/student/sidebar-badges/mark-read",
        json={"module": "study-materials"},
        headers=ctx.headers_a,
    )
    assert mark_again.status_code == 200
    assert mark_again.json()["unread_count"] == 0

    # Persistence check: badge stays 0, and historical rows still exist with read_at set
    refetch_a = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_a
    )
    assert refetch_a.json()["counts"]["study-materials"] == 0

    persisted_rows = ctx.db.scalars(
        select(Notification).where(
            Notification.student_id == ctx.student_a.id,
            Notification.module_slug == "study-materials",
        )
    ).all()
    assert len(persisted_rows) == 5
    assert all(row.is_read and row.read_at is not None for row in persisted_rows)

    # New upload increments back to 1
    extra = material_service.create_material(
        payload={
            "title": "Batch A Notes 6",
            "category": "NOTES",
            "batch_ids": [ctx.batch_a.id],
        },
        file_data={
            "original_filename": "notes_6.pdf",
            "stored_filename": f"stored_{uuid.uuid4().hex}.pdf",
            "storage_path": "/tmp/stored_6.pdf",
            "content_type": "application/pdf",
            "file_extension": ".pdf",
            "file_size": 2048,
        },
        current_user=ctx.faculty_user,
    )
    material_service.update_status(extra["id"], "PUBLISHED", ctx.faculty_user)

    after_new = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_a
    )
    assert after_new.json()["counts"]["study-materials"] == 1

    # Invalid module slug returns 422
    bad_mod = ctx.client.post(
        "/api/v1/student/sidebar-badges/mark-read",
        json={"module": "non-existent-module"},
        headers=ctx.headers_a,
    )
    assert bad_mod.status_code == 422


def test_communication_issue_and_announcement_triggers(test_context):
    ctx = test_context

    # 1. Faculty Communication: student sends message -> NO self-notification; faculty replies -> notification for Student A only
    comm_service = CommunicationService(ctx.db)
    conv = CommunicationConversation(
        student_id=ctx.student_a.id,
        batch_id=ctx.batch_a.id,
    )
    ctx.db.add(conv)
    ctx.db.flush()

    comm_service.send_message(
        conv.id, "Hello Sir, I have a question.", ctx.student_a_user
    )
    badges_after_self = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_a
    ).json()
    assert badges_after_self["counts"]["faculty-communication"] == 0

    comm_service.send_message(
        conv.id, "Sure, here is the explanation.", ctx.faculty_user
    )

    # 2. Report an Issue: student submits issue -> no self-notification; faculty replies -> notifies owner Student A only
    issue_service = StudentIssueService(ctx.db)
    issue = StudentIssue(
        student_id=ctx.student_a.id,
        batch_id=ctx.batch_a.id,
        category="ACADEMIC",
        subject="Lab timing issue",
        description="Need clarification on lab slots.",
        priority="NORMAL",
        status="OPEN",
    )
    ctx.db.add(issue)
    ctx.db.flush()

    issue_service.add_message(
        issue.id, "Following up.", ctx.student_a_user
    )
    badges_after_self_issue = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_a
    ).json()
    assert badges_after_self_issue["counts"]["report-issue"] == 0

    issue_service.add_message(
        issue.id, "We updated the schedule.", ctx.faculty_user
    )

    # 3. Announcement targeted to Batch A
    notif_mgr = NotificationService(ctx.db)
    ann = Announcement(
        title="Batch A Orientation",
        message="Join tomorrow at 10 AM.",
        audience="BATCH",
        target_batch_id=ctx.batch_a.id,
        status="DRAFT",
        created_by=ctx.admin_user.id,
    )
    ctx.db.add(ann)
    ctx.db.flush()
    notif_mgr.publish_announcement(ann.id, ctx.admin_user)

    # Verify Student A vs Student B
    a_counts = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_a
    ).json()
    b_counts = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_b
    ).json()

    assert a_counts["counts"]["faculty-communication"] == 1
    assert a_counts["counts"]["report-issue"] == 1
    assert a_counts["counts"]["announcements"] == 1
    assert a_counts["total_unread"] == 3

    assert b_counts["total_unread"] == 0


def test_individual_and_mark_all_notifications_stay_synced_with_badges(
    test_context,
):
    ctx = test_context

    StudentNotificationService.notify_student_ids(
        ctx.db,
        student_ids=[ctx.student_a.id],
        module_slug="academic-scoring",
        notification_type="GRADE",
        title="Midterm Score Published",
        message="Your Midterm score is 92%.",
        reference_id=uuid.uuid4(),
        reference_type="SCORING",
    )
    StudentNotificationService.notify_student_ids(
        ctx.db,
        student_ids=[ctx.student_a.id],
        module_slug="project-development",
        notification_type="PROJECT",
        title="Project Milestone Assigned",
        message="Milestone 1 is due Friday.",
        reference_id=uuid.uuid4(),
        reference_type="PROJECT",
    )
    ctx.db.commit()

    list_res = ctx.client.get(
        "/api/v1/student/notifications?page=1&page_size=20",
        headers=ctx.headers_a,
    )
    assert list_res.status_code == 200
    data = list_res.json()
    assert data["unread_count"] == 2
    assert len(data["items"]) == 2

    first_id = data["items"][0]["id"]
    single_mark = ctx.client.post(
        f"/api/v1/student/notifications/{first_id}/mark-read",
        headers=ctx.headers_a,
    )
    assert single_mark.status_code == 200
    assert single_mark.json()["is_read"] is True

    badges_mid = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_a
    ).json()
    assert badges_mid["total_unread"] == 1

    # Mark all remaining as read
    mark_all = ctx.client.post(
        "/api/v1/student/notifications/mark-all-read",
        headers=ctx.headers_a,
    )
    assert mark_all.status_code == 200
    assert mark_all.json()["total_unread"] == 0

    badges_end = ctx.client.get(
        "/api/v1/student/sidebar-badges", headers=ctx.headers_a
    ).json()
    assert badges_end["total_unread"] == 0

    total_rows = ctx.db.scalar(
        select(func.count(Notification.id)).where(
            Notification.student_id == ctx.student_a.id
        )
    )
    assert total_rows == 2
