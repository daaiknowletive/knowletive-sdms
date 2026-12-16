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
from app.models.notification import Notification
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.models.study_material import AssignmentSubmissionFile, StudyMaterial
from app.models.work_submissions import WorkAssignment, WorkSubmission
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
    """Isolated transactional PostgreSQL session rolled back after each test."""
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
def assignment_ctx(db_session: Session):
    """Create Batch A/B, Faculty A (Batch A), Faculty B (Batch B), and Students A/B/C."""
    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    student_role = _get_or_create_role(db_session, RoleCode.STUDENT.value, "Student")
    faculty_role = _get_or_create_role(db_session, RoleCode.FACULTY.value, "Faculty")

    course = Course(
        code=f"ASGN-{suffix}",
        name=f"Assignment Course {suffix}",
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
        code=f"BA-{suffix}",
        name=f"Batch A {suffix}",
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=academic_year.id,
        code=f"BB-{suffix}",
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

    fac_a_user = make_user("FacultyA", faculty_role.id)
    fac_b_user = make_user("FacultyB", faculty_role.id)
    stu_a1_user = make_user("StudentA1", student_role.id)
    stu_a2_user = make_user("StudentA2", student_role.id)
    stu_b_user = make_user("StudentB", student_role.id)

    fac_a = Faculty(user_id=fac_a_user.id, employee_code=f"FA-{suffix}", is_active=True)
    fac_b = Faculty(user_id=fac_b_user.id, employee_code=f"FB-{suffix}", is_active=True)
    stu_a1 = Student(user_id=stu_a1_user.id, student_code=f"SA1-{suffix}", status="ACTIVE")
    stu_a2 = Student(user_id=stu_a2_user.id, student_code=f"SA2-{suffix}", status="ACTIVE")
    stu_b = Student(user_id=stu_b_user.id, student_code=f"SB-{suffix}", status="ACTIVE")
    db_session.add_all([fac_a, fac_b, stu_a1, stu_a2, stu_b])
    db_session.flush()

    db_session.add_all(
        [
            FacultyBatchAssignment(
                faculty_id=fac_a.id,
                batch_id=batch_a.id,
                is_active=True,
            ),
            FacultyBatchAssignment(
                faculty_id=fac_b.id,
                batch_id=batch_b.id,
                is_active=True,
            ),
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

    def auth_headers(user: User) -> dict[str, str]:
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
        "stu_a1": stu_a1,
        "stu_a2": stu_a2,
        "headers": auth_headers,
    }


def _create_assignment(
    client: TestClient,
    headers: dict[str, str],
    batch_id: uuid.UUID,
    *,
    title: str = "Python Lab 1",
    category: str = "ASSIGNMENTS",
    deadline: datetime | None = None,
    max_marks: str = "100",
    allowed_file_types: str = ".pdf,.docx",
    max_submission_file_size_mb: str = "5",
    allow_late_submission: bool = False,
    allow_resubmission: bool = False,
    publish: bool = True,
) -> dict:
    deadline_dt = deadline or (datetime.now(timezone.utc) + timedelta(days=2))
    data = {
        "title": title,
        "description": "Solve all tasks and submit PDF.",
        "subject": "Python",
        "topic": "Loops",
        "category": category,
        "batch_ids": str(batch_id),
    }
    if category == "ASSIGNMENTS":
        data.update(
            {
                "submission_deadline": deadline_dt.isoformat(),
                "max_marks": max_marks,
                "allowed_file_types": allowed_file_types,
                "max_submission_file_size_mb": max_submission_file_size_mb,
                "allow_late_submission": str(allow_late_submission).lower(),
                "allow_resubmission": str(allow_resubmission).lower(),
            }
        )

    res = client.post(
        "/api/v1/study-materials",
        headers=headers,
        data=data,
        files={"uploaded_file": ("assignment.pdf", b"%PDF-1.4\nquestion\n", "application/pdf")},
    )
    assert res.status_code == 201, res.text
    created = res.json()

    if publish:
        pub = client.patch(
            f"/api/v1/study-materials/{created['id']}/status",
            headers=headers,
            json={"status": "PUBLISHED"},
        )
        assert pub.status_code == 200, pub.text
        created = pub.json()

    return created


def test_assignment_creation_draft_publish_and_batch_visibility(
    db_session: Session,
    assignment_ctx: dict,
):
    client: TestClient = assignment_ctx["client"]
    headers = assignment_ctx["headers"]
    batch_a = assignment_ctx["batch_a"]

    # Draft assignment is invisible to students
    draft = _create_assignment(
        client,
        headers(assignment_ctx["fac_a_user"]),
        batch_a.id,
        title="Draft Assignment",
        publish=False,
    )
    assert draft["status"] == "DRAFT"
    assert draft["max_marks"] == 100.0
    assert draft["allowed_file_types"] == [".pdf", ".docx"]

    stu_a1_list = client.get(
        "/api/v1/study-materials",
        headers=headers(assignment_ctx["stu_a1_user"]),
        params={"category": "ASSIGNMENTS"},
    )
    assert stu_a1_list.status_code == 200
    assert all(item["id"] != draft["id"] for item in stu_a1_list.json()["items"])

    # Publish it -> Student A1 sees it & gets unread notification; Student B does NOT
    pub = client.patch(
        f"/api/v1/study-materials/{draft['id']}/status",
        headers=headers(assignment_ctx["fac_a_user"]),
        json={"status": "PUBLISHED"},
    )
    assert pub.status_code == 200

    stu_a1_after = client.get(
        "/api/v1/study-materials",
        headers=headers(assignment_ctx["stu_a1_user"]),
        params={"category": "ASSIGNMENTS"},
    ).json()["items"]
    assert any(
        item["id"] == draft["id"] and item["can_submit"] is True
        for item in stu_a1_after
    )

    stu_b_after = client.get(
        "/api/v1/study-materials",
        headers=headers(assignment_ctx["stu_b_user"]),
        params={"category": "ASSIGNMENTS"},
    ).json()["items"]
    assert all(item["id"] != draft["id"] for item in stu_b_after)

    # Check notification created for Student A1
    notif = db_session.scalar(
        select(Notification).where(
            Notification.user_id == assignment_ctx["stu_a1_user"].id,
            Notification.module_slug == "study-materials",
            Notification.reference_id == uuid.UUID(draft["id"]),
        )
    )
    assert notif is not None

    # Non-assignment NOTES category stays non-submittable
    note = _create_assignment(
        client,
        headers(assignment_ctx["fac_a_user"]),
        batch_a.id,
        title="Python Notes",
        category="NOTES",
        publish=True,
    )
    note_sub = client.post(
        f"/api/v1/study-materials/{note['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        files={"files": ("answer.pdf", b"%PDF-1.4\nnotes\n", "application/pdf")},
    )
    assert note_sub.status_code == 400


def test_student_submission_validation_deadline_and_late_rules(
    assignment_ctx: dict,
):
    client: TestClient = assignment_ctx["client"]
    headers = assignment_ctx["headers"]
    batch_a = assignment_ctx["batch_a"]

    # 1. File type & magic bytes & size validation
    asgn = _create_assignment(
        client,
        headers(assignment_ctx["fac_a_user"]),
        batch_a.id,
        title="Strict PDF Task",
        allowed_file_types=".pdf",
        max_submission_file_size_mb="1",
        allow_late_submission=False,
        allow_resubmission=False,
    )

    bad_ext = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        files={"files": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    bad_magic = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        files={"files": ("fake.pdf", b"NOT_A_PDF", "application/pdf")},
    )
    assert bad_magic.status_code == 400

    oversized = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        files={
            "files": (
                "huge.pdf",
                b"%PDF-1.4\n" + b"0" * (1024 * 1024 + 100),
                "application/pdf",
            )
        },
    )
    assert oversized.status_code == 413

    # Valid submission succeeds and blocks duplicate submission when allow_resubmission=False
    ok_sub = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        data={"submission_comments": "First attempt"},
        files={"files": ("solution.pdf", b"%PDF-1.4\nmy solution\n", "application/pdf")},
    )
    assert ok_sub.status_code == 201, ok_sub.text
    sub_data = ok_sub.json()
    assert sub_data["submission_status"] == "SUBMITTED"
    assert sub_data["is_late"] is False
    assert sub_data["attempt_number"] == 1
    assert len(sub_data["files"]) == 1

    dup_sub = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        files={"files": ("solution2.pdf", b"%PDF-1.4\ndup\n", "application/pdf")},
    )
    assert dup_sub.status_code == 400

    # 2. Past deadline with allow_late_submission=False blocked
    past_closed = _create_assignment(
        client,
        headers(assignment_ctx["fac_a_user"]),
        batch_a.id,
        title="Closed Assignment",
        deadline=datetime.now(timezone.utc) - timedelta(hours=2),
        allow_late_submission=False,
    )
    closed_res = client.post(
        f"/api/v1/study-materials/{past_closed['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        files={"files": ("late.pdf", b"%PDF-1.4\nlate\n", "application/pdf")},
    )
    assert closed_res.status_code == 400

    # 3. Past deadline with allow_late_submission=True accepted and flagged is_late=True
    past_open = _create_assignment(
        client,
        headers(assignment_ctx["fac_a_user"]),
        batch_a.id,
        title="Late Allowed Assignment",
        deadline=datetime.now(timezone.utc) - timedelta(hours=2),
        allow_late_submission=True,
    )
    late_res = client.post(
        f"/api/v1/study-materials/{past_open['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        files={"files": ("late_ok.pdf", b"%PDF-1.4\nlate_ok\n", "application/pdf")},
    )
    assert late_res.status_code == 201, late_res.text
    assert late_res.json()["is_late"] is True
    assert late_res.json()["display_status"] == "Late Submission"


def test_faculty_review_draft_publish_resubmission_and_access_control(
    db_session: Session,
    assignment_ctx: dict,
):
    client: TestClient = assignment_ctx["client"]
    headers = assignment_ctx["headers"]
    batch_a = assignment_ctx["batch_a"]

    asgn = _create_assignment(
        client,
        headers(assignment_ctx["fac_a_user"]),
        batch_a.id,
        title="Evaluated Assignment",
        max_marks="50",
        allow_resubmission=False,
    )

    # Student A1 submits (Student A2 does NOT submit)
    sub_res = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        data={"submission_comments": "Attempt 1"},
        files={"files": ("attempt1.pdf", b"%PDF-1.4\nattempt1\n", "application/pdf")},
    )
    assert sub_res.status_code == 201
    sub1 = sub_res.json()
    file1_id = sub1["files"][0]["id"]

    # Unauthorized faculty (Batch B) and unauthorized student (Batch B) cannot view/download
    fac_b_view = client.get(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["fac_b_user"]),
    )
    assert fac_b_view.status_code == 403

    stu_a2_dl = client.get(
        f"/api/v1/study-materials/submissions/{sub1['id']}/files/{file1_id}/download",
        headers=headers(assignment_ctx["stu_a2_user"]),
    )
    assert stu_a2_dl.status_code == 403

    fac_b_dl = client.get(
        f"/api/v1/study-materials/submissions/{sub1['id']}/files/{file1_id}/download",
        headers=headers(assignment_ctx["fac_b_user"]),
    )
    assert fac_b_dl.status_code == 403

    # Authorized student & faculty CAN download
    assert (
        client.get(
            f"/api/v1/study-materials/submissions/{sub1['id']}/files/{file1_id}/download",
            headers=headers(assignment_ctx["stu_a1_user"]),
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/v1/study-materials/submissions/{sub1['id']}/files/{file1_id}/download",
            headers=headers(assignment_ctx["fac_a_user"]),
        ).status_code
        == 200
    )

    # Faculty overview shows 2 assigned, 1 submitted, 1 not submitted
    overview = client.get(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["fac_a_user"]),
    )
    assert overview.status_code == 200
    ov = overview.json()
    assert ov["summary"]["total_assigned"] == 2
    assert ov["summary"]["total_submitted"] == 1
    assert ov["summary"]["not_submitted"] == 1

    # Save Draft -> hidden from student!
    draft_eval = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions/{sub1['id']}/evaluate",
        headers=headers(assignment_ctx["fac_a_user"]),
        json={
            "action": "SAVE_DRAFT",
            "marks_obtained": 42,
            "faculty_feedback": "Internal draft comment",
        },
    )
    assert draft_eval.status_code == 200
    assert draft_eval.json()["is_evaluation_draft"] is True

    stu_hist_during_draft = client.get(
        f"/api/v1/study-materials/{asgn['id']}/my-submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
    ).json()
    assert stu_hist_during_draft["attempts"][0]["marks_obtained"] is None
    assert stu_hist_during_draft["attempts"][0]["faculty_feedback"] is None
    assert stu_hist_during_draft["attempts"][0]["submission_status"] == "UNDER_REVIEW"

    # Request Resubmission -> student receives notification and can submit Attempt 2 without deleting Attempt 1
    resub_req = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions/{sub1['id']}/evaluate",
        headers=headers(assignment_ctx["fac_a_user"]),
        json={
            "action": "REQUEST_RESUBMISSION",
            "faculty_feedback": "Please attach full working code outputs.",
        },
    )
    assert resub_req.status_code == 200
    assert resub_req.json()["submission_status"] == "RESUBMISSION_REQUIRED"

    # Submit Attempt 2
    sub2_res = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
        data={"submission_comments": "Attempt 2 with outputs"},
        files={"files": ("attempt2.pdf", b"%PDF-1.4\nattempt2\n", "application/pdf")},
    )
    assert sub2_res.status_code == 201
    sub2 = sub2_res.json()
    assert sub2["attempt_number"] == 2

    # Marks above max_marks rejected
    over_marks = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions/{sub2['id']}/evaluate",
        headers=headers(assignment_ctx["fac_a_user"]),
        json={
            "action": "PUBLISH_EVALUATION",
            "marks_obtained": 99,
            "faculty_feedback": "Too high",
        },
    )
    assert over_marks.status_code == 400

    # Publish Evaluation for Attempt 2
    pub_eval = client.post(
        f"/api/v1/study-materials/{asgn['id']}/submissions/{sub2['id']}/evaluate",
        headers=headers(assignment_ctx["fac_a_user"]),
        json={
            "action": "PUBLISH_EVALUATION",
            "marks_obtained": 47.5,
            "faculty_feedback": "Well structured and complete!",
        },
    )
    assert pub_eval.status_code == 200
    assert pub_eval.json()["submission_status"] == "EVALUATED"
    assert pub_eval.json()["marks_obtained"] == 47.5

    # Student history preserves BOTH attempts (newest first) and shows marks/feedback
    stu_hist = client.get(
        f"/api/v1/study-materials/{asgn['id']}/my-submissions",
        headers=headers(assignment_ctx["stu_a1_user"]),
    ).json()
    assert len(stu_hist["attempts"]) == 2
    assert stu_hist["attempts"][0]["attempt_number"] == 2
    assert stu_hist["attempts"][0]["marks_obtained"] == 47.5
    assert stu_hist["attempts"][0]["faculty_feedback"] == "Well structured and complete!"
    assert stu_hist["attempts"][1]["attempt_number"] == 1
    assert stu_hist["attempts"][1]["files"][0]["original_filename"] == "attempt1.pdf"

    # Verify evaluation notification exists for student
    eval_notif = db_session.scalar(
        select(Notification).where(
            Notification.user_id == assignment_ctx["stu_a1_user"].id,
            Notification.module_slug == "study-materials",
            Notification.reference_id == uuid.UUID(sub2["id"]),
        )
    )
    assert eval_notif is not None


def test_student_assignment_progress_summary_and_auth(
    assignment_ctx: dict,
):
    client: TestClient = assignment_ctx["client"]
    headers = assignment_ctx["headers"]
    batch_a = assignment_ctx["batch_a"]

    fac_hdr = headers(assignment_ctx["fac_a_user"])
    stu_a1_hdr = headers(assignment_ctx["stu_a1_user"])
    stu_a2_hdr = headers(assignment_ctx["stu_a2_user"])
    stu_b_hdr = headers(assignment_ctx["stu_b_user"])

    # Initial 0 / 0 state
    init_res = client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_a1_hdr)
    assert init_res.status_code == 200
    assert init_res.json() == {
        "submittedAssignments": 0,
        "totalAssignments": 0,
        "pendingAssignments": 0,
        "progressPercent": 0.0,
    }

    # Non-student role cannot query student assignment progress endpoint
    assert (
        client.get("/api/v1/study-materials/my-assignment-progress", headers=fac_hdr).status_code
        == 403
    )

    # Publish 2 assignments + 1 draft + 1 NOTES resource -> only 2 published assignments count
    a1 = _create_assignment(
        client,
        fac_hdr,
        batch_a.id,
        title="Published Assignment 1",
        allow_resubmission=True,
        publish=True,
    )
    a2 = _create_assignment(
        client,
        fac_hdr,
        batch_a.id,
        title="Published Assignment 2",
        publish=True,
    )
    _create_assignment(
        client,
        fac_hdr,
        batch_a.id,
        title="Draft Assignment",
        publish=False,
    )
    _create_assignment(
        client,
        fac_hdr,
        batch_a.id,
        title="Class Notes",
        category="NOTES",
        publish=True,
    )

    p_before = client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_a1_hdr).json()
    assert p_before == {
        "submittedAssignments": 0,
        "totalAssignments": 2,
        "pendingAssignments": 2,
        "progressPercent": 0.0,
    }

    # Student A1 submits A1 -> 1 / 2 (50%), reflected in both /my-assignment-progress and /auth/me
    assert (
        client.post(
            f"/api/v1/study-materials/{a1['id']}/submissions",
            headers=stu_a1_hdr,
            files={"files": ("sol1.pdf", b"%PDF-1.4\nsol1\n", "application/pdf")},
        ).status_code
        == 201
    )
    p_after_one = client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_a1_hdr).json()
    assert p_after_one == {
        "submittedAssignments": 1,
        "totalAssignments": 2,
        "pendingAssignments": 1,
        "progressPercent": 50.0,
    }

    me_data = client.get("/api/v1/auth/me", headers=stu_a1_hdr).json()
    assert me_data["submittedAssignments"] == 1
    assert me_data["totalAssignments"] == 2
    assert me_data["pendingAssignments"] == 1
    assert me_data["assignmentProgressPercent"] == 50.0

    # Student A2 and Student B remain completely isolated
    assert (
        client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_a2_hdr).json()
        == {"submittedAssignments": 0, "totalAssignments": 2, "pendingAssignments": 2, "progressPercent": 0.0}
    )
    assert (
        client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_b_hdr).json()
        == {"submittedAssignments": 0, "totalAssignments": 0, "pendingAssignments": 0, "progressPercent": 0.0}
    )

    # Resubmitting A1 must NOT double-count submittedAssignments
    assert (
        client.post(
            f"/api/v1/study-materials/{a1['id']}/submissions",
            headers=stu_a1_hdr,
            files={"files": ("sol2.pdf", b"%PDF-1.4\nsol2\n", "application/pdf")},
        ).status_code
        == 201
    )
    p_after_resub = client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_a1_hdr).json()
    assert p_after_resub["submittedAssignments"] == 1
    assert p_after_resub["totalAssignments"] == 2

    # Archiving A2 updates totalAssignments to 1 (1 / 1 = 100%)
    assert (
        client.patch(
            f"/api/v1/study-materials/{a2['id']}/status",
            headers=fac_hdr,
            json={"status": "ARCHIVED"},
        ).status_code
        == 200
    )
    p_after_archive = client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_a1_hdr).json()
    assert p_after_archive == {
        "submittedAssignments": 1,
        "totalAssignments": 1,
        "pendingAssignments": 0,
        "progressPercent": 100.0,
    }


def test_assignment_progress_kpi_includes_daily_work_assignments(
    db_session: Session,
    assignment_ctx: dict,
):
    client: TestClient = assignment_ctx["client"]
    headers = assignment_ctx["headers"]
    batch_a = assignment_ctx["batch_a"]
    batch_b = assignment_ctx["batch_b"]
    fac_a_user = assignment_ctx["fac_a_user"]
    fac_b_user = assignment_ctx["fac_b_user"]
    stu_a1 = assignment_ctx["stu_a1"]
    stu_a1_hdr = headers(assignment_ctx["stu_a1_user"])
    stu_a2_hdr = headers(assignment_ctx["stu_a2_user"])
    stu_b_hdr = headers(assignment_ctx["stu_b_user"])

    # Assign 3 published Daily Work assignments across multiple faculty + 1 draft + 1 unrelated batch assignment
    dw1 = WorkAssignment(
        batch_id=batch_a.id,
        created_by=fac_a_user.id,
        title="DW Assignment 1",
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    dw2 = WorkAssignment(
        batch_id=batch_a.id,
        created_by=fac_a_user.id,
        title="DW Assignment 2",
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    dw3 = WorkAssignment(
        batch_id=batch_a.id,
        created_by=fac_b_user.id,
        title="DW Assignment 3",
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    dw_draft = WorkAssignment(
        batch_id=batch_a.id,
        created_by=fac_a_user.id,
        title="DW Draft",
        status="DRAFT",
    )
    dw_other_batch = WorkAssignment(
        batch_id=batch_b.id,
        created_by=fac_b_user.id,
        title="DW Batch B",
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    db_session.add_all([dw1, dw2, dw3, dw_draft, dw_other_batch])
    db_session.flush()

    # Before any submission: 0 / 3 (0%), 3 pending
    init_progress = client.get(
        "/api/v1/study-materials/my-assignment-progress",
        headers=stu_a1_hdr,
    ).json()
    assert init_progress == {
        "submittedAssignments": 0,
        "totalAssignments": 3,
        "pendingAssignments": 3,
        "progressPercent": 0.0,
    }

    # Student A1 submits DW 1 (including 2 attempts -> should count only once!): 1 / 3 = 33.33%
    db_session.add_all([
        WorkSubmission(
            assignment_id=dw1.id,
            student_id=stu_a1.id,
            attempt_number=1,
            status="SUBMITTED",
        ),
        WorkSubmission(
            assignment_id=dw1.id,
            student_id=stu_a1.id,
            attempt_number=2,
            status="EVALUATED",
            marks_obtained=88,
            evaluated_by=fac_a_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
    ])
    db_session.flush()

    one_of_three = client.get(
        "/api/v1/study-materials/my-assignment-progress",
        headers=stu_a1_hdr,
    ).json()
    assert one_of_three == {
        "submittedAssignments": 1,
        "totalAssignments": 3,
        "pendingAssignments": 2,
        "progressPercent": 33.33,
    }

    me_one_of_three = client.get("/api/v1/auth/me", headers=stu_a1_hdr).json()
    assert me_one_of_three["submittedAssignments"] == 1
    assert me_one_of_three["totalAssignments"] == 3
    assert me_one_of_three["pendingAssignments"] == 2
    assert me_one_of_three["assignmentProgressPercent"] == 33.33

    # Other students remain isolated
    assert client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_a2_hdr).json() == {
        "submittedAssignments": 0,
        "totalAssignments": 3,
        "pendingAssignments": 3,
        "progressPercent": 0.0,
    }
    assert client.get("/api/v1/study-materials/my-assignment-progress", headers=stu_b_hdr).json() == {
        "submittedAssignments": 0,
        "totalAssignments": 1,
        "pendingAssignments": 1,
        "progressPercent": 0.0,
    }

    # Student A1 submits DW 2 & DW 3 -> 3 / 3 (100%), 0 pending
    db_session.add_all([
        WorkSubmission(
            assignment_id=dw2.id,
            student_id=stu_a1.id,
            attempt_number=1,
            status="SUBMITTED",
        ),
        WorkSubmission(
            assignment_id=dw3.id,
            student_id=stu_a1.id,
            attempt_number=1,
            status="SUBMITTED",
        ),
    ])
    db_session.flush()

    all_done = client.get(
        "/api/v1/study-materials/my-assignment-progress",
        headers=stu_a1_hdr,
    ).json()
    assert all_done == {
        "submittedAssignments": 3,
        "totalAssignments": 3,
        "pendingAssignments": 0,
        "progressPercent": 100.0,
    }
