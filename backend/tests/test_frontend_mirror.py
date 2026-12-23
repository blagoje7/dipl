"""
The canvas keeps its own copy of two tables, so it can refuse a cable
before it is drawn instead of after a save. A copy can drift; this
holds it to the original.
"""

import pathlib
import re

from app.models.topology import MEDIUM_PORT_TYPES, PortType

DEVICES_TS = pathlib.Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "devices.ts"


def _block(source: str, name: str) -> str:
    """The object literal assigned to `name`, braces included."""
    start = source.index(f"export const {name}")
    open_at = source.index("= {", start) + 2
    depth = 0
    for at in range(open_at, len(source)):
        depth += {"{": 1, "}": -1}.get(source[at], 0)
        if depth == 0:
            return source[open_at:at + 1]
    raise AssertionError(f"{name} is not closed")


def test_the_canvas_knows_which_cable_fits_which_port():
    meta = _block(DEVICES_TS.read_text(encoding="utf-8"), "MEDIUM_META")
    canvas = {
        medium: set(re.findall(r'"(\w+)"', ports))
        for medium, ports in re.findall(r"(\w+): \{[^{}]*?ports: \[([^\]]*)\]", meta)
    }
    backend = {m.value: {p.value for p in ports} for m, ports in MEDIUM_PORT_TYPES.items()}
    assert canvas == backend


def test_the_canvas_knows_every_port_type():
    meta = _block(DEVICES_TS.read_text(encoding="utf-8"), "PORT_TYPES")
    assert set(re.findall(r"^\s{2}(\w+): \{", meta, re.M)) == {p.value for p in PortType}
