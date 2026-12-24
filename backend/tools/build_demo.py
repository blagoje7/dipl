"""
Build the demo project of the basic edition.

    cd backend
    python tools/build_demo.py      # writes ../examples/demo-osnovna-verzija.json

The demo is a small company network that uses every feature of this
edition at least once -- every device role, all three dialects, every
port type, every cable type, IPv4 and IPv6, loopbacks, default and
static routes, a shut port, a device out of service, a bent cable,
zones and notes -- and beside it a zone of deliberate mistakes, one for
each check that can arise from the canvas.

Validate on the demo reports those mistakes and nothing else.
tests/test_demo.py holds it to that, and to the file being exactly what
this script writes, so a demo that starts reporting something unplanned
or drifts from its builder fails a test instead of misleading whoever
opens it.

The texts on the canvas are in Serbian: they are for the people the
demo is shown to.
"""

import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

from app.models.topology import (  # noqa: E402
    Annotation,
    Device,
    Interface,
    Link,
    LoopbackConfig,
    Point,
    Project,
    StaticRoute,
)

TARGET = pathlib.Path(__file__).resolve().parents[2] / "examples" / "demo-osnovna-verzija.json"

# Fixed, so rebuilding an unchanged demo does not change the file.
EXPORTED_AT = "2026-12-23T00:00:00+00:00"

# The canvas palette (frontend/src/lib/annotations.ts), so the colour
# menu shows the demo's colours as chosen.
BLUE, GREEN, AMBER, RED, PURPLE, SLATE = (
    "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#64748b",
)


def port(name, kind="ge", ip=None, v6=None, *, enabled=True, description=None) -> Interface:
    return Interface(name=name, port_type=kind, ip_address=ip, ipv6_address=v6,
                     enabled=enabled, description=description)


def device(id_, hostname, role, x, y, ports, vendor="cisco_ios", **fields) -> Device:
    return Device(id=id_, hostname=hostname, role=role, vendor=vendor, x=x, y=y,
                  interfaces=ports, **fields)


def loopback(id_, ip=None, v6=None, description=None) -> LoopbackConfig:
    return LoopbackConfig(id=id_, ip_address=ip, ipv6_address=v6, description=description)


def routes(*pairs) -> list[StaticRoute]:
    return [StaticRoute(prefix=prefix, next_hop=hop) for prefix, hop in pairs]


def cable(id_, a, port_a, b, port_b, medium, bends=()) -> Link:
    return Link(id=id_, device_a=a, interface_a=port_a, device_b=b, interface_b=port_b,
                medium=medium, waypoints=[Point(x=x, y=y) for x, y in bends])


def zone(id_, label, color, x, y, width, height) -> Annotation:
    return Annotation(id=id_, kind="shape", label=label, stroke=color, fill=color,
                      fill_opacity=0.12, x=x, y=y, width=width, height=height)


def note(id_, text, color, x, y, width, height) -> Annotation:
    return Annotation(id=id_, kind="note", text=text, stroke=color, fill=color,
                      x=x, y=y, width=width, height=height)


# ------------------------------------------------------------ the network

def network() -> tuple[list[Device], list[Link]]:
    """A company network: provider, edge, core with a server, two floors."""
    devices = [
        # Beside R1 rather than above it: the top left of the canvas is
        # where the toolbar floats, and anything there is hidden under it.
        device("isp-r", "ISP-R", "router", 660, 145, vendor="juniper_junos",
               description="Ruter provajdera", ports=[
                   port("se-0/0/0", "serial", "203.0.113.1/30", "2001:db8:ffff::1/64",
                        description="Prema korisniku (R1)"),
                   port("ge-0/0/0", description="Prema internetu"),
               ],
               loopbacks=[loopback(0, "198.51.100.1/32")],
               static_routes=routes(("192.0.2.0/24", "203.0.113.2"))),
        device("r1", "R1", "router", 400, 145, description="Ivični ruter", ports=[
            port("GigabitEthernet0/0", "ge", "10.0.0.1/30", "2001:db8:0:1::1/64",
                 description="Prema FW1"),
            port("GigabitEthernet0/1"),
            port("Serial0/0", "serial", "203.0.113.2/30", "2001:db8:ffff::2/64",
                 description="WAN prema provajderu"),
        ],
            loopbacks=[loopback(0, "10.255.0.1/32", "2001:db8:255::1/128", "router-id")],
            default_route="203.0.113.1", default_route_v6="2001:db8:ffff::1",
            static_routes=routes(
                ("10.10.0.0/16", "10.0.0.2"),
                ("10.20.0.0/24", "10.0.0.2"),
                ("10.255.0.0/24", "10.0.0.2"),
                ("2001:db8:10::/48", "2001:db8:0:1::2"),
                ("2001:db8:20::/64", "2001:db8:0:1::2"),
            )),
        device("fw1", "FW1", "firewall", 400, 290, ports=[
            port("GigabitEthernet0/0", "ge", "10.0.0.2/30", "2001:db8:0:1::2/64",
                 description="Spolja: prema R1"),
            port("GigabitEthernet0/1", "sfp", "10.0.0.5/30", "2001:db8:0:2::1/64",
                 description="Unutra: prema CORE1"),
        ],
            loopbacks=[loopback(0, "10.255.0.2/32")],
            default_route="10.0.0.1", default_route_v6="2001:db8:0:1::1",
            static_routes=routes(
                ("10.10.0.0/16", "10.0.0.6"),
                ("10.20.0.0/24", "10.0.0.6"),
                ("2001:db8:10::/48", "2001:db8:0:2::2"),
                ("2001:db8:20::/64", "2001:db8:0:2::2"),
            )),
        device("core1", "CORE1", "l3_switch", 400, 435, vendor="huawei_vrp",
               description="Jezgro", ports=[
                   port("GigabitEthernet0/0/1", "sfp", "10.0.0.6/30", "2001:db8:0:2::2/64",
                        description="Prema FW1"),
                   port("GigabitEthernet0/0/2", "sfp", "10.10.2.1/24", "2001:db8:10:2::1/64",
                        description="Sprat 2 (ACC2)"),
                   port("GigabitEthernet0/0/3"),
                   port("XGigabitEthernet0/0/1", "sfp_plus", "10.10.1.1/24",
                        "2001:db8:10:1::1/64", description="Sprat 1 (ACC1)"),
                   port("40GE0/0/1", "qsfp", "10.20.0.1/24", "2001:db8:20::1/64",
                        description="Server SRV1"),
               ],
               loopbacks=[loopback(0, "10.255.0.3/32", "2001:db8:255::3/128", "router-id"),
                          loopback(1, "10.255.1.3/32", description="upravljanje")],
               default_route="10.0.0.5", default_route_v6="2001:db8:0:2::1"),
        device("srv1", "SRV1", "server", 660, 435, description="Virtuelizacija i podaci",
               ports=[port("eth0", "qsfp", "10.20.0.10/24", "2001:db8:20::10/64"),
                      port("eth1")]),
        device("acc1", "ACC1", "switch", 170, 610, description="Sprat 1", ports=[
            port("GigabitEthernet0/1", description="PC1"),
            port("GigabitEthernet0/2", description="PC2"),
            port("GigabitEthernet0/3", enabled=False,
                 description="Štampač: isključeno dok čeka servis"),
            port("GigabitEthernet0/4"),
            port("TenGigabitEthernet0/1", "sfp_plus", description="Prema CORE1"),
        ]),
        device("acc2", "ACC2", "switch", 650, 610, description="Sprat 2", ports=[
            port("FastEthernet0/1", "fe", description="PC3"),
            port("FastEthernet0/2", "fe", description="PC4"),
            port("FastEthernet0/3", "fe"),
            port("GigabitEthernet0/1", "sfp", description="Prema CORE1"),
        ]),
        device("pc1", "PC1", "endpoint", -20, 770,
               ports=[port("eth0", "ge", "10.10.1.11/24", "2001:db8:10:1::11/64")]),
        device("pc2", "PC2", "endpoint", 170, 815, ports=[port("eth0", "ge", "10.10.1.12/24")]),
        device("prn1", "PRN1", "endpoint", 360, 770, description="Štampač",
               ports=[port("eth0", "ge", "10.10.1.20/24")]),
        device("pc3", "PC3", "endpoint", 550, 770, ports=[port("eth0", "fe", "10.10.2.11/24")]),
        device("pc4", "PC4", "endpoint", 750, 770, in_service=False, description="Na popravci",
               ports=[port("eth0", "fe", "10.10.2.12/24")]),
    ]
    links = [
        cable("wan", "isp-r", "se-0/0/0", "r1", "Serial0/0", "serial"),
        cable("r1-fw1", "r1", "GigabitEthernet0/0", "fw1", "GigabitEthernet0/0", "crossover"),
        cable("fw1-core1", "fw1", "GigabitEthernet0/1", "core1", "GigabitEthernet0/0/1", "fiber"),
        cable("core1-acc1", "core1", "XGigabitEthernet0/0/1", "acc1", "TenGigabitEthernet0/1",
              "fiber"),
        # Bent around the server, to show that a cable can be routed.
        cable("core1-acc2", "core1", "GigabitEthernet0/0/2", "acc2", "GigabitEthernet0/1",
              "fiber", bends=[(698, 565)]),
        cable("core1-srv1", "core1", "40GE0/0/1", "srv1", "eth0", "fiber"),
        cable("acc1-pc1", "acc1", "GigabitEthernet0/1", "pc1", "eth0", "straight_through"),
        cable("acc1-pc2", "acc1", "GigabitEthernet0/2", "pc2", "eth0", "straight_through"),
        cable("acc1-prn1", "acc1", "GigabitEthernet0/3", "prn1", "eth0", "straight_through"),
        cable("acc2-pc3", "acc2", "FastEthernet0/1", "pc3", "eth0", "straight_through"),
        cable("acc2-pc4", "acc2", "FastEthernet0/2", "pc4", "eth0", "straight_through"),
    ]
    return devices, links


# ------------------------------------------------- the deliberate mistakes

def mistakes() -> tuple[list[Device], list[Link]]:
    """
    One mistake per check that can arise from the canvas, each made the
    way it happens in practice. Two checks are not here: a cable to a
    port that does not exist, and two cables on one port. The canvas
    cannot make either; they come from a file edited by hand.
    """
    devices = [
        # Old switches without auto-MDIX, so the cable between them has to be a crossover
        device("lab-sw1", "LAB-SW1", "switch", 930, 20, auto_mdix=False, ports=[
            port("GigabitEthernet0/1"),
            # Swapped for an optical module after the copper cable was in
            port("GigabitEthernet0/2", "sfp", description="Optički modul ubačen posle kabla"),
        ]),
        device("lab-sw2", "LAB-SW2", "switch", 1230, 20, auto_mdix=False, ports=[
            port("GigabitEthernet0/1"),
            port("FastEthernet0/1", "fe"),
        ]),
        device("lab-pc1", "LAB-PC1", "endpoint", 930, 200, ports=[port("eth0")]),
        device("lab-r2", "LAB-R2", "router", 1230, 200, ports=[
            port("GigabitEthernet0/0", "ge", "10.99.0.2/30"),
            port("GigabitEthernet0/1"),
            port("ge-0/0/5", description="Ime prepisano sa Juniper uređaja"),
        ], loopbacks=[loopback(0)]),
        device("lab-r1", "LAB-R1", "router", 1230, 380, ports=[
            port("GigabitEthernet0/0", "ge", "10.99.0.1/30", "2001:db8:99::1/64"),
            port("GigabitEthernet0/1", "ge", "10.0.0.1/30", description="Ista adresa kao na R1"),
            port("GigabitEthernet0/2", "ge", "10.0.300.1/24"),
            port("GigabitEthernet0/3", "ge", v6="192.168.50.1/24"),
        ], loopbacks=[loopback(0, "10.99.255.1/24")]),
        device("lab-srv1", "SRV1", "server", 930, 380, description="Drugi uređaj istog imena",
               ports=[port("eth0")]),
    ]
    links = [
        cable("lab-sw1-pc1", "lab-sw1", "GigabitEthernet0/2", "lab-pc1", "eth0",
              "straight_through"),
        cable("lab-sw1-sw2", "lab-sw1", "GigabitEthernet0/1", "lab-sw2", "GigabitEthernet0/1",
              "straight_through"),
        cable("lab-sw2-r2", "lab-sw2", "FastEthernet0/1", "lab-r2", "GigabitEthernet0/1",
              "straight_through"),
        cable("lab-r1-r2", "lab-r1", "GigabitEthernet0/0", "lab-r2", "GigabitEthernet0/0",
              "crossover"),
    ]
    return devices, links


# ----------------------------------------------------- zones and notes

def drawing() -> list[Annotation]:
    return [
        zone("zone-isp", "Provajder", SLATE, 610, 110, 196, 135),
        zone("zone-edge", "Ivica mreže", AMBER, 350, 110, 196, 285),
        # Its top kept clear of the FW1 - CORE1 cable label
        zone("zone-core", "Jezgro i serveri", BLUE, 350, 412, 456, 133),
        zone("zone-floor1", "Sprat 1", GREEN, -60, 575, 566, 350),
        zone("zone-floor2", "Sprat 2", PURPLE, 520, 575, 376, 305),
        zone("zone-lab", "Namerne greške (za Validate)", RED, 880, -30, 500, 810),
        note("note-about", (
            "DEMO OSNOVNE VERZIJE\n"
            "Mreža male firme: provajder, ivica (R1, FW1), jezgro sa serverom i dva sprata. "
            "Svaka funkcija osnovne verzije je upotrebljena bar jednom."
        ), AMBER, -330, 80, 250, 135),
        note("note-cables", (
            "KABLOVI\n"
            "• serijski: ISP-R – R1\n"
            "• ukršteni: R1 – FW1 (dva uređaja iste vrste)\n"
            "• optički 1G: FW1 – CORE1, CORE1 – ACC2\n"
            "• optički 10G: CORE1 – ACC1\n"
            "• optički 40G: CORE1 – SRV1\n"
            "• ravni: svičevi – računari\n"
            "Desni klik na kabl → Cable type nudi samo kablove koji odgovaraju portovima."
        ), AMBER, -330, 227, 250, 240),
        note("note-settings", (
            "PODEŠAVANJA\n"
            "Klik na R1, FW1 ili CORE1: adrese na portovima (IPv4 i IPv6), loopback-ovi, "
            "podrazumevana i statičke rute.\n"
            "ISP-R je Juniper, CORE1 Huawei, ostali Cisco: imena portova prate proizvođača."
        ), AMBER, -330, 479, 250, 150),
        note("note-state", (
            "STANJE KABLOVA\n"
            "Crveni kraj: port Gi0/3 na ACC1 je isključen (PRN1).\n"
            "Žuti kraj: PC4 je van upotrebe.\n"
            "Kabl CORE1 – ACC2 je savijen: pregib se pomera prevlačenjem, a dupli klik ga uklanja."
        ), AMBER, -330, 641, 250, 150),
        note("note-validate", (
            "PROVERA (Validate)\n"
            "Ispravan deo mreže ne daje nijedan nalaz. Svih 12 nalaza dolazi iz crvene zone "
            "desno, gde je svaka greška napravljena namerno."
        ), AMBER, -330, 803, 250, 120),
        note("note-mistakes", (
            "NAMERNE GREŠKE — Validate prijavljuje svih 12:\n"
            "• LAB-SW1 – LAB-PC1: bakarni kabl u optičkom portu (⚠ na kablu)\n"
            "• LAB-SW1 – LAB-SW2: ravni kabl između dva sviča bez auto-MDIX\n"
            "• LAB-SW2 – LAB-R2: port od 100 Mbit/s na portu od 1 Gbit/s\n"
            "• LAB-R1 – LAB-R2: IPv6 samo na jednom kraju\n"
            "• LAB-R1: adresa 10.0.0.1 već postoji na R1, neispravna adresa, IPv4 adresa u "
            "IPv6 polju, loopback sa maskom /24\n"
            "• LAB-R2: loopback bez adrese, port sa Juniper imenom na Cisco uređaju\n"
            "• SRV1 u ovoj zoni: ime se ponavlja, a uređaj nije povezan"
        ), RED, 910, 530, 440, 225),
    ]


def build() -> dict:
    """The demo as an export document, the form Import project reads."""
    devices, links = network()
    lab_devices, lab_links = mistakes()
    project = Project(
        id="demo-osnovna-verzija",
        name="Demo — osnovna verzija",
        description="Mreža male firme koja koristi sve funkcije osnovne verzije, "
                    "sa zonom namernih grešaka za Validate.",
        devices=devices + lab_devices,
        links=links + lab_links,
        annotations=drawing(),
    )
    return {
        "schema": "netengineer.project/1",
        "exported_at": EXPORTED_AT,
        "project": project.model_dump(mode="json"),
    }


def main() -> None:
    TARGET.parent.mkdir(exist_ok=True)
    TARGET.write_text(json.dumps(build(), indent=2, ensure_ascii=False) + "\n",
                      encoding="utf-8", newline="\n")
    print(f"written: {TARGET}")


if __name__ == "__main__":
    main()
