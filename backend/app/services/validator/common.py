"""
What the rules share: the shape of a finding, and a few ways of reading
the model that more than one rule module needs.

Nothing in this module reports anything.
"""

import ipaddress

from app.models.topology import Interface, LoopbackConfig, Project


def _finding(
    severity: str,
    rule: str,
    message: str,
    device_id: str | None = None,
    link_id: str | None = None,
) -> dict:
    """
    Uniform finding structure used by every rule.

    `link_id` is what lets the UI highlight the cable a finding is about.
    A message that says two ends disagree, without showing which cable,
    leaves the user to find it by reading hostnames off the diagram.
    """
    return {
        "severity": severity,
        "rule": rule,
        "message": message,
        "device_id": device_id,
        "link_id": link_id,
    }


def _parsable(cidr: str | None) -> bool:
    """True when an address string can be read; invalid ones are another rule's job."""
    if not cidr:
        return False
    try:
        ipaddress.ip_interface(cidr)
        return True
    except ValueError:
        return False


def _address_holders(device) -> list:
    """Everything on a device that can carry an address of either family."""
    return [*device.interfaces, *device.loopbacks]


def _link_endpoints(project: Project):
    """Yield (link, device_a, iface_a, device_b, iface_b) for whole links.

    Links with a missing device or interface are skipped: those are
    already reported by check_link_consistency, and repeating them in
    every other rule would just bury the real finding.
    """
    by_id = {d.id: d for d in project.devices}
    for link in project.links:
        dev_a, dev_b = by_id.get(link.device_a), by_id.get(link.device_b)
        if not dev_a or not dev_b:
            continue
        iface_a = next((i for i in dev_a.interfaces if i.name == link.interface_a), None)
        iface_b = next((i for i in dev_b.interfaces if i.name == link.interface_b), None)
        if not iface_a or not iface_b:
            continue
        yield link, dev_a, iface_a, dev_b, iface_b


def _holder_name(holder) -> str:
    """
    What to call an address holder in a message: a port by its name, a
    loopback by its number.

    Decided by what the holder IS, and never by which of its fields
    happen to be filled in, and it does not raise whatever it is handed:
    it is asked for one phrase of one message, and that is the most it
    may cost.
    """
    if isinstance(holder, Interface):
        return holder.name if (holder.name or "").strip() else "(unnamed port)"
    if isinstance(holder, LoopbackConfig):
        return f"loopback {holder.id}"
    return "an interface"
