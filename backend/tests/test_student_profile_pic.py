from datetime import date, datetime, timezone
import io
from pathlib import Path
import uuid

from fastapi.testclient import TestClient
from PIL import Image
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.community import CommunityPost
from app.models.identity import Role, User
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.services.leaderboard_service import invalidate_leaderboard_cache
from app.utils.security import create_access_token, hash_password


def _get_or_create_role(db: Session, code: str, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if role is not None:
        return role
    role = Role(code=code, name=name, description=f"Test role {code}")
    db.add(role)
    db.flush()
    return role


def _make_image_bytes(
    image_format: str,
    size: tuple[int, int] = (720, 480),
    mode: str = "RGB",
) -> bytes:
    buf = io.BytesIO()
    color = (37, 99, 235, 220) if mode == "RGBA" else (37, 99, 235)
    image = Image.new(mode, size, color=color)
    image.save(buf, format=image_format)
    return buf.getvalue()


@pytest.fixture()
def db_session():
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
def profile_pic_ctx(db_session: Session, monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    monkeypatch.setattr(settings, "PROFILE_PHOTO_UPLOAD_DIR", tmp_path)
    invalidate_leaderboard_cache()

    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    student_role = _get_or_create_role(db_session, RoleCode.STUDENT.value, "Student")
    faculty_role = _get_or_create_role(db_session, RoleCode.FACULTY.value, "Faculty")
    admin_role = _get_or_create_role(db_session, RoleCode.SUPER_ADMIN.value, "Super Admin")

    course = Course(
        code=f"PP-{suffix}",
        name=f"Profile Pic Course {suffix}",
        duration_months=6,
        is_active=True,
    )
    ay = AcademicYear(
        name=f"AY-PP-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    db_session.add_all([course, ay])
    db_session.flush()

    batch = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        code=f"BPP-{suffix}",
        name=f"Batch PP {suffix}",
        is_active=True,
    )
    db_session.add(batch)
    db_session.flush()

    def make_user(tag: str, role_id) -> User:
        user = User(
            full_name=f"{tag} {suffix}",
            email=f"{tag.lower()}.{suffix}@example.com",
            password_hash=pw_hash,
            role_id=role_id,
            is_active=True,
            is_verified=True,
        )
        db_session.add(user)
        db_session.flush()
        db_session.refresh(user)
        return user

    admin_user = make_user("AdminPP", admin_role.id)
    fac_user = make_user("FacPP", faculty_role.id)
    faculty = Faculty(
        user_id=fac_user.id,
        employee_code=f"FPP-{suffix}",
        is_active=True,
    )
    db_session.add(faculty)
    db_session.flush()
    db_session.add(
        FacultyBatchAssignment(
            faculty_id=faculty.id,
            batch_id=batch.id,
            is_active=True,
        )
    )

    student_user = make_user("StudentPP", student_role.id)
    student = Student(
        user_id=student_user.id,
        student_code=f"SPP-{suffix}",
        status="ACTIVE",
    )
    db_session.add(student)
    db_session.flush()
    db_session.add(
        StudentEnrollment(
            student_id=student.id,
            batch_id=batch.id,
            academic_year_id=ay.id,
            enrollment_date=date(2026, 2, 1),
            status="ACTIVE",
        )
    )

    other_student_user = make_user("OtherStuPP", student_role.id)
    other_student = Student(
        user_id=other_student_user.id,
        student_code=f"OPP-{suffix}",
        status="ACTIVE",
    )
    db_session.add(other_student)
    db_session.flush()

    # Seed one submitted lecture + attendance record so student appears on leaderboard
    sess = AttendanceSession(
        batch_id=batch.id,
        attendance_date=date(2026, 4, 1),
        marked_by=fac_user.id,
        is_submitted=True,
        submitted_by=fac_user.id,
        submitted_at=datetime.now(timezone.utc),
    )
    db_session.add(sess)
    db_session.flush()
    db_session.add(
        AttendanceRecord(
            session_id=sess.id,
            student_id=student.id,
            status="PRESENT",
        )
    )

    # Seed one published community post visible to all
    post = CommunityPost(
        author_id=admin_user.id,
        title=f"Community Thread {suffix}",
        description="Discussion for avatar visibility tests.",
        category="OTHER",
        visibility="ALL",
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    db_session.add(post)
    db_session.flush()

    def headers(user: User) -> dict[str, str]:
        token, _ = create_access_token(user.id)
        return {"Authorization": f"Bearer {token}"}

    return {
        "client": TestClient(app),
        "tmp_path": tmp_path,
        "batch": batch,
        "admin_user": admin_user,
        "fac_user": fac_user,
        "student_user": student_user,
        "student": student,
        "other_student_user": other_student_user,
        "other_student": other_student,
        "post": post,
        "headers": headers,
    }


def test_profile_pic_upload_replace_delete_and_cleanup(
    db_session: Session,
    profile_pic_ctx: dict,
):
    client: TestClient = profile_pic_ctx["client"]
    headers = profile_pic_ctx["headers"]
    student_user: User = profile_pic_ctx["student_user"]
    student: Student = profile_pic_ctx["student"]
    tmp_path: Path = profile_pic_ctx["tmp_path"]

    # 1. Upload JPG -> converted to 400x400 WebP & saved per-student
    jpg_bytes = _make_image_bytes("JPEG", size=(900, 500))
    resp = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
        files={"file": ("avatar.jpg", jpg_bytes, "image/jpeg")},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    jpg_url = body["profile_pic_url"]
    assert jpg_url == body["profile_photo_url"]
    assert jpg_url.startswith(f"/api/student/profile-pic/file/{student.id}/")
    assert jpg_url.endswith(".webp")

    student_dir = tmp_path / str(student.id)
    stored_files_1 = list(student_dir.iterdir())
    assert len(stored_files_1) == 1
    first_file = stored_files_1[0]
    with Image.open(first_file) as processed:
        assert processed.format == "WEBP"
        assert processed.size == (400, 400)

    # Authenticated file fetch works & returns image/webp
    filename_1 = Path(jpg_url).name
    file_resp = client.get(
        f"/api/v1/students/profile-pic/file/{student.id}/{filename_1}",
        headers=headers(student_user),
    )
    assert file_resp.status_code == 200
    assert file_resp.headers["content-type"].startswith("image/webp")

    # 2. Replace with PNG (RGBA) -> old WebP file removed (zero orphans)
    png_bytes = _make_image_bytes("PNG", size=(500, 750), mode="RGBA")
    resp_png = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
        files={"file": ("avatar.png", png_bytes, "image/png")},
    )
    assert resp_png.status_code == 200, resp_png.text
    png_url = resp_png.json()["profile_pic_url"]
    assert png_url != jpg_url
    stored_files_2 = list(student_dir.iterdir())
    assert len(stored_files_2) == 1
    assert not first_file.exists()
    with Image.open(stored_files_2[0]) as processed_png:
        assert processed_png.format == "WEBP"
        assert processed_png.size == (400, 400)

    # 3. Replace with WEBP -> previous file removed
    webp_bytes = _make_image_bytes("WEBP", size=(640, 640))
    resp_webp = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
        files={"file": ("avatar.webp", webp_bytes, "image/webp")},
    )
    assert resp_webp.status_code == 200, resp_webp.text
    webp_url = resp_webp.json()["profile_pic_url"]
    assert webp_url != png_url
    stored_files_3 = list(student_dir.iterdir())
    assert len(stored_files_3) == 1
    assert not stored_files_2[0].exists()

    # 4. Delete photo -> DB cleared & stored file removed
    del_resp = client.delete(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
    )
    assert del_resp.status_code == 200, del_resp.text
    assert del_resp.json()["profile_photo_url"] is None
    assert del_resp.json()["profile_pic_url"] is None
    db_session.refresh(student)
    assert student.profile_photo_url is None
    assert not student_dir.exists()

    filename_3 = Path(webp_url).name
    deleted_file_resp = client.get(
        f"/api/v1/students/profile-pic/file/{student.id}/{filename_3}",
        headers=headers(student_user),
    )
    assert deleted_file_resp.status_code == 404


def test_profile_pic_validation_and_authorization(profile_pic_ctx: dict):
    client: TestClient = profile_pic_ctx["client"]
    headers = profile_pic_ctx["headers"]
    student_user: User = profile_pic_ctx["student_user"]
    fac_user: User = profile_pic_ctx["fac_user"]
    student: Student = profile_pic_ctx["student"]

    # Unsupported extension / MIME
    bad_ext = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
        files={"file": ("notes.pdf", b"%PDF-1.4 fake", "application/pdf")},
    )
    assert bad_ext.status_code == 400

    # Spoofed extension with corrupt bytes
    spoofed = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
        files={"file": ("malware.jpg", b"not-an-image-at-all", "image/jpeg")},
    )
    assert spoofed.status_code == 400

    # Oversized > 2 MB
    oversized = b"x" * (2 * 1024 * 1024 + 128)
    too_big = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
        files={"file": ("huge.png", oversized, "image/png")},
    )
    assert too_big.status_code == 413

    # Non-student role cannot upload or delete
    fac_upload = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(fac_user),
        files={"file": ("avatar.jpg", _make_image_bytes("JPEG"), "image/jpeg")},
    )
    assert fac_upload.status_code == 403

    fac_del = client.delete(
        "/api/v1/students/me/profile-pic",
        headers=headers(fac_user),
    )
    assert fac_del.status_code == 403

    # Unauthenticated image fetch rejected
    unauth = client.get(
        f"/api/v1/students/profile-pic/file/{student.id}/nonexistent.webp"
    )
    assert unauth.status_code == 401

    # Invalid extension on file endpoint rejected
    bad_file_ext = client.get(
        f"/api/v1/students/profile-pic/file/{student.id}/secret.png",
        headers=headers(student_user),
    )
    assert bad_file_ext.status_code == 400


def test_profile_pic_global_sync_across_portals(profile_pic_ctx: dict):
    client: TestClient = profile_pic_ctx["client"]
    headers = profile_pic_ctx["headers"]
    student_user: User = profile_pic_ctx["student_user"]
    fac_user: User = profile_pic_ctx["fac_user"]
    admin_user: User = profile_pic_ctx["admin_user"]
    student: Student = profile_pic_ctx["student"]
    batch: Batch = profile_pic_ctx["batch"]
    post: CommunityPost = profile_pic_ctx["post"]

    # Upload a fresh student avatar
    upload_resp = client.post(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
        files={"file": ("sync.png", _make_image_bytes("PNG"), "image/png")},
    )
    assert upload_resp.status_code == 200, upload_resp.text
    avatar_url = upload_resp.json()["profile_pic_url"]

    # 1. Auth profile & student profile endpoints
    me_resp = client.get("/api/v1/auth/me", headers=headers(student_user))
    assert me_resp.status_code == 200
    assert me_resp.json()["profile_photo_url"] == avatar_url
    assert me_resp.json()["profile_pic_url"] == avatar_url

    stu_me_resp = client.get("/api/v1/students/me", headers=headers(student_user))
    assert stu_me_resp.status_code == 200
    assert stu_me_resp.json()["profile_photo_url"] == avatar_url
    assert stu_me_resp.json()["profile_pic_url"] == avatar_url

    # 2. Faculty & Admin student directories and attendance roster
    fac_students_resp = client.get(
        f"/api/v1/faculty/me/students?search={student.student_code}",
        headers=headers(fac_user),
    )
    assert fac_students_resp.status_code == 200, fac_students_resp.text
    fac_items = fac_students_resp.json()["items"]
    assert any(
        item["id"] == str(student.id) and item["profile_pic_url"] == avatar_url
        for item in fac_items
    )

    admin_students_resp = client.get(
        f"/api/v1/students?search={student.student_code}",
        headers=headers(admin_user),
    )
    assert admin_students_resp.status_code == 200, admin_students_resp.text
    assert any(
        item["id"] == str(student.id) and item["profile_pic_url"] == avatar_url
        for item in admin_students_resp.json()["items"]
    )

    att_students_resp = client.get(
        f"/api/v1/attendance/batches/{batch.id}/students?attendance_date=2026-04-01",
        headers=headers(fac_user),
    )
    assert att_students_resp.status_code == 200, att_students_resp.text
    assert any(
        item["id"] == str(student.id) and item["profile_pic_url"] == avatar_url
        for item in att_students_resp.json()
    )

    # 3. Leaderboard & personal rank
    lb_resp = client.get("/api/v1/leaderboard?scope=batch", headers=headers(student_user))
    assert lb_resp.status_code == 200, lb_resp.text
    lb_data = lb_resp.json()
    assert lb_data["entries"][0]["student_id"] == str(student.id)
    assert lb_data["entries"][0]["profile_pic_url"] == avatar_url
    assert lb_data["top_three"][0]["profile_pic_url"] == avatar_url
    assert lb_data["my_rank"]["profile_pic_url"] == avatar_url

    my_rank_resp = client.get(
        "/api/v1/leaderboard/my-rank?scope=batch",
        headers=headers(student_user),
    )
    assert my_rank_resp.status_code == 200
    assert my_rank_resp.json()["profile_pic_url"] == avatar_url

    # 4. Communication (student opens conversation -> lists conversation & message sender)
    open_conv = client.post("/api/v1/communication/conversations", headers=headers(student_user))
    assert open_conv.status_code == 201, open_conv.text
    conv_id = open_conv.json()["id"]
    assert open_conv.json()["student_profile_pic_url"] == avatar_url

    fac_convs = client.get("/api/v1/communication/conversations", headers=headers(fac_user))
    assert fac_convs.status_code == 200, fac_convs.text
    fac_conv_items = fac_convs.json().get("items", fac_convs.json()) if isinstance(fac_convs.json(), dict) else fac_convs.json()
    assert any(
        item["id"] == conv_id and item["student_profile_pic_url"] == avatar_url
        for item in fac_conv_items
    )

    # 5. Student Issues
    issue_resp = client.post(
        "/api/v1/student-issues",
        headers=headers(student_user),
        json={
            "category": "TECHNICAL",
            "subject": "Avatar check issue",
            "description": "Verifying student profile photo sync on issue records.",
        },
    )
    assert issue_resp.status_code == 201, issue_resp.text
    assert issue_resp.json()["student_profile_pic_url"] == avatar_url

    # 6. Community comment (create + list)
    comment_resp = client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        headers=headers(student_user),
        json={"content": "Checking synced community avatar."},
    )
    assert comment_resp.status_code == 201, comment_resp.text
    assert comment_resp.json()["user_profile_pic_url"] == avatar_url

    comments_list = client.get(
        f"/api/v1/community/posts/{post.id}/comments",
        headers=headers(fac_user),
    )
    assert comments_list.status_code == 200
    assert comments_list.json()["items"][0]["user_profile_pic_url"] == avatar_url

    # 7. Super Admin Student Activity directory
    activity_resp = client.get(
        f"/api/v1/student-activity/students?search={student.student_code}",
        headers=headers(admin_user),
    )
    assert activity_resp.status_code == 200, activity_resp.text
    assert any(
        item["student_id"] == str(student.id)
        and item["profile_photo_url"] == avatar_url
        and item["profile_pic_url"] == avatar_url
        for item in activity_resp.json()["items"]
    )

    # 8. Removing photo clears synchronized endpoints immediately
    del_resp = client.delete(
        "/api/v1/students/me/profile-pic",
        headers=headers(student_user),
    )
    assert del_resp.status_code == 200

    me_after = client.get("/api/v1/auth/me", headers=headers(student_user))
    assert me_after.status_code == 200
    assert me_after.json()["profile_photo_url"] is None
    assert me_after.json()["profile_pic_url"] is None

    lb_after = client.get("/api/v1/leaderboard?scope=batch", headers=headers(student_user))
    assert lb_after.status_code == 200
    assert lb_after.json()["entries"][0]["profile_pic_url"] is None
