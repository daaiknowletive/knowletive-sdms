from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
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
from app.models.work_submissions import WorkSubmission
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
def sub_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "WORK_UPLOAD_DIR", tmp_path)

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

    course = Course(code=f"SC-{suffix}", name=f"Sub Conf {suffix}", is_active=True)
    ay = AcademicYear(
        name=f"AY-SC-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    session.add_all([course, ay])
    session.flush()

    batch = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Sub Batch {suffix}",
        code=f"SB-{suffix}",
        is_active=True,
    )
    session.add(batch)
    session.flush()

    fac_user = User(
        email=f"sc_fac_{suffix}@example.com",
        full_name="SC Faculty",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    stu1_user = User(
        email=f"sc_s1_{suffix}@example.com",
        full_name="SC Student One",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    stu2_user = User(
        email=f"sc_s2_{suffix}@example.com",
        full_name="SC Student Two",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    session.add_all([fac_user, stu1_user, stu2_user])
    session.flush()

    faculty = Faculty(user_id=fac_user.id, employee_code=f"SCF-{suffix}", is_active=True)
    stu1 = Student(user_id=stu1_user.id, student_code=f"SCS1-{suffix}", roll_number="101", status="ACTIVE")
    stu2 = Student(user_id=stu2_user.id, student_code=f"SCS2-{suffix}", roll_number="102", status="ACTIVE")
    session.add_all([faculty, stu1, stu2])
    session.flush()

    session.add_all(
        [
            FacultyBatchAssignment(faculty_id=faculty.id, batch_id=batch.id, is_active=True),
            StudentEnrollment(
                student_id=stu1.id,
                academic_year_id=ay.id,
                batch_id=batch.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=stu2.id,
                academic_year_id=ay.id,
                batch_id=batch.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
        ]
    )
    session.flush()

    tok_fac, _ = create_access_token(fac_user.id)
    tok_s1, _ = create_access_token(stu1_user.id)
    tok_s2, _ = create_access_token(stu2_user.id)

    try:
        yield SimpleNamespace(
            db=session,
            client=TestClient(app),
            upload_dir=tmp_path,
            batch=batch,
            stu1=stu1,
            stu2=stu2,
            headers_fac={"Authorization": f"Bearer {tok_fac}"},
            headers_s1={"Authorization": f"Bearer {tok_s1}"},
            headers_s2={"Authorization": f"Bearer {tok_s2}"},
        )
    finally:
        app.dependency_overrides.clear()
        session.close()
        outer_tx.rollback()
        connection.close()


def test_atomic_submission_confirmation_receipt_resubmission_and_faculty_status(sub_ctx):
    due_at = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    create_resp = sub_ctx.client.post(
        "/api/v1/work-submissions/assignments",
        headers=sub_ctx.headers_fac,
        json={
            "batch_id": str(sub_ctx.batch.id),
            "title": "DBMS Normalization Lab",
            "description": "Normalize to 3NF",
            "due_at": due_at,
            "max_marks": 50,
            "allow_late_submissions": True,
            "allow_resubmissions": True,
            "status": "DRAFT",
        },
    )
    assert create_resp.status_code == 201
    assignment_id = create_resp.json()["id"]

    pub_resp = sub_ctx.client.patch(
        f"/api/v1/work-submissions/assignments/{assignment_id}/status",
        headers=sub_ctx.headers_fac,
        json={"status": "PUBLISHED"},
    )
    assert pub_resp.status_code == 200

    # 1. Faculty status summary before any submissions
    summary0 = sub_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/status-summary",
        headers=sub_ctx.headers_fac,
    )
    assert summary0.status_code == 200
    s0 = summary0.json()
    assert s0["total_students_assigned"] == 2
    assert s0["submitted_students_count"] == 0
    assert s0["not_submitted_students_count"] == 2
    assert s0["pending_evaluation_count"] == 0
    assert s0["evaluated_submissions_count"] == 0

    # Student cannot access status summary
    assert (
        sub_ctx.client.get(
            f"/api/v1/work-submissions/assignments/{assignment_id}/status-summary",
            headers=sub_ctx.headers_s1,
        ).status_code
        == 403
    )

    # 2. Failed atomic submission (spoofed PDF) must NOT create DB submission or orphan files
    failed_resp = sub_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/submit-with-files",
        headers=sub_ctx.headers_s1,
        data={"submission_text": "My 3NF solution"},
        files=[("files", ("bad.pdf", b"NOT_A_PDF", "application/pdf"))],
    )
    assert failed_resp.status_code == 400
    assert list(sub_ctx.upload_dir.iterdir()) == []
    assert (
        sub_ctx.db.scalar(
            select(func.count(WorkSubmission.id)).where(
                WorkSubmission.assignment_id == uuid.UUID(assignment_id)
            )
        )
        == 0
    )

    # 3. Retry with valid PDF succeeds atomically as Attempt #1
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
    sub1_resp = sub_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/submit-with-files",
        headers=sub_ctx.headers_s1,
        data={"submission_text": "My 3NF solution attempt 1"},
        files=[("files", ("dbms_lab_v1.pdf", pdf_bytes, "application/pdf"))],
    )
    assert sub1_resp.status_code == 201, sub1_resp.text
    sub1 = sub1_resp.json()
    assert sub1["attempt_number"] == 1
    assert sub1["status"] == "SUBMITTED"
    assert len(sub1["attachments"]) == 1
    assert sub1["attachments"][0]["original_filename"] == "dbms_lab_v1.pdf"

    # 4. Backend-generated Submission Receipt matches DB records; other student gets 403
    receipt_resp = sub_ctx.client.get(
        f"/api/v1/work-submissions/submissions/{sub1['id']}/receipt",
        headers=sub_ctx.headers_s1,
    )
    assert receipt_resp.status_code == 200, receipt_resp.text
    receipt = receipt_resp.json()
    assert receipt["submission_id"] == sub1["id"]
    assert receipt["assignment_title"] == "DBMS Normalization Lab"
    assert receipt["student_name"] == "SC Student One"
    assert receipt["student_code"] == sub_ctx.stu1.student_code
    assert receipt["batch_name"] == sub_ctx.batch.name
    assert receipt["attempt_number"] == 1
    assert receipt["status"] == "SUBMITTED"
    assert [f["original_filename"] for f in receipt["uploaded_files"]] == ["dbms_lab_v1.pdf"]

    assert (
        sub_ctx.client.get(
            f"/api/v1/work-submissions/submissions/{sub1['id']}/receipt",
            headers=sub_ctx.headers_s2,
        ).status_code
        == 403
    )

    # 5. Faculty sees live counts updated after submission
    summary1 = sub_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/status-summary",
        headers=sub_ctx.headers_fac,
    ).json()
    assert summary1["total_students_assigned"] == 2
    assert summary1["submitted_students_count"] == 1
    assert summary1["not_submitted_students_count"] == 1
    assert summary1["pending_evaluation_count"] == 1
    assert summary1["evaluated_submissions_count"] == 0
    s1_row = next(r for r in summary1["students"] if r["student_id"] == str(sub_ctx.stu1.id))
    s2_row = next(r for r in summary1["students"] if r["student_id"] == str(sub_ctx.stu2.id))
    assert s1_row["submission_status"] == "SUBMITTED"
    assert s1_row["evaluation_status"] == "Pending Evaluation"
    assert s2_row["submission_status"] == "NOT_SUBMITTED"

    # 6. Faculty evaluates Attempt #1 -> status counts & student history reflect EVALUATED
    eval_resp = sub_ctx.client.post(
        f"/api/v1/work-submissions/submissions/{sub1['id']}/evaluate",
        headers=sub_ctx.headers_fac,
        json={"marks_obtained": 44, "feedback": "Good normalization steps.", "status": "EVALUATED"},
    )
    assert eval_resp.status_code == 200

    summary2 = sub_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/status-summary",
        headers=sub_ctx.headers_fac,
    ).json()
    assert summary2["pending_evaluation_count"] == 0
    assert summary2["evaluated_submissions_count"] == 1

    # 7. Resubmission creates Attempt #2 without overwriting Attempt #1; history returns newest first
    sub2_resp = sub_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/submit-with-files",
        headers=sub_ctx.headers_s1,
        data={"submission_text": "Improved BCNF revision"},
        files=[("files", ("dbms_lab_v2.pdf", pdf_bytes, "application/pdf"))],
    )
    assert sub2_resp.status_code == 201
    assert sub2_resp.json()["attempt_number"] == 2

    hist_resp = sub_ctx.client.get(
        f"/api/v1/work-submissions/my-submissions?assignment_id={assignment_id}",
        headers=sub_ctx.headers_s1,
    )
    assert hist_resp.status_code == 200
    attempts = hist_resp.json()
    assert [a["attempt_number"] for a in attempts] == [2, 1]
    assert attempts[0]["status"] == "SUBMITTED"
    assert attempts[1]["status"] == "EVALUATED"
    assert float(attempts[1]["marks_obtained"]) == 44.0
    assert attempts[1]["feedback"] == "Good normalization steps."
    assert attempts[0]["assignment"]["title"] == "DBMS Normalization Lab"
    assert attempts[0]["assignment"]["description"] == "Normalize to 3NF"
    assert attempts[1]["assignment"]["title"] == "DBMS Normalization Lab"

    # 8. Second assignment keeps its own distinct assignment title in submission history
    create_b = sub_ctx.client.post(
        "/api/v1/work-submissions/assignments",
        headers=sub_ctx.headers_fac,
        json={
            "batch_id": str(sub_ctx.batch.id),
            "title": "Basic Excel Assignment 1",
            "description": "Pivot tables & formulas",
            "due_at": due_at,
            "max_marks": 30,
            "allow_late_submissions": True,
            "allow_resubmissions": True,
            "status": "DRAFT",
        },
    )
    assert create_b.status_code == 201
    assignment_b_id = create_b.json()["id"]
    assert (
        sub_ctx.client.patch(
            f"/api/v1/work-submissions/assignments/{assignment_b_id}/status",
            headers=sub_ctx.headers_fac,
            json={"status": "PUBLISHED"},
        ).status_code
        == 200
    )

    sub_b = sub_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_b_id}/submit-with-files",
        headers=sub_ctx.headers_s1,
        data={"submission_text": "Excel pivot solution"},
    )
    assert sub_b.status_code == 201
    assert sub_b.json()["assignment"]["title"] == "Basic Excel Assignment 1"

    all_hist = sub_ctx.client.get(
        "/api/v1/work-submissions/my-submissions?page=1&page_size=20",
        headers=sub_ctx.headers_s1,
    )
    assert all_hist.status_code == 200
    titles_by_assignment = {
        item["assignment_id"]: item["assignment"]["title"]
        for item in all_hist.json()
    }
    assert titles_by_assignment[assignment_id] == "DBMS Normalization Lab"
    assert titles_by_assignment[assignment_b_id] == "Basic Excel Assignment 1"


def test_student_available_assignments_individual_status_and_overdue_mapping(sub_ctx):
    future_due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    past_due = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()

    def _create_published(title: str, due_at: str, allow_late: bool = True) -> str:
        c = sub_ctx.client.post(
            "/api/v1/work-submissions/assignments",
            headers=sub_ctx.headers_fac,
            json={
                "batch_id": str(sub_ctx.batch.id),
                "title": title,
                "due_at": due_at,
                "max_marks": 100,
                "allow_late_submissions": allow_late,
                "allow_resubmissions": True,
                "status": "DRAFT",
            },
        )
        assert c.status_code == 201, c.text
        aid = c.json()["id"]
        p = sub_ctx.client.patch(
            f"/api/v1/work-submissions/assignments/{aid}/status",
            headers=sub_ctx.headers_fac,
            json={"status": "PUBLISHED"},
        )
        assert p.status_code == 200
        return aid

    id_a = _create_published("Assignment A", future_due)
    id_b = _create_published("Assignment B", future_due)
    id_overdue = _create_published("Assignment Overdue", past_due, allow_late=False)

    def _by_id(headers):
        res = sub_ctx.client.get(
            "/api/v1/work-submissions/assignments?page=1&page_size=20",
            headers=headers,
        )
        assert res.status_code == 200, res.text
        return {item["id"]: item for item in res.json()["items"]}

    # Initially: A & B are PUBLISHED, overdue is OVERDUE
    s1_initial = _by_id(sub_ctx.headers_s1)
    assert s1_initial[id_a]["student_status"] == "PUBLISHED"
    assert s1_initial[id_a]["submitted_at"] is None
    assert s1_initial[id_b]["student_status"] == "PUBLISHED"
    assert s1_initial[id_overdue]["student_status"] == "OVERDUE"

    # Student 1 submits Assignment A -> A becomes SUBMITTED, B remains PUBLISHED, Student 2 still sees PUBLISHED for both
    sub_a = sub_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{id_a}/submit-with-files",
        headers=sub_ctx.headers_s1,
        data={"submission_text": "Student 1 answer for A"},
    )
    assert sub_a.status_code == 201
    sub_a_id = sub_a.json()["id"]

    s1_after_a = _by_id(sub_ctx.headers_s1)
    assert s1_after_a[id_a]["student_status"] == "SUBMITTED"
    assert s1_after_a[id_a]["submitted_at"] is not None
    assert s1_after_a[id_b]["student_status"] == "PUBLISHED"
    assert s1_after_a[id_b]["submitted_at"] is None

    s2_check = _by_id(sub_ctx.headers_s2)
    assert s2_check[id_a]["student_status"] == "PUBLISHED"
    assert s2_check[id_a]["submitted_at"] is None

    # Faculty evaluates Assignment A -> Student 1 sees EVALUATED with marks
    ev_a = sub_ctx.client.post(
        f"/api/v1/work-submissions/submissions/{sub_a_id}/evaluate",
        headers=sub_ctx.headers_fac,
        json={"marks_obtained": 88, "feedback": "Well done", "status": "EVALUATED"},
    )
    assert ev_a.status_code == 200

    s1_evaluated = _by_id(sub_ctx.headers_s1)
    assert s1_evaluated[id_a]["student_status"] == "EVALUATED"
    assert float(s1_evaluated[id_a]["latest_marks_obtained"]) == 88.0

    # Student 1 submits B -> Faculty returns B -> Student 1 resubmits B -> status returns to SUBMITTED
    sub_b1 = sub_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{id_b}/submit-with-files",
        headers=sub_ctx.headers_s1,
        data={"submission_text": "Attempt 1 for B"},
    )
    assert sub_b1.status_code == 201
    sub_b1_id = sub_b1.json()["id"]

    ret_b = sub_ctx.client.post(
        f"/api/v1/work-submissions/submissions/{sub_b1_id}/evaluate",
        headers=sub_ctx.headers_fac,
        json={"marks_obtained": 40, "feedback": "Revise section 2", "status": "RETURNED"},
    )
    assert ret_b.status_code == 200
    assert _by_id(sub_ctx.headers_s1)[id_b]["student_status"] == "RETURNED"

    sub_b2 = sub_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{id_b}/submit-with-files",
        headers=sub_ctx.headers_s1,
        data={"submission_text": "Attempt 2 for B"},
    )
    assert sub_b2.status_code == 201
    s1_final_b = _by_id(sub_ctx.headers_s1)[id_b]
    assert s1_final_b["student_status"] == "SUBMITTED"
    assert s1_final_b["latest_attempt_number"] == 2
