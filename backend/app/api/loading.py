"""
Reading a project out of the database for an endpoint.

"""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.orm import ProjectRecord
from app.models.topology import Project


def load_record(db: Session, project_id: str) -> ProjectRecord:
    """The project's row, or a 404 that names the id that was asked for."""
    record = db.get(ProjectRecord, project_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Project '{project_id}' not found")
    return record


def load_project(db: Session, project_id: str) -> Project:
    """The project as a validated model, or the same 404."""
    return Project.model_validate(load_record(db, project_id).topology)
