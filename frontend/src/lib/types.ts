/**
 * Shared TypeScript types mirroring the backend Pydantic models
 * (backend/app/models/topology.py) of the basic edition.
 *
 * Written by hand on purpose, and checked by machine. The explanations
 * here are a good part of what makes the model readable, and the
 * schema's idea of "required" is not the frontend's -- a Pydantic field
 * with a default is optional to the schema and always present in what
 * the API sends. So these stay, and `types.conformance.ts` holds them
 * up against the generated `schema.d.ts` field by field: a model that
 * gains a field stops `npm run typecheck` instead of quietly leaving
 * the UI behind.
 *
 * Refresh the generated side with `npm run types` after changing a
 * Pydantic model.
 *
 * The backend refuses fields it does not know, so nothing may be added
 * here that the backend model does not have: a save carrying it would
 * be refused, not trimmed.
 */

export type DeviceRole =
  | "router"
  | "switch"      // layer 2
  | "l3_switch"   // layer 3: switching and routing
  | "firewall"
  | "server"
  | "endpoint";

/** The dialect a device speaks; in this edition it decides how ports are spelled. */
export type Vendor = "cisco_ios" | "huawei_vrp" | "juniper_junos";

/**
 * State of a device as the canvas draws it. Not part of the saved
 * Project document. The full edition also shows what a device answered
 * over SSH; this one has no connection to devices, so a device is
 * either "unknown" or, when it is taken out of service, "inactive".
 */
export type DeviceStatus = "unknown" | "inactive";

/** Physical port kind — determines speed and which cable fits. */
export type PortType = "fe" | "ge" | "sfp" | "sfp_plus" | "qsfp" | "serial";

/**
 * The kind of cable a link is drawn with. Checked against both port
 * types: the canvas refuses a cable that cannot plug in, and the
 * validator reports one that stopped fitting after a port was changed.
 */
export type LinkMedium =
  | "straight_through"
  | "crossover"
  | "fiber"
  | "serial";

/** One static route entry (destination prefix -> next hop). */
export interface StaticRoute {
  prefix: string;
  next_hop: string;
}

/** A port on a device. */
export interface Interface {
  name: string;
  port_type: PortType;
  description?: string | null;
  /** CIDR notation, e.g. "10.0.0.1/30". */
  ip_address?: string | null;
  /** IPv6 address beside the IPv4 one, e.g. "2001:db8::1/64". */
  ipv6_address?: string | null;
  /** False is a port that is shut down; its cable end is drawn red. */
  enabled: boolean;
}

/** An interface that is always up, because it is attached to nothing that can fail. */
export interface LoopbackConfig {
  /** 0 -> Loopback0 / LoopBack0 / lo0.0, depending on the dialect. */
  id: number;
  /** A host route: /32. */
  ip_address?: string | null;
  /** A host route: /128. */
  ipv6_address?: string | null;
  description?: string | null;
}

export interface Device {
  id: string;
  hostname: string;
  role: DeviceRole;
  vendor: Vendor;
  description?: string | null;
  interfaces: Interface[];
  /** Design intent: false draws the device inactive and its cable ends amber. */
  in_service: boolean;
  loopbacks: LoopbackConfig[];
  /** Next hop of the IPv4 default route. */
  default_route?: string | null;
  /** Next hop of the IPv6 default route. */
  default_route_v6?: string | null;
  static_routes: StaticRoute[];
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Link {
  id: string;
  device_a: string;
  interface_a: string;
  device_b: string;
  interface_b: string;
  /** Cable kind; checked against both port types. */
  medium: LinkMedium;
  /** Bend points the cable is routed through — diagram readability only. */
  waypoints: Point[];
}

export interface Project {
  id: string;
  name: string;
  description?: string | null;
  devices: Device[];
  links: Link[];
  /** Zones and sticky notes drawn on the canvas. Diagram only. */
  annotations: Annotation[];
}

/** A zone drawn behind the diagram, or a sticky note. */
export type AnnotationKind = "shape" | "note";

/** Something the user drew to explain the diagram. Diagram only. */
export interface Annotation {
  id: string;
  kind: AnnotationKind;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Title on a zone, shown on its corner tab; unused for notes. */
  label?: string | null;
  /** Body of a note; unused for shapes. */
  text?: string | null;
  stroke?: string | null;
  fill?: string | null;
  fill_opacity: number;
}

/** One validation finding returned by the backend validator. */
export interface Finding {
  severity: "error" | "warning";
  rule: string;
  message: string;
  device_id: string | null;
  /** The cable a finding is about, when it is about one. */
  link_id?: string | null;
}

/**
 * State of ONE end of a link, shown as a coloured segment and dot where
 * the cable enters that device (the Packet Tracer convention).
 *
 * Both ends are judged separately because each is a different interface:
 * a cable can be forwarding on one side and shut on the other.
 */
export type LinkEndState =
  | "up"              // device in service and the port is enabled
  | "down"            // port administratively shut (Interface.enabled = false)
  | "out-of-service"; // the device itself is marked out of service

/** How one dialect spells the nth built-in port of each kind. */
export interface PortNaming {
  vendor: Vendor;
  /** Which naming scheme this is. */
  scheme: string;
  description: string;
  /** Templates with `{n}` where the port number goes. */
  templates: Record<PortType, string>;
}

/** A project as a file: what the export endpoint returns and import takes. */
export interface ProjectExport {
  schema: string;
  exported_at: string;
  project: Project;
}
