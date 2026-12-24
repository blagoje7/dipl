"""
Cable medium rules.

Two separate questions, deliberately graded differently:

  - can this cable physically plug into these ports?  -> error
  - is it the cable a network engineer would reach for? -> warning

The second is a warning because auto-MDI-X means the "wrong" copper
cable works anyway on modern hardware. It is still reported, because
knowing which one is correct is the point of the exercise.
"""

from app.models.topology import (
    MEDIUM_PORT_TYPES,
    Device,
    Interface,
    Link,
    LinkMedium,
    PortType,
    Project,
)
from app.services import validator


def two_devices(role_a: str, role_b: str, port_a: PortType, port_b: PortType) -> Project:
    """A project holding exactly one cable, so a rule has one thing to say."""
    return Project(
        id="p",
        name="cable test",
        devices=[
            Device(id="a", hostname="A", role=role_a, vendor="cisco_ios",
                   interfaces=[Interface(name="Port0", port_type=port_a)]),
            Device(id="b", hostname="B", role=role_b, vendor="cisco_ios",
                   interfaces=[Interface(name="Port0", port_type=port_b)]),
        ],
        links=[Link(id="l1", device_a="a", interface_a="Port0",
                    device_b="b", interface_b="Port0")],
    )


def rules_of(project: Project, rule: str) -> list[dict]:
    return [f for f in validator.validate(project) if f["rule"] == rule]


# ------------------------------------------------- medium vs port type

def test_fiber_into_a_copper_port_is_an_error():
    project = two_devices("switch", "switch", PortType.GE, PortType.GE)
    project.links[0].medium = LinkMedium.FIBER
    findings = rules_of(project, "medium-port-mismatch")
    # Both ends are copper, so both ends are wrong
    assert len(findings) == 2
    assert all(f["severity"] == "error" for f in findings)
    assert "ge port" in findings[0]["message"]


def test_copper_into_an_sfp_cage_is_an_error():
    project = two_devices("switch", "switch", PortType.SFP_PLUS, PortType.SFP_PLUS)
    project.links[0].medium = LinkMedium.CROSSOVER
    assert len(rules_of(project, "medium-port-mismatch")) == 2


def test_only_the_offending_end_is_reported():
    """One fiber port and one copper port, with a fiber cable."""
    project = two_devices("switch", "router", PortType.SFP, PortType.GE)
    project.links[0].medium = LinkMedium.FIBER
    findings = rules_of(project, "medium-port-mismatch")
    assert len(findings) == 1
    assert "B/Port0" in findings[0]["message"]


def test_fiber_between_two_sfp_ports_is_fine():
    project = two_devices("switch", "switch", PortType.SFP, PortType.SFP)
    project.links[0].medium = LinkMedium.FIBER
    assert rules_of(project, "medium-port-mismatch") == []


def test_serial_cable_needs_serial_ports():
    good = two_devices("router", "router", PortType.SERIAL, PortType.SERIAL)
    good.links[0].medium = LinkMedium.SERIAL
    assert rules_of(good, "medium-port-mismatch") == []

    bad = two_devices("router", "router", PortType.GE, PortType.GE)
    bad.links[0].medium = LinkMedium.SERIAL
    assert len(rules_of(bad, "medium-port-mismatch")) == 2


def test_every_medium_can_be_checked_against_a_port():
    """
    The roll call that replaced coax. A medium with no entry here is a
    cable the user can draw and the tool can say nothing about -- which
    is how coax sat in the model for a while: picked in the interface,
    silently exempt from the one rule that would have judged it.
    """
    assert set(MEDIUM_PORT_TYPES) == set(LinkMedium)


# ----------------------------------------------------- MDI / MDI-X rule

def old_pair(role_a: str, role_b: str) -> Project:
    """Two devices without auto-MDIX, joined by one copper cable."""
    project = two_devices(role_a, role_b, PortType.GE, PortType.GE)
    for device in project.devices:
        device.auto_mdix = False
    return project


def test_auto_mdix_on_either_end_takes_any_copper_cable():
    project = two_devices("switch", "switch", PortType.GE, PortType.GE)
    project.links[0].medium = LinkMedium.STRAIGHT_THROUGH
    assert rules_of(project, "cable-type") == []

    project.devices[0].auto_mdix = False
    assert rules_of(project, "cable-type") == []

    project.devices[1].auto_mdix = False
    assert len(rules_of(project, "cable-type")) == 1


def test_switch_to_switch_wants_a_crossover():
    project = old_pair("switch", "switch")
    project.links[0].medium = LinkMedium.STRAIGHT_THROUGH
    findings = rules_of(project, "cable-type")
    assert len(findings) == 1
    assert findings[0]["severity"] == "warning"
    assert "crossover" in findings[0]["message"]


def test_router_to_switch_wants_a_straight_through():
    project = old_pair("router", "switch")
    project.links[0].medium = LinkMedium.STRAIGHT_THROUGH
    assert rules_of(project, "cable-type") == []

    project.links[0].medium = LinkMedium.CROSSOVER
    findings = rules_of(project, "cable-type")
    assert len(findings) == 1
    assert "straight through" in findings[0]["message"]


def test_pc_to_router_wants_a_crossover():
    """Both ends are MDI, so they need the cable to do the crossing."""
    project = old_pair("endpoint", "router")
    project.links[0].medium = LinkMedium.STRAIGHT_THROUGH
    assert len(rules_of(project, "cable-type")) == 1


def test_l3_switch_counts_as_a_switch():
    """It routes, but its ports are still switch ports."""
    project = old_pair("l3_switch", "router")
    project.links[0].medium = LinkMedium.STRAIGHT_THROUGH
    assert rules_of(project, "cable-type") == []


def test_fiber_and_serial_are_exempt_from_the_crossover_rule():
    """There is no MDI/MDI-X on an optical or serial link."""
    fiber = two_devices("switch", "switch", PortType.SFP, PortType.SFP)
    fiber.links[0].medium = LinkMedium.FIBER
    assert rules_of(fiber, "cable-type") == []

    serial = two_devices("router", "router", PortType.SERIAL, PortType.SERIAL)
    serial.links[0].medium = LinkMedium.SERIAL
    assert rules_of(serial, "cable-type") == []


# ------------------------------------------------------- compatibility

def test_existing_links_default_to_straight_through():
    """Projects saved before this field existed must still load."""
    raw = two_devices("router", "switch", PortType.GE, PortType.GE).model_dump()
    raw["links"][0].pop("medium")
    project = Project.model_validate(raw)
    assert project.links[0].medium is LinkMedium.STRAIGHT_THROUGH
    # ...and that default must not make a previously clean project noisy
    assert rules_of(project, "cable-type") == []
