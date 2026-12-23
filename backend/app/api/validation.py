"""Validation API -- runs the design checks on a stored project."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.loading import load_project
from app.database import get_db
from app.services import validator

router = APIRouter()


@router.post("/{project_id}")
def validate_project(project_id: str, db: Session = Depends(get_db)) -> list[dict]:
    """
    Run every check on the stored project and return the findings.

    The stored project, not one sent with the request: the canvas saves
    first, so what is checked is what was saved.
    """
    return validator.validate(load_project(db, project_id))
