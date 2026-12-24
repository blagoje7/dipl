"""
Design validator -- checks on the topology model.

Each rule is a small function that takes a Project and returns a list
of findings; `common._finding` is the one place that says what a
finding looks like. The rules live in one module per domain -- cabling,
addressing, devices -- and this module is only the registry: the order
they run in, and the loop that runs them.

The rules are the full edition's own, for the parts of the model this
edition has. New rules are added by writing a function in the module of
its domain and appending it to RULES.
"""

from app.models.topology import Project
from app.services.validator.addressing import check_ip_overlaps, check_ipv6, check_loopbacks
from app.services.validator.cabling import (
    check_crossover,
    check_interface_single_link,
    check_link_consistency,
    check_link_medium,
    check_port_speed_mismatch,
    check_unconnected_devices,
)
from app.services.validator.common import _finding
from app.services.validator.devices import check_duplicate_hostnames, check_port_naming

# Registry of all rules, run in this order.
RULES = [
    check_duplicate_hostnames,
    check_port_naming,
    check_link_consistency,
    check_interface_single_link,
    check_unconnected_devices,
    check_link_medium,
    check_crossover,
    check_port_speed_mismatch,
    check_ip_overlaps,
    check_ipv6,
    check_loopbacks,
]


def validate(project: Project) -> list[dict]:
    """Run every registered rule and return all findings combined."""
    findings: list[dict] = []
    for rule in RULES:
        try:
            findings.extend(rule(project))
        except Exception as exc:  # one broken rule must not stop the rest
            findings.append(
                _finding("warning", "rule-crashed",
                         f"Rule {rule.__name__} failed to run: {exc}")
            )
    return findings
