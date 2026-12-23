/**
 * Canvas annotations: coloured zones and sticky notes.
 *
 * These are for the person looking at the diagram and nobody else. No
 * generated configuration, validation finding or network report reads
 * them — the backend keeps that promise with a test, not a comment
 * (backend/tests/test_annotations.py).
 *
 * Zones are what you reach for to say "everything in here is OSPF area
 * 0" or "this is the VLAN 20 floor"; notes are for the things a diagram
 * cannot show, like a reminder to order the uplink optics.
 */

import type { Annotation, AnnotationKind } from "./types";

/**
 * Palette offered for both zones and notes.
 *
 * These are literal colours rather than theme variables on purpose: an
 * annotation's colour is a choice the user made and saved with the
 * project, so it has to mean the same thing in both themes and after an
 * export. Every one of them is picked to stay legible on the light and
 * the dark canvas alike.
 */
export const ANNOTATION_COLORS: { name: string; value: string }[] = [
  { name: "Blue", value: "#3b82f6" },
  { name: "Green", value: "#22c55e" },
  { name: "Amber", value: "#f59e0b" },
  { name: "Red", value: "#ef4444" },
  { name: "Purple", value: "#a855f7" },
  { name: "Slate", value: "#64748b" },
];

/** Fill strengths offered for a zone. */
export const FILL_LEVELS: { label: string; value: number }[] = [
  { label: "Outline only", value: 0 },
  { label: "Light", value: 0.15 },
  { label: "Solid", value: 0.35 },
];

/** Default size per kind, in flow units. */
const DEFAULT_SIZE: Record<AnnotationKind, { width: number; height: number }> = {
  shape: { width: 320, height: 220 },
  note: { width: 200, height: 130 },
};

/** Build a new annotation at a canvas position. */
export function createAnnotation(
  kind: AnnotationKind,
  x: number,
  y: number,
  color = ANNOTATION_COLORS[0].value,
): Annotation {
  const { width, height } = DEFAULT_SIZE[kind];
  return {
    id: crypto.randomUUID(),
    kind,
    // Drop it centred on the pointer rather than starting at it, which
    // is where the user is looking when they ask for one.
    x: x - width / 2,
    y: y - height / 2,
    width,
    height,
    label: kind === "shape" ? "Zone" : null,
    text: kind === "note" ? "" : null,
    stroke: color,
    fill: color,
    fill_opacity: kind === "note" ? 1 : 0.15,
  };
}

/**
 * Turn a stored colour into an `rgba()` string at the given opacity.
 *
 * Annotation colours are saved as `#rrggbb`, and a zone needs the same
 * colour at two strengths (a solid border and a washed-out fill).
 * Anything that is not a plain hex value is handed back untouched, so a
 * colour typed in by hand still works.
 */
export function withOpacity(color: string | null | undefined, opacity: number): string {
  if (!color) return "transparent";
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!hex) return color;
  const value = parseInt(hex[1], 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/**
 * Whether black or white text reads better on `color`.
 *
 * Sticky notes are painted in the colour the user chose, so the text on
 * them cannot be a fixed colour: amber needs dark text, purple needs
 * light. Uses the standard luminance weights.
 */
export function readableTextOn(color: string | null | undefined): string {
  const hex = /^#([0-9a-f]{6})$/i.exec((color ?? "").trim());
  if (!hex) return "inherit";
  const value = parseInt(hex[1], 16);
  const luminance =
    (0.299 * ((value >> 16) & 255) +
      0.587 * ((value >> 8) & 255) +
      0.114 * (value & 255)) /
    255;
  return luminance > 0.6 ? "#111827" : "#ffffff";
}
