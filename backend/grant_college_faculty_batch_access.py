"""
Grant College Faculty read-only access to the 3 active students enrolled
across the Data A and java22 batches.

Run from backend after setting GRANTED_BY_USER_ID to an existing
SUPER_ADMIN or ADMIN user UUID. This script is intentionally fail-closed:
it makes no changes unless it finds exactly the expected 3 distinct active
students in the two named batches and validates the College Faculty account.
"""

from datetime import date
from uuid import UUID

from sqlalchemy import func

from app.core.roles import RoleCode
from app.db.session import SessionLocal
from app.models.identity import User
from app.models.organization import Batch
from app.models.people import (
    ExternalFacultyStudentAccess,
    Student,
    StudentEnrollment,
)

COLLEGE_FACULTY_USER_ID = UUID("007ae649-b995-4fec-ad24-fe94ec06dbce")
TARGET_BATCH_NAMES = ("Data A", "java22")
EXPECTED_STUDENT_COUNT = 3


def main() -> None:
    import os

    grantor_value = os.getenv("GRANTED_BY_USER_ID")
    if not grantor_value:
        raise SystemExit(
            "Set GRANTED_BY_USER_ID to an existing SUPER_ADMIN or ADMIN user UUID."
        )
    grantor_id = UUID(grantor_value)

    db = SessionLocal()
    try:
        college_faculty = db.query(User).filter(
            User.id == COLLEGE_FACULTY_USER_ID
        ).first()
        if (
            college_faculty is None
            or not college_faculty.is_active
            or college_faculty.role.code.upper() != RoleCode.COLLEGE_FACULTY.value
        ):
            raise SystemExit("Target College Faculty account is missing, inactive, or has the wrong role.")

        grantor = db.query(User).filter(User.id == grantor_id).first()
        if (
            grantor is None
            or not grantor.is_active
            or grantor.role.code.upper()
            not in {RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value}
        ):
            raise SystemExit("Grantor must be an active SUPER_ADMIN or ADMIN account.")

        batches = (
            db.query(Batch)
            .filter(
                func.lower(Batch.name).in_([name.lower() for name in TARGET_BATCH_NAMES]),
                Batch.is_active.is_(True),
            )
            .all()
        )
        found_names = {batch.name.lower() for batch in batches}
        expected_names = {name.lower() for name in TARGET_BATCH_NAMES}
        if found_names != expected_names:
            raise SystemExit(
                f"Expected active batches {TARGET_BATCH_NAMES}; found {[b.name for b in batches]}. No changes made."
            )

        batch_ids = [batch.id for batch in batches]
        rows = (
            db.query(Student, StudentEnrollment)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .join(User, User.id == Student.user_id)
            .filter(
                StudentEnrollment.batch_id.in_(batch_ids),
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                # Include every ACTIVE enrollment in the two approved batches.
                # A past end_date alone does not remove this student from the
                # user's explicitly approved three-student monitoring scope.
            )
            .all()
        )

        students_by_id = {student.id: student for student, _ in rows}
        if len(students_by_id) != EXPECTED_STUDENT_COUNT:
            raise SystemExit(
                f"Safety check failed: expected exactly {EXPECTED_STUDENT_COUNT} distinct active students in Data A/java22, found {len(students_by_id)}. No changes made."
            )

        # Check and report the exact target set before committing.
        print("College Faculty:", college_faculty.full_name, college_faculty.id)
        print("Grant approved by:", grantor.full_name, grantor.id)
        print("Batches:", ", ".join(sorted(batch.name for batch in batches)))
        print("Students to authorize:")
        for student in students_by_id.values():
            print(f" - {student.student_code} | {student.user.full_name} | {student.id}")

        for student in students_by_id.values():
            access = (
                db.query(ExternalFacultyStudentAccess)
                .filter(
                    ExternalFacultyStudentAccess.user_id == COLLEGE_FACULTY_USER_ID,
                    ExternalFacultyStudentAccess.student_id == student.id,
                )
                .first()
            )

            if access is None:
                access = ExternalFacultyStudentAccess(
                    user_id=COLLEGE_FACULTY_USER_ID,
                    student_id=student.id,
                    granted_by=grantor_id,
                    valid_from=date.today(),
                    valid_until=None,
                    access_scope="READ_ONLY",
                    reason="Approved read-only monitoring access for active Data A and java22 batch enrollments.",
                    is_active=True,
                    revoked_at=None,
                )
                db.add(access)
            else:
                access.granted_by = grantor_id
                access.valid_from = date.today()
                access.valid_until = None
                access.access_scope = "READ_ONLY"
                access.reason = "Approved read-only monitoring access for active Data A and java22 batch enrollments."
                access.is_active = True
                access.revoked_at = None

        if os.getenv("CONFIRM_BATCH_ACCESS") != "YES":
            db.rollback()
            print("\\nDRY RUN ONLY: no database changes were committed.")
            print("Review the exact 3 student records above.")
            print("If they are correct, set CONFIRM_BATCH_ACCESS=YES and run again.")
            return

        db.commit()
        print(f"SUCCESS: read-only access granted to {len(students_by_id)} students.")
        print("No student, enrollment, batch, faculty, or academic-year records were modified.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
