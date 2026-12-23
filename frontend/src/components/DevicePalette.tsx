/**
 * DevicePalette — sidebar with device types that the user drags onto the
 * canvas to create new devices.
 *
 * Each entry shows the same icon the canvas node uses, so what you drag
 * is what you get. Palette icons are drawn in a neutral colour: on the
 * canvas, colour means operational status, which a device that does not
 * exist yet cannot have.
 *
 * Uses native HTML5 drag & drop: the role is carried in dataTransfer and
 * read by NetworkCanvas.onDrop.
 */

import { ANNOTATION_COLORS } from "../lib/annotations";
import { ROLE_META, ROLE_ORDER } from "../lib/devices";
import type { AnnotationKind, DeviceRole } from "../lib/types";

export default function DevicePalette() {
  function onDragStart(event: React.DragEvent, role: DeviceRole) {
    event.dataTransfer.setData("application/netengineer-role", role);
    event.dataTransfer.effectAllowed = "move";
  }

  /** Zones and notes travel under their own key, with the chosen colour. */
  function onAnnotationDragStart(
    event: React.DragEvent,
    kind: AnnotationKind,
    color: string,
  ) {
    event.dataTransfer.setData("application/netengineer-annotation", `${kind}:${color}`);
    event.dataTransfer.effectAllowed = "move";
  }

  return (
    <aside className="side-panel left">
      <h3>Devices</h3>
      <p className="hint">Drag onto the canvas</p>
      {ROLE_ORDER.map((role) => (
        <div
          key={role}
          className="palette-item"
          draggable
          onDragStart={(e) => onDragStart(e, role)}
        >
          <span
            className="palette-icon"
            style={{
              WebkitMaskImage: `url(${ROLE_META[role].icon})`,
              maskImage: `url(${ROLE_META[role].icon})`,
            }}
          />
          {ROLE_META[role].label}
        </div>
      ))}
      <p className="hint" style={{ marginTop: 14 }}>
        On the canvas the badge letter is the vendor (C / H / J) and the colour shows
        whether the device is in service.
      </p>

      <h3 style={{ marginTop: 18 }}>Annotations</h3>
      <p className="hint">Drag onto the canvas</p>
      {ANNOTATION_COLORS.map((color) => (
        <div key={color.value} className="annotation-swatch-row">
          <span
            className="annotation-swatch"
            draggable
            title={`${color.name} zone`}
            onDragStart={(e) => onAnnotationDragStart(e, "shape", color.value)}
            style={{ borderColor: color.value, background: `${color.value}26` }}
          />
          <span
            className="annotation-swatch is-note"
            draggable
            title={`${color.name} note`}
            onDragStart={(e) => onAnnotationDragStart(e, "note", color.value)}
            style={{ background: color.value }}
          />
          <span className="annotation-swatch-name">{color.name}</span>
        </div>
      ))}
      <p className="hint" style={{ marginTop: 10 }}>
        Zones and notes are for reading the diagram only. No check ever looks at
        them.
      </p>
    </aside>
  );
}
