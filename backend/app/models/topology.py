"""
Topology data models of the basic edition (Pydantic schemas).

The basic edition draws a network and checks it: devices with ports,
addresses on the ports, cables between them, loopbacks and routes.
There are no VLANs, no routing protocols and no generated
configurations here.

Every class and field below has the same name and the same meaning as
in the full edition's model, so a project exported from this edition
imports into the full one as it is. The opposite direction is refused
rather than trimmed: every model here forbids fields it does not know.
Pydantic's default is to drop them in silence, and a project from the
full edition would then lose its VLANs and its OSPF just by being
opened and saved here.
"""

from enum import Enum

from pydantic import BaseModel, ConfigDict, Field


class _Model(BaseModel):
    """Base of every model here: an unknown field is an error, never dropped."""

    model_config = ConfigDict(extra="forbid")


class DeviceRole(str, Enum):
    """Functional role of a device in the network."""

    ROUTER = "router"
    SWITCH = "switch"          # layer 2 switch
    L3_SWITCH = "l3_switch"    # layer 3 switch: switching and routing
    FIREWALL = "firewall"
    SERVER = "server"
    ENDPOINT = "endpoint"  # client machine (PC, workstation, printer...)


class Vendor(str, Enum):
    """
    The dialect a device speaks.

    Nothing is generated in this edition, so the dialect decides one
    thing only: how the device's ports are spelled. GigabitEthernet0/1
    on a Cisco, GigabitEthernet0/0/1 on a Huawei, ge-0/0/1 on a Juniper.
    """

    CISCO_IOS = "cisco_ios"
    HUAWEI_VRP = "huawei_vrp"
    JUNIPER_JUNOS = "juniper_junos"


class PortType(str, Enum):
    """
    Physical port kind -- determines speed and which cable fits. Users
    can swap a port's type (a copper gigabit port for a 10G SFP+), which
    mirrors changing a module in a real chassis.
    """

    FE = "fe"              # 100 Mbit RJ45 copper
    GE = "ge"              # 1 Gbit RJ45 copper
    SFP = "sfp"            # 1 Gbit fiber (SFP)
    SFP_PLUS = "sfp_plus"  # 10 Gbit fiber (SFP+)
    QSFP = "qsfp"          # 40 Gbit fiber (QSFP)
    SERIAL = "serial"      # ~2 Mbit WAN serial (V.35 / smart serial)


# Port speed in Mbit/s, used by validation (link speed mismatch)
PORT_SPEED_MBPS: dict[PortType, int] = {
    PortType.FE: 100,
    PortType.GE: 1_000,
    PortType.SFP: 1_000,
    PortType.SFP_PLUS: 10_000,
    PortType.QSFP: 40_000,
    # E1 rate; serial WAN links are nowhere near ethernet speeds, which
    # is the point of flagging a mismatch between the two.
    PortType.SERIAL: 2,
}


class LinkMedium(str, Enum):
    """The kind of cable a link is drawn with."""

    STRAIGHT_THROUGH = "straight_through"  # copper, different device types
    CROSSOVER = "crossover"                # copper, same device types
    FIBER = "fiber"                        # optical, SFP/SFP+/QSFP
    SERIAL = "serial"                      # WAN serial


# Which port types each medium can physically plug into. There is an
# entry for every medium, and a test keeps it that way: a medium missing
# here would be one the tool says nothing about. The canvas keeps a copy
# of this table (MEDIUM_META in frontend/src/lib/devices.ts) to refuse a
# cable before it is drawn, and another test holds the two together.
MEDIUM_PORT_TYPES: dict[LinkMedium, set[PortType]] = {
    LinkMedium.STRAIGHT_THROUGH: {PortType.FE, PortType.GE},
    LinkMedium.CROSSOVER: {PortType.FE, PortType.GE},
    LinkMedium.FIBER: {PortType.SFP, PortType.SFP_PLUS, PortType.QSFP},
    LinkMedium.SERIAL: {PortType.SERIAL},
}


class StaticRoute(_Model):
    """One static route entry (destination prefix -> next hop)."""

    prefix: str  # CIDR, e.g. "10.20.0.0/16"
    next_hop: str  # IP address


class Interface(_Model):
    """A port on a device."""

    # e.g. "GigabitEthernet0/1". Never empty: the name is the only thing
    # a port is known by, and a cable points at it (Link.interface_a).
    name: str = Field(min_length=1)
    port_type: PortType = PortType.GE
    description: str | None = None
    ip_address: str | None = None  # CIDR notation, e.g. "10.0.0.1/30"
    # IPv6 address, in addition to the above. A dual-stack port has
    # both; an IPv6-only one has just this.
    ipv6_address: str | None = None
    # False is a port that is shut down: the cable end on it is drawn red.
    enabled: bool = True


class LoopbackConfig(_Model):
    """
    An interface that is always up, because it is not attached to
    anything that can fail.

    Kept beside the ports rather than among them: a loopback has no
    port type and takes no cable.
    """

    # 0 -> Loopback0 / LoopBack0 / lo0.0 depending on the dialect
    id: int = Field(default=0, ge=0, le=255)
    # A host route, /32 (or /128). A wider mask works and wastes the
    # rest of the block on an interface that is one address by definition.
    ip_address: str | None = None
    ipv6_address: str | None = None
    description: str | None = None


class Device(_Model):
    """A network device placed on the canvas."""

    id: str  # unique within a project (generated by the frontend)
    hostname: str
    role: DeviceRole
    vendor: Vendor
    description: str | None = None  # free-text note (location, purpose...)
    interfaces: list[Interface] = []

    # Design intent: is this device meant to be in service? A device
    # that is not is drawn inactive, and the cable ends on it amber.
    in_service: bool = True

    loopbacks: list[LoopbackConfig] = []

    # --- routes ---
    default_route: str | None = None  # next-hop IP
    default_route_v6: str | None = None  # next-hop IPv6 address
    static_routes: list[StaticRoute] = []

    # Canvas position so the diagram can be redrawn exactly as saved
    x: float = 0
    y: float = 0


class Point(_Model):
    """A canvas coordinate."""

    x: float
    y: float


class Link(_Model):
    """A cable between two device interfaces."""

    id: str
    device_a: str  # Device.id
    interface_a: str  # Interface.name on device_a
    device_b: str
    interface_b: str

    # What kind of cable this is. Checked against the two port types:
    # the canvas refuses a cable that cannot plug in, and the validator
    # reports one that stopped fitting after a port type was changed.
    medium: LinkMedium = LinkMedium.STRAIGHT_THROUGH

    # Bend points the user dragged the cable through, in canvas coordinates.
    waypoints: list[Point] = []


class AnnotationKind(str, Enum):
    """What an annotation is: a zone drawn behind the diagram, or a note."""

    SHAPE = "shape"
    NOTE = "note"


class Annotation(_Model):
    """
    Something the user drew on the canvas to explain the diagram: a
    coloured rectangle marking a zone, or a sticky note.

    Diagram only: nothing reads it but the canvas.
    """

    id: str
    kind: AnnotationKind
    x: float = 0
    y: float = 0
    width: float = Field(default=240, gt=0)
    height: float = Field(default=160, gt=0)
    # Title on a zone, shown on its corner tab; unused for notes
    label: str | None = None
    # Body of a note; unused for shapes
    text: str | None = None
    # CSS colours as the UI writes them
    stroke: str | None = None
    fill: str | None = None
    fill_opacity: float = Field(default=0.15, ge=0, le=1)


class Project(_Model):
    """Top-level container: one designed network."""

    id: str
    name: str
    description: str | None = None
    devices: list[Device] = []
    links: list[Link] = []
    # Zones and sticky notes drawn on the canvas. Diagram only.
    annotations: list[Annotation] = []
