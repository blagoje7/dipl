/**
 * NoteNode — a sticky note on the canvas.
 *
 * For everything a topology diagram cannot say: a reminder to order the
 * uplink optics, the reason a link is deliberately shut, who to call
 * about the WAN circuit. Decoration only, like ShapeNode: saved with
 * the project, read by nobody else.
 *
 * Unlike a zone, a note is small and meant to be clicked, so its whole
 * surface is grabbable. Double-clicking turns it into a text box; the
 * `nodrag` class on the textarea is what stops React Flow from
 * swallowing the drag-to-select-text gesture while typing.
 */

import { useState } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";

import { readableTextOn } from "../lib/annotations";
import type { Annotation } from "../lib/types";

/** Payload carried in the React Flow node's `data` field. */
export interface NoteNodeData extends Record<string, unknown> {
  annotation: Annotation;
  onChange: (id: string, patch: Partial<Annotation>) => void;
}

export default function NoteNode({ data, selected }: NodeProps) {
  const { annotation, onChange } = data as NoteNodeData;
  const [editing, setEditing] = useState(false);

  const paper = annotation.fill ?? "#f59e0b";
  const ink = readableTextOn(paper);

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={120}
        minHeight={80}
        lineClassName="shape-node-resize-line"
        handleClassName="shape-node-resize-handle"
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
        className={`note-node${selected ? " is-selected" : ""}`}
        style={{ background: paper, color: ink }}
        onDoubleClick={() => setEditing(true)}
        title={editing ? undefined : "Double-click to edit"}
      >
        {editing ? (
          <textarea
            className="note-node-input nodrag"
            autoFocus
            defaultValue={annotation.text ?? ""}
            style={{ color: ink }}
            onBlur={(event) => {
              onChange(annotation.id, { text: event.target.value });
              setEditing(false);
            }}
            onKeyDown={(event) => {
              // Enter inserts a newline, as in any note; Escape leaves
              // without saving, Ctrl+Enter saves and leaves.
              if (event.key === "Escape") setEditing(false);
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.currentTarget.blur();
              }
            }}
          />
        ) : (
          <div className="note-node-text">
            {annotation.text?.trim() ? (
              annotation.text
            ) : (
              <span className="note-node-empty">Double-click to write…</span>
            )}
          </div>
        )}
      </div>
    </>
  );
}
