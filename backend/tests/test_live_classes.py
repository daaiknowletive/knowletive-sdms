from types import SimpleNamespace
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.identity import Role, User
from app.models.live_class import LiveClassMeeting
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
def lc_ctx():
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    session.query(LiveClassMeeting).delete()
    session.flush()

    def override_get_db():
        try:
            yield session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")
    faculty_role = _get_or_create_role(session, RoleCode.FACULTY.value, "Faculty")
    student_role = _get_or_create_role(session, RoleCode.STUDENT.value, "Student")
    admin_role = _get_or_create_role(session, RoleCode.SUPER_ADMIN.value, "Super Admin")

    fac_user = User(
        email=f"lc_fac_{suffix}@example.com",
        full_name="Faculty Meet",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_user = User(
        email=f"lc_stu_{suffix}@example.com",
        full_name="Student Meet",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    adm_user = User(
        email=f"lc_adm_{suffix}@example.com",
        full_name="Admin Meet",
        password_hash=pw_hash,
        role_id=admin_role.id,
        is_active=True,
        is_verified=True,
    )
    session.add_all([fac_user, stu_user, adm_user])
    session.flush()

    tok_fac, _ = create_access_token(fac_user.id)
    tok_stu, _ = create_access_token(stu_user.id)
    tok_adm, _ = create_access_token(adm_user.id)

    try:
        yield SimpleNamespace(
            db=session,
            client=TestClient(app),
            h_fac={"Authorization": f"Bearer {tok_fac}"},
            h_stu={"Authorization": f"Bearer {tok_stu}"},
            h_adm={"Authorization": f"Bearer {tok_adm}"},
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        session.close()
        outer_tx.rollback()
        connection.close()


def test_live_class_lifecycle_validation_and_rbac(lc_ctx):
    ctx = lc_ctx

    # 1. Initially no meeting scheduled -> null
    empty_res = ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu)
    assert empty_res.status_code == 200
    assert empty_res.json() is None

    # 2. Invalid URLs rejected
    for bad_url in (
        "http://meet.google.com/abc-defg-hij",
        "https://zoom.us/j/123456",
        "https://meet.google.com/",
        "javascript:alert(1)",
    ):
        bad_res = ctx.client.post(
            "/api/v1/live-classes",
            headers=ctx.h_fac,
            json={"meeting_url": bad_url, "is_active": True},
        )
        assert bad_res.status_code == 422, bad_url

    # 3. Student cannot access management endpoint or create meetings
    assert ctx.client.get("/api/v1/live-classes/manage", headers=ctx.h_stu).status_code == 403
    assert (
        ctx.client.post(
            "/api/v1/live-classes",
            headers=ctx.h_stu,
            json={"meeting_url": "https://meet.google.com/abc-defg-hij"},
        ).status_code
        == 403
    )

    # 4. Faculty publishes valid Google Meet link
    create_res = ctx.client.post(
        "/api/v1/live-classes",
        headers=ctx.h_fac,
        json={
            "title": "Python Live Session",
            "description": "FastAPI & SQLAlchemy Q&A",
            "meeting_url": "https://meet.google.com/abc-defg-hij",
            "scheduled_at": "2026-12-22T10:30:00Z",
            "is_active": True,
        },
    )
    assert create_res.status_code == 201, create_res.text
    meeting_id = create_res.json()["id"]
    assert create_res.json()["created_by_name"] == "Faculty Meet"

    # 5. Student immediately sees the published link
    cur_res = ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu)
    assert cur_res.status_code == 200
    assert cur_res.json()["meeting_url"] == "https://meet.google.com/abc-defg-hij"
    assert cur_res.json()["title"] == "Python Live Session"

    # 6. Student cannot modify or toggle meeting status
    assert (
        ctx.client.put(
            f"/api/v1/live-classes/{meeting_id}",
            headers=ctx.h_stu,
            json={"meeting_url": "https://meet.google.com/zzz-yyyy-xxx"},
        ).status_code
        == 403
    )
    assert (
        ctx.client.patch(
            f"/api/v1/live-classes/{meeting_id}/status",
            headers=ctx.h_stu,
            json={"is_active": False},
        ).status_code
        == 403
    )

    # 7. Faculty updates meeting link -> student sees updated link
    upd_res = ctx.client.put(
        f"/api/v1/live-classes/{meeting_id}",
        headers=ctx.h_fac,
        json={
            "title": "Updated Live Session",
            "meeting_url": "https://meet.google.com/xyz-uvwx-rst",
            "is_active": True,
        },
    )
    assert upd_res.status_code == 200
    cur_after = ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu)
    assert cur_after.status_code == 200
    assert cur_after.json()["meeting_url"] == "https://meet.google.com/xyz-uvwx-rst"
    assert cur_after.json()["title"] == "Updated Live Session"

    # 8. Faculty disables live class -> student sees null, management still retains saved link
    dis_res = ctx.client.patch(
        f"/api/v1/live-classes/{meeting_id}/status",
        headers=ctx.h_fac,
        json={"is_active": False},
    )
    assert dis_res.status_code == 200
    assert dis_res.json()["is_active"] is False

    cur_disabled = ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu)
    assert cur_disabled.status_code == 200
    assert cur_disabled.json() is None

    manage_res = ctx.client.get("/api/v1/live-classes/manage", headers=ctx.h_adm)
    assert manage_res.status_code == 200
    assert manage_res.json()["current"]["meeting_url"] == "https://meet.google.com/xyz-uvwx-rst"
    assert manage_res.json()["current"]["is_active"] is False

    # 9. Re-enabling makes it visible again to students
    en_res = ctx.client.patch(
        f"/api/v1/live-classes/{meeting_id}/status",
        headers=ctx.h_adm,
        json={"is_active": True},
    )
    assert en_res.status_code == 200
    cur_reenabled = ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu)
    assert cur_reenabled.status_code == 200
    assert cur_reenabled.json()["is_active"] is True
