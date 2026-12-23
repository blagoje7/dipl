/**
 * Device and port helpers — defaults applied when a new device is
 * dropped onto the canvas, port-type metadata, and utilities for
 * renaming/adding ports.
 */

import type {
  Device,
  DeviceRole,
  DeviceStatus,
  Interface,
  Link,
  LinkEndState,
  LinkMedium,
  PortNaming,
  PortType,
  Vendor,
} from "./types";

/** Hostname prefix per role, used for default names (R1, SW2, PC3...). */
const HOSTNAME_PREFIX: Record<DeviceRole, string> = {
  router: "R",
  switch: "SW",
  l3_switch: "L3SW",
  firewall: "FW",
  server: "SRV",
  endpoint: "PC",
};

/**
 * Per-role presentation: label and icon file. Icons live in
 * /public/icons and are rendered as CSS masks, so the device's status
 * colour paints them (see ROLE_ICON usage in DeviceNode).
 */
export const ROLE_META: Record<DeviceRole, { label: string; icon: string }> = {
  router: { label: "Router", icon: "/icons/router.png" },
  switch: { label: "Switch (L2)", icon: "/icons/switch.png" },
  l3_switch: { label: "Switch (L3)", icon: "/icons/l3_switch.png" },
  firewall: { label: "Firewall", icon: "/icons/firewall.png" },
  server: { label: "Server", icon: "/icons/server.png" },
  endpoint: { label: "Endpoint (PC)", icon: "/icons/endpoint.png" },
};

/**
 * Canvas geometry of a device node, in flow units.
 *
 * Shared deliberately: the node draws itself with these, and the cables
 * use them to work out where a device's icon ends so a line stops at
 * the icon rather than at the node box. Two copies of these numbers
 * would drift apart and leave cables floating off the icons.
 */
/*
 * Which roles do what. One place, because these were defined in three
 * components -- and one name, ROUTING_ROLES, existed twice with two
 * different memberships, which is the kind of thing that is correct
 * until somebody imports the other one.
 *
 * The backend makes the same distinction in its own words (the
 * validator does not judge the port names of servers and PCs). These
 * are the interface's copy: they decide what a form OFFERS, while what
 * is actually valid is decided over there.
 */

/**
 * Every role, in the order a campus network is usually drawn: edge to
 * access. The palette and the role selector both show this order, and
 * used to each keep their own copy of it.
 */
export const ROLE_ORDER: readonly DeviceRole[] = [
  "router", "firewall", "l3_switch", "switch", "server", "endpoint",
];

/**
 * Roles that are network devices rather than hosts: they speak a
 * dialect, so their ports are named the way that dialect names them.
 */
export const MANAGED_ROLES: ReadonlySet<DeviceRole> = new Set([
  "router", "switch", "l3_switch", "firewall",
]);

/** Roles that route, and so get loopbacks and routes. An L3 switch does both. */
export const ROUTING_ROLES: ReadonlySet<DeviceRole> = new Set([
  "router", "l3_switch", "firewall",
]);

export const NODE_WIDTH = 96;
/** Vertical centre of the icon inside the node (.device-node-figure). */
export const ICON_CENTER_Y = 26;
/** Half the icon box, plus a small breathing gap. */
export const ICON_HALF = 25;

/**
 * Vendor is shown as a letter badge, never as a colour — colour is
 * reserved for operational status so the two never compete.
 */
export const VENDOR_BADGE: Record<Vendor, { letter: string; label: string }> = {
  cisco_ios: { letter: "C", label: "Cisco IOS" },
  huawei_vrp: { letter: "H", label: "Huawei VRP" },
  juniper_junos: { letter: "J", label: "Juniper Junos" },
};

/**
 * The dialects as a list, in the order every picker offers them.
 *
 * Derived from the badges rather than written out again: the device
 * dialog and the fabric wizard each kept a copy of these three labels,
 * and a fourth dialect would have had to be added in three places.
 */
export const VENDORS: { value: Vendor; label: string }[] = (
  Object.keys(VENDOR_BADGE) as Vendor[]
).map((value) => ({ value, label: VENDOR_BADGE[value].label }));

/**
 * Colour for each end of a cable, following the Packet Tracer reading:
 * green = forwarding, amber = the device is not in service, red = the
 * port is shut.
 */
export const LINK_STATE_META: Record<LinkEndState, { label: string; color: string }> = {
  up: { label: "Up", color: "var(--link-up)" },
  "out-of-service": { label: "Device out of service", color: "var(--link-pending)" },
  down: { label: "Port shut down", color: "var(--link-down)" },
};

/** Work out the state of the link end that sits on `device`/`interfaceName`. */
export function linkEndState(
  device: Device | undefined,
  interfaceName: string,
): LinkEndState {
  if (!device || device.in_service === false) return "out-of-service";
  const iface = device.interfaces.find((i) => i.name === interfaceName);
  // A link pointing at a port that no longer exists is reported by the
  // validator; here it simply cannot be forwarding.
  if (!iface || !iface.enabled) return "down";
  return "up";
}

/**
 * Status presentation: CSS colour variable and human label. The full
 * edition also colours a device by what it answered over SSH; this one
 * does not connect to devices.
 */
export const STATUS_META: Record<DeviceStatus, { label: string; color: string }> = {
  unknown: { label: "In service", color: "var(--status-unknown)" },
  inactive: { label: "Out of service", color: "var(--status-inactive)" },
};

/**
 * Port type metadata: the label and speed shown in the UI, and a
 * Cisco-style prefix.
 *
 * The prefix is a FALLBACK, used only while the real table has not
 * arrived (see `fetchPortNaming`). How a dialect spells a port is the
 * backend's to say -- it is the same table that the patterns judging a
 * name are written against. When the fallback is used, the validator's
 * `port-name-wrong-dialect` rule is the backstop and says so plainly.
 *
 * Note: 1G fiber (SFP) still names as GigabitEthernet, like real gear.
 */
export const PORT_TYPES: Record<PortType, { label: string; prefix: string; speed: string }> = {
  fe: { label: "100M copper (RJ45)", prefix: "FastEthernet", speed: "100 Mbit" },
  ge: { label: "1G copper (RJ45)", prefix: "GigabitEthernet", speed: "1 Gbit" },
  sfp: { label: "1G fiber (SFP)", prefix: "GigabitEthernet", speed: "1 Gbit" },
  sfp_plus: { label: "10G fiber (SFP+)", prefix: "TenGigabitEthernet", speed: "10 Gbit" },
  qsfp: { label: "40G fiber (QSFP)", prefix: "FortyGigabitEthernet", speed: "40 Gbit" },
  serial: { label: "WAN serial (V.35)", prefix: "Serial", speed: "2 Mbit" },
};

/**
 * Cable kinds offered when a link is made.
 *
 * `ports` mirrors MEDIUM_PORT_TYPES on the backend: which port types the
 * cable can physically plug into. The canvas uses it to refuse a cable
 * before it is drawn (see `cableProblem`), and the validator uses the
 * backend's copy to report one that stopped fitting after a port type
 * was changed. A backend test (tests/test_frontend_mirror.py) holds the
 * two tables together.
 *
 * `dash` is the SVG stroke pattern that tells the media apart on the
 * canvas, the way Packet Tracer does it — and like the vendor badge,
 * it avoids colour, which is already spoken for by link state.
 */
export const MEDIUM_META: Record<
  LinkMedium,
  { label: string; short: string; dash?: string; ports: PortType[] }
> = {
  straight_through: {
    label: "Copper straight-through",
    short: "Straight",
    ports: ["fe", "ge"],
  },
  crossover: {
    label: "Copper crossover",
    short: "Crossover",
    dash: "7 3 2 3",
    ports: ["fe", "ge"],
  },
  fiber: { label: "Fiber optic", short: "Fiber", ports: ["sfp", "sfp_plus", "qsfp"] },
  serial: { label: "WAN serial", short: "Serial", dash: "10 5", ports: ["serial"] },
};

/**
 * Why `medium` cannot go into these ports, or null when it can.
 *
 * Only physical impossibility is refused: fiber into an RJ45 socket,
 * copper into an SFP cage, a serial cable into ethernet. A straight
 * cable where a crossover belongs is NOT refused -- every port made in
 * the last fifteen years sorts that out by itself (auto MDI-X) -- and
 * the validator reports it as a warning instead.
 */
export function cableProblem(
  medium: LinkMedium,
  ends: { label: string; portType: PortType }[],
): string | null {
  const allowed = MEDIUM_META[medium].ports;
  const wrong = ends.filter((end) => !allowed.includes(end.portType));
  if (wrong.length === 0) return null;
  const fits = allowed.map((t) => PORT_TYPES[t].label).join(", ");
  const where = wrong
    .map((end) => `${end.label} is ${PORT_TYPES[end.portType].label}`)
    .join("; ");
  // "Fiber optic" reads as "a fiber optic cable"; "WAN serial" keeps its capitals.
  const label = MEDIUM_META[medium].label;
  const cable = /^[A-Z]{2}/.test(label) ? label : label[0].toLowerCase() + label.slice(1);
  return `A ${cable} cable does not plug into this: ${where}. It fits ${fits}.`;
}

/** The cables that plug into both of these port types. */
export function fittingMedia(portA: PortType, portB: PortType): LinkMedium[] {
  return (Object.keys(MEDIUM_META) as LinkMedium[]).filter(
    (kind) => MEDIUM_META[kind].ports.includes(portA) && MEDIUM_META[kind].ports.includes(portB),
  );
}

/** Switch ports are wired MDI-X, everything else MDI (see validator). */
const MDI_X_ROLES: DeviceRole[] = ["switch", "l3_switch"];

/**
 * The cable this pair of ports most likely wants, used to preselect the
 * medium when a link is drawn. Port type decides first — an SFP cage
 * can only take fiber — and only for copper does the MDI/MDI-X rule
 * pick between straight-through and crossover.
 */
export function suggestMedium(
  roleA: DeviceRole,
  portA: PortType,
  roleB: DeviceRole,
  portB: PortType,
): LinkMedium {
  if (portA === "serial" || portB === "serial") return "serial";
  if (MEDIUM_META.fiber.ports.includes(portA) || MEDIUM_META.fiber.ports.includes(portB)) {
    return "fiber";
  }
  const sameKind = MDI_X_ROLES.includes(roleA) === MDI_X_ROLES.includes(roleB);
  return sameKind ? "crossover" : "straight_through";
}

/**
 * Shorten a long interface name the way network engineers write it:
 * GigabitEthernet0/1 -> Gi0/1. Used by the port table and by the cable
 * labels on the canvas, where full names would overlap each other.
 */
export function shortName(name: string): string {
  return name
    .replace("FortyGigabitEthernet", "Fo")
    .replace("TenGigabitEthernet", "Te")
    .replace("GigabitEthernet", "Gi")
    .replace("FastEthernet", "Fa");
}

/** Build an empty interface with a given name and port type. */
export function makeInterface(name: string, portType: PortType = "ge"): Interface {
  return {
    name,
    port_type: portType,
    description: null,
    ip_address: null,
    ipv6_address: null,
    enabled: true,
  };
}

/**
 * The templates PORT_TYPES' prefixes amount to: Cisco's, and the only
 * thing available before the endpoint answers. Every project saved
 * before the naming table moved to the backend contains exactly these
 * names, which is why the fallback has to be this and not something
 * neutral.
 */
const CISCO_FALLBACK: PortTemplates = {
  fe: "FastEthernet0/{n}",
  ge: "GigabitEthernet0/{n}",
  sfp: "GigabitEthernet0/{n}",
  sfp_plus: "TenGigabitEthernet0/{n}",
  qsfp: "FortyGigabitEthernet0/{n}",
  serial: "Serial0/{n}",
};

/**
 * One dialect's templates, as the naming endpoint serves them: a string
 * per port type with `{n}` where the number goes.
 */
export type PortTemplates = Record<PortType, string>;

/**
 * This dialect's templates out of what the endpoint returned, or null
 * when the fetch has not landed (or failed). Null means the callers
 * fall back on the Cisco-style prefix and the validator catches it --
 * see the note on PORT_TYPES.
 */
export function templatesFor(
  tables: PortNaming[] | null,
  vendor: Vendor,
): PortTemplates | null {
  return tables?.find((t) => t.vendor === vendor)?.templates ?? null;
}

/** The port number in `name`, if `name` is exactly `template` filled in. */
function numberIn(template: string, name: string): number | null {
  const [head, tail] = template.split("{n}");
  if (!name.startsWith(head) || !name.endsWith(tail)) return null;
  const middle = name.slice(head.length, name.length - tail.length);
  return /^\d+$/.test(middle) ? Number(middle) : null;
}

/**
 * Re-spell a device's ports for another dialect, carrying the links.
 *
 * Used when the vendor of a device is changed: its ports were named by
 * us, for the dialect it used to speak, and leaving them is how a Junos
 * device ends up with ports called `GigabitEthernet0/1`.
 *
 * Only ports whose name is EXACTLY what we would have generated are
 * touched, matched template against template, number kept. A name
 * somebody typed by hand, a name that came out of a packet capture and
 * `eth0` on a server are all left alone: they are not ours to rewrite,
 * and a port renamed out from under an address is worse than a port
 * with an odd name.
 */
export function respellPorts(
  device: Device,
  links: Link[],
  from: PortTemplates,
  to: PortTemplates,
): { device: Device; links: Link[] } {
  const planned: Array<[string, string]> = [];
  for (const iface of device.interfaces) {
    const number = numberIn(from[iface.port_type], iface.name);
    if (number === null) continue;
    const renamed = to[iface.port_type].replace("{n}", String(number));
    if (renamed !== iface.name) planned.push([iface.name, renamed]);
  }

  // A target name already in use would turn a rename into a collision.
  // It can only happen against a name we are not touching, so the
  // honest thing is to leave that one port alone rather than merge two.
  const ours = new Set(planned.map(([old]) => old));
  const kept = new Set(
    device.interfaces.map((i) => i.name).filter((name) => !ours.has(name)),
  );

  let result = { device, links };
  for (const [old, renamed] of planned) {
    if (kept.has(renamed)) continue;
    result = renameInterface(result.device, result.links, old, renamed);
  }
  return result;
}

/**
 * Next free interface name for a port type: the dialect's template with
 * the lowest n (starting at 0) not already used on the device.
 */
export function nextPortName(
  device: Device,
  portType: PortType,
  templates?: PortTemplates | null,
): string {
  const template = templates?.[portType] ?? CISCO_FALLBACK[portType];
  const taken = new Set(device.interfaces.map((i) => i.name));
  for (let n = 0; ; n++) {
    const candidate = template.replace("{n}", String(n));
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * Default interface set per role.
 *
 * Switches get 8x 1G copper + 2x 10G fiber uplinks; endpoints and
 * servers get simple ethN NICs -- deliberately not dialect-spelled,
 * because nothing is generated for them and `eth0` is what the machine
 * itself calls the port.
 *
 * Routers start their numbering at 0 and switches at 1, which is not an
 * arbitrary choice: it is what the hardware does, and a port list that
 * starts at the wrong end is the first thing an engineer notices.
 */
function defaultInterfaces(role: DeviceRole, templates: PortTemplates): Interface[] {
  const copper = (n: number) =>
    makeInterface(templates.ge.replace("{n}", String(n)), "ge");
  const uplink = (n: number) =>
    makeInterface(templates.sfp_plus.replace("{n}", String(n)), "sfp_plus");

  switch (role) {
    case "router":
      return Array.from({ length: 4 }, (_, i) => copper(i));
    case "switch":
    case "l3_switch":
      return [
        ...Array.from({ length: 8 }, (_, i) => copper(i + 1)),
        uplink(1),
        uplink(2),
      ];
    case "firewall":
      return [copper(0), copper(1)];
    case "server":
      return [makeInterface("eth0"), makeInterface("eth1")];
    case "endpoint":
      return [makeInterface("eth0")];
  }
}

/**
 * Create a new device with sensible defaults at the given canvas position.
 * The hostname is derived from existing devices so it stays unique
 * (R1, R2, SW1, PC1, ...).
 *
 * `templates` is the dialect's port naming, from the endpoint. Left out
 * -- in a test, or before the fetch lands -- the ports are named the
 * Cisco way, which is what the canvas always did and what every saved
 * project already contains.
 */
export function createDevice(
  role: DeviceRole,
  existing: Device[],
  x: number,
  y: number,
  vendor: Vendor = "cisco_ios",
  templates?: PortTemplates | null,
): Device {
  const prefix = HOSTNAME_PREFIX[role];
  const count = existing.filter((d) => d.role === role).length + 1;
  return {
    id: crypto.randomUUID(),
    hostname: `${prefix}${count}`,
    role,
    vendor,
    description: null,
    interfaces: defaultInterfaces(role, templates ?? CISCO_FALLBACK),
    in_service: true,
    loopbacks: [],
    default_route: null,
    default_route_v6: null,
    static_routes: [],
    x,
    y,
  };
}

/**
 * A free hostname based on `base`: bumps a trailing number, or adds one.
 * Used when duplicating a device, so SW2 becomes SW3 rather than
 * "SW2 copy".
 */
export function uniqueHostname(base: string, taken: Set<string>): string {
  const match = /^(.*?)(\d+)$/.exec(base);
  const stem = match ? match[1] : base;
  let next = match ? Number(match[2]) + 1 : 2;
  while (taken.has(`${stem}${next}`)) next++;
  return `${stem}${next}`;
}

/** Interface names on a device that are already used by links. */
export function usedPorts(device: Device, links: Link[]): Set<string> {
  return new Set(
    links.flatMap((l) => [
      ...(l.device_a === device.id ? [l.interface_a] : []),
      ...(l.device_b === device.id ? [l.interface_b] : []),
    ]),
  );
}

/**
 * Rename an interface and cascade the new name into every link that
 * references it. Returns updated {device, links}.
 */
export function renameInterface(
  device: Device,
  links: Link[],
  oldName: string,
  newName: string,
): { device: Device; links: Link[] } {
  return {
    device: {
      ...device,
      interfaces: device.interfaces.map((i) => (i.name === oldName ? { ...i, name: newName } : i)),
    },
    links: links.map((l) => ({
      ...l,
      interface_a: l.device_a === device.id && l.interface_a === oldName ? newName : l.interface_a,
      interface_b: l.device_b === device.id && l.interface_b === oldName ? newName : l.interface_b,
    })),
  };
}
