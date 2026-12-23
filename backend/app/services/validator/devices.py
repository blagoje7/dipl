"""Rules about a device as a box: its hostname and the names of its ports."""

from collections import Counter

from app.models.topology import DeviceRole, Project
from app.services import port_naming
from app.services.validator.common import _finding


def check_duplicate_hostnames(project: Project) -> list[dict]:
    """Error when two devices share a hostname."""
    counts = Counter(d.hostname for d in project.devices)
    return [
        _finding("error", "duplicate-hostname", f"Hostname '{name}' is used by {n} devices")
        for name, n in counts.items()
        if n > 1
    ]


def check_port_naming(project: Project) -> list[dict]:
    """
    A port name the device could not possibly have.

    A Cisco name on a Junos device is not a typo: on the real device it
    is a line that would be rejected, and in the full edition it is a
    generated configuration that does not load. The check is on the
    shape of the name, not on whether a particular model has that port,
    and abbreviations the CLI accepts (`Gi0/1`) are accepted too. Servers
    and PCs are skipped: their interface names are drawing labels.
    """
    findings: list[dict] = []
    for device in project.devices:
        if device.role in (DeviceRole.SERVER, DeviceRole.ENDPOINT):
            continue
        example = port_naming.example_name(device.vendor)
        for iface in device.interfaces:
            if not port_naming.looks_valid(iface.name, device.vendor):
                findings.append(
                    _finding("error", "port-name-wrong-dialect",
                             f"{device.hostname} has a port called '{iface.name}', which "
                             f"is not a name {device.vendor.value} uses; a line about it "
                             f"would be rejected. Names there look like '{example}'",
                             device.id)
                )
    return findings
