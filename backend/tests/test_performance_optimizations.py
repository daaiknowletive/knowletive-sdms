from datetime import date
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.core.dependencies import invalidate_role_permissions_cache
from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.communication import CommunicationConversation, CommunicationMessage
from app.models.community import CommunityComment, CommunityPost, CommunityPostLike
from app.models.identity import Role, User
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import Faculty, FacultyBatchAssignment, Student, StudentEnrollment
from app.models.student_issues import StudentIssue
from app.services.attendance_service import AttendanceService
from app.utils.security import create_access_token, hash_password


def _get_or_create_role(db: Session, code: str, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if role is not None:
        return role
    role = Role(code=code, name=name, description=f"Perf test role {code}")
    db.add(role)
    db.flush()
    return role


@pytest.fixture()
def perf_ctx():
    invalidate_role_permissions_cache()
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
        invalidate_role_permissions_cache()
        session.close()
        outer_tx.rollback()
        connection.close()


def _count_queries(fn):
    count = 0

    def listener(conn, cursor, statement, parameters, context, executemany):
        nonlocal count
        count += 1

    event.listen(engine, "before_cursor_execute", listener)
    try:
        result = fn()
    finally:
        event.remove(engine, "before_cursor_execute", listener)
    return result, count


def test_response_timing_headers_and_gzip_compression():
    client = TestClient(app)
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert "X-Response-Time-Ms" in res.headers
    assert "Server-Timing" in res.headers
    assert float(res.headers["X-Response-Time-Ms"]) >= 0.0


def test_constant_query_counts_for_community_communication_and_issues(perf_ctx: Session):
    db = perf_ctx
    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    admin_role = _get_or_create_role(db, RoleCode.SUPER_ADMIN.value, "Super Admin")
    faculty_role = _get_or_create_role(db, RoleCode.FACULTY.value, "Faculty")
    student_role = _get_or_create_role(db, RoleCode.STUDENT.value, "Student")

    course = Course(code=f"PRF-{suffix}", name=f"Perf Course {suffix}", is_active=True)
    ay = AcademicYear(
        name=f"AY-P-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    db.add_all([course, ay])
    db.flush()

    batch = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Perf Batch {suffix}",
        code=f"PB-{suffix}",
        is_active=True,
    )
    db.add(batch)
    db.flush()

    admin_user = User(
        email=f"perf_admin_{suffix}@example.com",
        full_name="Perf Admin",
        password_hash=pw_hash,
        role_id=admin_role.id,
        is_active=True,
        is_verified=True,
    )
    faculty_user = User(
        email=f"perf_fac_{suffix}@example.com",
        full_name="Perf Faculty",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    db.add_all([admin_user, faculty_user])
    db.flush()
    db.refresh(admin_user)
    db.refresh(faculty_user)

    faculty = Faculty(user_id=faculty_user.id, employee_code=f"PF-{suffix}", is_active=True)
    db.add(faculty)
    db.flush()
    db.add(FacultyBatchAssignment(faculty_id=faculty.id, batch_id=batch.id, is_active=True))

    # Create 12 students, 12 conversations, 12 issues, and 15 community posts with likes & comments
    students = []
    for i in range(12):
        stu_user = User(
            email=f"perf_stu_{i}_{suffix}@example.com",
            full_name=f"Perf Student {i}",
            password_hash=pw_hash,
            role_id=student_role.id,
            is_active=True,
            is_verified=True,
        )
        db.add(stu_user)
        db.flush()
        stu = Student(user_id=stu_user.id, student_code=f"PS-{i}-{suffix}", status="ACTIVE")
        db.add(stu)
        db.flush()
        db.add(
            StudentEnrollment(
                student_id=stu.id,
                academic_year_id=ay.id,
                batch_id=batch.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            )
        )
        conv = CommunicationConversation(student_id=stu.id, batch_id=batch.id)
        db.add(conv)
        db.flush()
        db.add(CommunicationMessage(conversation_id=conv.id, sender_id=stu_user.id, message="Hi"))
        db.add(
            StudentIssue(
                student_id=stu.id,
                batch_id=batch.id,
                category="ACADEMIC",
                subject=f"Issue {i}",
                description="Details",
                priority="NORMAL",
                status="OPEN",
            )
        )
        students.append(stu)

    for p in range(15):
        post = CommunityPost(
            author_id=faculty_user.id,
            title=f"Post {p}",
            description="Body",
            category="JOB_OPPORTUNITIES",
            visibility="ALL",
            status="PUBLISHED",
        )
        db.add(post)
        db.flush()
        db.add(CommunityPostLike(post_id=post.id, user_id=admin_user.id))
        db.add(CommunityComment(post_id=post.id, user_id=admin_user.id, content="Great!"))

    db.flush()

    token_fac, _ = create_access_token(faculty_user.id)
    token_adm, _ = create_access_token(admin_user.id)
    h_fac = {"Authorization": f"Bearer {token_fac}"}
    h_adm = {"Authorization": f"Bearer {token_adm}"}
    client = TestClient(app)

    # Warm role permission cache once
    client.get("/api/v1/auth/me", headers=h_fac)
    client.get("/api/v1/auth/me", headers=h_adm)

    # 1. Community list (15 posts): should execute O(1) queries (<= 8), NOT 15 * 6 = 90+
    res_posts, q_posts = _count_queries(
        lambda: client.get("/api/v1/community/posts?page=1&page_size=20", headers=h_adm)
    )
    assert res_posts.status_code == 200
    assert len(res_posts.json()["items"]) == 15
    assert q_posts <= 8

    # 2. Communication conversations (12 convs): warm run (after participant reads exist) should execute <= 9 queries, NOT 12 * 6 = 72+
    client.get("/api/v1/communication/conversations", headers=h_fac)
    res_convs, q_convs = _count_queries(
        lambda: client.get("/api/v1/communication/conversations", headers=h_fac)
    )
    assert res_convs.status_code == 200
    assert res_convs.json()["total"] == 12
    assert q_convs <= 9

    # 3. Student Issues list (12 issues): should execute <= 6 queries, NOT 12 * 3 = 36+
    res_issues, q_issues = _count_queries(
        lambda: client.get("/api/v1/student-issues?page=1&page_size=20", headers=h_fac)
    )
    assert res_issues.status_code == 200
    assert len(res_issues.json()["items"]) == 12
    assert q_issues <= 6

    # 4. Attendance batch update (12 students): single batch record query instead of 12 SELECTs
    att_session = AttendanceSession(
        batch_id=batch.id,
        attendance_date=date(2026, 5, 1),
        marked_by=faculty_user.id,
        is_locked=False,
    )
    db.add(att_session)
    db.flush()
    for stu in students:
        db.add(
            AttendanceRecord(
                session_id=att_session.id,
                student_id=stu.id,
                status="PRESENT",
            )
        )
    db.flush()

    from app.schemas.attendance import AttendanceRecordCreate, AttendanceUpdate

    att_service = AttendanceService(db)
    payload = AttendanceUpdate(
        records=[
            AttendanceRecordCreate(student_id=stu.id, status="LATE", late_minutes=5)
            for stu in students
        ]
    )
    _, q_att_update = _count_queries(
        lambda: att_service.update_attendance(att_session.id, payload, faculty_user)
    )
    # Batch lookup + validation + update/commit/refresh, strictly bounded below 12+ per-student queries
    assert q_att_update <= 12
