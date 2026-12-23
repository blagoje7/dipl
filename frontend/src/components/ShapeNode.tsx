/**
 * ShapeNode — a coloured rectangle drawn behind the diagram to mark a
 * region of it: an OSPF area, a VLAN's floor, a DMZ.
 *
 * Decoration only. It is saved with the project so the drawing survives
 * a reload, and nothing else ever reads it.
 *
 * HIT TESTING is the whole difficulty here. A zone is typically large
 * enough to sit under several devices and cables, and the annotation
 * layer is still a node layer, so a naively clickable rectangle would
 * swallow every click meant for the things inside it. So:
 *
 *   - the INTERIOR is transparent to the pointer while the zone is not
 *     selected, and cables and devices inside it work normally;
 *   - the BORDER and the LABEL TAB are always grabbable, which is how
 *     the zone is selected and moved. The border is four thin strips
 *     rather than one bordered box, because a transparent background
 *     still answers hit tests -- a single box would have been an
 *     invisible lid over the whole zone;
 *   - once selected, the interior becomes grabbable too, so the zone
 *     can be dragged from anywhere, and the resize handles appear.
 *
 * This is how a diagramming tool behaves, and it means a zone never
 * gets in the way of the network it is drawn around.
 */

import { useState } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";

import { readableTextOn, withOpacity } from "../lib/annotations";
import type { Annotation } from "../lib/types";

/** Payload carried in the React Flow node's `data` field. */
export interface ShapeNodeData extends Record<string, unknown> {
  annotation: Annotation;
  /** Commit a change to the project (label text, new size). */
  onChange: (id: string, patch: Partial<Annotation>) => void;
}

export default function ShapeNode({ data, selected }: NodeProps) {
  const { annotation, onChange } = data as ShapeNodeData;
  const [editing, setEditing] = useState(false);

  const stroke = annotation.stroke ?? "#3b82f6";

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={80}
        minHeight={60}
        lineClassName="shape-node-resize-line"
        handleClassName="shape-node-resize-handle"
        // React Flow resizes the node as you drag; this writes the
        // result back to the model once, at the end, so a resize is a
        // single undo step rather than one per pixel.
        onResizeEnd={(_event, params) =>
          onChange(annotation.id, {
            x: params.x,
            y: params.y,
            width: params.width,
            height: params.height,
          })
        }
      />

      <div
        className={`shape-node${selected ? " is-selected" : ""}`}
        style={{
          borderColor: stroke,
          background: withOpacity(annotation.fill, annotation.fill_opacity),
        }}
      >
        {/* The four edges, each its own strip, leaving the middle free */}
        <span className="shape-node-edge top" />
        <span className="shape-node-edge right" />
        <span className="shape-node-edge bottom" />
        <span className="shape-node-edge left" />

        {/* The tab is the reliable grab point: it is always on top and
            always hit-testable, whatever is drawn inside the zone. */}
        <span
          className="shape-node-tab"
          style={{ background: stroke, color: readableTextOn(stroke) }}
          onDoubleClick={() => setEditing(true)}
          title="Double-click to rename"
        >
          {editing ? (
            <input
              className="shape-node-tab-input nodrag"
              autoFocus
              defaultValue={annotation.label ?? ""}
              onBlur={(event) => {
                onChange(annotation.id, { label: event.target.value || null });
                setEditing(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") setEditing(false);
              }}
            />
          ) : (
            (annotation.label ?? "Zone")
          )}
        </span>
      </div>
    </>
  );
}
