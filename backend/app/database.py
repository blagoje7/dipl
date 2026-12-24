"""
Database setup (SQLAlchemy + SQLite).

Provides the engine, session factory and the declarative base that all ORM models inherit from. 
The topology itself is stored as a JSON document; 
relational tables hold projects and metadata.
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import DATABASE_URL

# check_same_thread=False is required for SQLite + FastAPI (multiple threads)
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base class for all ORM models."""


def get_db():
    """FastAPI dependency that yields a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create all tables. Called once on application startup."""
    # Import models so they are registered on the Base metadata
    from app.models import orm  # noqa: F401  (import for side effect)

    Base.metadata.create_all(bind=engine)
