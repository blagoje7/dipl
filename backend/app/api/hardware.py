"""
Port naming API -- how each dialect spells a device's ports.

"""

from fastapi import APIRouter
from pydantic import BaseModel

from app.models.topology import PortType, Vendor
from app.services import port_naming

router = APIRouter()


class PortNaming(BaseModel):
    """How one dialect spells the nth built-in port of each kind."""

    vendor: Vendor
    scheme: str
    description: str
    # Templates with `{n}` where the port number goes, e.g.
    # {"ge": "ge-0/0/{n}"}. The caller substitutes the number; it does
    # not need to know anything else about the dialect.
    templates: dict[PortType, str]


@router.get("/naming")
def port_naming_tables() -> list[PortNaming]:
    """
    Port-name templates for every dialect.

    The canvas lets a device be created and its dialect changed afterwards.
    """
    tables = []
    for vendor in Vendor:
        chosen = port_naming.SCHEMES[port_naming.FREE_FORM_SCHEME[vendor]]
        tables.append(
            PortNaming(
                vendor=vendor,
                scheme=chosen.id,
                description=chosen.description,
                templates=port_naming.free_form_templates(vendor),
            )
        )
    return tables
