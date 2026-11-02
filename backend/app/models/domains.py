
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.db.base import Base


class Domain(Base):
    __tablename__ = "domains"

    __table_args__ = (
        # Domain code must be unique within a college.
        UniqueConstraint(
            "college_id",
            "code",
            name="uq_domain_college_code",
        ),

        # Domain name must be unique within a college.
        UniqueConstraint(
            "college_id",
            "name",
            name="uq_domain_college_name",
        ),

        # Required as the referenced key for the composite
        # foreign key in the activities table.
        UniqueConstraint(
            "id",
            "college_id",
            name="uq_domain_id_college",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    college_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "colleges.id",
            ondelete="RESTRICT",
        ),
        nullable=False,
        index=True,
    )

    code: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default="true",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    # Relationship with College.
    college: Mapped["College"] = relationship()

    # One domain can be associated with multiple activities.
    activities: Mapped[list["Activity"]] = relationship(
        back_populates="domain",
    )

