from datetime import date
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
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import Student, StudentEnrollment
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

    course = Course(code=f"LC-{suffix}", name=f"Live Class Course {suffix}", is_active=True)
    ay = AcademicYear(
        name=f"AY-LC-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2027, 12, 31),
        is_current=False,
    )
    session.add_all([course, ay])
    session.flush()

    batch_a = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Batch A {suffix}",
        code=f"LCA-{suffix}",
        capacity=30,
        start_date=date(2026, 2, 1),
        is_active=True,
    )
    batch_b = Batch(
        course_id=course.id,
        academic_year_id=ay.id,
        name=f"Batch B {suffix}",
        code=f"LCB-{suffix}",
        capacity=30,
        start_date=date(2026, 2, 1),
        is_active=True,
    )
    session.add_all([batch_a, batch_b])
    session.flush()

    fac_user = User(
        email=f"lc_fac_{suffix}@example.com",
        full_name="Faculty Meet",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_a_user = User(
        email=f"lc_stua_{suffix}@example.com",
        full_name="Student A",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    stu_b_user = User(
        email=f"lc_stub_{suffix}@example.com",
        full_name="Student B",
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
    session.add_all([fac_user, stu_a_user, stu_b_user, adm_user])
    session.flush()

    stu_a = Student(user_id=stu_a_user.id, student_code=f"LCSA-{suffix}", status="ACTIVE")
    stu_b = Student(user_id=stu_b_user.id, student_code=f"LCSB-{suffix}", status="ACTIVE")
    session.add_all([stu_a, stu_b])
    session.flush()

    session.add_all(
        [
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
    tok_stu_a, _ = create_access_token(stu_a_user.id)
    tok_stu_b, _ = create_access_token(stu_b_user.id)
    tok_adm, _ = create_access_token(adm_user.id)

    try:
        yield SimpleNamespace(
            db=session,
            client=TestClient(app),
            batch_a=batch_a,
            batch_b=batch_b,
            h_fac={"Authorization": f"Bearer {tok_fac}"},
            h_stu_a={"Authorization": f"Bearer {tok_stu_a}"},
            h_stu_b={"Authorization": f"Bearer {tok_stu_b}"},
            h_adm={"Authorization": f"Bearer {tok_adm}"},
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        session.close()
        outer_tx.rollback()
        connection.close()


def test_admin_only_batch_wise_live_classes_and_isolation(lc_ctx):
    ctx = lc_ctx
    batch_a_id = str(ctx.batch_a.id)
    batch_b_id = str(ctx.batch_b.id)

    # 1. Initially no meetings scheduled -> null for both students
    for headers in (ctx.h_stu_a, ctx.h_stu_b):
        empty_res = ctx.client.get("/api/v1/live-classes/current", headers=headers)
        assert empty_res.status_code == 200
        assert empty_res.json() is None

    # 2. Invalid Google Meet URLs rejected (422)
    for bad_url in (
        "http://meet.google.com/abc-defg-hij",
        "https://zoom.us/j/123456",
        "https://meet.google.com/",
        "javascript:alert(1)",
    ):
        bad_res = ctx.client.post(
            "/api/v1/live-classes",
            headers=ctx.h_adm,
            json={"batch_id": batch_a_id, "meeting_url": bad_url, "is_active": True},
        )
        assert bad_res.status_code == 422, bad_url

    # 3. Faculty & Student are completely denied management access (403)
    for headers in (ctx.h_fac, ctx.h_stu_a):
        assert ctx.client.get("/api/v1/live-classes/batches", headers=headers).status_code == 403
        assert ctx.client.get("/api/v1/live-classes/manage", headers=headers).status_code == 403
        assert (
            ctx.client.post(
                "/api/v1/live-classes",
                headers=headers,
                json={
                    "batch_id": batch_a_id,
                    "meeting_url": "https://meet.google.com/abc-defg-hij",
                    "is_active": True,
                },
            ).status_code
            == 403
        )

    # 4. Admin creates active meeting for Batch A and a different active meeting for Batch B
    res_a = ctx.client.post(
        "/api/v1/live-classes",
        headers=ctx.h_adm,
        json={
            "batch_id": batch_a_id,
            "title": "Batch A Python Live",
            "description": "Batch A session",
            "meeting_url": "https://meet.google.com/aaa-bbbb-ccc",
            "scheduled_at": "2026-12-22T10:30:00Z",
            "is_active": True,
        },
    )
    assert res_a.status_code == 201, res_a.text
    meeting_a_id = res_a.json()["id"]
    assert res_a.json()["batch_id"] == batch_a_id
    assert res_a.json()["created_by_name"] == "Admin Meet"

    res_b = ctx.client.post(
        "/api/v1/live-classes",
        headers=ctx.h_adm,
        json={
            "batch_id": batch_b_id,
            "title": "Batch B React Live",
            "description": "Batch B session",
            "meeting_url": "https://meet.google.com/ddd-eeee-fff",
            "scheduled_at": "2026-12-22T14:00:00Z",
            "is_active": True,
        },
    )
    assert res_b.status_code == 201, res_b.text
    meeting_b_id = res_b.json()["id"]
    assert res_b.json()["batch_id"] == batch_b_id

    # 5. Strict isolation: Student A sees only Batch A, Student B sees only Batch B
    cur_a = ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu_a)
    assert cur_a.status_code == 200
    assert cur_a.json()["meeting_url"] == "https://meet.google.com/aaa-bbbb-ccc"
    assert cur_a.json()["batch_id"] == batch_a_id

    cur_b = ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu_b)
    assert cur_b.status_code == 200
    assert cur_b.json()["meeting_url"] == "https://meet.google.com/ddd-eeee-fff"
    assert cur_b.json()["batch_id"] == batch_b_id

    # 6. API manipulation ignored: Student A passing ?batch_id=<batch_b_id> still gets Batch A
    spoof_res = ctx.client.get(
        f"/api/v1/live-classes/current?batch_id={batch_b_id}",
        headers=ctx.h_stu_a,
    )
    assert spoof_res.status_code == 200
    assert spoof_res.json()["meeting_url"] == "https://meet.google.com/aaa-bbbb-ccc"
    assert spoof_res.json()["batch_id"] == batch_a_id

    # 7. Faculty and Student cannot PUT, PATCH status, or DELETE meetings
    for headers in (ctx.h_fac, ctx.h_stu_a):
        assert (
            ctx.client.put(
                f"/api/v1/live-classes/{meeting_a_id}",
                headers=headers,
                json={"meeting_url": "https://meet.google.com/zzz-yyyy-xxx"},
            ).status_code
            == 403
        )
        assert (
            ctx.client.patch(
                f"/api/v1/live-classes/{meeting_a_id}/status",
                headers=headers,
                json={"is_active": False},
            ).status_code
            == 403
        )
        assert (
            ctx.client.delete(
                f"/api/v1/live-classes/{meeting_a_id}",
                headers=headers,
            ).status_code
            == 403
        )

    # 8. Admin updates Meeting A -> Student A gets updated link, Student B unaffected
    upd_a = ctx.client.put(
        f"/api/v1/live-classes/{meeting_a_id}",
        headers=ctx.h_adm,
        json={
            "title": "Batch A Updated",
            "meeting_url": "https://meet.google.com/xyz-uvwx-rst",
            "is_active": True,
        },
    )
    assert upd_a.status_code == 200
    assert (
        ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu_a).json()["meeting_url"]
        == "https://meet.google.com/xyz-uvwx-rst"
    )
    assert (
        ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu_b).json()["meeting_url"]
        == "https://meet.google.com/ddd-eeee-fff"
    )

    # 9. Admin deactivates Meeting A -> Student A sees null, Student B still sees Meeting B
    dis_a = ctx.client.patch(
        f"/api/v1/live-classes/{meeting_a_id}/status",
        headers=ctx.h_adm,
        json={"is_active": False},
    )
    assert dis_a.status_code == 200
    assert dis_a.json()["is_active"] is False
    assert ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu_a).json() is None
    assert (
        ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu_b).json()["id"]
        == meeting_b_id
    )

    # 10. Admin manage endpoint filters work
    manage_filtered = ctx.client.get(
        f"/api/v1/live-classes/manage?batch_id={batch_a_id}&status=INACTIVE",
        headers=ctx.h_adm,
    )
    assert manage_filtered.status_code == 200
    assert len(manage_filtered.json()["items"]) == 1
    assert manage_filtered.json()["items"][0]["id"] == meeting_a_id

    # 11. Admin deletes Meeting B -> Student B sees null
    del_b = ctx.client.delete(f"/api/v1/live-classes/{meeting_b_id}", headers=ctx.h_adm)
    assert del_b.status_code == 200
    assert ctx.client.get("/api/v1/live-classes/current", headers=ctx.h_stu_b).json() is None
