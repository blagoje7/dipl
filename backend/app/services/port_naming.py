"""
How each dialect names its ports.

The port name is not a label: in the full edition it ends up in a
generated configuration as an argument to a command, which is why a
Cisco name on a Junos device is a mistake and not a matter of taste.
The basic edition generates nothing, but it draws the same devices,
and a design that names its ports the way the device would is the one
that can later be carried into the full edition unchanged.

Two things live here:

1. `SCHEMES` -- how each dialect builds a port name, used to name the
   ports of a device and to re-spell them when its dialect changes.
2. `looks_valid` -- whether a name could be a port name in a given
   dialect at all, used by the validator on hand-entered names.

The second is deliberately looser than the first. A user typing ports by
hand may abbreviate (`Gi0/1` is accepted by IOS) and may be describing a
device that exists only in their head. The validator's job is to catch a
name that is wrong for the *dialect* -- a Cisco name on a Junos device --
not to insist on one spelling.

The full edition has more schemes, one per hardware family of its
catalogue. This edition has no catalogue, so it keeps the one scheme per
dialect a device without a chosen model is named by.
"""

import re

from pydantic import BaseModel

from app.models.topology import PortType, Vendor

# --------------------------------------------------------------------------
# Building names: one scheme per dialect
# --------------------------------------------------------------------------


class NamingScheme(BaseModel):
    """
    How one dialect spells its port names.

    `onboard` and `module` are patterns over `{prefix}`, `{slot}` and
    `{n}`. They are separate because on most platforms a built-in port
    and a port on a card are numbered differently -- an ISR 2911 has
    `GigabitEthernet0/0` on the chassis and `Serial0/1/0` on an HWIC.
    """

    id: str
    description: str
    # The dialect this scheme belongs to. In the full edition a dialect
    # has several schemes, one per hardware family; here it has one.
    dialect: Vendor
    prefixes: dict[PortType, str]
    onboard: str
    module: str
    # The sub-slot built-in ports sit on, where the family uses one.
    onboard_slot: str = "0"

    def name(
        self,
        port_type: PortType,
        number: int,
        slot: str | None = None,
        on_module: bool = False,
    ) -> str:
        """
        One port's name.

        `on_module` picks the pattern rather than the presence of a
        slot, because a built-in port can also sit on a sub-slot: an
        EX2300's uplinks are `xe-0/1/0` while still being part of the
        chassis.
        """
        pattern = self.module if on_module else self.onboard
        return pattern.format(
            prefix=self.prefixes[port_type],
            slot=slot if slot is not None else self.onboard_slot,
            n=number,
        )


# Cisco spells every speed as a word, and the same words across its
# platforms -- what differs between families is the depth of the
# numbering, not the prefix.
_CISCO_PREFIXES = {
    PortType.FE: "FastEthernet",
    PortType.GE: "GigabitEthernet",
    PortType.SFP: "GigabitEthernet",  # a 1G optic is still a Gi port
    PortType.SFP_PLUS: "TenGigabitEthernet",
    PortType.QSFP: "FortyGigabitEthernet",
    PortType.SERIAL: "Serial",
}

_HUAWEI_PREFIXES = {
    PortType.FE: "Ethernet",
    PortType.GE: "GigabitEthernet",
    PortType.SFP: "GigabitEthernet",
    PortType.SFP_PLUS: "XGigabitEthernet",
    PortType.QSFP: "40GE",
    PortType.SERIAL: "Serial",
}

# Junos names a port after its medium and speed, in lower case, and the
# number always carries all three levels: fpc/pic/port.
_JUNIPER_PREFIXES = {
    PortType.FE: "fe-",
    PortType.GE: "ge-",
    PortType.SFP: "ge-",
    PortType.SFP_PLUS: "xe-",
    PortType.QSFP: "et-",
    PortType.SERIAL: "se-",
}


SCHEMES: dict[str, NamingScheme] = {
    "cisco_catalyst_fixed": NamingScheme(
        id="cisco_catalyst_fixed",
        dialect=Vendor.CISCO_IOS,
        description="Non-stacking Catalyst (2960): FastEthernet0/1",
        prefixes=_CISCO_PREFIXES,
        onboard="{prefix}0/{n}",
        module="{prefix}0/{slot}/{n}",
    ),
    "huawei_vrp": NamingScheme(
        id="huawei_vrp",
        dialect=Vendor.HUAWEI_VRP,
        description="Huawei VRP: GigabitEthernet0/0/1 (chassis/slot/port)",
        prefixes=_HUAWEI_PREFIXES,
        onboard="{prefix}0/{slot}/{n}",
        module="{prefix}0/{slot}/{n}",
    ),
    "juniper_junos": NamingScheme(
        id="juniper_junos",
        dialect=Vendor.JUNIPER_JUNOS,
        description="Junos: ge-0/0/0 (medium-fpc/pic/port)",
        prefixes=_JUNIPER_PREFIXES,
        onboard="{prefix}0/{slot}/{n}",
        module="{prefix}0/{slot}/{n}",
    ),
}


# The scheme each dialect's devices are named by. The same as the full
# edition uses for a device without a chosen model, so a project carried
# over keeps its port names.
FREE_FORM_SCHEME: dict[Vendor, str] = {
    Vendor.CISCO_IOS: "cisco_catalyst_fixed",
    Vendor.HUAWEI_VRP: "huawei_vrp",
    Vendor.JUNIPER_JUNOS: "juniper_junos",
}


def free_form_templates(vendor: Vendor) -> dict[PortType, str]:
    """
    How this dialect spells the nth built-in port of each kind, as a
    template with `{n}` where the number goes.

    This exists so the interface can name a port without knowing how
    any dialect spells anything. The canvas used to carry its own table
    of prefixes and it was Cisco's, which is why a device switched to
    Junos kept ports called `GigabitEthernet0/1` -- a name Junos does
    not have, and one the validator correctly refused. Serving the
    templates from here means there is one table, and the test beside
    it checks that every name it can produce is a name `looks_valid`
    accepts for that dialect.
    """
    chosen = SCHEMES[FREE_FORM_SCHEME[vendor]]
    return {
        port_type: chosen.onboard.format(
            prefix=chosen.prefixes[port_type],
            slot=chosen.onboard_slot,
            n="{n}",
        )
        for port_type in PortType
    }


def scheme(scheme_id: str) -> NamingScheme:
    """The named scheme; raises for an unknown one rather than guessing."""
    if scheme_id not in SCHEMES:
        raise KeyError(f"Unknown naming scheme '{scheme_id}'")
    return SCHEMES[scheme_id]


# --------------------------------------------------------------------------
# Checking names: what each dialect could accept
# --------------------------------------------------------------------------

# One pattern set per dialect, covering physical ports and the logical
# interfaces a configuration refers to. Abbreviations are allowed where
# the CLI allows them: `Gi0/1` is as valid an input to IOS as
# `GigabitEthernet0/1`, and refusing it would be the tool being stricter
# than the device.
_PATTERNS: dict[Vendor, list[re.Pattern]] = {
    Vendor.CISCO_IOS: [
        # Physical: a speed word (or its abbreviation) plus 1-4 numbers
        # IOS names a port after its speed, written out. The list is
        # long because Cisco has added a word per speed for thirty
        # years, and short names (`Gi0/1`) are what people actually
        # type -- the CLI accepts them, so this must too.
        re.compile(
            r"^("
            r"(Fast|Gigabit|TwoGigabit|TwoPointFiveGigabit|FiveGigabit|"
            r"TenGigabit|TwentyFiveGigabit|FortyGigabit|HundredGigabit|"
            r"AppGigabit|Multigigabit)?Ethernet"
            r"|(Two|Five|Ten|TwentyFive|Forty|Fifty|Hundred|TwoHundred|"
            r"FourHundred)GigE"
            r"|(Fa|Gi|Te|Twe|Fo|Hu|Fi|Two|Ap|Mu|Eth?)"
            r")"
            r"\d+(/\d+){0,3}(\.\d+)?$",
            re.IGNORECASE,
        ),
        re.compile(r"^Se(rial)?\d+(/\d+){0,3}(:\d+)?$", re.IGNORECASE),
        re.compile(r"^(Lo(opback)?|Tu(nnel)?|Vl(an)?|Po(rt-channel)?|"
                   r"BVI|Dialer|Virtual-Template)\d+(\.\d+)?$", re.IGNORECASE),
        re.compile(r"^(Mgmt|Management)\d+(/\d+){0,2}$", re.IGNORECASE),
    ],
    Vendor.HUAWEI_VRP: [
        re.compile(
            r"^(Ethernet|GigabitEthernet|XGigabitEthernet|GE|XGE|FE|MultiGE|"
            r"10GE|25GE|40GE|100GE|MEth)"
            r"\d+(/\d+){0,3}(\.\d+)?$",
            re.IGNORECASE,
        ),
        re.compile(r"^Serial\d+(/\d+){0,3}(:\d+)?$", re.IGNORECASE),
        re.compile(r"^(LoopBack|Tunnel|Vlanif|Eth-Trunk|NULL|Virtual-Template)"
                   r"\d+(\.\d+)?$", re.IGNORECASE),
    ],
    Vendor.JUNIPER_JUNOS: [
        # Physical: medium prefix, then fpc/pic/port, optionally a unit
        re.compile(r"^(fe|ge|xe|et|mge|xle|so|se|at|ds)-\d+/\d+/\d+(:\d+)?(\.\d+)?$"),
        re.compile(r"^(ae|lo|irb|vlan|st|gr|ip|vt|lt)\d*(\.\d+)?$"),
        re.compile(r"^(fxp|em|me)\d+(\.\d+)?$"),
    ],
}


def looks_valid(name: str, vendor: Vendor) -> bool:
    """
    Whether `name` could be an interface name in this dialect.

    Deliberately permissive: it answers "could a device of this kind
    have a port called that", not "does this exact device have it". A
    name that fails this is wrong for the dialect however the design is
    read -- `GigabitEthernet0/1` on a Junos box is not a typo, it is a
    command that will be rejected.
    """
    return any(pattern.match(name) for pattern in _PATTERNS.get(vendor, []))


def example_name(vendor: Vendor) -> str:
    """A correct name for this dialect, to show in a message."""
    return {
        Vendor.CISCO_IOS: "GigabitEthernet0/1",
        Vendor.HUAWEI_VRP: "GigabitEthernet0/0/1",
        Vendor.JUNIPER_JUNOS: "ge-0/0/0",
    }[vendor]
