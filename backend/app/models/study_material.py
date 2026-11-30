
import uuid

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


# Connects study materials with one or more batches.
study_material_batches = Table(
    "study_material_batches",
    Base.metadata,
    Column(
        "material_id",
        UUID(as_uuid=True),
        ForeignKey("study_materials.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "batch_id",
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class StudyMaterial(Base):
    """Study material uploaded by faculty or administration."""

    __tablename__ = "study_materials"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    subject = Column(String(150), nullable=True, index=True)
    topic = Column(String(200), nullable=True)

    category = Column(
        String(40),
        nullable=False,
        default="NOTES",
        index=True,
    )

    status = Column(
        String(20),
        nullable=False,
        default="DRAFT",
        index=True,
    )

    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(
        String(255),
        nullable=False,
        unique=True,
    )

    storage_path = Column(Text, nullable=False)
    content_type = Column(String(150), nullable=True)
    file_extension = Column(String(15), nullable=False)
    file_size = Column(Integer, nullable=False)

    download_count = Column(
        Integer,
        nullable=False,
        default=0,
    )

    uploaded_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    published_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    uploader = relationship("User")

    batches = relationship(
        "Batch",
        secondary=study_material_batches,
    )
