from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.permissions import PermissionCode
from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.email_notification import (
    EmailConfiguration,
    EmailNotificationEvent,
    EmailNotificationLog,
)
from app.models.identity import Permission, Role, User
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.services.brevo_client import BrevoConnectionResult, BrevoSendResult
from app.services.email_notification_service import EmailNotificationService
from app.utils.crypto import decrypt_secret, encrypt_secret, mask_secret
from app.utils.security import create_access_token, hash_password


def _ensure_role_with_perms(
    db: Session,
    code: str,
    name: str,
    perm_codes: list[str],
) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if role is None:
        role = Role(code=code, name=name, description=f"Test role {code}")
        db.add(role)
        db.flush()
    existing_codes = {p.code for p in role.permissions}
    for pcode in perm_codes:
        if pcode not in existing_codes:
            perm = db.scalar(select(Permission).where(Permission.code == pcode))
            if perm is None:
                perm = Permission(
                    code=pcode,
                    name=pcode,
                    module="TEST",
                    description=pcode,
                )
                db.add(perm)
                db.flush()
            role.permissions.append(perm)
    db.flush()
    return role


@pytest.fixture()
def email_ctx(monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_ASYNC_DISPATCH", False)

    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    # Isolate email tables inside savepoint so local dev records never interfere.
    session.query(EmailNotificationEvent).delete()
    session.query(EmailNotificationLog).delete()
    session.query(EmailConfiguration).delete()
    session.flush()

    def override_get_db():
        try:
            yield session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    admin_role = _ensure_role_with_perms(
        session,
        RoleCode.SUPER_ADMIN.value,
        "Super Admin",
        [
            PermissionCode.ATTENDANCE_VIEW.value,
            PermissionCode.ATTENDANCE_MANAGE.value,
            PermissionCode.NOTIFICATIONS_MANAGE.value,
        ],
    )
    faculty_role = _ensure_role_with_perms(
        session,
        RoleCode.FACULTY.value,
        "Faculty",
        [
            PermissionCode.ATTENDANCE_VIEW.value,
            PermissionCode.ATTENDANCE_MANAGE.value,
        ],
    )
    student_role = _ensure_role_with_perms(
        session,
        RoleCode.STUDENT.value,
        "Student",
        [],
    )

    course_a = Course(
        code=f"PYFS-{suffix}",
        name="Python Full Stack",
        is_active=True,
    )
    course_b = Course(
        code=f"JAVA-{suffix}",
        name="Java Backend",
        is_active=True,
    )
    ay = AcademicYear(
        name=f"AY-EM-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    session.add_all([course_a, course_b, ay])
    session.flush()

    batch_a = Batch(
        course_id=course_a.id,
        academic_year_id=ay.id,
        name=f"Batch Alpha {suffix}",
        code=f"ALP-{suffix}",
        is_active=True,
    )
    batch_b = Batch(
        course_id=course_b.id,
        academic_year_id=ay.id,
        name=f"Batch Beta {suffix}",
        code=f"BET-{suffix}",
        is_active=True,
    )
    session.add_all([batch_a, batch_b])
    session.flush()

    admin_user = User(
        email=f"super_em_{suffix}@example.com",
        full_name="Super Admin",
        password_hash=pw_hash,
        role_id=admin_role.id,
        is_active=True,
        is_verified=True,
    )
    faculty_user = User(
        email=f"trainer_em_{suffix}@example.com",
        full_name="Trainer Rahul",
        password_hash=pw_hash,
        role_id=faculty_role.id,
        is_active=True,
        is_verified=True,
    )
    ayush_user = User(
        email=f"ayush_{suffix}@example.com",
        full_name="Ayush Kadam",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    aman_user = User(
        email=f"aman_{suffix}@example.com",
        full_name="Aman Verma",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    sakshi_user = User(
        email=f"sakshi_{suffix}@example.com",
        full_name="Sakshi Patil",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    beta_student_user = User(
        email=f"rohan_{suffix}@example.com",
        full_name="Rohan Deshmukh",
        password_hash=pw_hash,
        role_id=student_role.id,
        is_active=True,
        is_verified=True,
    )
    session.add_all(
        [
            admin_user,
            faculty_user,
            ayush_user,
            aman_user,
            sakshi_user,
            beta_student_user,
        ]
    )
    session.flush()

    faculty = Faculty(
        user_id=faculty_user.id,
        employee_code=f"TRN-{suffix}",
        is_active=True,
    )
    ayush = Student(
        user_id=ayush_user.id,
        student_code=f"AYUSH-{suffix}",
        status="ACTIVE",
    )
    aman = Student(
        user_id=aman_user.id,
        student_code=f"AMAN-{suffix}",
        status="ACTIVE",
    )
    sakshi = Student(
        user_id=sakshi_user.id,
        student_code=f"SAKSHI-{suffix}",
        status="ACTIVE",
    )
    rohan = Student(
        user_id=beta_student_user.id,
        student_code=f"ROHAN-{suffix}",
        status="ACTIVE",
    )
    session.add_all([faculty, ayush, aman, sakshi, rohan])
    session.flush()

    session.add_all(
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
                student_id=ayush.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 1, 15),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=aman.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 1, 15),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=sakshi.id,
                academic_year_id=ay.id,
                batch_id=batch_a.id,
                enrollment_date=date(2026, 1, 15),
                status="ACTIVE",
            ),
            StudentEnrollment(
                student_id=rohan.id,
                academic_year_id=ay.id,
                batch_id=batch_b.id,
                enrollment_date=date(2026, 1, 15),
                status="ACTIVE",
            ),
        ]
    )
    session.flush()

    tok_admin, _ = create_access_token(admin_user.id)
    tok_fac, _ = create_access_token(faculty_user.id)
    tok_stu, _ = create_access_token(ayush_user.id)

    try:
        yield SimpleNamespace(
            db=session,
            client=TestClient(app),
            course_a=course_a,
            course_b=course_b,
            batch_a=batch_a,
            batch_b=batch_b,
            ayush=ayush,
            ayush_user=ayush_user,
            aman=aman,
            aman_user=aman_user,
            sakshi=sakshi,
            sakshi_user=sakshi_user,
            rohan=rohan,
            rohan_user=beta_student_user,
            h_admin={"Authorization": f"Bearer {tok_admin}"},
            h_fac={"Authorization": f"Bearer {tok_fac}"},
            h_stu={"Authorization": f"Bearer {tok_stu}"},
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        session.close()
        outer_tx.rollback()
        connection.close()


def _install_spy_brevo(monkeypatch, *, send_handler=None, verify_ok=True):
    captured: list[dict] = []

    def fake_verify(self, api_key: str) -> BrevoConnectionResult:
        if not verify_ok:
            return BrevoConnectionResult(
                ok=False,
                message="Invalid Brevo API key or unauthorized account permissions.",
                error_kind="AUTH",
            )
        return BrevoConnectionResult(
            ok=True,
            message="Connected to Brevo API successfully.",
            account_email="brevo-org@knowletive.in",
        )

    def fake_send(self, **kwargs) -> BrevoSendResult:
        captured.append(dict(kwargs))
        if send_handler is not None:
            return send_handler(kwargs)
        msg_id = f"<msg-{uuid.uuid4().hex[:12]}@smtp-relay.mailin.fr>"
        return BrevoSendResult(ok=True, message_id=msg_id, status_code=201)

    monkeypatch.setattr(
        "app.services.brevo_client.BrevoClient.verify_account",
        fake_verify,
    )
    monkeypatch.setattr(
        "app.services.brevo_client.BrevoClient.send_transactional_email",
        fake_send,
    )
    return captured


def _configure_enabled_brevo(
    ctx,
    monkeypatch,
    *,
    threshold: float = 75.0,
    cooldown_days: int = 7,
    daily_limit: int = 300,
    webhook_secret: str | None = "wh-secret-1234",
):
    captured = _install_spy_brevo(monkeypatch, verify_ok=True)
    res = ctx.client.put(
        "/api/v1/email/config",
        headers=ctx.h_admin,
        json={
            "provider": "BREVO",
            "api_key": "xkeysib-supersecret-1234567890abcd",
            "sender_name": "Student Management System",
            "sender_email": "noreply@knowletive.in",
            "test_email": "qa@knowletive.in",
            "is_enabled": True,
            "low_attendance_threshold": threshold,
            "low_attendance_cooldown_days": cooldown_days,
            "daily_send_limit": daily_limit,
            "webhook_secret": webhook_secret,
        },
    )
    assert res.status_code == 200, res.text
    return captured, res.json()


def test_crypto_roundtrip_and_rbac_and_masked_api_key(email_ctx, monkeypatch):
    ctx = email_ctx

    # 1. Authenticated encryption roundtrip + tamper check + mask check
    raw_key = "xkeysib-secretkey-abcdef123456"
    token = encrypt_secret(raw_key)
    assert token.startswith("enc:v1:")
    assert raw_key not in token
    assert decrypt_secret(token) == raw_key
    assert mask_secret(raw_key) == "xkeysib-****3456"

    tampered = token[:-4] + ("AAAA" if token[-4:] != "AAAA" else "BBBB")
    with pytest.raises(ValueError):
        decrypt_secret(tampered)

    # 2. Invalid key prevents enabling notifications & gives clear error
    _install_spy_brevo(monkeypatch, verify_ok=False)
    bad_res = ctx.client.put(
        "/api/v1/email/config",
        headers=ctx.h_admin,
        json={
            "provider": "BREVO",
            "api_key": "xkeysib-invalid-key-0000",
            "sender_name": "Student Management System",
            "sender_email": "noreply@knowletive.in",
            "is_enabled": True,
        },
    )
    assert bad_res.status_code == 400
    assert "Invalid Brevo API key" in bad_res.json()["detail"]

    # 3. Valid key saves encrypted at rest and never exposes key in JSON
    captured, saved = _configure_enabled_brevo(ctx, monkeypatch)
    assert saved["has_api_key"] is True
    assert saved["api_key_masked"] == "xkeysib-****abcd"
    assert "xkeysib-supersecret" not in str(saved)
    db_row = ctx.db.query(EmailConfiguration).first()
    assert db_row is not None
    assert db_row.api_key_encrypted is not None
    assert "xkeysib-supersecret" not in db_row.api_key_encrypted

    # 4. Test connection + send test email
    conn_res = ctx.client.post(
        "/api/v1/email/config/test-connection",
        headers=ctx.h_admin,
        json={},
    )
    assert conn_res.status_code == 200
    assert conn_res.json()["ok"] is True

    test_res = ctx.client.post(
        "/api/v1/email/config/send-test",
        headers=ctx.h_admin,
        json={"test_email": "verify@knowletive.in"},
    )
    assert test_res.status_code == 200
    assert test_res.json()["ok"] is True
    assert len(captured) == 1
    assert captured[0]["recipient_email"] == "verify@knowletive.in"

    # 5. RBAC: Faculty and Student cannot read/write email config or history
    for headers in (ctx.h_fac, ctx.h_stu):
        assert ctx.client.get("/api/v1/email/config", headers=headers).status_code == 403
        assert (
            ctx.client.put(
                "/api/v1/email/config",
                headers=headers,
                json={
                    "provider": "BREVO",
                    "sender_name": "X",
                    "sender_email": "x@example.com",
                    "is_enabled": False,
                },
            ).status_code
            == 403
        )
        assert ctx.client.get("/api/v1/email/notifications", headers=headers).status_code == 403
        assert (
            ctx.client.post(
                "/api/v1/email/weekly-summary/send",
                headers=headers,
                json={},
            ).status_code
            == 403
        )


def test_absence_privacy_present_no_email_draft_and_edit_transitions(email_ctx, monkeypatch):
    ctx = email_ctx
    captured, _ = _configure_enabled_brevo(
        ctx, monkeypatch, threshold=10.0, cooldown_days=7
    )
    day_draft = date.today() - timedelta(days=5)
    day_live = date.today() - timedelta(days=4)

    # 1. Draft mode (is_submitted=False) -> ZERO emails even when Ayush is ABSENT
    draft_res = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": day_draft.isoformat(),
            "remarks": "Python Programming",
            "is_submitted": False,
            "records": [
                {"student_id": str(ctx.ayush.id), "status": "ABSENT"},
                {"student_id": str(ctx.aman.id), "status": "PRESENT"},
                {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
            ],
        },
    )
    assert draft_res.status_code == 201
    EmailNotificationService(ctx.db).process_pending_queue()
    assert len(captured) == 0

    # 2. Submitted session: Ayush ABSENT, Aman PRESENT, Sakshi PRESENT -> ONLY Ayush emailed!
    sub_res = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": day_live.isoformat(),
            "remarks": "Python Programming",
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.ayush.id), "status": "ABSENT"},
                {"student_id": str(ctx.aman.id), "status": "PRESENT"},
                {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
            ],
        },
    )
    assert sub_res.status_code == 201, sub_res.text
    session_id = sub_res.json()["id"]

    processed = EmailNotificationService(ctx.db).process_pending_queue()
    assert processed == 1
    assert len(captured) == 1
    sent_payload = captured[0]
    assert sent_payload["recipient_email"] == ctx.ayush_user.email
    assert sent_payload["subject"] == "Attendance Alert – You Were Marked Absent"
    assert ctx.ayush.student_code in sent_payload["text_body"]
    assert "Python Full Stack" in sent_payload["text_body"]
    assert "Python Programming" in sent_payload["text_body"]
    assert "Trainer Rahul" in sent_payload["text_body"]
    # Strict privacy: Aman, Sakshi, and Batch B student emails must NEVER appear
    assert ctx.aman_user.email not in sent_payload["html_body"]
    assert ctx.sakshi_user.email not in sent_payload["html_body"]
    assert ctx.rohan_user.email not in sent_payload["html_body"]

    # 3. Resave unchanged (Ayush still ABSENT) -> NO duplicate email!
    resave_res = ctx.client.patch(
        f"/api/v1/attendance/{session_id}",
        headers=ctx.h_fac,
        json={
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.ayush.id), "status": "ABSENT"},
                {"student_id": str(ctx.aman.id), "status": "PRESENT"},
                {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
            ],
        },
    )
    assert resave_res.status_code == 200
    EmailNotificationService(ctx.db).process_pending_queue()
    assert len(captured) == 1

    # 4. Ayush changed ABSENT -> PRESENT, Aman changed PRESENT -> ABSENT:
    # ONLY Aman gets 1 absence email; Ayush gets nothing!
    edit_res = ctx.client.patch(
        f"/api/v1/attendance/{session_id}",
        headers=ctx.h_fac,
        json={
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.ayush.id), "status": "PRESENT"},
                {"student_id": str(ctx.aman.id), "status": "ABSENT"},
                {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
            ],
        },
    )
    assert edit_res.status_code == 200
    EmailNotificationService(ctx.db).process_pending_queue()
    assert len(captured) == 2
    assert captured[1]["recipient_email"] == ctx.aman_user.email


def test_low_attendance_threshold_and_cooldown(email_ctx, monkeypatch):
    ctx = email_ctx
    captured, _ = _configure_enabled_brevo(
        ctx, monkeypatch, threshold=75.0, cooldown_days=7
    )
    base_day = date.today() - timedelta(days=10)

    # 3 Present + 1 Absent = 75.0% -> equal to threshold, NOT below -> no low-attendance warning
    for offset in range(4):
        ayush_status = "ABSENT" if offset == 3 else "PRESENT"
        r = ctx.client.post(
            "/api/v1/attendance",
            headers=ctx.h_fac,
            json={
                "batch_id": str(ctx.batch_a.id),
                "attendance_date": (base_day + timedelta(days=offset)).isoformat(),
                "remarks": f"Lecture {offset + 1}",
                "is_submitted": True,
                "records": [
                    {"student_id": str(ctx.ayush.id), "status": ayush_status},
                    {"student_id": str(ctx.aman.id), "status": "PRESENT"},
                    {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
                ],
            },
        )
        assert r.status_code == 201

    EmailNotificationService(ctx.db).process_pending_queue()
    low_logs = [c for c in captured if "LOW_ATTENDANCE" in (c.get("tags") or [])]
    assert len(low_logs) == 0

    # 5th lecture Ayush Absent -> 3/5 = 60.0% < 75.0% -> sends LOW_ATTENDANCE warning ONLY to Ayush
    r5 = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": (base_day + timedelta(days=4)).isoformat(),
            "remarks": "Lecture 5",
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.ayush.id), "status": "ABSENT"},
                {"student_id": str(ctx.aman.id), "status": "PRESENT"},
                {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
            ],
        },
    )
    assert r5.status_code == 201
    EmailNotificationService(ctx.db).process_pending_queue()

    low_logs = [c for c in captured if "LOW_ATTENDANCE" in (c.get("tags") or [])]
    assert len(low_logs) == 1
    assert low_logs[0]["recipient_email"] == ctx.ayush_user.email
    assert "60.0%" in low_logs[0]["subject"]

    # 6th lecture Ayush Absent within 7-day cooldown -> absence email sent, LOW_ATTENDANCE NOT spammed
    r6 = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": (base_day + timedelta(days=5)).isoformat(),
            "remarks": "Lecture 6",
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.ayush.id), "status": "ABSENT"},
                {"student_id": str(ctx.aman.id), "status": "PRESENT"},
                {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
            ],
        },
    )
    assert r6.status_code == 201
    EmailNotificationService(ctx.db).process_pending_queue()

    low_logs_after = [c for c in captured if "LOW_ATTENDANCE" in (c.get("tags") or [])]
    assert len(low_logs_after) == 1


def test_notice_email_targeting_draft_and_no_duplicates(email_ctx, monkeypatch):
    ctx = email_ctx
    captured, _ = _configure_enabled_brevo(ctx, monkeypatch)

    # 1. Create draft BATCH notice -> 0 emails sent
    c1 = ctx.client.post(
        "/api/v1/notifications/announcements",
        headers=ctx.h_admin,
        json={
            "title": "Python Mock Interview",
            "message": "Bring your project laptops tomorrow at 10 AM.",
            "audience": "BATCH",
            "category": "PLACEMENT",
            "priority": "HIGH",
            "target_batch_id": str(ctx.batch_a.id),
        },
    )
    assert c1.status_code == 201, c1.text
    ann_id = c1.json()["id"]
    EmailNotificationService(ctx.db).process_pending_queue()
    assert len(captured) == 0

    # 2. Publish Batch A notice -> Ayush, Aman, Sakshi, Faculty receive individual emails; Rohan (Batch B) does NOT!
    p1 = ctx.client.post(
        f"/api/v1/notifications/announcements/{ann_id}/publish",
        headers=ctx.h_admin,
    )
    assert p1.status_code == 200, p1.text
    EmailNotificationService(ctx.db).process_pending_queue()

    emails_sent = {c["recipient_email"] for c in captured}
    assert ctx.ayush_user.email in emails_sent
    assert ctx.aman_user.email in emails_sent
    assert ctx.sakshi_user.email in emails_sent
    assert ctx.rohan_user.email not in emails_sent

    # Republishing already published notice must fail (400) -> zero duplicates
    p2 = ctx.client.post(
        f"/api/v1/notifications/announcements/{ann_id}/publish",
        headers=ctx.h_admin,
    )
    assert p2.status_code == 400
    assert len({c["recipient_email"] for c in captured}) == len(emails_sent)

    # 3. SELECTED_STUDENTS notice -> ONLY Sakshi gets email!
    captured.clear()
    c2 = ctx.client.post(
        "/api/v1/notifications/announcements",
        headers=ctx.h_admin,
        json={
            "title": "Scholarship Document Reminder",
            "message": "Upload your semester marksheet by Friday.",
            "audience": "SELECTED_STUDENTS",
            "category": "GENERAL",
            "priority": "URGENT",
            "target_student_ids": [str(ctx.sakshi.id)],
        },
    )
    assert c2.status_code == 201, c2.text
    p3 = ctx.client.post(
        f"/api/v1/notifications/announcements/{c2.json()['id']}/publish",
        headers=ctx.h_admin,
    )
    assert p3.status_code == 200
    EmailNotificationService(ctx.db).process_pending_queue()
    assert len(captured) == 1
    assert captured[0]["recipient_email"] == ctx.sakshi_user.email
    assert "[URGENT]" in captured[0]["subject"]

    # 4. COURSE notice -> ONLY Course Beta student (Rohan) gets email!
    captured.clear()
    c3 = ctx.client.post(
        "/api/v1/notifications/announcements",
        headers=ctx.h_admin,
        json={
            "title": "Java Assessment Schedule",
            "message": "Spring Boot practical scheduled next Monday.",
            "audience": "COURSE",
            "category": "EXAM",
            "priority": "NORMAL",
            "target_course_id": str(ctx.course_b.id),
        },
    )
    assert c3.status_code == 201, c3.text
    p4 = ctx.client.post(
        f"/api/v1/notifications/announcements/{c3.json()['id']}/publish",
        headers=ctx.h_admin,
    )
    assert p4.status_code == 200
    EmailNotificationService(ctx.db).process_pending_queue()
    assert len(captured) == 1
    assert captured[0]["recipient_email"] == ctx.rohan_user.email


def test_invalid_key_attendance_resiliency_quota_retry_webhook_and_history(
    email_ctx, monkeypatch
):
    ctx = email_ctx

    # 1. Start with enabled config, then simulate Brevo 401 failure during delivery
    captured = _install_spy_brevo(
        monkeypatch,
        verify_ok=True,
        send_handler=lambda kwargs: BrevoSendResult(
            ok=False,
            error_message="Brevo API (401): Key not found",
            error_kind="AUTH",
            retryable=False,
            status_code=401,
        ),
    )
    _ = ctx.client.put(
        "/api/v1/email/config",
        headers=ctx.h_admin,
        json={
            "provider": "BREVO",
            "api_key": "xkeysib-broken-key-9999",
            "sender_name": "Student Management System",
            "sender_email": "noreply@knowletive.in",
            "is_enabled": True,
            "daily_send_limit": 1,
        },
    )

    # Submitting attendance STILL succeeds cleanly despite Brevo 401 error!
    att_res = ctx.client.post(
        "/api/v1/attendance",
        headers=ctx.h_fac,
        json={
            "batch_id": str(ctx.batch_a.id),
            "attendance_date": (date.today() - timedelta(days=2)).isoformat(),
            "remarks": "SQL Joins",
            "is_submitted": True,
            "records": [
                {"student_id": str(ctx.ayush.id), "status": "ABSENT"},
                {"student_id": str(ctx.aman.id), "status": "PRESENT"},
                {"student_id": str(ctx.sakshi.id), "status": "PRESENT"},
            ],
        },
    )
    assert att_res.status_code == 201
    EmailNotificationService(ctx.db).process_pending_queue()

    failed_logs = (
        ctx.db.query(EmailNotificationLog)
        .filter(EmailNotificationLog.notification_type == "ATTENDANCE_ABSENT")
        .all()
    )
    assert len(failed_logs) == 1
    assert failed_logs[0].status == "FAILED"
    assert "401" in (failed_logs[0].error_message or "")

    # 2. Switch spy to healthy Brevo & manually retry the failed email via Admin endpoint
    _install_spy_brevo(monkeypatch, verify_ok=True)
    retry_res = ctx.client.post(
        f"/api/v1/email/notifications/{failed_logs[0].id}/retry",
        headers=ctx.h_admin,
    )
    assert retry_res.status_code == 200, retry_res.text
    retried = retry_res.json()["item"]
    assert retried["status"] == "SENT"
    msg_id = retried["provider_message_id"]
    assert msg_id

    # 3. Quota limit is 1/day (just spent 1!) -> Weekly summary queues rows as QUEUED_QUOTA (not dropped!)
    weekly_res = ctx.client.post(
        "/api/v1/email/weekly-summary/send",
        headers=ctx.h_admin,
        json={"batch_id": str(ctx.batch_a.id)},
    )
    assert weekly_res.status_code == 200, weekly_res.text
    assert weekly_res.json()["queued_count"] == 3  # Ayush, Aman & Sakshi in Batch A

    queued_items = (
        ctx.db.query(EmailNotificationLog)
        .filter(EmailNotificationLog.notification_type == "WEEKLY_SUMMARY")
        .all()
    )
    assert all(item.status == "QUEUED_QUOTA" for item in queued_items)

    # Raise quota & process queue -> delivers remaining queued emails!
    cfg = ctx.db.query(EmailConfiguration).first()
    assert cfg is not None
    cfg.daily_send_limit = 50
    ctx.db.commit()

    proc_res = ctx.client.post("/api/v1/email/queue/process", headers=ctx.h_admin)
    assert proc_res.status_code == 200
    assert proc_res.json()["processed_count"] == 3

    # 4. Brevo Webhook delivery progression (delivered -> opened) + secret enforcement
    bad_wh = ctx.client.post(
        "/api/v1/email/webhooks/brevo",
        headers={"X-Brevo-Webhook-Token": "wrong"},
        json={"event": "delivered", "message-id": msg_id},
    )
    assert bad_wh.status_code == 200  # when webhook_secret is not configured, accepted

    # Configure webhook secret & test invalid vs valid token
    ctx.client.put(
        "/api/v1/email/config",
        headers=ctx.h_admin,
        json={
            "provider": "BREVO",
            "sender_name": "Student Management System",
            "sender_email": "noreply@knowletive.in",
            "is_enabled": True,
            "daily_send_limit": 50,
            "webhook_secret": "wh-top-secret",
        },
    )
    unauth_wh = ctx.client.post(
        "/api/v1/email/webhooks/brevo",
        headers={"X-Brevo-Webhook-Token": "bad-token"},
        json={"event": "opened", "message-id": msg_id},
    )
    assert unauth_wh.status_code == 401

    ok_wh = ctx.client.post(
        "/api/v1/email/webhooks/brevo",
        headers={"X-Brevo-Webhook-Token": "wh-top-secret"},
        json={"event": "opened", "message-id": msg_id},
    )
    assert ok_wh.status_code == 200
    assert ok_wh.json()["processed_events"] == 1

    # 5. History KPIs & Detail endpoint
    hist_res = ctx.client.get(
        f"/api/v1/email/notifications?search={ctx.ayush.student_code}",
        headers=ctx.h_admin,
    )
    assert hist_res.status_code == 200
    hist_data = hist_res.json()
    assert hist_data["kpis"]["total_emails"] >= 3
    assert hist_data["kpis"]["delivered_emails"] >= 1
    assert hist_data["kpis"]["opened_emails"] >= 1

    detail_res = ctx.client.get(
        f"/api/v1/email/notifications/{failed_logs[0].id}",
        headers=ctx.h_admin,
    )
    assert detail_res.status_code == 200
    assert detail_res.json()["status"] == "OPENED"
    assert len(detail_res.json()["events"]) >= 3


def test_transient_retry_schedule_and_bounce_webhook(email_ctx, monkeypatch):
    ctx = email_ctx
    _configure_enabled_brevo(ctx, monkeypatch)

    # First attempt fails with transient 503 -> RETRYING with retry_count=1
    _install_spy_brevo(
        monkeypatch,
        verify_ok=True,
        send_handler=lambda kwargs: BrevoSendResult(
            ok=False,
            error_message="Brevo API (503): Service Unavailable",
            error_kind="TRANSIENT",
            retryable=True,
            status_code=503,
        ),
    )

    c_res = ctx.client.post(
        "/api/v1/notifications/announcements",
        headers=ctx.h_admin,
        json={
            "title": "Server Maintenance",
            "message": "Portal maintenance tonight.",
            "audience": "SELECTED_STUDENTS",
            "target_student_ids": [str(ctx.ayush.id)],
        },
    )
    assert c_res.status_code == 201
    p_res = ctx.client.post(
        f"/api/v1/notifications/announcements/{c_res.json()['id']}/publish",
        headers=ctx.h_admin,
    )
    assert p_res.status_code == 200

    svc = EmailNotificationService(ctx.db)
    svc.process_pending_queue()
    log = (
        ctx.db.query(EmailNotificationLog)
        .filter(EmailNotificationLog.notification_type == "NOTICE")
        .first()
    )
    assert log is not None
    assert log.status == "RETRYING"
    assert log.retry_count == 1
    assert log.next_retry_at is not None

    # Advance next_retry_at & switch Brevo to healthy -> dispatch marks SENT
    log.next_retry_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    ctx.db.commit()
    _install_spy_brevo(monkeypatch, verify_ok=True)
    svc.process_pending_queue()
    ctx.db.refresh(log)
    assert log.status == "SENT"
    assert log.provider_message_id

    # Simulate Brevo hard_bounce webhook -> status BOUNCED
    wh = ctx.client.post(
        "/api/v1/email/webhooks/brevo",
        headers={"X-Brevo-Webhook-Token": "wh-secret-1234"},
        json={
            "event": "hard_bounce",
            "message-id": log.provider_message_id,
            "reason": "Mailbox unavailable",
        },
    )
    assert wh.status_code == 200
    ctx.db.refresh(log)
    assert log.status == "BOUNCED"
    assert "Mailbox unavailable" in (log.error_message or "")


def test_brevo_client_scoped_key_verification(monkeypatch):
    import httpx
    from app.services.brevo_client import BrevoClient

    # 1. Scoped key: /account -> 403, /smtp/statistics/aggregatedReport -> 200 => ok=True
    def scoped_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/account"):
            return httpx.Response(
                403,
                json={"message": 'api key is not authorized for resource "account"'},
            )
        if request.url.path.endswith("/smtp/statistics/aggregatedReport"):
            return httpx.Response(200, json={"requests": 0})
        return httpx.Response(404)

    transport = httpx.MockTransport(scoped_handler)
    orig_client = httpx.Client
    monkeypatch.setattr(
        httpx,
        "Client",
        lambda *args, **kwargs: orig_client(transport=transport, **kwargs),
    )
    res_scoped = BrevoClient().verify_account("xkeysib-scoped-123")
    assert res_scoped.ok is True
    assert "scoped" in res_scoped.message.lower()

    # 2. Invalid key: /account -> 401 => ok=False with Brevo detail
    def invalid_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"message": "Key not found"})

    transport_invalid = httpx.MockTransport(invalid_handler)
    monkeypatch.setattr(
        httpx,
        "Client",
        lambda *args, **kwargs: orig_client(transport=transport_invalid, **kwargs),
    )
    res_bad = BrevoClient().verify_account("xkeysib-bad-123")
    assert res_bad.ok is False
    assert "Key not found" in res_bad.message
