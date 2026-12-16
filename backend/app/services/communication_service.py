
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.communication import (
    CommunicationConversation,
    CommunicationMessage,
    CommunicationParticipantRead,
)
from app.repositories.communication_repository import (
    CommunicationRepository,
)
from app.services.student_notification_service import StudentNotificationService


class CommunicationService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = CommunicationRepository(db)

    @staticmethod
    def _role(user: User) -> str:
        return user.role.code.upper()

    def _get_student(self, user: User):
        if self._role(user) != RoleCode.STUDENT.value:
            raise HTTPException(
                403,
                "Only students can perform this action.",
            )

        student = self.repository.get_student(user.id)

        if student is None or student.status.upper() != "ACTIVE":
            raise HTTPException(
                403,
                "Active student profile not found.",
            )

        return student

    def _get_faculty(self, user: User):
        if self._role(user) != RoleCode.FACULTY.value:
            raise HTTPException(
                403,
                "Only faculty members can perform this action.",
            )

        faculty = self.repository.get_faculty(user.id)

        if faculty is None or not faculty.user.is_active:
            raise HTTPException(
                403,
                "Active faculty profile not found.",
            )

        return faculty

    def _ensure_participants(
        self,
        conversation: CommunicationConversation,
    ):
        participants = [conversation.student.user_id]

        faculty_members = self.repository.get_assigned_faculty(
            conversation.batch_id
        )

        participants.extend(
            faculty.user_id for faculty in faculty_members
        )

        for user_id in set(participants):
            existing = self.repository.get_participant_read(
                conversation.id,
                user_id,
            )

            if existing is None:
                self.repository.add_participant_read(
                    CommunicationParticipantRead(
                        conversation_id=conversation.id,
                        user_id=user_id,
                        last_read_at=None,
                    )
                )

    def _ensure_current_user_read_record(
        self,
        conversation: CommunicationConversation,
        current_user: User,
    ):
        """
        Ensure every user who opens a conversation has an
        independent unread/read tracking record.

        This includes Super Admin users.
        """
        existing = self.repository.get_participant_read(
            conversation.id,
            current_user.id,
        )

        if existing is None:
            self.repository.add_participant_read(
                CommunicationParticipantRead(
                    conversation_id=conversation.id,
                    user_id=current_user.id,
                    last_read_at=None,
                )
            )

    def _get_authorized_conversation(
        self,
        conversation_id: UUID,
        current_user: User,
    ):
        conversation = self.repository.get_conversation(
            conversation_id
        )

        if conversation is None:
            raise HTTPException(
                404,
                "Conversation not found.",
            )

        role = self._role(current_user)

        if role == RoleCode.STUDENT.value:
            student = self._get_student(current_user)

            if conversation.student_id != student.id:
                raise HTTPException(
                    403,
                    "You can only access your own conversations.",
                )

            if not self.repository.student_has_active_enrollment(
                student.id,
                conversation.batch_id,
            ):
                raise HTTPException(
                    403,
                    "You are not actively enrolled in this batch.",
                )

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            if not self.repository.faculty_can_access_batch(
                faculty.id,
                conversation.batch_id,
            ):
                raise HTTPException(
                    403,
                    "This conversation is outside your assigned batches.",
                )

            if not self.repository.student_has_active_enrollment(
                conversation.student_id,
                conversation.batch_id,
            ):
                raise HTTPException(
                    403,
                    "The student is not actively enrolled in this batch.",
                )

        elif role == RoleCode.SUPER_ADMIN.value:
            # Super Admin can access every student conversation.
            if not current_user.is_active:
                raise HTTPException(
                    403,
                    "Inactive Super Admin accounts cannot access communication.",
                )

        else:
            raise HTTPException(
                403,
                "You are not authorized to access communication.",
            )

        self._ensure_participants(conversation)

        self._ensure_current_user_read_record(
            conversation,
            current_user,
        )

        return conversation

    def _message_response(
        self,
        message,
        student_user_id: UUID | None = None,
        student_profile_pic_url: str | None = None,
    ):
        sender = message.sender
        sender_pic = (
            student_profile_pic_url
            if student_user_id is not None and message.sender_id == student_user_id
            else None
        )

        return {
            "id": message.id,
            "conversation_id": message.conversation_id,
            "sender_id": message.sender_id,
            "sender_name": (
                sender.full_name if sender else "Unknown User"
            ),
            "sender_role": (
                sender.role.name
                if sender and sender.role
                else "Unknown Role"
            ),
            "sender_profile_pic_url": sender_pic,
            "message": message.message,
            "created_at": message.created_at,
        }

    def _conversation_response(
        self,
        conversation,
        current_user: User,
        include_messages: bool = False,
    ):
        read_record = self.repository.get_participant_read(
            conversation.id,
            current_user.id,
        )

        last_read_at = (
            read_record.last_read_at if read_record else None
        )

        last_message = self.repository.last_message(
            conversation.id
        )

        student_obj = conversation.student
        student_pic = student_obj.profile_photo_url if student_obj else None
        student_user_id = student_obj.user_id if student_obj else None

        result = {
            "id": conversation.id,
            "student_id": conversation.student_id,
            "student_name": (
                student_obj.user.full_name
                if student_obj and student_obj.user
                else "Unknown Student"
            ),
            "student_profile_pic_url": student_pic,
            "profile_photo_url": student_pic,
            "profile_pic_url": student_pic,
            "batch_id": conversation.batch_id,
            "batch_name": (
                conversation.batch.name
                if conversation.batch
                else "Unknown Batch"
            ),
            "faculty_names": self.repository.get_faculty_names(
                conversation.batch_id
            ),
            "unread_count": self.repository.unread_count(
                conversation.id,
                current_user.id,
                last_read_at,
            ),
            "last_message": (
                last_message.message if last_message else None
            ),
            "last_message_at": (
                last_message.created_at if last_message else None
            ),
            "created_at": conversation.created_at,
        }

        if include_messages:
            result["messages"] = [
                self._message_response(
                    message,
                    student_user_id=student_user_id,
                    student_profile_pic_url=student_pic,
                )
                for message in self.repository.list_messages(
                    conversation.id
                )
            ]

        return result

    def open_student_conversation(self, current_user: User):
        student = self._get_student(current_user)

        batch_id = self.repository.get_student_active_batch(
            student.id
        )

        if batch_id is None:
            raise HTTPException(
                400,
                "You do not have an active batch enrollment.",
            )

        conversation = self.repository.get_student_conversation(
            student.id,
            batch_id,
        )

        if conversation is None:
            conversation = CommunicationConversation(
                student_id=student.id,
                batch_id=batch_id,
            )

            self.repository.create_conversation(conversation)

        self._ensure_participants(conversation)

        self._ensure_current_user_read_record(
            conversation,
            current_user,
        )

        try:
            self.db.commit()
            self.db.refresh(conversation)

            return self._conversation_response(
                conversation,
                current_user,
            )

        except Exception:
            self.db.rollback()
            raise

    def list_conversations(self, current_user: User):
        role = self._role(current_user)

        if role == RoleCode.STUDENT.value:
            student = self._get_student(current_user)

            conversations = (
                self.repository.list_student_conversations(
                    student.id
                )
            )

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            conversations = (
                self.repository.list_faculty_conversations(
                    faculty.id
                )
            )

        elif role == RoleCode.SUPER_ADMIN.value:
            if not current_user.is_active:
                raise HTTPException(
                    403,
                    "Inactive Super Admin accounts cannot access communication.",
                )

            conversations = (
                self.repository.list_all_conversations()
            )

        else:
            raise HTTPException(
                403,
                "Not authorized.",
            )

        try:
            if not conversations:
                return {"items": [], "total": 0}

            conv_ids = [c.id for c in conversations]
            batch_ids = list({c.batch_id for c in conversations})

            faculty_by_batch = (
                self.repository.get_assigned_faculty_users_by_batches(batch_ids)
            )
            existing_reads = (
                self.repository.get_participant_reads_for_conversations(
                    conv_ids
                )
            )

            created_reads = False
            for conversation in conversations:
                expected_user_ids = {
                    conversation.student.user_id,
                    current_user.id,
                    *(uid for uid, _ in faculty_by_batch.get(conversation.batch_id, [])),
                }
                for uid in expected_user_ids:
                    if (conversation.id, uid) not in existing_reads:
                        record = CommunicationParticipantRead(
                            conversation_id=conversation.id,
                            user_id=uid,
                            last_read_at=None,
                        )
                        self.repository.add_participant_read(record)
                        existing_reads[(conversation.id, uid)] = record
                        created_reads = True

            if created_reads:
                self.db.commit()

            last_read_by_conv = {
                c.id: (
                    existing_reads[(c.id, current_user.id)].last_read_at
                    if (c.id, current_user.id) in existing_reads
                    else None
                )
                for c in conversations
            }
            last_messages = self.repository.get_last_messages_map(conv_ids)
            unread_counts = self.repository.get_unread_counts_map(
                conv_ids,
                current_user.id,
                last_read_by_conv,
            )

            result = []
            for conversation in conversations:
                last_msg = last_messages.get(conversation.id)
                student_pic = (
                    conversation.student.profile_photo_url
                    if conversation.student
                    else None
                )
                result.append(
                    {
                        "id": conversation.id,
                        "student_id": conversation.student_id,
                        "student_name": (
                            conversation.student.user.full_name
                            if conversation.student
                            and conversation.student.user
                            else "Unknown Student"
                        ),
                        "student_profile_pic_url": student_pic,
                        "profile_photo_url": student_pic,
                        "profile_pic_url": student_pic,
                        "batch_id": conversation.batch_id,
                        "batch_name": (
                            conversation.batch.name
                            if conversation.batch
                            else "Unknown Batch"
                        ),
                        "faculty_names": [
                            name
                            for _, name in faculty_by_batch.get(
                                conversation.batch_id, []
                            )
                        ],
                        "unread_count": unread_counts.get(conversation.id, 0),
                        "last_message": (
                            last_msg.message if last_msg else None
                        ),
                        "last_message_at": (
                            last_msg.created_at if last_msg else None
                        ),
                        "created_at": conversation.created_at,
                    }
                )

            return {
                "items": result,
                "total": len(result),
            }

        except Exception:
            self.db.rollback()
            raise

    def get_conversation(
        self,
        conversation_id: UUID,
        current_user: User,
    ):
        conversation = self._get_authorized_conversation(
            conversation_id,
            current_user,
        )

        try:
            read_record = self.repository.get_participant_read(
                conversation.id,
                current_user.id,
            )

            if read_record:
                latest_message = self.repository.last_message(
                    conversation.id
                )

                if latest_message:
                    read_record.last_read_at = (
                        latest_message.created_at
                    )

            self.db.commit()

            return self._conversation_response(
                conversation,
                current_user,
                include_messages=True,
            )

        except Exception:
            self.db.rollback()
            raise

    def send_message(
        self,
        conversation_id: UUID,
        message_text: str,
        current_user: User,
    ):
        conversation = self._get_authorized_conversation(
            conversation_id,
            current_user,
        )

        clean_message = message_text.strip()

        if not clean_message:
            raise HTTPException(
                422,
                "Message cannot be empty.",
            )

        try:
            message = CommunicationMessage(
                conversation_id=conversation.id,
                sender_id=current_user.id,
                message=clean_message,
            )

            self.repository.add_message(message)

            self.db.flush()

            conversation.updated_at = message.created_at

            read_record = self.repository.get_participant_read(
                conversation.id,
                current_user.id,
            )

            if read_record:
                read_record.last_read_at = message.created_at

            if self._role(current_user) != RoleCode.STUDENT.value:
                StudentNotificationService.notify_student_ids(
                    self.db,
                    [conversation.student_id],
                    module_slug="faculty-communication",
                    notification_type="MESSAGE",
                    title="New message from Faculty",
                    message=clean_message[:180],
                    reference_id=message.id,
                    reference_type="COMMUNICATION_MESSAGE",
                    exclude_user_id=current_user.id,
                )

            self.db.commit()
            self.db.refresh(message)

            student_obj = conversation.student
            return self._message_response(
                message,
                student_user_id=student_obj.user_id if student_obj else None,
                student_profile_pic_url=student_obj.profile_photo_url if student_obj else None,
            )

        except Exception:
            self.db.rollback()
            raise
