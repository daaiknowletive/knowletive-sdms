
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.spoken_english import (
    SpokenEnglishLesson,
    SpokenEnglishMaterial,
    SpokenEnglishVocabulary,
    SpokenEnglishAssignment,
    SpokenEnglishSubmission,
    SpokenEnglishEvaluation,
)


class SpokenEnglishRepository:

    def __init__(self, db: Session):
        self.db = db

    # =====================================================
    # LESSONS
    # =====================================================

    def get_lesson_by_id(
        self,
        lesson_id: UUID,
    ) -> SpokenEnglishLesson | None:

        stmt = (
            select(SpokenEnglishLesson)
            .where(SpokenEnglishLesson.id == lesson_id)
            .options(
                selectinload(SpokenEnglishLesson.materials)
            )
        )

        return self.db.scalar(stmt)

    def get_lessons(
        self,
        batch_id: UUID | None = None,
        status: str | None = None,
        lesson_type: str | None = None,
        difficulty: str | None = None,
        skip: int = 0,
        limit: int = 100,
        batch_ids: list[UUID] | None = None,
        include_global: bool = False,
    ) -> list[SpokenEnglishLesson]:

        stmt = select(SpokenEnglishLesson)

        if batch_ids is not None:
            if include_global:
                if batch_ids:
                    stmt = stmt.where(
                        or_(
                            SpokenEnglishLesson.batch_id.in_(batch_ids),
                            SpokenEnglishLesson.batch_id.is_(None),
                        )
                    )
                else:
                    stmt = stmt.where(SpokenEnglishLesson.batch_id.is_(None))
            else:
                stmt = stmt.where(SpokenEnglishLesson.batch_id.in_(batch_ids))
        elif batch_id is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.batch_id == batch_id
            )

        if status is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.status == status
            )

        if lesson_type is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.lesson_type == lesson_type
            )

        if difficulty is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.difficulty == difficulty
            )

        stmt = (
            stmt.options(
                selectinload(SpokenEnglishLesson.materials)
            )
            .order_by(SpokenEnglishLesson.created_at.desc())
            .offset(skip)
            .limit(limit)
        )

        return list(self.db.scalars(stmt).unique().all())

    def count_lessons(
        self,
        batch_id: UUID | None = None,
        status: str | None = None,
        lesson_type: str | None = None,
        difficulty: str | None = None,
        batch_ids: list[UUID] | None = None,
        include_global: bool = False,
    ) -> int:

        stmt = select(
            func.count(SpokenEnglishLesson.id)
        )

        if batch_ids is not None:
            if include_global:
                if batch_ids:
                    stmt = stmt.where(
                        or_(
                            SpokenEnglishLesson.batch_id.in_(batch_ids),
                            SpokenEnglishLesson.batch_id.is_(None),
                        )
                    )
                else:
                    stmt = stmt.where(SpokenEnglishLesson.batch_id.is_(None))
            else:
                stmt = stmt.where(SpokenEnglishLesson.batch_id.in_(batch_ids))
        elif batch_id is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.batch_id == batch_id
            )

        if status is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.status == status
            )

        if lesson_type is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.lesson_type == lesson_type
            )

        if difficulty is not None:
            stmt = stmt.where(
                SpokenEnglishLesson.difficulty == difficulty
            )

        return self.db.scalar(stmt) or 0

    def create_lesson(
        self,
        lesson_data: dict,
    ) -> SpokenEnglishLesson:

        lesson = SpokenEnglishLesson(**lesson_data)

        self.db.add(lesson)
        self.db.flush()
        self.db.refresh(lesson)

        return lesson

    def update_lesson(
        self,
        lesson: SpokenEnglishLesson,
        update_data: dict,
    ) -> SpokenEnglishLesson:

        for key, value in update_data.items():
            if hasattr(lesson, key):
                setattr(lesson, key, value)

        self.db.flush()
        self.db.refresh(lesson)

        return lesson

    # =====================================================
    # LESSON MATERIALS
    # =====================================================

    def get_material_by_id(
        self,
        material_id: UUID,
    ) -> SpokenEnglishMaterial | None:

        stmt = select(SpokenEnglishMaterial).where(
            SpokenEnglishMaterial.id == material_id
        )

        return self.db.scalar(stmt)

    def get_lesson_materials(
        self,
        lesson_id: UUID,
    ) -> list[SpokenEnglishMaterial]:

        stmt = (
            select(SpokenEnglishMaterial)
            .where(
                SpokenEnglishMaterial.lesson_id == lesson_id
            )
            .order_by(SpokenEnglishMaterial.created_at.desc())
        )

        return list(self.db.scalars(stmt).all())

    def create_material(
        self,
        material_data: dict,
    ) -> SpokenEnglishMaterial:

        material = SpokenEnglishMaterial(**material_data)

        self.db.add(material)
        self.db.flush()
        self.db.refresh(material)

        return material

    def delete_material(
        self,
        material: SpokenEnglishMaterial,
    ) -> None:

        self.db.delete(material)
        self.db.flush()

    # =====================================================
    # VOCABULARY
    # =====================================================

    def get_vocabulary_by_id(
        self,
        vocabulary_id: UUID,
    ) -> SpokenEnglishVocabulary | None:

        stmt = select(SpokenEnglishVocabulary).where(
            SpokenEnglishVocabulary.id == vocabulary_id
        )

        return self.db.scalar(stmt)

    def get_vocabulary(
        self,
        difficulty: str | None = None,
        is_active: bool | None = True,
        is_word_of_the_day: bool | None = None,
        search: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[SpokenEnglishVocabulary]:

        stmt = select(SpokenEnglishVocabulary)

        if difficulty is not None:
            stmt = stmt.where(
                SpokenEnglishVocabulary.difficulty == difficulty
            )

        if is_active is not None:
            stmt = stmt.where(
                SpokenEnglishVocabulary.is_active == is_active
            )

        if is_word_of_the_day is not None:
            stmt = stmt.where(
                SpokenEnglishVocabulary.is_word_of_the_day
                == is_word_of_the_day
            )

        if search:
            stmt = stmt.where(
                SpokenEnglishVocabulary.word.ilike(f"%{search}%")
            )

        stmt = (
            stmt.order_by(SpokenEnglishVocabulary.word.asc())
            .offset(skip)
            .limit(limit)
        )

        return list(self.db.scalars(stmt).all())

    def count_vocabulary(
        self,
        difficulty: str | None = None,
        is_active: bool | None = True,
        is_word_of_the_day: bool | None = None,
        search: str | None = None,
    ) -> int:

        stmt = select(
            func.count(SpokenEnglishVocabulary.id)
        )

        if difficulty is not None:
            stmt = stmt.where(
                SpokenEnglishVocabulary.difficulty == difficulty
            )

        if is_active is not None:
            stmt = stmt.where(
                SpokenEnglishVocabulary.is_active == is_active
            )

        if is_word_of_the_day is not None:
            stmt = stmt.where(
                SpokenEnglishVocabulary.is_word_of_the_day
                == is_word_of_the_day
            )

        if search:
            stmt = stmt.where(
                SpokenEnglishVocabulary.word.ilike(f"%{search}%")
            )

        return self.db.scalar(stmt) or 0

    def create_vocabulary(
        self,
        vocabulary_data: dict,
    ) -> SpokenEnglishVocabulary:

        vocabulary = SpokenEnglishVocabulary(**vocabulary_data)

        self.db.add(vocabulary)
        self.db.flush()
        self.db.refresh(vocabulary)

        return vocabulary

    def update_vocabulary(
        self,
        vocabulary: SpokenEnglishVocabulary,
        update_data: dict,
    ) -> SpokenEnglishVocabulary:

        for key, value in update_data.items():
            if hasattr(vocabulary, key):
                setattr(vocabulary, key, value)

        self.db.flush()
        self.db.refresh(vocabulary)

        return vocabulary

    # =====================================================
    # ASSIGNMENTS
    # =====================================================

    def get_assignment_by_id(
        self,
        assignment_id: UUID,
    ) -> SpokenEnglishAssignment | None:

        stmt = (
            select(SpokenEnglishAssignment)
            .where(
                SpokenEnglishAssignment.id == assignment_id
            )
            .options(
                selectinload(
                    SpokenEnglishAssignment.submissions
                )
            )
        )

        return self.db.scalar(stmt)

    def get_assignment_for_update(
        self,
        assignment_id: UUID,
    ) -> SpokenEnglishAssignment | None:
        """
        Lock the assignment row while calculating
        a new student submission attempt number.
        """

        stmt = (
            select(SpokenEnglishAssignment)
            .where(
                SpokenEnglishAssignment.id == assignment_id
            )
            .with_for_update()
        )

        return self.db.scalar(stmt)

    def get_assignments(
        self,
        batch_id: UUID | None = None,
        lesson_id: UUID | None = None,
        status: str | None = None,
        assignment_type: str | None = None,
        skip: int = 0,
        limit: int = 100,
        batch_ids: list[UUID] | None = None,
    ) -> list[SpokenEnglishAssignment]:

        stmt = select(SpokenEnglishAssignment)

        if batch_ids is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.batch_id.in_(batch_ids)
            )
        elif batch_id is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.batch_id == batch_id
            )

        if lesson_id is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.lesson_id == lesson_id
            )

        if status is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.status == status
            )

        if assignment_type is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.assignment_type
                == assignment_type
            )

        stmt = (
            stmt.order_by(
                SpokenEnglishAssignment.created_at.desc()
            )
            .offset(skip)
            .limit(limit)
        )

        return list(self.db.scalars(stmt).all())

    def count_assignments(
        self,
        batch_id: UUID | None = None,
        lesson_id: UUID | None = None,
        status: str | None = None,
        assignment_type: str | None = None,
        batch_ids: list[UUID] | None = None,
    ) -> int:

        stmt = select(
            func.count(SpokenEnglishAssignment.id)
        )

        if batch_ids is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.batch_id.in_(batch_ids)
            )
        elif batch_id is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.batch_id == batch_id
            )

        if lesson_id is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.lesson_id == lesson_id
            )

        if status is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.status == status
            )

        if assignment_type is not None:
            stmt = stmt.where(
                SpokenEnglishAssignment.assignment_type
                == assignment_type
            )

        return self.db.scalar(stmt) or 0

    def create_assignment(
        self,
        assignment_data: dict,
    ) -> SpokenEnglishAssignment:

        assignment = SpokenEnglishAssignment(**assignment_data)

        self.db.add(assignment)
        self.db.flush()
        self.db.refresh(assignment)

        return assignment

    def update_assignment(
        self,
        assignment: SpokenEnglishAssignment,
        update_data: dict,
    ) -> SpokenEnglishAssignment:

        for key, value in update_data.items():
            if hasattr(assignment, key):
                setattr(assignment, key, value)

        self.db.flush()
        self.db.refresh(assignment)

        return assignment

    # =====================================================
    # STUDENT SUBMISSIONS
    # =====================================================

    def get_submission_by_id(
        self,
        submission_id: UUID,
    ) -> SpokenEnglishSubmission | None:

        stmt = (
            select(SpokenEnglishSubmission)
            .where(
                SpokenEnglishSubmission.id == submission_id
            )
            .options(
                selectinload(
                    SpokenEnglishSubmission.evaluations
                ),
                selectinload(
                    SpokenEnglishSubmission.assignment
                ),
            )
        )

        return self.db.scalar(stmt)

    def get_student_submissions(
        self,
        student_id: UUID,
        assignment_id: UUID | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[SpokenEnglishSubmission]:

        stmt = select(SpokenEnglishSubmission).where(
            SpokenEnglishSubmission.student_id == student_id
        )

        if assignment_id is not None:
            stmt = stmt.where(
                SpokenEnglishSubmission.assignment_id == assignment_id
            )

        stmt = (
            stmt.options(
                selectinload(
                    SpokenEnglishSubmission.evaluations
                ),
                selectinload(
                    SpokenEnglishSubmission.assignment
                ),
            )
            .order_by(
                SpokenEnglishSubmission.submitted_at.desc(),
                SpokenEnglishSubmission.attempt_number.desc(),
            )
            .offset(skip)
            .limit(limit)
        )

        return list(self.db.scalars(stmt).unique().all())

    def get_latest_submission(
        self,
        assignment_id: UUID,
        student_id: UUID,
    ) -> SpokenEnglishSubmission | None:

        stmt = (
            select(SpokenEnglishSubmission)
            .where(
                SpokenEnglishSubmission.assignment_id == assignment_id,
                SpokenEnglishSubmission.student_id == student_id,
            )
            .options(
                selectinload(
                    SpokenEnglishSubmission.evaluations
                )
            )
            .order_by(
                SpokenEnglishSubmission.attempt_number.desc()
            )
            .limit(1)
        )

        return self.db.scalar(stmt)

    def get_submissions(
        self,
        assignment_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[SpokenEnglishSubmission]:

        stmt = select(SpokenEnglishSubmission)

        if batch_id is not None:
            stmt = (
                stmt.join(
                    SpokenEnglishAssignment,
                    SpokenEnglishSubmission.assignment_id
                    == SpokenEnglishAssignment.id,
                )
                .where(
                    SpokenEnglishAssignment.batch_id == batch_id
                )
            )

        if assignment_id is not None:
            stmt = stmt.where(
                SpokenEnglishSubmission.assignment_id
                == assignment_id
            )

        if student_id is not None:
            stmt = stmt.where(
                SpokenEnglishSubmission.student_id == student_id
            )

        if status is not None:
            stmt = stmt.where(
                SpokenEnglishSubmission.status == status
            )

        stmt = (
            stmt.options(
                selectinload(
                    SpokenEnglishSubmission.evaluations
                ),
                selectinload(
                    SpokenEnglishSubmission.assignment
                ),
            )
            .order_by(
                SpokenEnglishSubmission.submitted_at.desc()
            )
            .offset(skip)
            .limit(limit)
        )

        return list(self.db.scalars(stmt).unique().all())

    def count_submissions(
        self,
        assignment_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
    ) -> int:

        stmt = select(
            func.count(SpokenEnglishSubmission.id)
        ).select_from(SpokenEnglishSubmission)

        if batch_id is not None:
            stmt = (
                stmt.join(
                    SpokenEnglishAssignment,
                    SpokenEnglishSubmission.assignment_id
                    == SpokenEnglishAssignment.id,
                )
                .where(
                    SpokenEnglishAssignment.batch_id == batch_id
                )
            )

        if assignment_id is not None:
            stmt = stmt.where(
                SpokenEnglishSubmission.assignment_id
                == assignment_id
            )

        if student_id is not None:
            stmt = stmt.where(
                SpokenEnglishSubmission.student_id == student_id
            )

        if status is not None:
            stmt = stmt.where(
                SpokenEnglishSubmission.status == status
            )

        return self.db.scalar(stmt) or 0

    def get_attempt_count(
        self,
        assignment_id: UUID,
        student_id: UUID,
    ) -> int:

        stmt = select(
            func.count(SpokenEnglishSubmission.id)
        ).where(
            SpokenEnglishSubmission.assignment_id == assignment_id,
            SpokenEnglishSubmission.student_id == student_id,
        )

        return self.db.scalar(stmt) or 0

    def create_submission(
        self,
        submission_data: dict,
    ) -> SpokenEnglishSubmission:

        submission = SpokenEnglishSubmission(**submission_data)

        self.db.add(submission)
        self.db.flush()
        self.db.refresh(submission)

        return submission

    def update_submission(
        self,
        submission: SpokenEnglishSubmission,
        update_data: dict,
    ) -> SpokenEnglishSubmission:

        for key, value in update_data.items():
            if hasattr(submission, key):
                setattr(submission, key, value)

        self.db.flush()
        self.db.refresh(submission)

        return submission

    # =====================================================
    # EVALUATION HISTORY
    # =====================================================

    def get_evaluation_count(
        self,
        submission_id: UUID,
    ) -> int:

        stmt = select(
            func.count(SpokenEnglishEvaluation.id)
        ).where(
            SpokenEnglishEvaluation.submission_id == submission_id
        )

        return self.db.scalar(stmt) or 0

    def get_evaluations(
        self,
        submission_id: UUID,
    ) -> list[SpokenEnglishEvaluation]:

        stmt = (
            select(SpokenEnglishEvaluation)
            .where(
                SpokenEnglishEvaluation.submission_id == submission_id
            )
            .order_by(
                SpokenEnglishEvaluation.revision_number.asc()
            )
        )

        return list(self.db.scalars(stmt).all())

    def create_evaluation(
        self,
        evaluation_data: dict,
    ) -> SpokenEnglishEvaluation:

        evaluation = SpokenEnglishEvaluation(**evaluation_data)

        self.db.add(evaluation)
        self.db.flush()
        self.db.refresh(evaluation)

        return evaluation
