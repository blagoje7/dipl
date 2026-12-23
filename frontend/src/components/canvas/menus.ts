/**
 * What each right-click menu on the canvas offers.
 *
 * A menu is a list of entries, and an entry is a label and what happens
 * when it is chosen. The canvas decides WHEN a menu opens and where;
 * this file is only WHAT is in it, so the four menus can be read one
 * after the other without the event handling in between.
 *
 * Every function here returns the list and nothing else. What an entry
 * does is handed in by the canvas, because all of it changes state the
 * canvas owns.
 */

import type { Edge, Node } from "@xyflow/react";

import { ANNOTATION_COLORS, FILL_LEVELS } from "../../lib/annotations";
import {
  MEDIUM_META,
  ROLE_META,
  cableProblem,
  shortName,
  uniqueHostname,
} from "../../lib/devices";
import { insertionIndex } from "../../lib/geometry";
import type {
  Annotation,
  AnnotationKind,
  Device,
  DeviceRole,
  Link,
  LinkMedium,
  Point,
  PortType,
  Project,
} from "../../lib/types";
import type { MenuItem } from "../ContextMenu";
import { iconCentre } from "./graph";

/** Cable kinds offered in the "Cable type" submenu, in palette order. */
const MEDIA = Object.keys(MEDIUM_META) as LinkMedium[];

/**
 * Roles offered in the right-click "Add device" submenu, in the order
 * this menu has always listed them.
 *
 * That is not the palette's order (ROLE_ORDER in lib/devices), although
 * the comment that stood here said it was. The two lists were left as
 * they are: making them agree changes what the user sees, and that is a
 * decision rather than a tidy-up.
 */
const ROLE_ORDER: DeviceRole[] = [
  "router",
  "switch",
  "l3_switch",
  "firewall",
  "server",
  "endpoint",
];

/** Right-click on empty canvas, at the canvas position `at`. */
export function paneMenu(
  at: Point,
  {
    addDevice,
    addAnnotation,
    canUndo,
    canRedo,
    undo,
    redo,
    selectAll,
    fitView,
  }: {
    addDevice: (role: DeviceRole, at: Point) => void;
    addAnnotation: (kind: AnnotationKind, at: Point, color?: string) => void;
    canUndo: boolean;
    canRedo: boolean;
    undo: () => void;
    redo: () => void;
    selectAll: (selected: boolean) => void;
    fitView: (options: { duration: number }) => unknown;
  },
): MenuItem[] {
  return [
    { heading: "Canvas" },
    {
      label: "Add device",
      items: ROLE_ORDER.map((role) => ({
        label: ROLE_META[role].label,
        onSelect: () => addDevice(role, at),
      })),
    },
    {
      label: "Add zone",
      items: ANNOTATION_COLORS.map((color) => ({
        label: color.name,
        onSelect: () => addAnnotation("shape", at, color.value),
      })),
    },
    {
      label: "Add note",
      items: ANNOTATION_COLORS.map((color) => ({
        label: color.name,
        onSelect: () => addAnnotation("note", at, color.value),
      })),
    },
    { separator: true },
    { label: "Undo", hint: "Ctrl+Z", disabled: !canUndo, onSelect: undo },
    { label: "Redo", hint: "Ctrl+Shift+Z", disabled: !canRedo, onSelect: redo },
    { separator: true },
    { label: "Select all", hint: "Ctrl+A", onSelect: () => selectAll(true) },
    { label: "Clear selection", onSelect: () => selectAll(false) },
    { label: "Fit view", onSelect: () => fitView({ duration: 200 }) },
  ];
}

/**
 * Right-click on a zone or a note. They are nodes too, and get a menu
 * about colour and fill rather than about ports and services.
 */
export function annotationMenu(
  annotation: Annotation,
  node: Node,
  {
    updateAnnotation,
    onNodesDelete,
  }: {
    updateAnnotation: (id: string, patch: Partial<Annotation>) => void;
    onNodesDelete: (deleted: Node[]) => void;
  },
): MenuItem[] {
  const isZone = annotation.kind === "shape";
  return [
    { heading: isZone ? `Zone: ${annotation.label ?? "untitled"}` : "Note" },
    {
      label: "Colour",
      items: ANNOTATION_COLORS.map((color) => ({
        label: color.name,
        onSelect: () =>
          updateAnnotation(annotation.id, {
            stroke: color.value,
            fill: color.value,
          }),
      })),
    },
    ...(isZone
      ? [
          {
            label: "Fill",
            items: FILL_LEVELS.map((level) => ({
              label: level.label,
              onSelect: () =>
                updateAnnotation(annotation.id, { fill_opacity: level.value }),
            })),
          } as MenuItem,
        ]
      : []),
    { separator: true },
    {
      label: isZone ? "Delete zone" : "Delete note",
      hint: "Del",
      danger: true,
      onSelect: () => onNodesDelete([node]),
    },
  ];
}

/** Right-click on a device. */
export function deviceMenu(
  device: Device,
  node: Node,
  {
    setEditingDeviceId,
    setProject,
    onNodesDelete,
  }: {
    setEditingDeviceId: (id: string | null) => void;
    setProject: (update: (current: Project | null) => Project | null) => void;
    onNodesDelete: (deleted: Node[]) => void;
  },
): MenuItem[] {
  return [
    { heading: `${device.hostname} · ${ROLE_META[device.role].label}` },
    {
      label: "Settings…",
      onSelect: () => setEditingDeviceId(device.id),
    },
    { separator: true },
    {
      label: "Duplicate",
      onSelect: () =>
        setProject((current) => {
          if (!current) return current;
          const taken = new Set(current.devices.map((d) => d.hostname));
          return {
            ...current,
            devices: [
              ...current.devices,
              {
                ...device,
                id: crypto.randomUUID(),
                hostname: uniqueHostname(device.hostname, taken),
                // Offset so the copy is visible rather than hidden
                // exactly beneath the original. Cables are not
                // copied: a port can hold only one of them.
                x: device.x + 40,
                y: device.y + 40,
              },
            ],
          };
        }),
    },
    {
      label: device.in_service === false ? "Put in service" : "Take out of service",
      onSelect: () =>
        setProject((current) =>
          current
            ? {
                ...current,
                devices: current.devices.map((d) =>
                  d.id === device.id ? { ...d, in_service: d.in_service === false } : d,
                ),
              }
            : current,
        ),
    },
    { separator: true },
    {
      label: "Delete device",
      hint: "Del",
      danger: true,
      onSelect: () => onNodesDelete([node]),
    },
  ];
}

/**
 * Right-click on a cable. `at` is where on the canvas the click landed,
 * which is where "Add bend here" puts the bend.
 */
export function cableMenu(
  link: Link,
  edge: Edge,
  deviceA: Device | undefined,
  deviceB: Device | undefined,
  at: Point,
  {
    setMedium,
    setWaypoints,
    onEdgesDelete,
  }: {
    setMedium: (linkId: string, medium: LinkMedium) => void;
    setWaypoints: (linkId: string, waypoints: Point[]) => void;
    onEdgesDelete: (deleted: Edge[]) => void;
  },
): MenuItem[] {
  return [
    {
      heading:
        `${deviceA?.hostname ?? "?"} ${shortName(link.interface_a)} — ` +
        `${deviceB?.hostname ?? "?"} ${shortName(link.interface_b)}`,
    },
    {
      label: "Cable type",
      items: MEDIA.map((kind): MenuItem => {
        // A cable that cannot plug into both ports is listed but not
        // offered, with the reason on hover: the same check the connect
        // dialog makes before a cable exists. The current choice stays
        // clickable even when a port type changed under it, so the tick
        // is always visible.
        const problem = cableProblem(kind, cableEnds(link, deviceA, deviceB));
        const refused = problem !== null && link.medium !== kind;
        return {
          label: `${link.medium === kind ? "✓ " : "  "}${MEDIUM_META[kind].label}`,
          hint: refused ? "does not fit" : undefined,
          disabled: refused,
          title: problem ?? undefined,
          onSelect: () => setMedium(link.id, kind),
        };
      }),
    },
    { separator: true },
    {
      label: "Add bend here",
      onSelect: () => {
        // Which segment the click landed on decides where the new
        // bend goes in the list, so the cable keeps its shape.
        const waypoints = link.waypoints ?? [];
        const route = [
          ...(deviceA ? [iconCentre(deviceA)] : []),
          ...waypoints,
          ...(deviceB ? [iconCentre(deviceB)] : []),
        ];
        const index = insertionIndex(route, at);
        setWaypoints(link.id, [
          ...waypoints.slice(0, index),
          at,
          ...waypoints.slice(index),
        ]);
      },
    },
    {
      label: "Straighten",
      disabled: (link.waypoints?.length ?? 0) === 0,
      onSelect: () => setWaypoints(link.id, []),
    },
    { separator: true },
    {
      label: "Delete cable",
      hint: "Del",
      danger: true,
      onSelect: () => onEdgesDelete([edge]),
    },
  ];
}

/** The two ends of a cable as the cable check reads them: a label and a port type. */
function cableEnds(
  link: Link,
  deviceA: Device | undefined,
  deviceB: Device | undefined,
): { label: string; portType: PortType }[] {
  const ends: { label: string; portType: PortType }[] = [];
  for (const [device, port] of [
    [deviceA, link.interface_a],
    [deviceB, link.interface_b],
  ] as const) {
    const iface = device?.interfaces.find((i) => i.name === port);
    if (device && iface) {
      ends.push({ label: `${device.hostname} ${shortName(port)}`, portType: iface.port_type });
    }
  }
  return ends;
}
