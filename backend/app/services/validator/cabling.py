"""
Cabling rules: what each cable is plugged into, and whether it can be.

A device with no cable at all, a cable that ends at nothing, a port
holding two of them, two ends at different speeds, a medium that does
not fit the socket, and a straight cable where a crossover belongs.
"""

from app.models.topology import (
    MEDIUM_PORT_TYPES,
    PORT_SPEED_MBPS,
    DeviceRole,
    LinkMedium,
    Project,
)
from app.services.validator.common import _finding, _link_endpoints


def check_unconnected_devices(project: Project) -> list[dict]:
    """Warning when a device has no links at all."""
    linked: set[str] = set()
    for link in project.links:
        linked.add(link.device_a)
        linked.add(link.device_b)
    return [
        _finding("warning", "unconnected-device",
                 f"Device '{d.hostname}' has no links", d.id)
        for d in project.devices
        if d.id not in linked
    ]


def check_link_consistency(project: Project) -> list[dict]:
    """Error when a link references a device or interface that doesn't exist."""
    findings: list[dict] = []
    by_id = {d.id: d for d in project.devices}
    for link in project.links:
        for dev_id, iface_name in ((link.device_a, link.interface_a),
                                   (link.device_b, link.interface_b)):
            device = by_id.get(dev_id)
            if device is None:
                findings.append(
                    _finding("error", "dangling-link",
                             f"Link {link.id} references missing device '{dev_id}'",
                             link_id=link.id)
                )
            elif not any(i.name == iface_name for i in device.interfaces):
                findings.append(
                    _finding("error", "dangling-link",
                             f"Link {link.id} references missing interface "
                             f"'{iface_name}' on '{device.hostname}'", dev_id,
                             link_id=link.id)
                )
    return findings


def check_port_speed_mismatch(project: Project) -> list[dict]:
    """
    Warning when a cable connects two ports of different speeds
    (e.g. a 10G SFP+ port linked to a 1G copper port) — the link will
    run at the lower speed or not come up at all, depending on hardware.
    """
    findings: list[dict] = []
    for link, dev_a, iface_a, dev_b, iface_b in _link_endpoints(project):
        speed_a = PORT_SPEED_MBPS[iface_a.port_type]
        speed_b = PORT_SPEED_MBPS[iface_b.port_type]
        if speed_a != speed_b:
            findings.append(
                _finding("warning", "port-speed-mismatch",
                         f"Link speed mismatch: {dev_a.hostname}/{iface_a.name} "
                         f"({speed_a} Mbit) <-> {dev_b.hostname}/{iface_b.name} "
                         f"({speed_b} Mbit)", dev_a.id, link_id=link.id)
            )
    return findings


# Ports on switches are wired MDI-X; ports on everything else are MDI.
# Two ports of the same kind need a crossover cable between them, two of
# different kinds need a straight-through one. This is the rule every
# networking course teaches with the Packet Tracer red-dotted cable.
_MDI_X_ROLES = {DeviceRole.SWITCH, DeviceRole.L3_SWITCH}

# Media that are copper ethernet, and so subject to the MDI/MDI-X rule
_COPPER_ETHERNET = {LinkMedium.STRAIGHT_THROUGH, LinkMedium.CROSSOVER}


def check_link_medium(project: Project) -> list[dict]:
    """
    Error when the chosen cable cannot physically plug into a port:
    fiber into a copper socket, copper into an SFP cage, a serial cable
    into an ethernet port.

    Every medium has an entry in MEDIUM_PORT_TYPES and a test keeps it
    that way, so there is no "medium this rule says nothing about".
    """
    findings: list[dict] = []
    for link, dev_a, iface_a, dev_b, iface_b in _link_endpoints(project):
        allowed = MEDIUM_PORT_TYPES[link.medium]
        for device, iface in ((dev_a, iface_a), (dev_b, iface_b)):
            if iface.port_type not in allowed:
                findings.append(
                    _finding("error", "medium-port-mismatch",
                             f"{link.medium.value.replace('_', ' ')} cable on "
                             f"{device.hostname}/{iface.name}, which is a "
                             f"{iface.port_type.value} port", device.id, link_id=link.id)
                )
    return findings


def check_crossover(project: Project) -> list[dict]:
    """
    Warning when a copper ethernet link uses the wrong cable for the two
    devices it joins (switch to switch wants a crossover, switch to
    router wants a straight-through).

    A WARNING and not an error on purpose: every port made in the last
    fifteen years negotiates MDI/MDI-X by itself, so the wrong cable
    still works in practice. It is flagged because on the kit this tool
    designs for -- and in the exam questions it is meant to teach -- the
    distinction is still very much alive.
    """
    findings: list[dict] = []
    for link, dev_a, _iface_a, dev_b, _iface_b in _link_endpoints(project):
        if link.medium not in _COPPER_ETHERNET:
            continue
        same_kind = (dev_a.role in _MDI_X_ROLES) == (dev_b.role in _MDI_X_ROLES)
        wanted = LinkMedium.CROSSOVER if same_kind else LinkMedium.STRAIGHT_THROUGH
        if link.medium is not wanted:
            findings.append(
                _finding("warning", "cable-type",
                         f"{dev_a.hostname} ({dev_a.role.value}) to {dev_b.hostname} "
                         f"({dev_b.role.value}) normally takes a "
                         f"{wanted.value.replace('_', ' ')} cable, not a "
                         f"{link.medium.value.replace('_', ' ')} one", dev_a.id,
                         link_id=link.id)
            )
    return findings
def check_interface_single_link(project: Project) -> list[dict]:
    """
    Error when the same interface is used by more than one cable.

    One port, one cable: that is what a physical port is. The canvas
    already refuses to offer a port that is taken, so this cannot happen
    by clicking -- but it absolutely can after an import, after a module
    is pulled, or after someone edits the JSON by hand, and those are
    exactly the cases a validator is for.
    """
    findings: list[dict] = []
    by_id = {d.id: d for d in project.devices}
    # (device id, interface name) -> links using it
    usage: dict[tuple[str, str], list[str]] = {}
    for link in project.links:
        for device_id, iface_name in (
            (link.device_a, link.interface_a),
            (link.device_b, link.interface_b),
        ):
            usage.setdefault((device_id, iface_name), []).append(link.id)

    for (device_id, iface_name), link_ids in sorted(usage.items()):
        if len(link_ids) < 2:
            continue
        device = by_id.get(device_id)
        hostname = device.hostname if device else device_id
        findings.append(
            _finding("error", "interface-reused",
                     f"{hostname}/{iface_name} is used by {len(link_ids)} cables "
                     f"({', '.join(sorted(link_ids))}); a port takes one",
                     device_id, link_id=link_ids[0])
        )
    return findings
