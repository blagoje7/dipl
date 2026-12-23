"""
Reading a project out of the database for an endpoint.

Six routers each carried their own copy of the same four lines -- fetch
the row, 404 if it is not there, validate the JSON into a Project --
under five different names. They agreed with each other, which is the
only reason nobody noticed; the first one to change its wording or its
status code would have made the API answer the same mistake two ways.

Two functions, because the callers want two things: most need the
design, and the ones that write need the row it lives in as well.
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
