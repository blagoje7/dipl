"""
Port naming API -- how each dialect spells a device's ports.

The full edition serves its hardware catalogue from this router as
well. The basic edition has no catalogue: a device keeps a free list of
ports, and this is what names them.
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

    The canvas lets a device be created and its dialect changed
    afterwards, and the ports have to be re-spelled when it is: a port
    called `GigabitEthernet0/1` on a Junos device is not a typo, it is a
    name that dialect does not have. All three dialects in one response
    because it is tiny and the caller needs whichever one the user picks
    next, not the current one.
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
