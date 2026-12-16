from datetime import date
import io
import shutil
import uuid

from PIL import Image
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
from app.utils.video_url import parse_video_url


def _get_or_create_role(db: Session, code: str, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if role is not None:
        return role
    role = Role(code=code, name=name, description=f"Test role {code}")
    db.add(role)
    db.flush()
    return role


@pytest.fixture()
def video_ctx():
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
    super_admin_role = _get_or_create_role(
        session, RoleCode.SUPER_ADMIN.value, "Super Admin"
    )
    faculty_role = _get_or_create_role(session, RoleCode.FACULTY.value, "Faculty")
    student_role = _get_or_create_role(session, RoleCode.STUDENT.value, "Student")

    course = Course(
        code=f"VR-{suffix}",
        name=f"Video Course {suffix}",
        is_active=True,
    )
    ay = AcademicYear(
        name=f"AY-VR-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=True,
    )
    session.add_all([course, ay])
    session.flush()

    batch_a = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Video Batch A {suffix}",
        code=f"VBA-{suffix}",
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Video Batch B {suffix}",
        code=f"VBB-{suffix}",
        is_active=True,
    )
    session.add_all([batch_a, batch_b])
    session.flush()

    super_admin_user = User(
        email=f"vr_admin_{suffix}@test.local",
        full_name="Platform Super Admin",
        password_hash=pw_hash,
        role_id=super_admin_role.id,
        is_active=True,
        is_verified=True,
    )
    faculty_user = User(
        email=f"vr_fac1_{suffix}@test.local",
        full_name="Prof. Aarav Sharma",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    other_faculty_user = User(
        email=f"vr_fac2_{suffix}@test.local",
        full_name="Prof. Neha Verma",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    student_a_user = User(
        email=f"vr_stu_a_{suffix}@test.local",
        full_name="Student Alice",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    student_b_user = User(
        email=f"vr_stu_b_{suffix}@test.local",
        full_name="Student Bob",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    session.add_all(
        [
            super_admin_user,
            faculty_user,
            other_faculty_user,
            student_a_user,
            student_b_user,
        ]
    )
    session.flush()

    faculty = Faculty(
        user_id=faculty_user.id,
        employee_code=f"FACVR1-{suffix}",
        is_active=True,
    )
    other_faculty = Faculty(
        user_id=other_faculty_user.id,
        employee_code=f"FACVR2-{suffix}",
        is_active=True,
    )
    student_a = Student(
        user_id=student_a_user.id,
        student_code=f"STUVRA-{suffix}",
        status="ACTIVE",
    )
    student_b = Student(
        user_id=student_b_user.id,
        student_code=f"STUVRB-{suffix}",
        status="ACTIVE",
    )
    session.add_all([faculty, other_faculty, student_a, student_b])
    session.flush()

    session.add_all(
        [
            FacultyBatchAssignment(
                faculty_id=faculty.id,
                batch_id=batch_a.id,
                is_active=True,
            ),
            FacultyBatchAssignment(
                faculty_id=other_faculty.id,
                batch_id=batch_b.id,
                is_active=True,
            ),
            StudentEnrollment(
                student_id=student_a.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 6, 1),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=student_b.id,
                academic_year_id=ay.id,
                batch_id=batch_b.id,
                enrollment_date=date(2026, 6, 1),
                status="ACTIVE",
            ),
        ]
    )
    session.commit()

    def auth_header(user: User) -> dict[str, str]:
        token, _ = create_access_token(user.id)
        return {"Authorization": f"Bearer {token}"}

    try:
        with TestClient(app) as client:
            yield {
                "client": client,
                "session": session,
                "batch_a": batch_a,
                "batch_b": batch_b,
                "student_a": student_a,
                "student_b": student_b,
                "admin_hdr": auth_header(super_admin_user),
                "fac_hdr": auth_header(faculty_user),
                "fac2_hdr": auth_header(other_faculty_user),
                "stu_a_hdr": auth_header(student_a_user),
                "stu_b_hdr": auth_header(student_b_user),
            }
    finally:
        app.dependency_overrides.pop(get_db, None)
        session.close()
        outer_tx.rollback()
        connection.close()


def test_parse_video_urls_for_supported_platforms():
    yt = parse_video_url("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    assert yt.platform == "YOUTUBE"
    assert yt.embed_url == "https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0"
    assert yt.thumbnail_url == "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg"

    short = parse_video_url("https://youtube.com/shorts/abcDEF_1234?feature=share")
    assert short.platform == "YOUTUBE_SHORTS"
    assert short.embed_url == "https://www.youtube.com/embed/abcDEF_1234?rel=0"
    assert short.thumbnail_url == "https://img.youtube.com/vi/abcDEF_1234/hqdefault.jpg"

    drive = parse_video_url(
        "https://drive.google.com/file/d/1AbCDefGhIjKlMnOpQrStUvWxYz/view?usp=sharing"
    )
    assert drive.platform == "GOOGLE_DRIVE"
    assert (
        drive.embed_url
        == "https://drive.google.com/file/d/1AbCDefGhIjKlMnOpQrStUvWxYz/preview"
    )
    assert (
        drive.thumbnail_url
        == "https://drive.google.com/thumbnail?id=1AbCDefGhIjKlMnOpQrStUvWxYz&sz=w800"
    )

    vimeo = parse_video_url("https://vimeo.com/76979871")
    assert vimeo.platform == "VIMEO"
    assert vimeo.embed_url == "https://player.vimeo.com/video/76979871"

    other_ext = parse_video_url("https://learning.example.com/sessions/intro")
    assert other_ext.platform == "OTHER"
    assert other_ext.embed_url is None

    mp4 = parse_video_url("https://cdn.example.com/videos/lesson1.mp4")
    assert mp4.platform == "OTHER"
    assert mp4.embed_url == "https://cdn.example.com/videos/lesson1.mp4"

    with pytest.raises(ValueError):
        parse_video_url("javascript:alert(1)")


def test_super_admin_and_student_targeting_visibility(video_ctx):
    client: TestClient = video_ctx["client"]
    batch_a: Batch = video_ctx["batch_a"]
    student_b: Student = video_ctx["student_b"]

    # 1. Super Admin publishes platform-wide video
    res_all = client.post(
        "/api/v1/video-resources",
        headers=video_ctx["admin_hdr"],
        json={
            "title": "Python Kickoff Platform Session",
            "description": "Welcome session for all enrolled batches",
            "video_url": "https://youtu.be/dQw4w9WgXcQ",
            "category": "Python",
            "target_scope": "ALL",
            "status": "PUBLISHED",
        },
    )
    assert res_all.status_code == 201, res_all.text
    vid_all = res_all.json()
    assert vid_all["platform"] == "YOUTUBE"
    assert vid_all["thumbnail_url"] == "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
    assert vid_all["is_new"] is True
    assert vid_all["faculty_name"] == "Platform Super Admin"

    # 2. Super Admin publishes Batch A video
    res_batch = client.post(
        "/api/v1/video-resources",
        headers=video_ctx["admin_hdr"],
        json={
            "title": "Django Models Deep Dive",
            "video_url": "https://vimeo.com/76979871",
            "category": "Django",
            "target_scope": "BATCH",
            "batch_ids": [str(batch_a.id)],
            "status": "PUBLISHED",
        },
    )
    assert res_batch.status_code == 201, res_batch.text
    vid_batch_id = res_batch.json()["id"]

    # 3. Super Admin publishes Student B only video
    res_stu = client.post(
        "/api/v1/video-resources",
        headers=video_ctx["admin_hdr"],
        json={
            "title": "Personalized Spoken English Feedback",
            "video_url": "https://drive.google.com/file/d/1AbCDefGhIjKlMnOpQrStUvWxYz/view",
            "category": "Spoken English",
            "target_scope": "STUDENT",
            "student_ids": [str(student_b.id)],
            "status": "PUBLISHED",
        },
    )
    assert res_stu.status_code == 201, res_stu.text
    vid_stu_id = res_stu.json()["id"]

    # Student A sees ALL + Batch A (not Student B direct video)
    feed_a = client.get("/api/v1/video-resources/student/feed", headers=video_ctx["stu_a_hdr"])
    assert feed_a.status_code == 200
    a_ids = {item["id"] for item in feed_a.json()["items"]}
    assert vid_all["id"] in a_ids
    assert vid_batch_id in a_ids
    assert vid_stu_id not in a_ids

    # Student A category filter works
    feed_a_django = client.get(
        "/api/v1/video-resources/student/feed?category=Django",
        headers=video_ctx["stu_a_hdr"],
    )
    assert feed_a_django.status_code == 200
    assert [item["id"] for item in feed_a_django.json()["items"]] == [vid_batch_id]

    # Student B sees ALL + Student B direct (not Batch A video)
    feed_b = client.get("/api/v1/video-resources/student/feed", headers=video_ctx["stu_b_hdr"])
    assert feed_b.status_code == 200
    b_ids = {item["id"] for item in feed_b.json()["items"]}
    assert vid_all["id"] in b_ids
    assert vid_stu_id in b_ids
    assert vid_batch_id not in b_ids

    # Direct detail check enforces isolation
    deny_b = client.get(
        f"/api/v1/video-resources/student/{vid_batch_id}",
        headers=video_ctx["stu_b_hdr"],
    )
    assert deny_b.status_code == 403


def test_faculty_rbac_draft_edit_delete_workflow(video_ctx):
    client: TestClient = video_ctx["client"]
    batch_a: Batch = video_ctx["batch_a"]
    batch_b: Batch = video_ctx["batch_b"]
    student_a: Student = video_ctx["student_a"]
    student_b: Student = video_ctx["student_b"]

    # Faculty 1 target options only include assigned batch A & student A
    opts = client.get("/api/v1/video-resources/target-options", headers=video_ctx["fac_hdr"])
    assert opts.status_code == 200
    opt_batch_ids = {b["id"] for b in opts.json()["batches"]}
    opt_student_ids = {s["id"] for s in opts.json()["students"]}
    assert str(batch_a.id) in opt_batch_ids
    assert str(batch_b.id) not in opt_batch_ids
    assert str(student_a.id) in opt_student_ids
    assert str(student_b.id) not in opt_student_ids

    # Faculty 1 cannot target unassigned batch B or student B
    bad_batch = client.post(
        "/api/v1/video-resources",
        headers=video_ctx["fac_hdr"],
        json={
            "title": "Unauthorized Batch Post",
            "video_url": "https://youtu.be/dQw4w9WgXcQ",
            "category": "React",
            "target_scope": "BATCH",
            "batch_ids": [str(batch_b.id)],
            "status": "PUBLISHED",
        },
    )
    assert bad_batch.status_code == 403

    bad_stu = client.post(
        "/api/v1/video-resources",
        headers=video_ctx["fac_hdr"],
        json={
            "title": "Unauthorized Student Post",
            "video_url": "https://youtu.be/dQw4w9WgXcQ",
            "category": "React",
            "target_scope": "STUDENT",
            "student_ids": [str(student_b.id)],
            "status": "PUBLISHED",
        },
    )
    assert bad_stu.status_code == 403

    # Faculty 1 saves a DRAFT for ALL (assigned students) -> hidden from Student A & B
    draft_res = client.post(
        "/api/v1/video-resources",
        headers=video_ctx["fac_hdr"],
        json={
            "title": "React Hooks Draft Lesson",
            "description": "State and effects walkthrough",
            "video_url": "https://youtube.com/shorts/abcDEF_1234",
            "category": "React",
            "target_scope": "ALL",
            "status": "DRAFT",
        },
    )
    assert draft_res.status_code == 201
    vid_id = draft_res.json()["id"]
    assert draft_res.json()["status"] == "DRAFT"

    stu_a_before = client.get("/api/v1/video-resources/student/feed", headers=video_ctx["stu_a_hdr"])
    assert vid_id not in {item["id"] for item in stu_a_before.json()["items"]}
    assert (
        client.get(
            f"/api/v1/video-resources/student/{vid_id}",
            headers=video_ctx["stu_a_hdr"],
        ).status_code
        == 403
    )

    # Other Faculty cannot edit or delete Faculty 1's video
    assert (
        client.patch(
            f"/api/v1/video-resources/{vid_id}",
            headers=video_ctx["fac2_hdr"],
            json={"title": "Hijacked Title"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/video-resources/{vid_id}",
            headers=video_ctx["fac2_hdr"],
        ).status_code
        == 403
    )

    # Student cannot create, edit, manage, or delete
    assert (
        client.post(
            "/api/v1/video-resources",
            headers=video_ctx["stu_a_hdr"],
            json={
                "title": "Student Hack",
                "video_url": "https://youtu.be/dQw4w9WgXcQ",
                "category": "Python",
            },
        ).status_code
        == 403
    )
    assert (
        client.get("/api/v1/video-resources/manage", headers=video_ctx["stu_a_hdr"]).status_code
        == 403
    )

    # Faculty 1 publishes draft -> Student A sees it (assigned batch), Student B does NOT
    pub_res = client.patch(
        f"/api/v1/video-resources/{vid_id}",
        headers=video_ctx["fac_hdr"],
        json={"status": "PUBLISHED", "title": "React Hooks Published"},
    )
    assert pub_res.status_code == 200
    assert pub_res.json()["status"] == "PUBLISHED"
    assert pub_res.json()["published_at"] is not None

    stu_a_after = client.get("/api/v1/video-resources/student/feed", headers=video_ctx["stu_a_hdr"])
    assert vid_id in {item["id"] for item in stu_a_after.json()["items"]}

    stu_b_after = client.get("/api/v1/video-resources/student/feed", headers=video_ctx["stu_b_hdr"])
    assert vid_id not in {item["id"] for item in stu_b_after.json()["items"]}

    # Faculty 1 deletes -> hidden everywhere (manage & student feed, 404 detail)
    del_res = client.delete(f"/api/v1/video-resources/{vid_id}", headers=video_ctx["fac_hdr"])
    assert del_res.status_code == 200

    manage_after = client.get("/api/v1/video-resources/manage", headers=video_ctx["fac_hdr"])
    assert vid_id not in {item["id"] for item in manage_after.json()["items"]}
    stu_a_deleted = client.get("/api/v1/video-resources/student/feed", headers=video_ctx["stu_a_hdr"])
    assert vid_id not in {item["id"] for item in stu_a_deleted.json()["items"]}
    assert (
        client.get(
            f"/api/v1/video-resources/student/{vid_id}",
            headers=video_ctx["stu_a_hdr"],
        ).status_code
        == 404
    )


def test_thumbnail_image_upload_and_serving(video_ctx):
    client: TestClient = video_ctx["client"]

    buf = io.BytesIO()
    Image.new("RGB", (320, 180), color=(37, 99, 235)).save(buf, format="PNG")
    png_bytes = buf.getvalue()

    # Students cannot upload custom thumbnails
    stu_deny = client.post(
        "/api/v1/video-resources/thumbnail-upload",
        headers=video_ctx["stu_a_hdr"],
        files={"file": ("thumb.png", png_bytes, "image/png")},
    )
    assert stu_deny.status_code == 403

    # Non-image content rejected
    bad_file = client.post(
        "/api/v1/video-resources/thumbnail-upload",
        headers=video_ctx["fac_hdr"],
        files={"file": ("hack.png", b"not-a-real-image", "image/png")},
    )
    assert bad_file.status_code == 400

    # Faculty uploads valid PNG -> converted to WebP & returned as internal path
    up_res = client.post(
        "/api/v1/video-resources/thumbnail-upload",
        headers=video_ctx["fac_hdr"],
        files={"file": ("cover.png", png_bytes, "image/png")},
    )
    assert up_res.status_code == 200, up_res.text
    thumb_path = up_res.json()["thumbnail_url"]
    assert thumb_path.startswith("/api/video-resources/thumbnail/file/")
    assert thumb_path.endswith(".webp")

    # Path parts: /api/video-resources/thumbnail/file/{owner_id}/{filename}
    parts = thumb_path.split("/")
    owner_id, filename = parts[-2], parts[-1]
    owner_dir = settings.VIDEO_THUMBNAIL_UPLOAD_DIR.resolve() / owner_id

    try:
        # Faculty saves video referencing the uploaded thumbnail path
        create_res = client.post(
            "/api/v1/video-resources",
            headers=video_ctx["fac_hdr"],
            json={
                "title": "Custom Thumbnail Lesson",
                "video_url": "https://learning.example.com/sessions/custom-cover",
                "thumbnail_url": thumb_path,
                "category": "Data Analytics",
                "target_scope": "ALL",
                "status": "PUBLISHED",
            },
        )
        assert create_res.status_code == 201, create_res.text
        assert create_res.json()["thumbnail_url"] == thumb_path

        # Reject unsafe thumbnail path
        bad_thumb_post = client.post(
            "/api/v1/video-resources",
            headers=video_ctx["fac_hdr"],
            json={
                "title": "Bad Thumbnail Post",
                "video_url": "https://learning.example.com/sessions/bad",
                "thumbnail_url": "javascript:alert(1)",
                "category": "General",
                "target_scope": "ALL",
                "status": "PUBLISHED",
            },
        )
        assert bad_thumb_post.status_code == 422

        # Active student sees uploaded thumbnail_url in feed and can load WebP file
        feed_res = client.get(
            "/api/v1/video-resources/student/feed",
            headers=video_ctx["stu_a_hdr"],
        )
        assert feed_res.status_code == 200
        assert any(
            item["id"] == create_res.json()["id"]
            and item["thumbnail_url"] == thumb_path
            for item in feed_res.json()["items"]
        )

        file_res = client.get(
            f"/api/v1/video-resources/thumbnail/file/{owner_id}/{filename}",
            headers=video_ctx["stu_a_hdr"],
        )
        assert file_res.status_code == 200
        assert file_res.headers["content-type"] == "image/webp"
        assert len(file_res.content) > 0

        # Portrait upload preserves portrait aspect ratio without cropping
        pbuf = io.BytesIO()
        Image.new("RGB", (400, 800), color=(15, 23, 42)).save(pbuf, format="PNG")
        pup_res = client.post(
            "/api/v1/video-resources/thumbnail-upload",
            headers=video_ctx["fac_hdr"],
            files={"file": ("portrait.png", pbuf.getvalue(), "image/png")},
        )
        assert pup_res.status_code == 200
        pparts = pup_res.json()["thumbnail_url"].split("/")
        pfile_res = client.get(
            f"/api/v1/video-resources/thumbnail/file/{pparts[-2]}/{pparts[-1]}",
            headers=video_ctx["stu_a_hdr"],
        )
        assert pfile_res.status_code == 200
        with Image.open(io.BytesIO(pfile_res.content)) as saved_portrait:
            assert saved_portrait.size == (400, 800)
    finally:
        if owner_dir.exists():
            shutil.rmtree(owner_dir, ignore_errors=True)
