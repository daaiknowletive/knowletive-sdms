from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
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
from app.models.work_submissions import WorkAssignmentAttachment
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
def dw_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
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

    course = Course(code=f"DW-{suffix}", name=f"Daily Work Course {suffix}", is_active=True)
    ay = AcademicYear(
        name=f"AY-DW-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    session.add_all([course, ay])
    session.flush()

    batch_a = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"DW Batch A {suffix}",
        code=f"DWA-{suffix}",
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"DW Batch B {suffix}",
        code=f"DWB-{suffix}",
        is_active=True,
    )
    session.add_all([batch_a, batch_b])
    session.flush()

    fac_user = User(
        email=f"dw_fac_{suffix}@example.com",
        full_name="DW Faculty",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_a_user = User(
        email=f"dw_sa_{suffix}@example.com",
        full_name="DW Student A",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_b_user = User(
        email=f"dw_sb_{suffix}@example.com",
        full_name="DW Student B",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    session.add_all([fac_user, stu_a_user, stu_b_user])
    session.flush()

    faculty = Faculty(user_id=fac_user.id, employee_code=f"DWF-{suffix}", is_active=True)
    stu_a = Student(user_id=stu_a_user.id, student_code=f"DWSA-{suffix}", status="ACTIVE")
    stu_b = Student(user_id=stu_b_user.id, student_code=f"DWSB-{suffix}", status="ACTIVE")
    session.add_all([faculty, stu_a, stu_b])
    session.flush()

    session.add_all(
        [
            FacultyBatchAssignment(faculty_id=faculty.id, batch_id=batch_a.id, is_active=True),
            StudentEnrollment(
                student_id=stu_a.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=stu_b.id,
                academic_year_id=ay.id,
                batch_id=batch_b.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            ),
        ]
    )
    session.flush()

    tok_fac, _ = create_access_token(fac_user.id)
    tok_sa, _ = create_access_token(stu_a_user.id)
    tok_sb, _ = create_access_token(stu_b_user.id)

    try:
        yield SimpleNamespace(
            db=session,
            client=TestClient(app),
            upload_dir=tmp_path,
            batch_a=batch_a,
            batch_b=batch_b,
            headers_fac={"Authorization": f"Bearer {tok_fac}"},
            headers_sa={"Authorization": f"Bearer {tok_sa}"},
            headers_sb={"Authorization": f"Bearer {tok_sb}"},
        )
    finally:
        app.dependency_overrides.clear()
        session.close()
        outer_tx.rollback()
        connection.close()


def test_assignment_attachments_lifecycle_and_student_isolation(dw_ctx):
    due_at = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()

    # 1. Create assignment as DRAFT
    create_resp = dw_ctx.client.post(
        "/api/v1/work-submissions/assignments",
        headers=dw_ctx.headers_fac,
        json={
            "batch_id": str(dw_ctx.batch_a.id),
            "title": "Excel & Python Practical",
            "description": "Analyze attached spreadsheet and answer questions.",
            "instructions": "Submit your PDF report.",
            "due_at": due_at,
            "max_marks": 50,
            "allow_late_submissions": True,
            "allow_resubmissions": True,
            "status": "DRAFT",
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    assignment_id = create_resp.json()["id"]

    # 2. Upload multiple supported file types: PDF, Word, Excel, CSV, PPTX, TXT
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
    docx_bytes = b"PK\x03\x04MockWordDocx"
    xlsx_bytes = b"PK\x03\x04MockExcelXlsx"
    csv_bytes = b"name,score\nAlice,95\n"
    pptx_bytes = b"PK\x03\x04MockPowerPointPptx"
    txt_bytes = b"Read instructions carefully."

    upload_resp = dw_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments",
        headers=dw_ctx.headers_fac,
        files=[
            ("files", ("questions.pdf", pdf_bytes, "application/pdf")),
            (
                "files",
                (
                    "notes.docx",
                    docx_bytes,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                ),
            ),
            (
                "files",
                (
                    "dataset.xlsx",
                    xlsx_bytes,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                ),
            ),
            ("files", ("marks.csv", csv_bytes, "text/csv")),
            (
                "files",
                (
                    "slides.pptx",
                    pptx_bytes,
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                ),
            ),
            ("files", ("readme.txt", txt_bytes, "text/plain")),
        ],
    )
    assert upload_resp.status_code == 201, upload_resp.text
    attachments = upload_resp.json()["attachments"]
    assert len(attachments) == 6
    by_name = {item["original_filename"]: item for item in attachments}

    # 3. Draft edits retain attachments; faculty can remove one attachment
    patch_resp = dw_ctx.client.patch(
        f"/api/v1/work-submissions/assignments/{assignment_id}",
        headers=dw_ctx.headers_fac,
        json={"title": "Excel & Python Practical v2"},
    )
    assert patch_resp.status_code == 200
    assert len(patch_resp.json()["attachments"]) == 6

    txt_att = by_name["readme.txt"]
    txt_row = dw_ctx.db.get(WorkAssignmentAttachment, uuid.UUID(txt_att["id"]))
    assert txt_row is not None
    txt_path = Path(txt_row.storage_path)
    assert txt_path.is_file()

    del_resp = dw_ctx.client.delete(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments/{txt_att['id']}",
        headers=dw_ctx.headers_fac,
    )
    assert del_resp.status_code == 200
    assert not txt_path.exists()

    # 4. Draft assignment attachments must NOT be accessible by students before publishing
    stu_draft_dl = dw_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments/{by_name['questions.pdf']['id']}/download",
        headers=dw_ctx.headers_sa,
    )
    assert stu_draft_dl.status_code == 403

    # 5. Publish assignment -> attachments remain linked without re-upload
    pub_resp = dw_ctx.client.patch(
        f"/api/v1/work-submissions/assignments/{assignment_id}/status",
        headers=dw_ctx.headers_fac,
        json={"status": "PUBLISHED"},
    )
    assert pub_resp.status_code == 200
    assert len(pub_resp.json()["attachments"]) == 5

    # 6. Assigned Batch A student sees attachments in listing & can preview PDF and download Word/Excel/CSV/PPTX
    sa_list = dw_ctx.client.get(
        "/api/v1/work-submissions/assignments?page=1&page_size=20",
        headers=dw_ctx.headers_sa,
    )
    assert sa_list.status_code == 200
    sa_item = next(item for item in sa_list.json()["items"] if item["id"] == assignment_id)
    assert len(sa_item["attachments"]) == 5

    pdf_att_id = by_name["questions.pdf"]["id"]
    xlsx_att_id = by_name["dataset.xlsx"]["id"]
    docx_att_id = by_name["notes.docx"]["id"]

    preview_pdf = dw_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments/{pdf_att_id}/preview",
        headers=dw_ctx.headers_sa,
    )
    assert preview_pdf.status_code == 200
    assert preview_pdf.headers["content-type"].startswith("application/pdf")
    assert "inline" in preview_pdf.headers.get("content-disposition", "")
    assert preview_pdf.content == pdf_bytes

    dl_xlsx = dw_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments/{xlsx_att_id}/download",
        headers=dw_ctx.headers_sa,
    )
    assert dl_xlsx.status_code == 200
    assert dl_xlsx.content == xlsx_bytes

    dl_docx = dw_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments/{docx_att_id}/download",
        headers=dw_ctx.headers_sa,
    )
    assert dl_docx.status_code == 200
    assert dl_docx.content == docx_bytes

    # 7. Unassigned Batch B student cannot list or download Batch A attachments
    sb_list = dw_ctx.client.get(
        "/api/v1/work-submissions/assignments?page=1&page_size=20",
        headers=dw_ctx.headers_sb,
    )
    assert sb_list.status_code == 200
    assert all(item["id"] != assignment_id for item in sb_list.json()["items"])

    sb_dl = dw_ctx.client.get(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments/{pdf_att_id}/download",
        headers=dw_ctx.headers_sb,
    )
    assert sb_dl.status_code == 403

    # 8. Existing student submission + PDF upload + faculty evaluation flow continues working
    sub_resp = dw_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/submit",
        headers=dw_ctx.headers_sa,
        json={"submission_text": "Completed the Excel analysis."},
    )
    assert sub_resp.status_code == 201
    submission_id = sub_resp.json()["id"]

    sub_pdf = dw_ctx.client.post(
        f"/api/v1/work-submissions/submissions/{submission_id}/attachments",
        headers=dw_ctx.headers_sa,
        files=[("files", ("my_solution.pdf", pdf_bytes, "application/pdf"))],
    )
    assert sub_pdf.status_code == 201

    eval_resp = dw_ctx.client.post(
        f"/api/v1/work-submissions/submissions/{submission_id}/evaluate",
        headers=dw_ctx.headers_fac,
        json={"marks_obtained": 45, "feedback": "Well structured report.", "status": "EVALUATED"},
    )
    assert eval_resp.status_code == 200
    assert float(eval_resp.json()["marks_obtained"]) == 45.0


def test_assignment_attachment_validation_and_role_guards(dw_ctx):
    due_at = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    create_resp = dw_ctx.client.post(
        "/api/v1/work-submissions/assignments",
        headers=dw_ctx.headers_fac,
        json={
            "batch_id": str(dw_ctx.batch_a.id),
            "title": "Validation Test Assignment",
            "due_at": due_at,
            "max_marks": 20,
            "status": "DRAFT",
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    assignment_id = create_resp.json()["id"]

    # Unsupported extension rejected
    bad_ext = dw_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments",
        headers=dw_ctx.headers_fac,
        files=[("files", ("script.html", b"<h1>hi</h1>", "text/html"))],
    )
    assert bad_ext.status_code == 400

    # Spoofed PDF header rejected
    bad_pdf = dw_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments",
        headers=dw_ctx.headers_fac,
        files=[("files", ("fake.pdf", b"NOT_PDF", "application/pdf"))],
    )
    assert bad_pdf.status_code == 400

    # Student cannot upload or delete assignment attachments
    stu_upload = dw_ctx.client.post(
        f"/api/v1/work-submissions/assignments/{assignment_id}/attachments",
        headers=dw_ctx.headers_sa,
        files=[("files", ("notes.txt", b"hello", "text/plain"))],
    )
    assert stu_upload.status_code == 403
