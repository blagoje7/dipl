/**
 * DeviceLink — how a cable is drawn between two devices.
 *
 * Packet-Tracer style: straight segments, no bezier curves. The ends are
 * computed from the two nodes' live positions rather than from handle
 * positions, so a cable always meets the icon's edge.
 *
 * Three kinds of parts, each with its own job:
 *
 *   - a STATE BAND near each end shows that end's state (green
 *     forwarding, amber device out of service, red port shut) and is the
 *     handle that detaches only that end;
 *   - everything in BETWEEN can be dragged to bend the cable around
 *     other devices, which is purely about keeping a busy diagram
 *     readable;
 *   - each bend can be dragged again to move it, or double-clicked to
 *     straighten the cable back out.
 *
 * The band has a FIXED length and sits a fixed distance from the icon,
 * measured along the cable — half of it on the device side of its anchor
 * and half on the far side. It used to be a share of the total length,
 * which made it stretch and shrink every time the cable was bent or a
 * device moved. Measuring along the cable also means a bend falling
 * inside the band makes the band bend with it, rather than cutting the
 * corner (see sliceRoute).
 *
 * React Flow's own reconnect anchors are not used: they sit at handle
 * positions, which is not where this edge is drawn.
 */

import { useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  useReactFlow,
  type EdgeProps,
  type InternalNode,
  type Node,
} from "@xyflow/react";

import {
  ICON_CENTER_Y,
  ICON_HALF,
  LINK_STATE_META,
  MEDIUM_META,
  NODE_WIDTH,
} from "../lib/devices";
import { insertionIndex, pointAt, sliceRoute, totalLength } from "../lib/geometry";
import type { LinkEndState, LinkMedium, Point } from "../lib/types";

/** Length of the state band, in flow units. Fixed on purpose. */
const BAND_LENGTH = 18;
/** Distance from the icon edge to the band's centre, along the cable. */
const BAND_ANCHOR = 14;
/** Plain cable kept between the two bands so they never meet. */
const MIN_GAP = 12;

/** Shortest cable that still fits both bands at full size. */
const FULL_SIZE_LENGTH = 2 * (BAND_ANCHOR + BAND_LENGTH / 2) + MIN_GAP;

/** Which end of the cable a drag is detaching. */
export type LinkSide = "a" | "b";

/** Supplied by the canvas through the edge's `data`. */
export interface DeviceLinkData extends Record<string, unknown> {
  sourceState: LinkEndState;
  targetState: LinkEndState;
  /** Cable kind; drawn as a stroke pattern, never as a colour. */
  medium: LinkMedium;
  /**
   * Why this cable cannot plug into one of its ports, or null when it
   * fits. Shown on the cable's label rather than in colour: colour
   * already means the state of each end.
   */
  misfit?: string | null;
  waypoints: Point[];
  /** newDeviceId === null removes the cable. */
  onReconnect: (linkId: string, side: LinkSide, newDeviceId: string | null) => void;
  onWaypoints: (linkId: string, waypoints: Point[]) => void;
}

/** A bend being dragged, before it is committed to the model. */
interface BendDrag {
  index: number;
  at: Point;
  /** true while dragging a brand new bend out of a straight stretch */
  inserting: boolean;
}

/** Centre of a node's icon in flow coordinates. */
function iconCentre(node: InternalNode<Node>): Point {
  const { x, y } = node.internals.positionAbsolute;
  return { x: x + (node.measured?.width ?? NODE_WIDTH) / 2, y: y + ICON_CENTER_Y };
}

/**
 * Walk from `centre` towards `towards` and return the point where the
 * line leaves the icon's square. Scaling by the smaller of the two axis
 * ratios lands on whichever edge of the square is hit first.
 */
function edgeOfIcon(centre: Point, towards: Point): Point {
  const dx = towards.x - centre.x;
  const dy = towards.y - centre.y;
  if (dx === 0 && dy === 0) return centre;
  const scale = Math.min(
    dx === 0 ? Infinity : ICON_HALF / Math.abs(dx),
    dy === 0 ? Infinity : ICON_HALF / Math.abs(dy),
  );
  return { x: centre.x + dx * scale, y: centre.y + dy * scale };
}

const segment = (from: Point, to: Point) => `M ${from.x},${from.y} L ${to.x},${to.y}`;
const polyline = (points: Point[]) =>
  points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x},${p.y}`).join(" ");

/** The device node under the pointer, if any (used when a drag is dropped). */
function deviceUnderPointer(event: PointerEvent): string | null {
  const element = document.elementFromPoint(event.clientX, event.clientY);
  return element?.closest(".react-flow__node")?.getAttribute("data-id") ?? null;
}

export default function DeviceLink({ id, source, target, data, label, style, selected }: EdgeProps) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  const { screenToFlowPosition } = useReactFlow();
  // While an end is being dragged this holds the pointer, in flow coords
  const [detaching, setDetaching] = useState<{ side: LinkSide; at: Point } | null>(null);
  const [bend, setBend] = useState<BendDrag | null>(null);

  // Nodes are briefly missing while the canvas is still mounting
  if (!sourceNode || !targetNode) return null;

  const {
    sourceState, targetState, medium, misfit, waypoints = [], onReconnect, onWaypoints,
  } = (data ?? {}) as DeviceLinkData;

  // Bends in flight are shown before they are committed, so the cable
  // follows the pointer instead of lagging a render behind.
  const bends: Point[] = bend
    ? bend.inserting
      ? [...waypoints.slice(0, bend.index), bend.at, ...waypoints.slice(bend.index)]
      : waypoints.map((w, i) => (i === bend.index ? bend.at : w))
    : waypoints;

  const from = iconCentre(sourceNode);
  const to = iconCentre(targetNode);
  const start = edgeOfIcon(from, bends[0] ?? to);
  const end = edgeOfIcon(to, bends[bends.length - 1] ?? from);

  // The drawn cable: icon edge -> bends -> icon edge
  const route = [start, ...bends, end];
  const total = totalLength(route);

  /** Detach one end and follow the pointer until it is dropped. */
  function beginDetach(side: LinkSide, event: React.PointerEvent) {
    event.stopPropagation();
    event.preventDefault();
    setDetaching({ side, at: side === "a" ? start : end });

    const move = (e: PointerEvent) =>
      setDetaching({ side, at: screenToFlowPosition({ x: e.clientX, y: e.clientY }) });
    const finish = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      setDetaching(null);
      const dropped = deviceUnderPointer(e);
      // Dropping back on the device holding the other end would make a
      // cable from a device to itself, so that counts as "no change".
      if (dropped === (side === "a" ? target : source)) return;
      onReconnect?.(id, side, dropped);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
  }

  /**
   * Drag a bend. `index === null` means a new one is being pulled out of
   * a straight stretch; where it belongs in the list is decided from the
   * point it started at, so a waypoint that happens to sit inside an end
   * band cannot shift the mapping between segments and waypoints.
   */
  function beginBend(index: number | null, event: React.PointerEvent) {
    event.stopPropagation();
    event.preventDefault();
    const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const inserting = index === null;
    const bendIndex = inserting ? insertionIndex(route, at) : index;
    setBend({ index: bendIndex, at, inserting });

    const move = (e: PointerEvent) =>
      setBend({
        index: bendIndex,
        at: screenToFlowPosition({ x: e.clientX, y: e.clientY }),
        inserting,
      });
    const finish = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      const dropped = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const next = inserting
        ? [...waypoints.slice(0, bendIndex), dropped, ...waypoints.slice(bendIndex)]
        : waypoints.map((w, i) => (i === bendIndex ? dropped : w));
      setBend(null);
      onWaypoints?.(id, next);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
  }

  /** Double-clicking a bend takes it out again. */
  function removeBend(index: number, event: React.MouseEvent) {
    event.stopPropagation();
    onWaypoints?.(id, waypoints.filter((_, i) => i !== index));
  }

  // While an end is being dragged the cable simply follows the pointer
  if (detaching) {
    const anchor = detaching.side === "a" ? end : start;
    return (
      <BaseEdge
        id={id}
        path={segment(anchor, detaching.at)}
        style={style}
        className="device-link is-reconnecting"
      />
    );
  }

  // Bands keep their size until the cable gets too short to hold both,
  // and only then shrink in proportion — so they stay put in every case
  // that matters and never swallow a short cable whole.
  const scale = total >= FULL_SIZE_LENGTH ? 1 : total / FULL_SIZE_LENGTH;
  const anchor = BAND_ANCHOR * scale;
  const half = (BAND_LENGTH / 2) * scale;

  // Half of each band lies towards its own device, half towards the other
  const sourceBand = sliceRoute(route, anchor - half, anchor + half);
  const targetBand = sliceRoute(route, total - anchor - half, total - anchor + half);
  // The stretch between the bands: this is what can be bent
  const bendable = sliceRoute(route, anchor + half, total - anchor - half);

  const sourceColor = LINK_STATE_META[sourceState]?.color ?? "var(--link-up)";
  const targetColor = LINK_STATE_META[targetState]?.color ?? "var(--link-up)";
  // True middle measured ALONG the cable, so the port label stays where
  // it is when a bend is added instead of jumping to the nearest vertex.
  const midpoint = pointAt(route, total / 2);

  return (
    <>
      {/* The cable itself, drawn whole; the bands are painted over it.
          The stroke pattern is what tells the media apart — solid for
          straight-through copper, dash-dot for crossover, long dashes
          for serial, fine dots for coax. Deliberately not colour: that
          already means link state, and two meanings on one channel is
          how a diagram stops being readable. */}
      <BaseEdge
        id={id}
        path={polyline(route)}
        style={{ ...style, strokeDasharray: MEDIUM_META[medium]?.dash }}
        className={
          "device-link" +
          (selected ? " is-selected" : "")
        }
      />

      {/* each straight stretch between the bands can be pulled aside */}
      {bendable.slice(0, -1).map((point, index) => (
        <path
          key={`bendable-${index}`}
          className="device-link-bendable nopan"
          d={segment(point, bendable[index + 1])}
          onPointerDown={(e) => beginBend(null, e)}
        >
          <title>Drag to bend the cable</title>
        </path>
      ))}

      {/* existing bends: drag to move, double-click to remove. A small
          diamond, so it is never mistaken for the round port indicator
          on a device — shape tells them apart, not colour, which is
          already spoken for by state. */}
      {bends.map((point, index) => (
        <g key={`bend-${index}`} className="device-link-bend nopan">
          <rect
            className="device-link-bend-hit"
            x={point.x - 7}
            y={point.y - 7}
            width={14}
            height={14}
            onPointerDown={(e) => beginBend(index, e)}
            onDoubleClick={(e) => removeBend(index, e)}
          />
          <rect
            className="device-link-bend-mark"
            x={point.x - 3}
            y={point.y - 3}
            width={6}
            height={6}
            transform={`rotate(45 ${point.x} ${point.y})`}
          />
          <title>Drag to move · double-click to remove</title>
        </g>
      ))}

      {/* the two state bands, which double as the detach handles */}
      <g className="device-link-end" onPointerDown={(e) => beginDetach("a", e)}>
        <title>{`${LINK_STATE_META[sourceState]?.label ?? ""} — drag to move this end`}</title>
        <path className="device-link-end-hit nopan" d={polyline(sourceBand)} />
        <path className="device-link-end-line" d={polyline(sourceBand)} stroke={sourceColor} />
      </g>

      <g className="device-link-end" onPointerDown={(e) => beginDetach("b", e)}>
        <title>{`${LINK_STATE_META[targetState]?.label ?? ""} — drag to move this end`}</title>
        <path className="device-link-end-hit nopan" d={polyline(targetBand)} />
        <path className="device-link-end-line" d={polyline(targetBand)} stroke={targetColor} />
      </g>

      {label && (
        <EdgeLabelRenderer>
          <div
            className={"device-link-label" + (misfit ? " is-misfit" : "")}
            title={misfit ?? undefined}
            style={{ transform: `translate(-50%, -50%) translate(${midpoint.x}px, ${midpoint.y}px)` }}
          >
            {misfit ? `⚠ ${label}` : label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
