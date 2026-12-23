"""
Topology API -- managing projects (designed networks).

The frontend canvas loads a project, edits it locally and saves the
whole topology model back through these endpoints. The topology is
persisted as a JSON document (see app/models/orm.py).
"""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session

from app.api.loading import load_record
from app.database import get_db
from app.models.orm import ProjectRecord, as_utc
from app.models.topology import Project

router = APIRouter()

# Identifies an exported project file. The same identifier as the full
# edition's, because the document is the same: a project exported here
# imports there unchanged.
EXPORT_SCHEMA = "netengineer.project/1"

# How many unknown settings an import refusal names before it stops.
_NAMED_AT_MOST = 6


class ProjectCreate(BaseModel):
    """Payload for creating a new (empty) project."""

    name: str
    description: str | None = None


class ProjectExport(BaseModel):
    """A project as a file: the design plus what produced it."""

    schema_: str = EXPORT_SCHEMA
    exported_at: str
    project: Project

    model_config = {"populate_by_name": True}

    def model_dump(self, **kwargs):  # noqa: D102
        data = super().model_dump(**kwargs)
        # "schema" is a reserved name on BaseModel, so the field is
        # schema_ internally and renamed on the way out.
        data["schema"] = data.pop("schema_", EXPORT_SCHEMA)
        return data


class ProjectSummary(BaseModel):
    """Lightweight project info for the project list page."""

    id: str
    name: str
    description: str | None
    device_count: int
    updated_at: str


def _store(db: Session, project: Project) -> Project:
    """Write a new project row and return the project as stored."""
    db.add(
        ProjectRecord(
            id=project.id,
            name=project.name,
            description=project.description,
            topology=project.model_dump(mode="json"),
        )
    )
    db.commit()
    return project


def _unknown_settings(error: ValidationError) -> list[str]:
    """
    The settings a document has and this edition does not, one entry
    per kind: `devices[].ospf` once, not once per device.
    """
    found: list[str] = []
    for problem in error.errors():
        if problem["type"] != "extra_forbidden":
            continue
        path = ".".join("[]" if isinstance(p, int) else str(p) for p in problem["loc"])
        path = path.replace(".[]", "[]")
        if path not in found:
            found.append(path)
    return found


@router.get("/projects")
def list_projects(db: Session = Depends(get_db)) -> list[ProjectSummary]:
    """Return a summary list of all saved projects."""
    records = db.query(ProjectRecord).order_by(ProjectRecord.updated_at.desc()).all()
    return [
        ProjectSummary(
            id=r.id,
            name=r.name,
            description=r.description,
            device_count=len(r.topology.get("devices", [])),
            updated_at=as_utc(r.updated_at).isoformat(),
        )
        for r in records
    ]


@router.post("/projects", status_code=201)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)) -> Project:
    """Create a new empty project and return its full (empty) topology."""
    project = Project(id=str(uuid.uuid4()), name=payload.name, description=payload.description)
    return _store(db, project)


@router.get("/projects/{project_id}")
def get_project(project_id: str, db: Session = Depends(get_db)) -> Project:
    """Load the full topology model for one project."""
    record = load_record(db, project_id)
    # The stored JSON is validated back into the Pydantic model so the
    # API always returns a well-formed topology
    return Project.model_validate(record.topology)


@router.put("/projects/{project_id}")
def save_project(project_id: str, project: Project, db: Session = Depends(get_db)) -> Project:
    """Save (overwrite) the full topology model of a project."""
    if project.id != project_id:
        raise HTTPException(status_code=400, detail="Project id mismatch between URL and body")
    record = load_record(db, project_id)
    record.name = project.name
    record.description = project.description
    record.topology = project.model_dump(mode="json")
    db.commit()
    return project


@router.get("/projects/{project_id}/export")
def export_project(project_id: str, db: Session = Depends(get_db)) -> dict:
    """
    The whole design as one JSON document, for keeping or moving.

    The Project model verbatim: importing an export gives back what was
    exported, annotations and canvas positions included.
    """
    record = load_record(db, project_id)
    return ProjectExport(
        exported_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        project=Project.model_validate(record.topology),
    ).model_dump(mode="json")


@router.post("/projects/import", status_code=201)
def import_project(document: dict, db: Session = Depends(get_db)) -> Project:
    """
    Create a project from an exported document.

    The imported project gets a NEW id: importing twice, or importing an
    export of a project that is still here, makes a copy rather than
    overwriting anything.

    A document from the full edition is refused when it uses settings
    this edition does not have, and the refusal names them. Importing it
    without them would hand back a different network under the same
    name.
    """
    schema = document.get("schema")
    if schema != EXPORT_SCHEMA:
        raise HTTPException(
            status_code=400,
            detail=f"Unrecognised document: expected schema '{EXPORT_SCHEMA}', got {schema!r}",
        )
    if "project" not in document:
        raise HTTPException(status_code=400, detail="Document has no 'project'")

    try:
        imported = Project.model_validate(document["project"])
    except ValidationError as exc:
        unknown = _unknown_settings(exc)
        if unknown:
            named = ", ".join(unknown[:_NAMED_AT_MOST])
            more = f" and {len(unknown) - _NAMED_AT_MOST} more" if len(unknown) > _NAMED_AT_MOST else ""
            raise HTTPException(
                status_code=400,
                detail=(
                    f"This project uses settings the basic edition does not have: "
                    f"{named}{more}. It was probably exported from the full edition; "
                    f"open it there."
                ),
            ) from exc
        raise HTTPException(
            status_code=400, detail=f"Project in the document is not valid: {exc}"
        ) from exc

    imported.id = str(uuid.uuid4())
    return _store(db, imported)


@router.delete("/projects/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)) -> dict:
    """Delete a project and all of its data."""
    record = load_record(db, project_id)
    db.delete(record)
    db.commit()
    return {"deleted": project_id}
