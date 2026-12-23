"""
Every rule of the basic edition: that it speaks when it should, and
stays quiet when it should not. The cable rules have their own file,
test_cabling.py, copied from the full edition unchanged.
"""

from app.models.topology import (
    Device,
    Interface,
    Link,
    LinkMedium,
    LoopbackConfig,
    PortType,
    Project,
    Vendor,
)
from app.services import port_naming, validator


def port(name: str, **fields) -> Interface:
    return Interface(name=name, **fields)


def router(id_: str, hostname: str, *ports: Interface, **fields) -> Device:
    return Device(id=id_, hostname=hostname, role="router", vendor="cisco_ios",
                  interfaces=list(ports), **fields)


def cabled(a: Device, b: Device, medium: LinkMedium = LinkMedium.CROSSOVER) -> Project:
    """Two devices joined by one cable between their first ports."""
    return Project(id="p", name="test", devices=[a, b], links=[
        Link(id="l1", device_a=a.id, interface_a=a.interfaces[0].name,
             device_b=b.id, interface_b=b.interfaces[0].name, medium=medium)])


def rule(project: Project, name: str) -> list[dict]:
    return [f for f in validator.validate(project) if f["rule"] == name]


def clean_pair() -> Project:
    return cabled(router("a", "R1", port("GigabitEthernet0/0", ip_address="10.0.0.1/30")),
                  router("b", "R2", port("GigabitEthernet0/0", ip_address="10.0.0.2/30")))


# ------------------------------------------------------------------ devices

def test_a_clean_design_has_nothing_to_say():
    assert validator.validate(clean_pair()) == []


def test_two_devices_with_one_hostname():
    project = clean_pair()
    project.devices[1].hostname = "R1"
    assert len(rule(project, "duplicate-hostname")) == 1


def test_a_port_named_for_another_dialect():
    project = clean_pair()
    project.devices[0].vendor = Vendor.JUNIPER_JUNOS
    findings = rule(project, "port-name-wrong-dialect")
    assert len(findings) == 1
    assert "ge-0/0/0" in findings[0]["message"]


def test_abbreviated_names_and_pc_ports_are_accepted():
    pc = Device(id="pc", hostname="PC1", role="endpoint", vendor="cisco_ios",
                interfaces=[port("eth0")])
    project = cabled(router("a", "R1", port("Gi0/0")), pc,
                     medium=LinkMedium.STRAIGHT_THROUGH)
    assert rule(project, "port-name-wrong-dialect") == []


def test_every_name_the_canvas_can_produce_is_one_the_rule_accepts():
    """The templates name the ports; the rule judges them. They must agree."""
    for vendor in Vendor:
        for port_type, template in port_naming.free_form_templates(vendor).items():
            name = template.replace("{n}", "3")
            assert port_naming.looks_valid(name, vendor), (vendor, port_type, name)


# ---------------------------------------------------------------- addressing

def test_one_address_on_two_ports():
    project = clean_pair()
    project.devices[1].interfaces[0].ip_address = "10.0.0.1/30"
    findings = rule(project, "duplicate-ip")
    assert len(findings) == 1 and findings[0]["severity"] == "error"


def test_an_address_that_cannot_be_read():
    project = clean_pair()
    project.devices[0].interfaces[0].ip_address = "10.0.0.300/30"
    assert len(rule(project, "invalid-ip")) == 1


def test_a_v4_address_in_a_v6_field_and_a_bad_v6_next_hop():
    project = clean_pair()
    project.devices[0].interfaces[0].ipv6_address = "10.9.9.9/24"
    project.devices[0].default_route_v6 = "not an address"
    messages = [f["message"] for f in rule(project, "ipv6-wrong-family")]
    assert len(messages) == 2
    assert any("is an IPv4 address" in m for m in messages)
    assert any("cannot be read" in m for m in messages)


def test_a_cable_dual_stacked_at_one_end():
    project = clean_pair()
    project.devices[0].interfaces[0].ipv6_address = "2001:db8::1/64"
    findings = rule(project, "ipv6-one-sided-link")
    assert len(findings) == 1 and findings[0]["link_id"] == "l1"
    project.devices[1].interfaces[0].ipv6_address = "2001:db8::2/64"
    assert rule(project, "ipv6-one-sided-link") == []


# ----------------------------------------------------------------- loopbacks

def test_a_loopback_with_no_address():
    project = clean_pair()
    project.devices[0].loopbacks = [LoopbackConfig(id=0)]
    assert len(rule(project, "loopback-without-address")) == 1


def test_a_loopback_that_is_not_a_host_route():
    project = clean_pair()
    project.devices[0].loopbacks = [LoopbackConfig(id=0, ip_address="10.255.0.1/24"),
                                    LoopbackConfig(id=1, ip_address="10.255.0.2/32",
                                                   ipv6_address="2001:db8::9/64")]
    messages = [f["message"] for f in rule(project, "loopback-not-host-route")]
    assert len(messages) == 2
    assert any("/32" in m for m in messages) and any("/128" in m for m in messages)


# -------------------------------------------------------------- cable reach

def test_a_cable_to_a_port_that_is_gone():
    project = clean_pair()
    project.devices[1].interfaces[0].name = "GigabitEthernet0/9"
    assert len(rule(project, "dangling-link")) == 1


def test_a_port_holding_two_cables():
    project = clean_pair()
    project.links.append(project.links[0].model_copy(update={"id": "l2"}))
    # Both ends of the copy land on a port that is already taken
    assert len(rule(project, "interface-reused")) == 2


def test_a_device_with_no_cable():
    project = clean_pair()
    project.devices.append(router("c", "R3", port("GigabitEthernet0/0")))
    findings = rule(project, "unconnected-device")
    assert [f["device_id"] for f in findings] == ["c"]


def test_speed_mismatch_on_one_cable():
    project = clean_pair()
    project.devices[1].interfaces[0].port_type = PortType.FE
    assert len(rule(project, "port-speed-mismatch")) == 1


# ------------------------------------------------------------------ roll call

def test_every_registered_rule_is_covered_here_or_in_test_cabling():
    """If a rule is added without a test, this fails and says which."""
    covered = {
        "check_duplicate_hostnames",
        "check_port_naming",
        "check_link_consistency",
        "check_interface_single_link",
        "check_unconnected_devices",
        "check_link_medium",       # test_cabling.py
        "check_crossover",         # test_cabling.py
        "check_port_speed_mismatch",
        "check_ip_overlaps",
        "check_ipv6",
        "check_loopbacks",
    }
    registered = {r.__name__ for r in validator.RULES}
    assert registered == covered, f"untested: {registered - covered}, gone: {covered - registered}"
