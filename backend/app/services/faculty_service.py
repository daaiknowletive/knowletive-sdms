from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.organization import Batch
from app.models.people import (
    CollegeFacultyBatchAccess,
    Faculty,
    FacultyBatchAssignment,
)
from app.repositories.faculty_repository import FacultyRepository
from app.schemas.faculty import (
    FacultyCreate,
    FacultyBatchAssignmentCreate,
    FacultyBatchAssignmentUpdate,
)


class FacultyService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = FacultyRepository(db)

    @staticmethod
    def _role(user: User) -> str:
        return user.role.code.upper()

    @staticmethod
    def _check_admin_access(current_user: User) -> None:
        if FacultyService._role(current_user) not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only administrators can manage faculty profiles.",
            )

    def create_faculty(
        self,
        payload: FacultyCreate,
        current_user: User,
    ) -> Faculty:
        self._check_admin_access(current_user)

        linked_user = self.repository.get_user_by_id(payload.user_id)

        if linked_user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User account not found.",
            )

        if linked_user.role.code.upper() != RoleCode.FACULTY.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The linked user must have the FACULTY role.",
            )

        if not linked_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot create a faculty profile for an inactive user.",
            )

        if self.repository.get_by_user_id(payload.user_id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A faculty profile already exists for this user.",
            )

        employee_code = payload.employee_code.strip()

        if not employee_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Employee code cannot be empty.",
            )

        if self.repository.get_by_employee_code(employee_code):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Employee code already exists.",
            )

        faculty = Faculty(
            user_id=payload.user_id,
            employee_code=employee_code,
            designation=(
                payload.designation.strip()
                if payload.designation
                else None
            ),
            department=(
                payload.department.strip()
                if payload.department
                else None
            ),
            phone=(
                payload.phone.strip()
                if payload.phone
                else None
            ),
            date_of_joining=payload.date_of_joining,
            is_active=True,
        )

        try:
            self.repository.create(faculty)
            self.db.commit()
            return self.repository.get_by_id(faculty.id)

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Faculty profile or employee code already exists.",
            )

        except Exception:
            self.db.rollback()
            raise

    def get_faculty(self, faculty_id: UUID) -> Faculty:
        faculty = self.repository.get_by_id(faculty_id)

        if faculty is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Faculty profile not found.",
            )

        return faculty

    def list_faculty(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
        is_active: bool | None = None,
    ):
        return self.repository.list_faculty(
            offset=offset,
            limit=limit,
            search=search,
            is_active=is_active,
        )

    def list_faculty_for_college_faculty(
        self,
        current_user: User,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ):
        """
        Read-only faculty directory for College Faculty.

        Access is restricted to internal faculty members assigned to
        batches explicitly authorized for this College Faculty account.
        """
        if self._role(current_user) != RoleCode.COLLEGE_FACULTY.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This directory is available to College Faculty only.",
            )

        if not current_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        return self.repository.list_faculty_for_college_faculty(
            college_faculty_user_id=current_user.id,
            as_of=date.today(),
            offset=offset,
            limit=limit,
            search=search,
        )

    def get_college_faculty_batch_overview(
        self,
        current_user: User,
    ) -> list[dict]:
        """Return the authorized batch-wise overview for College Faculty."""
        if self._role(current_user) != RoleCode.COLLEGE_FACULTY.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This overview is available to College Faculty only.",
            )

        if not current_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        items = self.repository.get_college_faculty_batch_overview(
            college_faculty_user_id=current_user.id,
            as_of=date.today(),
        )
        return {"items": items, "total": len(items)}

    def list_available_faculty_users(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ):
        return self.repository.list_available_faculty_users(
            offset=offset,
            limit=limit,
            search=search,
        )

    @staticmethod
    def _check_assignment_manage_access(
        current_user: User,
    ) -> None:
        if FacultyService._role(current_user) not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "Only Super Admin and Admin can manage "
                    "faculty batch assignments."
                ),
            )

    def _validate_assignment_targets(
        self,
        faculty_id: UUID,
        batch_id: UUID,
    ):
        faculty = self.repository.get_by_id(faculty_id)

        if faculty is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Faculty profile not found.",
            )

        if not faculty.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot assign a batch to inactive faculty.",
            )

        if faculty.user is None or not faculty.user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Cannot assign a batch to faculty "
                    "with an inactive user account."
                ),
            )

        batch = self.repository.get_batch_by_id(batch_id)

        if batch is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Batch not found.",
            )

        if not batch.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot assign an inactive batch.",
            )

        return faculty, batch

    def list_faculty_assignments(
        self,
        faculty_id: UUID,
        current_user: User,
    ):
        role = self._role(current_user)

        if role == RoleCode.FACULTY.value:
            own_faculty = self.repository.get_by_user_id(
                current_user.id
            )

            if own_faculty is None or own_faculty.id != faculty_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You can only view your own batch assignments.",
                )

        elif role not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not allowed to view faculty assignments.",
            )

        faculty = self.repository.get_by_id(faculty_id)

        if faculty is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Faculty profile not found.",
            )

        assignments = self.repository.list_faculty_assignments(
            faculty_id
        )

        return {
            "items": assignments,
            "total": len(assignments),
        }

    # ---------------------------------------------------------
    # DAILY WORK SUBMISSIONS: FACULTY ACTIVE BATCHES
    # ---------------------------------------------------------

    def list_my_active_batch_assignments(
        self,
        current_user: User,
    ) -> list[dict]:
        """Return active batches assigned to the logged-in faculty."""

        if self._role(current_user) != RoleCode.FACULTY.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This endpoint is available to faculty members only.",
            )

        faculty = self.repository.get_by_user_id(current_user.id)

        if faculty is None or not faculty.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active faculty profile not found.",
            )

        if faculty.user is None or not faculty.user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Faculty account is inactive.",
            )

        return self.repository.list_my_active_batch_assignments(
            faculty_id=faculty.id,
            as_of=date.today(),
        )

    # ---------------------------------------------------------
    # CREATE FACULTY-BATCH ASSIGNMENT
    # ---------------------------------------------------------

    def create_faculty_assignment(
        self,
        faculty_id: UUID,
        payload: FacultyBatchAssignmentCreate,
        current_user: User,
    ):
        self._check_assignment_manage_access(current_user)

        self._validate_assignment_targets(
            faculty_id,
            payload.batch_id,
        )

        existing = self.repository.get_existing_assignment(
            faculty_id,
            payload.batch_id,
        )

        try:
            if existing:
                if existing.is_active:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="This batch is already assigned to this faculty.",
                    )

                self._validate_assignment_targets(
                    faculty_id,
                    payload.batch_id,
                )

                existing.assigned_from = payload.assigned_from
                existing.assigned_until = payload.assigned_until
                existing.is_active = True

                self.db.commit()
                self.db.refresh(existing)

                return existing

            assignment = FacultyBatchAssignment(
                faculty_id=faculty_id,
                batch_id=payload.batch_id,
                assigned_from=payload.assigned_from,
                assigned_until=payload.assigned_until,
                is_active=True,
            )

            self.repository.create_assignment(assignment)

            self.db.commit()
            self.db.refresh(assignment)

            return assignment

        except IntegrityError:
            self.db.rollback()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This faculty-batch assignment already exists.",
            )

        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # UPDATE FACULTY-BATCH ASSIGNMENT
    # ---------------------------------------------------------

    def update_faculty_assignment(
        self,
        assignment_id: UUID,
        payload: FacultyBatchAssignmentUpdate,
        current_user: User,
    ):
        self._check_assignment_manage_access(current_user)

        assignment = self.repository.get_assignment_by_id(
            assignment_id
        )

        if assignment is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Faculty batch assignment not found.",
            )

        updated_from = (
            payload.assigned_from
            if "assigned_from" in payload.model_fields_set
            else assignment.assigned_from
        )

        updated_until = (
            payload.assigned_until
            if "assigned_until" in payload.model_fields_set
            else assignment.assigned_until
        )

        updated_active = (
            payload.is_active
            if "is_active" in payload.model_fields_set
            else assignment.is_active
        )

        if (
            updated_from is not None
            and updated_until is not None
            and updated_until < updated_from
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assignment end date cannot be earlier than start date.",
            )

        if updated_active:
            self._validate_assignment_targets(
                assignment.faculty_id,
                assignment.batch_id,
            )

        try:
            assignment.assigned_from = updated_from
            assignment.assigned_until = updated_until
            assignment.is_active = updated_active

            self.db.commit()
            self.db.refresh(assignment)

            return assignment

        except Exception:
            self.db.rollback()
            raise


    # ---------------------------------------------------------
    # SUPER ADMIN: COLLEGE FACULTY BATCH ACCESS
    # ---------------------------------------------------------

    @staticmethod
    def _check_super_admin_access(current_user: User) -> None:
        if FacultyService._role(current_user) != RoleCode.SUPER_ADMIN.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Super Admin can manage College Faculty batch access.",
            )
        if not current_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

    def _get_college_faculty_user(self, user_id: UUID) -> User:
        target_user = self.repository.get_user_by_id(user_id)
        if target_user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="College Faculty user account not found.",
            )
        if target_user.role is None or target_user.role.code.upper() != RoleCode.COLLEGE_FACULTY.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The selected user must have the COLLEGE_FACULTY role.",
            )
        if not target_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot grant batch access to an inactive College Faculty account.",
            )
        return target_user

    def list_college_faculty_batch_access(
        self,
        user_id: UUID,
        current_user: User,
    ) -> dict:
        """List all batch grants for one College Faculty account and active selectable batches."""
        self._check_super_admin_access(current_user)
        self._get_college_faculty_user(user_id)

        rows = (
            self.db.query(CollegeFacultyBatchAccess, Batch)
            .join(Batch, Batch.id == CollegeFacultyBatchAccess.batch_id)
            .filter(CollegeFacultyBatchAccess.user_id == user_id)
            .order_by(Batch.name.asc())
            .all()
        )
        items = [
            {
                "id": access.id,
                "user_id": access.user_id,
                "batch_id": access.batch_id,
                "batch_name": batch.name,
                "batch_code": batch.code,
                "batch_is_active": batch.is_active,
                "is_active": access.is_active,
                "granted_by": access.granted_by,
                "granted_at": access.granted_at,
                "revoked_at": access.revoked_at,
            }
            for access, batch in rows
        ]

        available_batches = (
            self.db.query(Batch)
            .filter(Batch.is_active.is_(True))
            .order_by(Batch.name.asc())
            .all()
        )
        return {
            "items": items,
            "total": len(items),
            "available_batches": [
                {
                    "id": batch.id,
                    "name": batch.name,
                    "code": batch.code,
                    "is_active": batch.is_active,
                }
                for batch in available_batches
            ],
        }

    def grant_college_faculty_batch_access(
        self,
        user_id: UUID,
        batch_id: UUID,
        current_user: User,
    ) -> dict:
        """Grant or reactivate read-only access to a batch for a College Faculty user."""
        self._check_super_admin_access(current_user)
        self._get_college_faculty_user(user_id)

        batch = self.db.query(Batch).filter(Batch.id == batch_id).first()
        if batch is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Batch not found.",
            )
        if not batch.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot grant access to an inactive batch.",
            )

        access = (
            self.db.query(CollegeFacultyBatchAccess)
            .filter(
                CollegeFacultyBatchAccess.user_id == user_id,
                CollegeFacultyBatchAccess.batch_id == batch_id,
            )
            .first()
        )
        try:
            if access is not None and access.is_active and access.revoked_at is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This College Faculty account already has access to this batch.",
                )

            now = datetime.now(timezone.utc)
            if access is None:
                access = CollegeFacultyBatchAccess(
                    user_id=user_id,
                    batch_id=batch_id,
                    granted_by=current_user.id,
                    granted_at=now,
                    is_active=True,
                    revoked_at=None,
                )
                self.db.add(access)
            else:
                access.granted_by = current_user.id
                access.granted_at = now
                access.is_active = True
                access.revoked_at = None

            self.db.commit()
            self.db.refresh(access)
            return {
                "id": access.id,
                "user_id": access.user_id,
                "batch_id": access.batch_id,
                "batch_name": batch.name,
                "batch_code": batch.code,
                "is_active": access.is_active,
                "granted_by": access.granted_by,
                "granted_at": access.granted_at,
                "revoked_at": access.revoked_at,
            }
        except HTTPException:
            self.db.rollback()
            raise
        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Batch access already exists or conflicts with another request.",
            )
        except Exception:
            self.db.rollback()
            raise

    def revoke_college_faculty_batch_access(
        self,
        user_id: UUID,
        batch_id: UUID,
        current_user: User,
    ) -> dict:
        """Revoke a College Faculty user's batch visibility without deleting its audit record."""
        self._check_super_admin_access(current_user)
        self._get_college_faculty_user(user_id)

        access = (
            self.db.query(CollegeFacultyBatchAccess)
            .filter(
                CollegeFacultyBatchAccess.user_id == user_id,
                CollegeFacultyBatchAccess.batch_id == batch_id,
            )
            .first()
        )
        if access is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Batch access record not found.",
            )
        if not access.is_active or access.revoked_at is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Batch access is already revoked.",
            )

        try:
            access.is_active = False
            access.revoked_at = datetime.now(timezone.utc)
            self.db.commit()
            self.db.refresh(access)
            return {
                "id": access.id,
                "user_id": access.user_id,
                "batch_id": access.batch_id,
                "is_active": access.is_active,
                "granted_by": access.granted_by,
                "granted_at": access.granted_at,
                "revoked_at": access.revoked_at,
            }
        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # FACULTY ASSIGNED STUDENTS
    # ---------------------------------------------------------

    def list_my_assigned_students(
        self,
        current_user: User,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ):
        if self._role(current_user) != RoleCode.FACULTY.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This endpoint is available to faculty members only.",
            )

        faculty = self.repository.get_by_user_id(current_user.id)

        if faculty is None or not faculty.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active faculty profile not found.",
            )

        if faculty.user is None or not faculty.user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Faculty account is inactive.",
            )

        return self.repository.list_assigned_students(
            faculty_id=faculty.id,
            as_of=date.today(),
            offset=offset,
            limit=limit,
            search=search,
        )
