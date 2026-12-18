from datetime import date
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings, validate_external_portal_url
from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.identity import Role, User
from app.models.people import Faculty, Student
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


def test_validate_external_portal_url_rejects_unsafe_or_blank():
    assert validate_external_portal_url(None) is None
    assert validate_external_portal_url("   ") is None
    assert validate_external_portal_url("javascript:alert(1)") is None
    assert validate_external_portal_url("ftp://example.com") is None
    assert validate_external_portal_url("/relative/path") is None
    assert (
        validate_external_portal_url("https://java.knowletive.in/learn")
        == "https://java.knowletive.in/learn"
    )


def test_self_study_portals_endpoint_auth_and_config(
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
):
    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")
    student_role = _get_or_create_role(db_session, RoleCode.STUDENT.value, "Student")
    faculty_role = _get_or_create_role(db_session, RoleCode.FACULTY.value, "Faculty")

    stu_user = User(
        full_name=f"SelfStudyStu {suffix}",
        email=f"ss.stu.{suffix}@example.com",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    fac_user = User(
        full_name=f"SelfStudyFac {suffix}",
        email=f"ss.fac.{suffix}@example.com",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    db_session.add_all([stu_user, fac_user])
    db_session.flush()
    db_session.refresh(stu_user)
    db_session.refresh(fac_user)

    student = Student(
        user_id=stu_user.id,
        student_code=f"SS-{suffix}",
        status="ACTIVE",
    )
    faculty = Faculty(
        user_id=fac_user.id,
        employee_code=f"SSF-{suffix}",
        is_active=True,
    )
    db_session.add_all([student, faculty])
    db_session.flush()

    stu_token, _ = create_access_token(stu_user.id)
    fac_token, _ = create_access_token(fac_user.id)
    client = TestClient(app)

    # Unauthenticated -> 401
    assert client.get("/api/v1/students/me/self-study-portals").status_code == 401

    # Non-student -> 403
    assert (
        client.get(
            "/api/v1/students/me/self-study-portals",
            headers={"Authorization": f"Bearer {fac_token}"},
        ).status_code
        == 403
    )

    # Default configured URLs -> Java Mastery and Data Analysis Mastery ready
    res_default = client.get(
        "/api/v1/students/me/self-study-portals",
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert res_default.status_code == 200
    assert res_default.json() == {
        "java_mastery": {
            "configured": True,
            "url": "https://javamastery.knowletive.in/",
        },
        "data_analysis_mastery": {
            "configured": True,
            "url": "https://data-analyst-portal.knowletive.in/",
        },
    }

    # Unconfigured URLs -> configured=False, url=None
    monkeypatch.setattr(settings, "JAVA_MASTERY_URL", None)
    monkeypatch.setattr(settings, "DATA_ANALYSIS_MASTERY_URL", "javascript:alert(1)")
    res_unconf = client.get(
        "/api/v1/students/me/self-study-portals",
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert res_unconf.status_code == 200
    assert res_unconf.json() == {
        "java_mastery": {"configured": False, "url": None},
        "data_analysis_mastery": {"configured": False, "url": None},
    }

    # Valid distinct external URLs -> returned cleanly
    monkeypatch.setattr(settings, "JAVA_MASTERY_URL", "https://java.knowletive.in")
    monkeypatch.setattr(
        settings,
        "DATA_ANALYSIS_MASTERY_URL",
        "https://data-analysis.knowletive.in",
    )
    res_conf = client.get(
        "/api/v1/students/me/self-study-portals",
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert res_conf.status_code == 200
    assert res_conf.json() == {
        "java_mastery": {
            "configured": True,
            "url": "https://java.knowletive.in",
        },
        "data_analysis_mastery": {
            "configured": True,
            "url": "https://data-analysis.knowletive.in",
        },
    }
