/**
 * From the model to what React Flow draws: devices and annotations as
 * nodes, cables as edges.
 *
 * The project is the single source of truth, so these run every time it
 * changes. Each takes the previous nodes or edges as well, and carries
 * them over: React Flow keeps its own bookkeeping on them (measured
 * size, handle bounds, selection), and starting from nothing on every
 * keystroke would throw that away.
 *
 * Nothing here touches React, which is what lets it be tested without a
 * browser.
 */

import type { Edge, Node } from "@xyflow/react";

import {
  ICON_CENTER_Y,
  NODE_WIDTH,
  cableProblem,
  linkEndState,
  shortName,
} from "../../lib/devices";
import type { Annotation, Device, DeviceStatus, Link, Point, Project } from "../../lib/types";
import type { LinkSide } from "../DeviceLink";

/** Centre of a device's icon, from the model rather than from the DOM. */
export const iconCentre = (device: Device): Point => ({
  x: device.x + NODE_WIDTH / 2,
  y: device.y + ICON_CENTER_Y,
});

/** Convert project devices to React Flow nodes. */
export function deriveNodes(
  project: Project,
  previous: Node[],
  onStartLink: (deviceId: string) => void,
  linkSourceId: string | null,
): Node[] {
  return project.devices.map((device) => {
    const existing = previous.find((n) => n.id === device.id);
    // This edition does not connect to devices, so the only state a
    // device has is the one the design gives it: in service or not.
    const status: DeviceStatus = device.in_service === false ? "inactive" : "unknown";
    return {
      // Carrying the old node over keeps React Flow's own bookkeeping
      // (measured size, handle bounds) instead of forcing a re-measure
      // on every edit — and keeps the selection from being dropped.
      ...existing,
      id: device.id,
      type: "device",
      // The model owns the position. While a drag is in flight React
      // Flow holds a newer one, but this effect does not run mid-drag;
      // on drag stop the model is updated first, so the two agree.
      position: { x: device.x, y: device.y },
      selected: existing?.selected ?? false,
      data: { device, status, onStartLink, isLinkSource: device.id === linkSourceId },
    };
  });
}

/**
 * Convert annotations to React Flow nodes.
 *
 * They are given a negative z-index so they sit BEHIND the devices and
 * cables they are drawn around: a zone is a background, and a zone that
 * covered the diagram would defeat its own purpose. Notes sit just above
 * zones so a note dropped on a zone stays readable.
 */
export function deriveAnnotationNodes(
  project: Project,
  previous: Node[],
  onChange: (id: string, patch: Partial<Annotation>) => void,
): Node[] {
  return (project.annotations ?? []).map((annotation) => {
    const existing = previous.find((n) => n.id === annotation.id);
    return {
      ...existing,
      id: annotation.id,
      type: annotation.kind === "note" ? "note" : "shape",
      position: { x: annotation.x, y: annotation.y },
      // Size belongs to the node, not to its content: React Flow needs
      // it to lay the node out and NodeResizer writes it back here.
      width: annotation.width,
      height: annotation.height,
      zIndex: annotation.kind === "note" ? -1 : -2,
      selected: existing?.selected ?? false,
      data: { annotation, onChange },
    };
  });
}

/**
 * Why a cable cannot plug into the ports at its two ends, or null.
 *
 * A cable is checked when it is drawn, but a port's type can be changed
 * afterwards, and then a fiber cable sits in what is now a copper port.
 * Saying so on the cable itself, as it happens, is the point of having
 * the check on the canvas and not only behind the Validate button.
 */
export function cableMisfit(link: Link, byId: Map<string, Device>): string | null {
  const ends = [];
  for (const [deviceId, port] of [
    [link.device_a, link.interface_a],
    [link.device_b, link.interface_b],
  ] as const) {
    const device = byId.get(deviceId);
    const iface = device?.interfaces.find((i) => i.name === port);
    if (device && iface) {
      ends.push({ label: `${device.hostname} ${shortName(port)}`, portType: iface.port_type });
    }
  }
  return cableProblem(link.medium ?? "straight_through", ends);
}

/**
 * Convert project links to React Flow edges.
 *
 * Each end carries its own state (the cable can be shut on one side
 * only), plus the callback DeviceLink calls when an end is dragged.
 */
export function deriveEdges(
  project: Project,
  previous: Edge[],
  onReconnect: (linkId: string, side: LinkSide, newDeviceId: string | null) => void,
  onWaypoints: (linkId: string, waypoints: Point[]) => void,
): Edge[] {
  const byId = new Map(project.devices.map((d) => [d.id, d]));
  return project.links.map((link) => {
    const existing = previous.find((e) => e.id === link.id);
    return {
      ...existing,
      id: link.id,
      source: link.device_a,
      target: link.device_b,
      type: "device",
      selected: existing?.selected ?? false,
      // Which ports the cable uses, abbreviated (Gi0/1) so the labels
      // don't overlap each other on a dense diagram
      label: `${shortName(link.interface_a)} — ${shortName(link.interface_b)}`,
      data: {
        sourceState: linkEndState(byId.get(link.device_a), link.interface_a),
        targetState: linkEndState(byId.get(link.device_b), link.interface_b),
        medium: link.medium ?? "straight_through",
        misfit: cableMisfit(link, byId),
        waypoints: link.waypoints ?? [],
        onReconnect,
        onWaypoints,
      },
    };
  });
}
