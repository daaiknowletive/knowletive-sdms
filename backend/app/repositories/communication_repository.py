
from datetime import date
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.identity import User
from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
)
from app.models.communication import (
    CommunicationConversation,
    CommunicationMessage,
    CommunicationParticipantRead,
)


class CommunicationRepository:
    def __init__(self, db: Session):
        self.db = db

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

    def get_student_active_batch(self, student_id: UUID):
        today = date.today()

        enrollment = (
            self.db.query(StudentEnrollment)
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
            .order_by(StudentEnrollment.enrollment_date.desc())
            .first()
        )

        return enrollment.batch_id if enrollment else None

    def student_has_active_enrollment(
        self,
        student_id: UUID,
        batch_id: UUID,
    ) -> bool:
        today = date.today()

        return (
            self.db.query(StudentEnrollment)
            .filter(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.batch_id == batch_id,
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
            .first()
            is not None
        )

    def faculty_can_access_batch(
        self,
        faculty_id: UUID,
        batch_id: UUID,
    ) -> bool:
        today = date.today()

        return (
            self.db.query(FacultyBatchAssignment)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.batch_id == batch_id,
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
            .first()
            is not None
        )

    def get_assigned_faculty(self, batch_id: UUID):
        today = date.today()

        return (
            self.db.query(Faculty)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .filter(
                FacultyBatchAssignment.batch_id == batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                Faculty.is_active.is_(True),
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

    def get_conversation(
        self,
        conversation_id: UUID,
    ):
        return (
            self.db.query(CommunicationConversation)
            .filter(CommunicationConversation.id == conversation_id)
            .first()
        )

    def get_student_conversation(
        self,
        student_id: UUID,
        batch_id: UUID,
    ):
        return (
            self.db.query(CommunicationConversation)
            .filter(
                CommunicationConversation.student_id == student_id,
                CommunicationConversation.batch_id == batch_id,
            )
            .first()
        )

    def create_conversation(
        self,
        conversation: CommunicationConversation,
    ):
        self.db.add(conversation)
        self.db.flush()
        return conversation

    def list_student_conversations(self, student_id: UUID):
        return (
            self.db.query(CommunicationConversation)
            .filter(CommunicationConversation.student_id == student_id)
            .order_by(CommunicationConversation.updated_at.desc())
            .all()
        )

    def list_faculty_conversations(self, faculty_id: UUID):
        today = date.today()

        return (
            self.db.query(CommunicationConversation)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.batch_id
                == CommunicationConversation.batch_id,
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id
                == CommunicationConversation.student_id,
            )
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
                StudentEnrollment.batch_id
                == CommunicationConversation.batch_id,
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
            .distinct()
            .order_by(CommunicationConversation.updated_at.desc())
            .all()
        )
    
    def list_all_conversations(self):
        return (
            self.db.query(CommunicationConversation)
            .order_by(CommunicationConversation.updated_at.desc())
            .all()
        )

    def list_messages(self, conversation_id: UUID):
        return (
            self.db.query(CommunicationMessage)
            .filter(
                CommunicationMessage.conversation_id == conversation_id
            )
            .order_by(CommunicationMessage.created_at.asc())
            .all()
        )

    def add_message(self, message: CommunicationMessage):
        self.db.add(message)
        self.db.flush()
        return message

    def get_participant_read(
        self,
        conversation_id: UUID,
        user_id: UUID,
    ):
        return (
            self.db.query(CommunicationParticipantRead)
            .filter(
                CommunicationParticipantRead.conversation_id
                == conversation_id,
                CommunicationParticipantRead.user_id == user_id,
            )
            .first()
        )

    def add_participant_read(
        self,
        participant: CommunicationParticipantRead,
    ):
        self.db.add(participant)
        self.db.flush()
        return participant

    def unread_count(
        self,
        conversation_id: UUID,
        user_id: UUID,
        last_read_at,
    ) -> int:
        query = self.db.query(func.count(CommunicationMessage.id)).filter(
            CommunicationMessage.conversation_id == conversation_id,
            CommunicationMessage.sender_id != user_id,
        )

        if last_read_at is not None:
            query = query.filter(
                CommunicationMessage.created_at > last_read_at
            )

        return query.scalar() or 0

    def last_message(self, conversation_id: UUID):
        return (
            self.db.query(CommunicationMessage)
            .filter(
                CommunicationMessage.conversation_id == conversation_id
            )
            .order_by(CommunicationMessage.created_at.desc())
            .first()
        )

    def get_faculty_names(self, batch_id: UUID) -> list[str]:
        rows = (
            self.db.query(User.full_name)
            .join(Faculty, Faculty.user_id == User.id)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .filter(
                FacultyBatchAssignment.batch_id == batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                Faculty.is_active.is_(True),
            )
            .order_by(User.full_name)
            .all()
        )

        return [row[0] for row in rows]
