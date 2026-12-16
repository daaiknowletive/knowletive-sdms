from datetime import date, datetime, timezone
from decimal import Decimal
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.db.session import engine, get_db
from app.main import app
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.identity import Role, User
from app.models.organization import (
    AcademicYear,
    Batch,
    Course,
    EducationalInstitution,
)
from app.models.people import (
    CollegeFacultyBatchAccess,
    ExternalFacultyInstitutionAssignment,
    ExternalFacultyStudentAccess,
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEducationRecord,
    StudentEnrollment,
)
from app.models.project_development import Project, ProjectMember, ProjectReview
from app.models.scoring import ScoringPeriod, StudentScore
from app.models.study_material import AssignmentSubmission, StudyMaterial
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
def leaderboard_ctx(db_session: Session):
    suffix = uuid.uuid4().hex[:8]
    pw_hash = hash_password("TestPass@123")

    student_role = _get_or_create_role(db_session, RoleCode.STUDENT.value, "Student")
    faculty_role = _get_or_create_role(db_session, RoleCode.FACULTY.value, "Faculty")

    course_a = Course(
        code=f"LBA-{suffix}",
        name=f"Program A {suffix}",
        duration_months=6,
        is_active=True,
    )
    course_b = Course(
        code=f"LBB-{suffix}",
        name=f"Program B {suffix}",
        duration_months=6,
        is_active=True,
    )
    ay = AcademicYear(
        name=f"AY-LB-{suffix}",
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_current=False,
    )
    db_session.add_all([course_a, course_b, ay])
    db_session.flush()

    batch_a1 = Batch(
        course_id=course_a.id,
        academic_year_id=ay.id,
        code=f"BA1-{suffix}",
        name=f"Batch A1 {suffix}",
        is_active=True,
    )
    batch_a2 = Batch(
        course_id=course_a.id,
        academic_year_id=ay.id,
        code=f"BA2-{suffix}",
        name=f"Batch A2 {suffix}",
        is_active=True,
    )
    batch_b1 = Batch(
        course_id=course_b.id,
        academic_year_id=ay.id,
        code=f"BB1-{suffix}",
        name=f"Batch B1 {suffix}",
        is_active=True,
    )
    db_session.add_all([batch_a1, batch_a2, batch_b1])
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

    fac_user = make_user("FacLB", faculty_role.id)
    fac = Faculty(user_id=fac_user.id, employee_code=f"FLB-{suffix}", is_active=True)
    db_session.add(fac)
    db_session.flush()
    db_session.add(
        FacultyBatchAssignment(faculty_id=fac.id, batch_id=batch_a1.id, is_active=True)
    )

    students = {}
    users = {}
    enroll_batches = {
        "s1": batch_a1,
        "s2": batch_a1,
        "s3": batch_a1,
        "s4": batch_a1,
        "s5_unranked": batch_a1,
        "s_a2": batch_a2,
        "s_b1": batch_b1,
    }
    for key, target_batch in enroll_batches.items():
        u = make_user(f"Stu_{key}", student_role.id)
        s = Student(user_id=u.id, student_code=f"LB-{key}-{suffix}", status="ACTIVE")
        db_session.add(s)
        db_session.flush()
        db_session.add(
            StudentEnrollment(
                student_id=s.id,
                batch_id=target_batch.id,
                academic_year_id=ay.id,
                enrollment_date=date(2026, 2, 1),
                status="ACTIVE",
            )
        )
        users[key] = u
        students[key] = s

    db_session.flush()

    def headers(user: User) -> dict[str, str]:
        token, _ = create_access_token(user.id)
        return {"Authorization": f"Bearer {token}"}

    return {
        "client": TestClient(app),
        "course_a": course_a,
        "batch_a1": batch_a1,
        "batch_a2": batch_a2,
        "batch_b1": batch_b1,
        "fac_user": fac_user,
        "fac": fac,
        "users": users,
        "students": students,
        "headers": headers,
    }


def test_weighted_leaderboard_missing_marks_tie_breaks_scopes_and_privacy(
    db_session: Session,
    leaderboard_ctx: dict,
):
    client: TestClient = leaderboard_ctx["client"]
    headers = leaderboard_ctx["headers"]
    fac_user = leaderboard_ctx["fac_user"]
    fac = leaderboard_ctx["fac"]
    batch_a1 = leaderboard_ctx["batch_a1"]
    batch_a2 = leaderboard_ctx["batch_a2"]
    batch_b1 = leaderboard_ctx["batch_b1"]
    students = leaderboard_ctx["students"]
    users = leaderboard_ctx["users"]

    # 1. Attendance: 10 submitted lectures for batch_a1
    # s1: 90% (1 absent), s2: 100% (0 absent), s3: 80% (2 absent), s4: 80% (2 absent)
    absent_counts = {"s1": 1, "s2": 0, "s3": 2, "s4": 2}
    for i in range(10):
        sess = AttendanceSession(
            batch_id=batch_a1.id,
            attendance_date=date(2026, 3, i + 1),
            marked_by=fac_user.id,
            is_submitted=True,
            submitted_by=fac_user.id,
            submitted_at=datetime.now(timezone.utc),
        )
        db_session.add(sess)
        db_session.flush()
        for key, abs_target in absent_counts.items():
            db_session.add(
                AttendanceRecord(
                    session_id=sess.id,
                    student_id=students[key].id,
                    status="ABSENT" if i < abs_target else "PRESENT",
                )
            )
    # Note: s5_unranked has NO attendance/marks records at all!

    # 2. Daily Work Submission (WorkAssignment + WorkSubmission EVALUATED): s1=85/100, s3=90/100, s4=90/100 (s2 has NO Daily Work marks!)
    daily_work = WorkAssignment(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="Daily Work Excel Functions",
        max_marks=Decimal("100"),
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    db_session.add(daily_work)
    db_session.flush()

    for key, mark in (("s1", 85), ("s3", 90), ("s4", 90)):
        db_session.add(
            WorkSubmission(
                assignment_id=daily_work.id,
                student_id=students[key].id,
                attempt_number=1,
                status="EVALUATED",
                marks_obtained=Decimal(str(mark)),
                evaluated_by=fac_user.id,
                evaluated_at=datetime.now(timezone.utc),
            )
        )

    # Also create a Study Material assignment with 100/100 for s2 & s5_unranked to verify Study Material is EXCLUDED!
    asgn = StudyMaterial(
        title="Self Study Practice Sheet",
        category="ASSIGNMENTS",
        status="PUBLISHED",
        original_filename="algo.pdf",
        stored_filename=f"{uuid.uuid4().hex}.pdf",
        storage_path="/tmp/algo.pdf",
        file_extension=".pdf",
        file_size=1024,
        uploaded_by=fac_user.id,
        max_marks=Decimal("100"),
    )
    asgn.batches.append(batch_a1)
    db_session.add(asgn)
    db_session.flush()

    for key in ("s2", "s5_unranked"):
        db_session.add(
            AssignmentSubmission(
                assignment_id=asgn.id,
                student_id=students[key].id,
                attempt_number=1,
                submission_status="EVALUATED",
                marks_obtained=Decimal("100"),
                evaluated_by=fac_user.id,
                evaluated_at=datetime.now(timezone.utc),
            )
        )

    # 3. Assessment (ScoringPeriod + StudentScore PUBLISHED):
    # s1=92, s2=80 (missing assign & project -> normalized (100*0.2 + 80*0.3)/0.5 = 88.0), s3=70, s4=70
    period = ScoringPeriod(
        batch_id=batch_a1.id,
        name="Midterm Assessment",
        start_date=date(2026, 3, 1),
        end_date=date(2026, 3, 15),
        status="ACTIVE",
        created_by=fac_user.id,
    )
    db_session.add(period)
    db_session.flush()

    for key, score_val in (("s1", 92), ("s2", 80), ("s3", 70), ("s4", 70)):
        db_session.add(
            StudentScore(
                student_id=students[key].id,
                period_id=period.id,
                total_score=Decimal(str(score_val)),
                status="PUBLISHED",
                evaluated_by=fac.id,
            )
        )

    # 4. Project Evaluation (ProjectReview):
    # s1=88/100, s3=80/100, s4=80/100 (s2 missing!)
    proj = Project(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="Capstone Analytics App",
        status="ACTIVE",
    )
    db_session.add(proj)
    db_session.flush()
    for key in ("s1", "s3", "s4"):
        db_session.add(ProjectMember(project_id=proj.id, student_id=students[key].id))
    db_session.flush()

    # Wait: ProjectReview is per project, so create 1 project for s1 and 1 shared project for s3 & s4 to keep marks isolated
    proj_s1 = Project(batch_id=batch_a1.id, created_by=fac_user.id, title="S1 Project", status="ACTIVE")
    proj_s34 = Project(batch_id=batch_a1.id, created_by=fac_user.id, title="S34 Project", status="ACTIVE")
    db_session.add_all([proj_s1, proj_s34])
    db_session.flush()
    db_session.add(ProjectMember(project_id=proj_s1.id, student_id=students["s1"].id))
    db_session.add(ProjectMember(project_id=proj_s34.id, student_id=students["s3"].id))
    db_session.add(ProjectMember(project_id=proj_s34.id, student_id=students["s4"].id))
    db_session.flush()
    db_session.add(
        ProjectReview(
            project_id=proj_s1.id,
            reviewer_user_id=fac_user.id,
            revision_number=1,
            marks_obtained=Decimal("88"),
            max_marks=Decimal("100"),
            feedback="Great project",
            decision="APPROVED",
        )
    )
    db_session.add(
        ProjectReview(
            project_id=proj_s34.id,
            reviewer_user_id=fac_user.id,
            revision_number=1,
            marks_obtained=Decimal("80"),
            max_marks=Decimal("100"),
            feedback="Solid teamwork",
            decision="APPROVED",
        )
    )

    # Comparable Batch A2 (Course A) student & Unrelated Batch B1 (Course B) student
    sess_a2 = AttendanceSession(
        batch_id=batch_a2.id,
        attendance_date=date(2026, 3, 1),
        marked_by=fac_user.id,
        is_submitted=True,
        submitted_by=fac_user.id,
        submitted_at=datetime.now(timezone.utc),
    )
    sess_b1 = AttendanceSession(
        batch_id=batch_b1.id,
        attendance_date=date(2026, 3, 1),
        marked_by=fac_user.id,
        is_submitted=True,
        submitted_by=fac_user.id,
        submitted_at=datetime.now(timezone.utc),
    )
    db_session.add_all([sess_a2, sess_b1])
    db_session.flush()
    db_session.add(AttendanceRecord(session_id=sess_a2.id, student_id=students["s_a2"].id, status="PRESENT"))
    db_session.add(AttendanceRecord(session_id=sess_b1.id, student_id=students["s_b1"].id, status="PRESENT"))
    db_session.flush()

    # Fetch Batch A1 leaderboard as s1
    res = client.get("/api/v1/leaderboard", headers=headers(users["s1"]))
    assert res.status_code == 200, res.text
    board = res.json()

    # Verify s1 overall = (90*0.2 + 85*0.25 + 92*0.3 + 88*0.25) = 88.85 -> 88.9
    # Verify s2 overall = (100*0.2 + 80*0.3) / 0.5 = 88.0 (missing assign/project NOT treated as 0!)
    # Verify s3 & s4 exact tie = (80*0.2 + 90*0.25 + 70*0.3 + 80*0.25) = 79.5 -> BOTH get rank 3!
    # Verify s5_unranked is NOT included!
    assert board["total_students"] == 4
    entries = board["entries"]
    by_code = {e["student_code"]: e for e in entries}

    assert by_code[students["s1"].student_code]["rank"] == 1
    assert by_code[students["s1"].student_code]["overall_score"] == 88.9
    assert by_code[students["s2"].student_code]["rank"] == 2
    assert by_code[students["s2"].student_code]["overall_score"] == 88.0
    assert by_code[students["s2"].student_code]["assignment_percent"] is None
    assert by_code[students["s2"].student_code]["project_percent"] is None
    assert by_code[students["s3"].student_code]["rank"] == 3
    assert by_code[students["s4"].student_code]["rank"] == 3
    assert students["s5_unranked"].student_code not in by_code

    # Verify NO sensitive fields leaked
    for row in entries:
        assert "email" not in row
        assert "phone" not in row
        assert "address" not in row

    # Verify crown tiers via /my-rank
    assert client.get("/api/v1/leaderboard/my-rank", headers=headers(users["s1"])).json()["crown_tier"] == 1
    assert client.get("/api/v1/leaderboard/my-rank", headers=headers(users["s2"])).json()["crown_tier"] == 2
    assert client.get("/api/v1/leaderboard/my-rank", headers=headers(users["s3"])).json()["crown_tier"] == 3
    assert client.get("/api/v1/leaderboard/my-rank", headers=headers(users["s5_unranked"])).json()["is_ranked"] is False

    # Access control: s1 cannot inspect Batch B1 or Batch A2 as batch scope
    assert (
        client.get(
            "/api/v1/leaderboard",
            headers=headers(users["s1"]),
            params={"scope_type": "BATCH", "scope_id": str(batch_b1.id)},
        ).status_code
        == 403
    )
    assert client.get("/api/v1/leaderboard/my-rank", headers=headers(fac_user)).status_code == 403

    # Strict single-batch isolation: Student cannot request cross-batch INSTITUTE scope
    assert (
        client.get(
            "/api/v1/leaderboard",
            headers=headers(users["s1"]),
            params={"scope_type": "INSTITUTE"},
        ).status_code
        == 403
    )
    assert all(
        opt["scope_type"] == "BATCH" for opt in board["available_scopes"]
    )
    assert len({e["batch_id"] for e in board["entries"]}) == 1

    # Real-time rank change & previous_rank update when s2's assessment improves to 99 -> jumps from #2 to #1!
    s2_score = db_session.scalar(
        select(StudentScore).where(StudentScore.student_id == students["s2"].id)
    )
    s2_score.total_score = Decimal("99")
    db_session.flush()

    after_update = client.get("/api/v1/leaderboard", headers=headers(users["s2"])).json()
    assert after_update["my_rank"]["rank"] == 1
    assert after_update["my_rank"]["previous_rank"] == 2
    assert after_update["my_rank"]["rank_change"] == 1
    assert after_update["my_rank"]["crown_tier"] == 1


def test_leaderboard_uses_only_daily_work_submissions_and_updates_dynamically(
    db_session: Session,
    leaderboard_ctx: dict,
):
    client: TestClient = leaderboard_ctx["client"]
    headers = leaderboard_ctx["headers"]
    fac_user = leaderboard_ctx["fac_user"]
    batch_a1 = leaderboard_ctx["batch_a1"]
    batch_a2 = leaderboard_ctx["batch_a2"]
    students = leaderboard_ctx["students"]
    users = leaderboard_ctx["users"]

    # Daily Work Assignment 1 (max 50), Daily Work Assignment 2 (max 100), Closed Assignment 3 (max 50), Draft Assignment 4 (max 50)
    dw1 = WorkAssignment(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="Daily Work 1",
        max_marks=Decimal("50"),
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    dw2 = WorkAssignment(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="Daily Work 2",
        max_marks=Decimal("100"),
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    dw_closed = WorkAssignment(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="Closed Daily Work",
        max_marks=Decimal("50"),
        status="CLOSED",
        published_at=datetime.now(timezone.utc),
    )
    dw_draft = WorkAssignment(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="Draft Daily Work",
        max_marks=Decimal("50"),
        status="DRAFT",
    )
    dw_other_batch = WorkAssignment(
        batch_id=batch_a2.id,
        created_by=fac_user.id,
        title="Batch A2 Daily Work",
        max_marks=Decimal("100"),
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    db_session.add_all([dw1, dw2, dw_closed, dw_draft, dw_other_batch])
    db_session.flush()

    # Study Material assignment should NEVER affect leaderboard scores
    sm = StudyMaterial(
        title="Self Study Excluded",
        category="ASSIGNMENTS",
        status="PUBLISHED",
        original_filename="self_study.pdf",
        stored_filename=f"{uuid.uuid4().hex}.pdf",
        storage_path="/tmp/self_study.pdf",
        file_extension=".pdf",
        file_size=1024,
        uploaded_by=fac_user.id,
        max_marks=Decimal("100"),
    )
    sm.batches.append(batch_a1)
    db_session.add(sm)
    db_session.flush()

    # s1: dw1=40/50, dw2: attempt #1=50/100 EVALUATED, attempt #2=60/100 EVALUATED -> uses ONLY attempt #2!
    # Total obtained=100, applicable max=150 -> 66.7%
    # Plus StudyMaterial 100/100 (ignored!) & Draft dw_draft 50/50 (ignored!)
    db_session.add_all([
        WorkSubmission(
            assignment_id=dw1.id,
            student_id=students["s1"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("40"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        WorkSubmission(
            assignment_id=dw2.id,
            student_id=students["s1"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("50"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        WorkSubmission(
            assignment_id=dw2.id,
            student_id=students["s1"].id,
            attempt_number=2,
            status="EVALUATED",
            marks_obtained=Decimal("60"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        WorkSubmission(
            assignment_id=dw_draft.id,
            student_id=students["s1"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("50"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        AssignmentSubmission(
            assignment_id=sm.id,
            student_id=students["s1"].id,
            attempt_number=1,
            submission_status="EVALUATED",
            marks_obtained=Decimal("100"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
    ])

    # s2: dw1=40/50, dw_closed=0/50 (zero marks explicitly awarded!) -> (40+0)/(50+50) = 40.0%
    # Plus Batch A2 dw_other_batch=100/100 -> must NOT leak into Batch A1 leaderboard!
    db_session.add_all([
        WorkSubmission(
            assignment_id=dw1.id,
            student_id=students["s2"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("40"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        WorkSubmission(
            assignment_id=dw_closed.id,
            student_id=students["s2"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("0"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        WorkSubmission(
            assignment_id=dw_other_batch.id,
            student_id=students["s2"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("100"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
    ])

    # s3: ungraded SUBMITTED Daily Work submission + StudyMaterial 100/100 -> assignment_percent stays None (not 100%, not 0%), NOT ranked!
    s3_sub = WorkSubmission(
        assignment_id=dw2.id,
        student_id=students["s3"].id,
        attempt_number=1,
        status="SUBMITTED",
        marks_obtained=None,
    )
    db_session.add(s3_sub)
    db_session.add(
        AssignmentSubmission(
            assignment_id=sm.id,
            student_id=students["s3"].id,
            attempt_number=1,
            submission_status="EVALUATED",
            marks_obtained=Decimal("100"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        )
    )

    # s4: Attempt #1 EVALUATED (40/50), Attempt #2 SUBMITTED (ungraded) -> retains Attempt #1's 80.0% until Attempt #2 evaluated
    db_session.add_all([
        WorkSubmission(
            assignment_id=dw1.id,
            student_id=students["s4"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("40"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        WorkSubmission(
            assignment_id=dw1.id,
            student_id=students["s4"].id,
            attempt_number=2,
            status="SUBMITTED",
            marks_obtained=None,
        ),
    ])
    db_session.flush()

    res = client.get("/api/v1/leaderboard", headers=headers(users["s1"]))
    assert res.status_code == 200, res.text
    by_code = {e["student_code"]: e for e in res.json()["entries"]}

    assert by_code[students["s1"].student_code]["assignment_percent"] == 66.7
    assert by_code[students["s1"].student_code]["overall_score"] == 66.7
    assert by_code[students["s2"].student_code]["assignment_percent"] == 40.0
    assert by_code[students["s2"].student_code]["overall_score"] == 40.0
    assert by_code[students["s4"].student_code]["assignment_percent"] == 80.0
    assert students["s3"].student_code not in by_code
    assert client.get("/api/v1/leaderboard/my-rank", headers=headers(users["s3"])).json()["is_ranked"] is False

    # Now faculty evaluates s3_sub via real evaluation endpoint -> s3 enters leaderboard at #1 (95.0%) dynamically!
    eval_resp = client.post(
        f"/api/v1/work-submissions/submissions/{s3_sub.id}/evaluate",
        headers=headers(fac_user),
        json={"marks_obtained": "95.00", "feedback": "Well done", "status": "EVALUATED"},
    )
    assert eval_resp.status_code == 200, eval_resp.text

    updated_res = client.get("/api/v1/leaderboard", headers=headers(users["s3"]))
    assert updated_res.status_code == 200, updated_res.text
    updated_data = updated_res.json()
    assert updated_data["my_rank"]["is_ranked"] is True
    assert updated_data["my_rank"]["assignment_percent"] == 95.0
    assert updated_data["my_rank"]["overall_score"] == 95.0
    assert updated_data["my_rank"]["rank"] == 1

    # Re-evaluate s3_sub down to 10.00 -> rank dynamically drops from #1 to #4!
    re_eval = client.post(
        f"/api/v1/work-submissions/submissions/{s3_sub.id}/evaluate",
        headers=headers(fac_user),
        json={"marks_obtained": "10.00", "feedback": "Revised marks", "status": "EVALUATED"},
    )
    assert re_eval.status_code == 200, re_eval.text

    after_re_eval = client.get("/api/v1/leaderboard", headers=headers(users["s3"])).json()
    assert after_re_eval["my_rank"]["assignment_percent"] == 10.0
    assert after_re_eval["my_rank"]["rank"] == 4
    assert after_re_eval["my_rank"]["previous_rank"] == 1


def test_role_based_leaderboard_rbac_comparisons_and_consistent_scoring(
    db_session: Session,
    leaderboard_ctx: dict,
):
    client: TestClient = leaderboard_ctx["client"]
    headers = leaderboard_ctx["headers"]
    fac_user = leaderboard_ctx["fac_user"]
    fac = leaderboard_ctx["fac"]
    course_a = leaderboard_ctx["course_a"]
    batch_a1 = leaderboard_ctx["batch_a1"]
    batch_a2 = leaderboard_ctx["batch_a2"]
    batch_b1 = leaderboard_ctx["batch_b1"]
    students = leaderboard_ctx["students"]
    users = leaderboard_ctx["users"]

    suffix = uuid.uuid4().hex[:6]
    pw_hash = hash_password("RoleLB@123")
    cf_role = _get_or_create_role(
        db_session, RoleCode.COLLEGE_FACULTY.value, "College Faculty"
    )
    sa_role = _get_or_create_role(
        db_session, RoleCode.SUPER_ADMIN.value, "Super Admin"
    )

    cf_user = User(
        full_name=f"CF Leader {suffix}",
        email=f"cf.lb.{suffix}@example.com",
        password_hash=pw_hash,
        role_id=cf_role.id,
        is_active=True,
        is_verified=True,
    )
    sa_user = User(
        full_name=f"SA Leader {suffix}",
        email=f"sa.lb.{suffix}@example.com",
        password_hash=pw_hash,
        role_id=sa_role.id,
        is_active=True,
        is_verified=True,
    )
    inst1 = EducationalInstitution(
        code=f"INST1-{suffix}",
        name=f"Alpha Engineering College {suffix}",
        city="Pune",
        is_active=True,
    )
    inst2 = EducationalInstitution(
        code=f"INST2-{suffix}",
        name=f"Beta Science Institute {suffix}",
        city="Mumbai",
        is_active=True,
    )
    db_session.add_all([cf_user, sa_user, inst1, inst2])
    db_session.flush()

    # Link students to colleges & departments
    db_session.add_all([
        StudentEducationRecord(
            student_id=students["s1"].id,
            institution_id=inst1.id,
            department="Computer Science",
            is_current=True,
        ),
        StudentEducationRecord(
            student_id=students["s2"].id,
            institution_id=inst1.id,
            department="Computer Science",
            is_current=True,
        ),
        StudentEducationRecord(
            student_id=students["s_a2"].id,
            institution_id=inst1.id,
            department="Data Science",
            is_current=True,
        ),
        StudentEducationRecord(
            student_id=students["s_b1"].id,
            institution_id=inst2.id,
            department="Information Technology",
            is_current=True,
        ),
    ])

    # College Faculty gets batch_a1 via CollegeFacultyBatchAccess + student s_a2 via ExternalFacultyStudentAccess
    db_session.add(
        CollegeFacultyBatchAccess(
            user_id=cf_user.id,
            batch_id=batch_a1.id,
            granted_by=sa_user.id,
            is_active=True,
        )
    )
    db_session.add(
        ExternalFacultyInstitutionAssignment(
            user_id=cf_user.id,
            institution_id=inst1.id,
            department="Computer Science",
            is_active=True,
        )
    )
    db_session.add(
        ExternalFacultyStudentAccess(
            user_id=cf_user.id,
            student_id=students["s_a2"].id,
            granted_by=sa_user.id,
            access_scope="READ_ONLY",
            is_active=True,
        )
    )

    # Seed metrics across batch_a1 (s1=high ~91%, s2=low support <60%), batch_a2 (s_a2=80%), batch_b1 (s_b1=95%)
    for batch_obj, target_map in (
        (batch_a1, {"s1": 0, "s2": 3}),
        (batch_a2, {"s_a2": 1}),
        (batch_b1, {"s_b1": 0}),
    ):
        for day_idx in range(4):
            sess = AttendanceSession(
                batch_id=batch_obj.id,
                attendance_date=date(2026, 4, day_idx + 1),
                marked_by=fac_user.id,
                is_submitted=True,
                submitted_by=fac_user.id,
                submitted_at=datetime.now(timezone.utc),
            )
            db_session.add(sess)
            db_session.flush()
            for key, abs_cnt in target_map.items():
                db_session.add(
                    AttendanceRecord(
                        session_id=sess.id,
                        student_id=students[key].id,
                        status="ABSENT" if day_idx < abs_cnt else "PRESENT",
                    )
                )

    dw_a1 = WorkAssignment(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="Portfolio Assignment",
        max_marks=Decimal("100"),
        status="PUBLISHED",
        published_at=datetime.now(timezone.utc),
    )
    db_session.add(dw_a1)
    db_session.flush()
    db_session.add_all([
        WorkSubmission(
            assignment_id=dw_a1.id,
            student_id=students["s1"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("90"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
        WorkSubmission(
            assignment_id=dw_a1.id,
            student_id=students["s2"].id,
            attempt_number=1,
            status="EVALUATED",
            marks_obtained=Decimal("40"),
            evaluated_by=fac_user.id,
            evaluated_at=datetime.now(timezone.utc),
        ),
    ])

    period_a1 = ScoringPeriod(
        batch_id=batch_a1.id,
        name="Unit Test 1",
        start_date=date(2026, 4, 1),
        end_date=date(2026, 4, 20),
        status="ACTIVE",
        created_by=fac_user.id,
    )
    db_session.add(period_a1)
    db_session.flush()
    db_session.add_all([
        StudentScore(
            student_id=students["s1"].id,
            period_id=period_a1.id,
            total_score=Decimal("88"),
            status="PUBLISHED",
            evaluated_by=fac.id,
        ),
        StudentScore(
            student_id=students["s2"].id,
            period_id=period_a1.id,
            total_score=Decimal("50"),
            status="PUBLISHED",
            evaluated_by=fac.id,
        ),
    ])

    proj_s1 = Project(
        batch_id=batch_a1.id,
        created_by=fac_user.id,
        title="S1 Capstone",
        status="ACTIVE",
    )
    db_session.add(proj_s1)
    db_session.flush()
    db_session.add(ProjectMember(project_id=proj_s1.id, student_id=students["s1"].id))
    db_session.add(
        ProjectReview(
            project_id=proj_s1.id,
            reviewer_user_id=fac_user.id,
            revision_number=1,
            marks_obtained=Decimal("92"),
            max_marks=Decimal("100"),
            feedback="Excellent capstone",
            decision="APPROVED",
        )
    )
    db_session.flush()

    # 1. Consistency across ALL 4 portals when viewing Batch A1
    stu_board = client.get("/api/v1/leaderboard", headers=headers(users["s1"])).json()
    fac_board = client.get(
        "/api/v1/leaderboard",
        headers=headers(fac_user),
        params={"batch_id": str(batch_a1.id)},
    ).json()
    cf_board = client.get(
        "/api/v1/leaderboard",
        headers=headers(cf_user),
        params={"batch_id": str(batch_a1.id)},
    ).json()
    sa_board = client.get(
        "/api/v1/leaderboard",
        headers=headers(sa_user),
        params={"batch_id": str(batch_a1.id)},
    ).json()

    expected_s1_score = stu_board["entries"][0]["overall_score"]
    for b in (fac_board, cf_board, sa_board):
        assert b["entries"][0]["student_code"] == students["s1"].student_code
        assert b["entries"][0]["rank"] == 1
        assert b["entries"][0]["overall_score"] == expected_s1_score
        assert b["entries"][0]["performance_tier"] == "TOP_PERFORMER"
        assert b["entries"][1]["performance_tier"] == "NEEDS_SUPPORT"

    # 2. Faculty RBAC: only assigned batch_a1, forbidden on batch_b1 and INSTITUTE
    fac_all = client.get("/api/v1/leaderboard", headers=headers(fac_user))
    assert fac_all.status_code == 200
    fac_codes = {e["student_code"] for e in fac_all.json()["entries"]}
    assert students["s1"].student_code in fac_codes
    assert students["s_a2"].student_code not in fac_codes
    assert students["s_b1"].student_code not in fac_codes

    assert (
        client.get(
            "/api/v1/leaderboard",
            headers=headers(fac_user),
            params={"batch_id": str(batch_b1.id)},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/leaderboard",
            headers=headers(fac_user),
            params={"scope_type": "INSTITUTE", "scope_id": str(course_a.id)},
        ).status_code
        == 403
    )

    # 3. College Faculty RBAC: strict single-batch isolation; defaults to one batch and can switch to authorized batch_a2, forbidden on batch_b1 / inst2
    cf_college = client.get("/api/v1/leaderboard", headers=headers(cf_user))
    assert cf_college.status_code == 200
    cf_data = cf_college.json()
    assert cf_data["scope_type"] == "BATCH"
    assert len({e["batch_id"] for e in cf_data["entries"]}) <= 1
    cf_batch_ids = {b["id"] for b in cf_data["filter_options"]["batches"]}
    assert str(batch_a1.id) in cf_batch_ids
    assert str(batch_a2.id) in cf_batch_ids
    assert str(batch_b1.id) not in cf_batch_ids

    cf_a2 = client.get(
        "/api/v1/leaderboard",
        headers=headers(cf_user),
        params={"batch_id": str(batch_a2.id)},
    ).json()
    assert {e["student_code"] for e in cf_a2["entries"]} == {
        students["s_a2"].student_code
    }

    assert (
        client.get(
            "/api/v1/leaderboard",
            headers=headers(cf_user),
            params={"batch_id": str(batch_b1.id)},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/leaderboard",
            headers=headers(cf_user),
            params={"institution_id": str(inst2.id)},
        ).status_code
        == 403
    )

    # 4. Super Admin: accesses all batches individually (never mixed in one table) and filters cleanly
    sa_default = client.get("/api/v1/leaderboard", headers=headers(sa_user))
    assert sa_default.status_code == 200
    sa_data = sa_default.json()
    assert sa_data["scope_type"] == "BATCH"
    assert len({e["batch_id"] for e in sa_data["entries"]}) == 1
    sa_all_batch_ids = {b["id"] for b in sa_data["filter_options"]["batches"]}
    assert {str(batch_a1.id), str(batch_a2.id), str(batch_b1.id)}.issubset(
        sa_all_batch_ids
    )

    sa_inst2 = client.get(
        "/api/v1/leaderboard",
        headers=headers(sa_user),
        params={"institution_id": str(inst2.id), "department": "Information Technology"},
    ).json()
    assert sa_inst2["scope_id"] == str(batch_b1.id)
    assert {e["student_code"] for e in sa_inst2["entries"]} == {
        students["s_b1"].student_code
    }

    # 5. Breakdown endpoint RBAC & non-PII check
    bd_sa = client.get(
        f"/api/v1/leaderboard/students/{students['s1'].id}",
        headers=headers(sa_user),
    )
    assert bd_sa.status_code == 200
    bd_json = bd_sa.json()
    assert bd_json["attendance_total_lectures"] == 4
    assert bd_json["evaluated_daily_work_count"] == 1
    assert bd_json["published_assessments_count"] == 1
    assert bd_json["reviewed_projects_count"] == 1
    assert "email" not in bd_json["entry"]

    # Student cannot inspect another student's breakdown
    assert (
        client.get(
            f"/api/v1/leaderboard/students/{students['s2'].id}",
            headers=headers(users["s1"]),
        ).status_code
        == 403
    )

    # 6. Platform-wide recalculation endpoint RBAC & snapshot backfill check
    assert (
        client.post(
            "/api/v1/leaderboard/recalculate",
            headers=headers(users["s1"]),
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/leaderboard/recalculate",
            headers=headers(fac_user),
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/leaderboard/recalculate",
            headers=headers(cf_user),
        ).status_code
        == 403
    )
    recalc = client.post(
        "/api/v1/leaderboard/recalculate",
        headers=headers(sa_user),
    )
    assert recalc.status_code == 200, recalc.text
    recalc_json = recalc.json()
    assert recalc_json["batches_recalculated"] >= 3
    assert recalc_json["snapshot_rows"] >= 4


def test_leaderboard_academic_period_filters_monthly_semester_custom(
    db_session: Session,
    leaderboard_ctx: dict,
):
    client: TestClient = leaderboard_ctx["client"]
    headers = leaderboard_ctx["headers"]
    fac_user = leaderboard_ctx["fac_user"]
    batch_a1 = leaderboard_ctx["batch_a1"]
    students = leaderboard_ctx["students"]
    users = leaderboard_ctx["users"]

    # Seed March (Sem 1): s1=100% present (2 lectures), s2=50% present (1 absent)
    for d in (date(2026, 3, 5), date(2026, 3, 6)):
        sess = AttendanceSession(
            batch_id=batch_a1.id,
            attendance_date=d,
            marked_by=fac_user.id,
            is_submitted=True,
            submitted_by=fac_user.id,
            submitted_at=datetime.now(timezone.utc),
        )
        db_session.add(sess)
        db_session.flush()
        db_session.add(
            AttendanceRecord(
                session_id=sess.id, student_id=students["s1"].id, status="PRESENT"
            )
        )
        db_session.add(
            AttendanceRecord(
                session_id=sess.id,
                student_id=students["s2"].id,
                status="ABSENT" if d.day == 5 else "PRESENT",
            )
        )

    # Seed August (Sem 2): s1=50% present (1 absent), s2=100% present (2 lectures)
    for d in (date(2026, 8, 10), date(2026, 8, 11)):
        sess = AttendanceSession(
            batch_id=batch_a1.id,
            attendance_date=d,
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
                student_id=students["s1"].id,
                status="ABSENT" if d.day == 10 else "PRESENT",
            )
        )
        db_session.add(
            AttendanceRecord(
                session_id=sess.id, student_id=students["s2"].id, status="PRESENT"
            )
        )
    db_session.flush()

    # Monthly March: s1 is #1 (100%), s2 is #2 (50%)
    mar = client.get(
        "/api/v1/leaderboard",
        headers=headers(users["s1"]),
        params={"period_type": "MONTHLY", "month": "2026-03"},
    )
    assert mar.status_code == 200, mar.text
    mar_by_code = {e["student_code"]: e for e in mar.json()["entries"]}
    assert mar_by_code[students["s1"].student_code]["attendance_percent"] == 100.0
    assert mar_by_code[students["s1"].student_code]["rank"] == 1
    assert mar_by_code[students["s2"].student_code]["attendance_percent"] == 50.0
    assert mar_by_code[students["s2"].student_code]["rank"] == 2

    # Monthly August flips ranking: s2 is #1 (100%), s1 is #2 (50%)
    aug = client.get(
        "/api/v1/leaderboard",
        headers=headers(fac_user),
        params={"period_type": "MONTHLY", "month": "2026-08"},
    )
    assert aug.status_code == 200, aug.text
    aug_by_code = {e["student_code"]: e for e in aug.json()["entries"]}
    assert aug_by_code[students["s2"].student_code]["attendance_percent"] == 100.0
    assert aug_by_code[students["s2"].student_code]["rank"] == 1
    assert aug_by_code[students["s1"].student_code]["attendance_percent"] == 50.0
    assert aug_by_code[students["s1"].student_code]["rank"] == 2

    # Semester 1 vs Semester 2 (using AcademicYear of batch_a1)
    sem1 = client.get(
        "/api/v1/leaderboard",
        headers=headers(users["s1"]),
        params={
            "period_type": "SEMESTER",
            "semester": "SEM_1",
            "academic_year_id": str(batch_a1.academic_year_id),
        },
    ).json()
    sem2 = client.get(
        "/api/v1/leaderboard",
        headers=headers(users["s1"]),
        params={
            "period_type": "SEMESTER",
            "semester": "SEM_2",
            "academic_year_id": str(batch_a1.academic_year_id),
        },
    ).json()
    assert sem1["entries"][0]["student_code"] == students["s1"].student_code
    assert sem2["entries"][0]["student_code"] == students["s2"].student_code

    # Overall combines both -> 75% / 75% tie at Rank 1!
    overall = client.get("/api/v1/leaderboard", headers=headers(users["s1"])).json()
    ov_by_code = {e["student_code"]: e for e in overall["entries"]}
    assert ov_by_code[students["s1"].student_code]["attendance_percent"] == 75.0
    assert ov_by_code[students["s2"].student_code]["attendance_percent"] == 75.0
    assert ov_by_code[students["s1"].student_code]["rank"] == 1
    assert ov_by_code[students["s2"].student_code]["rank"] == 1

    # Invalid custom date order -> 400
    bad_dates = client.get(
        "/api/v1/leaderboard",
        headers=headers(fac_user),
        params={
            "period_type": "CUSTOM",
            "date_from": "2026-08-15",
            "date_to": "2026-08-01",
        },
    )
    assert bad_dates.status_code == 400
