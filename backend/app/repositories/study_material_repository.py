
from datetime import date
from uuid import UUID

from sqlalchemy.orm import Session, joinedload

from app.models.identity import User
from app.models.organization import Batch
from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
)
from app.models.study_material import StudyMaterial


class StudyMaterialRepository:
    def __init__(self, db: Session):
        self.db = db

    # ---------------------------------------------------------
    # USER AND ROLE PROFILES
    # ---------------------------------------------------------

    def get_student(self, user_id: UUID):
        return (
            self.db.query(Student)
            .filter(Student.user_id == user_id)
            .first()
        )

    def get_faculty(self, user_id: UUID):
        return (
            self.db.query(Faculty)
            .filter(
                Faculty.user_id == user_id,
                Faculty.is_active.is_(True),
            )
            .first()
        )

    # ---------------------------------------------------------
    # BATCH ACCESS
    # ---------------------------------------------------------

    def get_active_student_batch_ids(self, student_id: UUID):
        today = date.today()

        rows = (
            self.db.query(StudentEnrollment.batch_id)
            .filter(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.status == "ACTIVE",
                (
                    StudentEnrollment.start_date.is_(None)
                    | (StudentEnrollment.start_date <= today)
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (StudentEnrollment.end_date >= today)
                ),
            )
            .all()
        )

        return [row[0] for row in rows]

    def get_assigned_faculty_batch_ids(self, faculty_id: UUID):
        today = date.today()

        rows = (
            self.db.query(FacultyBatchAssignment.batch_id)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
            )
            .all()
        )

        return [row[0] for row in rows]

    def validate_batches(self, batch_ids: list[UUID]) -> bool:
        if not batch_ids:
            return False

        unique_ids = set(batch_ids)

        count = (
            self.db.query(Batch.id)
            .filter(Batch.id.in_(unique_ids))
            .count()
        )

        return count == len(unique_ids)

    def faculty_can_access_batches(
        self,
        faculty_id: UUID,
        batch_ids: list[UUID],
    ) -> bool:
        if not batch_ids:
            return False

        assigned_ids = set(
            self.get_assigned_faculty_batch_ids(faculty_id)
        )

        return set(batch_ids).issubset(assigned_ids)

    # ---------------------------------------------------------
    # CREATE AND UPDATE
    # ---------------------------------------------------------

    def create_material(self, material: StudyMaterial):
        self.db.add(material)
        self.db.flush()
        return material

    def update_material(self, material: StudyMaterial):
        self.db.add(material)
        self.db.flush()
        return material

    def set_material_batches(
        self,
        material: StudyMaterial,
        batch_ids: list[UUID],
    ):
        batches = (
            self.db.query(Batch)
            .filter(Batch.id.in_(set(batch_ids)))
            .all()
        )

        material.batches = batches
        self.db.flush()

        return material

    # ---------------------------------------------------------
    # MATERIAL LOOKUPS
    # ---------------------------------------------------------

    def get_material_by_id(self, material_id: UUID):
        return (
            self.db.query(StudyMaterial)
            .options(
                joinedload(StudyMaterial.batches),
                joinedload(StudyMaterial.uploader),
            )
            .filter(StudyMaterial.id == material_id)
            .first()
        )

    def get_material_for_faculty(
        self,
        material_id: UUID,
        faculty_id: UUID,
    ):
        assigned_batch_ids = self.get_assigned_faculty_batch_ids(
            faculty_id
        )

        if not assigned_batch_ids:
            return None

        return (
            self.db.query(StudyMaterial)
            .options(
                joinedload(StudyMaterial.batches),
                joinedload(StudyMaterial.uploader),
            )
            .filter(
                StudyMaterial.id == material_id,
                StudyMaterial.batches.any(
                    Batch.id.in_(assigned_batch_ids)
                ),
            )
            .first()
        )

    # ---------------------------------------------------------
    # LIST MATERIALS
    # ---------------------------------------------------------

    def list_materials(
        self,
        offset: int = 0,
        limit: int = 20,
        search: str | None = None,
        category: str | None = None,
        status: str | None = None,
        batch_ids: list[UUID] | None = None,
        uploaded_by: UUID | None = None,
    ):
        query = self.db.query(StudyMaterial).options(
            joinedload(StudyMaterial.batches),
            joinedload(StudyMaterial.uploader),
        )

        if search:
            search_term = f"%{search.strip()}%"
            query = query.filter(
                StudyMaterial.title.ilike(search_term)
                | StudyMaterial.subject.ilike(search_term)
                | StudyMaterial.topic.ilike(search_term)
                | StudyMaterial.description.ilike(search_term)
            )

        if category:
            query = query.filter(
                StudyMaterial.category == category
            )

        if status:
            query = query.filter(
                StudyMaterial.status == status
            )

        if batch_ids is not None:
            if not batch_ids:
                return [], 0

            query = query.filter(
                StudyMaterial.batches.any(
                    Batch.id.in_(batch_ids)
                )
            )

        if uploaded_by:
            query = query.filter(
                StudyMaterial.uploaded_by == uploaded_by
            )

        total = query.count()

        items = (
            query
            .order_by(StudyMaterial.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return items, total

    # ---------------------------------------------------------
    # STUDENT MATERIALS
    # ---------------------------------------------------------

    def list_student_materials(
        self,
        student_id: UUID,
        offset: int = 0,
        limit: int = 20,
        search: str | None = None,
        category: str | None = None,
    ):
        batch_ids = self.get_active_student_batch_ids(student_id)

        if not batch_ids:
            return [], 0

        return self.list_materials(
            offset=offset,
            limit=limit,
            search=search,
            category=category,
            status="PUBLISHED",
            batch_ids=batch_ids,
        )

    # ---------------------------------------------------------
    # DOWNLOAD COUNT
    # ---------------------------------------------------------

    def increment_download_count(
        self,
        material: StudyMaterial,
    ):
        material.download_count = (
            material.download_count or 0
        ) + 1

        self.db.add(material)
        self.db.flush()

        return material

    # ---------------------------------------------------------
    # DELETE
    # ---------------------------------------------------------

    def delete_material(self, material: StudyMaterial):
        self.db.delete(material)
        self.db.flush()
