"""
The demo project (examples/demo-osnovna-verzija.json).

A demo is only worth showing while it says what it claims to: that it
uses every feature, and that Validate finds the planted mistakes and
nothing else. These tests are those two claims, plus the file being
what tools/build_demo.py writes, so nobody edits one and not the other.
"""

import json
import pathlib
import sys
from collections import Counter

from app.models.topology import DeviceRole, LinkMedium, PortType, Project, Vendor
from app.services import validator

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend" / "tools"))

import build_demo  # noqa: E402

DEMO = ROOT / "examples" / "demo-osnovna-verzija.json"


def demo() -> Project:
    return Project.model_validate(json.loads(DEMO.read_text(encoding="utf-8"))["project"])


def test_the_file_is_what_the_builder_writes():
    assert json.loads(DEMO.read_text(encoding="utf-8")) == build_demo.build()


def test_every_feature_is_used_at_least_once():
    project = demo()
    ports = [p for d in project.devices for p in d.interfaces]
    assert {d.role for d in project.devices} == set(DeviceRole)
    assert {d.vendor for d in project.devices} == set(Vendor)
    assert {p.port_type for p in ports} == set(PortType)
    assert {link.medium for link in project.links} == set(LinkMedium)
    assert any(p.ip_address for p in ports) and any(p.ipv6_address for p in ports)
    assert any(lo.ip_address and lo.ipv6_address for d in project.devices for lo in d.loopbacks)
    assert any(d.default_route and d.default_route_v6 for d in project.devices)
    routes = [r.prefix for d in project.devices for r in d.static_routes]
    assert any(":" in r for r in routes) and any("." in r for r in routes)
    assert any(link.waypoints for link in project.links)
    assert any(not d.auto_mdix for d in project.devices)
    assert {a.kind for a in project.annotations} == {"shape", "note"}

    # A shut port and a device out of service, each with a cable on it,
    # so the canvas has a red end and an amber end to show.
    cabled = {(link.device_a, link.interface_a) for link in project.links} | {
        (link.device_b, link.interface_b) for link in project.links}
    assert any(not p.enabled and (d.id, p.name) in cabled
               for d in project.devices for p in d.interfaces)
    assert any(not d.in_service and any(d.id in (link.device_a, link.device_b)
                                        for link in project.links)
               for d in project.devices)


def test_validate_finds_the_planted_mistakes_and_nothing_else():
    project = demo()
    findings = validator.validate(project)
    assert Counter(f["rule"] for f in findings) == Counter({
        "medium-port-mismatch": 1,
        "cable-type": 1,
        "port-speed-mismatch": 1,
        "duplicate-ip": 1,
        "invalid-ip": 1,
        "ipv6-wrong-family": 1,
        "ipv6-one-sided-link": 1,
        "loopback-without-address": 1,
        "loopback-not-host-route": 1,
        "unconnected-device": 1,
        "duplicate-hostname": 1,
        "port-name-wrong-dialect": 1,
    })
    # Every finding that points somewhere points into the zone of mistakes
    lab = {d.id for d in project.devices if d.id.startswith("lab-")}
    lab_links = {link.id for link in project.links if link.id.startswith("lab-")}
    for finding in findings:
        if finding["link_id"]:
            assert finding["link_id"] in lab_links, finding
        if finding["device_id"]:
            assert finding["device_id"] in lab, finding


def test_the_note_counts_what_validate_reports():
    """The note on the canvas promises a number; keep it true."""
    promised = next(a.text for a in demo().annotations if a.id == "note-mistakes")
    assert f"svih {len(validator.validate(demo()))}" in promised


def test_the_demo_imports_through_the_api(client):
    response = client.post("/api/topology/projects/import",
                           json=json.loads(DEMO.read_text(encoding="utf-8")))
    assert response.status_code == 201
    assert response.json()["name"] == "Demo — osnovna verzija"
