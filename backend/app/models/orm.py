"""
ORM models (SQLAlchemy) -- how projects are stored in SQLite.

The topology itself (devices, links, annotations) is stored as one JSON
document per project. 
"""

from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    """Timezone-aware UTC timestamp (datetime.utcnow is deprecated)."""
    return datetime.now(timezone.utc)


def as_utc(value: datetime) -> datetime:
    """
    Re-attach UTC to a timestamp read back from the database.

    """
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


class ProjectRecord(Base):
    """One designed network, with its full topology as a JSON document."""

    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str | None] = mapped_column(String, nullable=True)
    topology: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
