"""
Addressing rules: addresses that collide, loopbacks that cannot do
their job, and the second address family.
"""

import ipaddress

from app.models.topology import Device, Project
from app.services.validator.common import (
    _address_holders,
    _finding,
    _holder_name,
    _link_endpoints,
    _parsable,
)


def _v6_problem(value: str | None) -> str | None:
    """
    Why an IPv6 field cannot be used, or None when it is fine.

    A v4 address in a v6 field is the mistake worth naming on its own:
    it parses, so no other rule catches it.
    """
    if not value:
        return None
    try:
        parsed = ipaddress.ip_interface(value)
    except ValueError:
        try:
            parsed = ipaddress.ip_network(value, strict=False)
        except ValueError:
            return "cannot be read as an address"
    if parsed.version != 6:
        return "is an IPv4 address"
    return None


def check_ip_overlaps(project: Project) -> list[dict]:
    """
    Error when two port addresses are identical, or when one cannot be
    read at all. (Ports on the same subnet are expected to share it, so
    only exact duplicates are errors.)
    """
    findings: list[dict] = []
    # Both families share one map: a v4 and a v6 address can never
    # collide, so a second map would only be a second place to forget.
    seen: dict[str, str] = {}  # bare IP -> "hostname/iface"
    for device in project.devices:
        for iface in device.interfaces:
            for field in ("ip_address", "ipv6_address"):
                value = getattr(iface, field)
                if not value:
                    continue
                try:
                    ip = str(ipaddress.ip_interface(value).ip)
                except ValueError:
                    findings.append(
                        _finding("error", "invalid-ip",
                                 f"{device.hostname}/{iface.name} has invalid address "
                                 f"'{value}'", device.id)
                    )
                    continue
                where = f"{device.hostname}/{iface.name}"
                if ip in seen:
                    findings.append(
                        _finding("error", "duplicate-ip",
                                 f"IP {ip} assigned to both {seen[ip]} and {where}",
                                 device.id)
                    )
                else:
                    seen[ip] = where
    return findings


def check_loopbacks(project: Project) -> list[dict]:
    """
    Loopbacks, and the two ways one fails to be useful.

    A loopback exists to be an address that cannot go down. Both of the
    findings here are about an interface that would come up cleanly and
    then not do that job: one that has no address at all, and one whose
    address is not a host route.
    """
    findings: list[dict] = []
    for device in project.devices:
        for loopback in device.loopbacks:
            where = f"{device.hostname} Loopback{loopback.id}"

            if not loopback.ip_address and not loopback.ipv6_address:
                findings.append(
                    _finding("warning", "loopback-without-address",
                             f"{where} has no address, so it is an interface that "
                             f"exists and advertises nothing. Give it one", device.id)
                )
                continue

            for value, host_length, family in (
                (loopback.ip_address, 32, "IPv4"),
                (loopback.ipv6_address, 128, "IPv6"),
            ):
                if not _parsable(value):
                    continue
                prefix = ipaddress.ip_interface(value).network.prefixlen
                if prefix != host_length:
                    findings.append(
                        _finding("warning", "loopback-not-host-route",
                                 f"{where} has {value}, a /{prefix} where a loopback "
                                 f"is one address by definition. It works, and it "
                                 f"spends the rest of the block on an interface that "
                                 f"cannot use it — {family} loopbacks are /{host_length}",
                                 device.id)
                    )
    return findings


def check_ipv6(project: Project) -> list[dict]:
    """
    Dual-stack, and the ways a second family quietly does nothing: a
    value in an IPv6 field that is not IPv6, and a cable that is
    dual-stacked at one end only.
    """
    findings: list[dict] = []
    for device in project.devices:
        findings += _wrong_family(device)
    findings += _one_sided_links(project)
    return findings


def _wrong_family(device: Device) -> list[dict]:
    """Values in an IPv6 field that are not IPv6 at all."""
    findings: list[dict] = []
    for holder in _address_holders(device):
        problem = _v6_problem(holder.ipv6_address)
        if problem:
            findings.append(
                _finding("error", "ipv6-wrong-family",
                         f"{device.hostname} has IPv6 address "
                         f"'{holder.ipv6_address}' on "
                         f"{_holder_name(holder)}, which {problem}", device.id)
            )
    problem = _v6_problem(device.default_route_v6)
    if problem:
        findings.append(
            _finding("error", "ipv6-wrong-family",
                     f"{device.hostname} has IPv6 default-route next hop "
                     f"'{device.default_route_v6}', which {problem}", device.id)
        )
    return findings


def _one_sided_links(project: Project) -> list[dict]:
    """One end of a cable dual-stacked and the other not."""
    findings: list[dict] = []
    for link, dev_a, iface_a, dev_b, iface_b in _link_endpoints(project):
        for near, near_dev, far, far_dev in (
            (iface_a, dev_a, iface_b, dev_b),
            (iface_b, dev_b, iface_a, dev_a),
        ):
            # Only interesting between two routed ports: a port with no
            # address in either family says nothing by lacking one.
            if near.ipv6_address and not far.ipv6_address and far.ip_address:
                findings.append(
                    _finding("warning", "ipv6-one-sided-link",
                             f"{near_dev.hostname}/{near.name} has an IPv6 address but "
                             f"{far_dev.hostname}/{far.name} at the other end of the "
                             f"cable has only IPv4, so no IPv6 crosses this link",
                             near_dev.id, link.id)
                )
    return findings
