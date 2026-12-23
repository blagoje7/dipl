/**
 * Polyline geometry for cables on the canvas.
 *
 * A cable is a route: the point where it leaves one icon, every bend the
 * user dragged it through, and the point where it meets the other icon.
 * Everything drawn on a cable is then a question about *arc length* —
 * distance measured along the route rather than straight through it:
 *
 *   - the state indicator occupies a fixed stretch near each end
 *   - the plain middle is whatever is left between them
 *   - a bend inserted by right-click belongs to the nearest segment
 *
 * Measuring along the route is what makes those parts stay put when the
 * cable bends: a bend adds length in the middle, so the ends don't move.
 * Taking a share of the total instead (the old approach) made the end
 * segments grow and shrink every time anything moved.
 *
 * These are pure functions of their inputs, with no React or SVG in
 * sight, which is why they can be unit-tested — see geometry.test.ts.
 */

import type { Point } from "./types";

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Cumulative distance to each vertex: `[0, |p0p1|, |p0p1|+|p1p2|, ...]`.
 * The last entry is the length of the whole route.
 */
export function arcLengths(route: Point[]): number[] {
  const lengths = [0];
  for (let i = 1; i < route.length; i++) {
    lengths.push(lengths[i - 1] + distance(route[i - 1], route[i]));
  }
  return lengths;
}

/** Total length of the route, measured along it. */
export function totalLength(route: Point[]): number {
  const lengths = arcLengths(route);
  return lengths[lengths.length - 1] ?? 0;
}

/** The point `dist` along the route, clamped to its two ends. */
export function pointAt(route: Point[], dist: number): Point {
  if (route.length === 0) return { x: 0, y: 0 };
  if (route.length === 1) return route[0];

  const lengths = arcLengths(route);
  const total = lengths[lengths.length - 1];
  // A zero-length route has no direction to walk in
  if (total === 0) return route[0];

  const target = Math.max(0, Math.min(dist, total));
  for (let i = 1; i < route.length; i++) {
    if (lengths[i] >= target) {
      const span = lengths[i] - lengths[i - 1];
      const t = span === 0 ? 0 : (target - lengths[i - 1]) / span;
      return {
        x: route[i - 1].x + (route[i].x - route[i - 1].x) * t,
        y: route[i - 1].y + (route[i].y - route[i - 1].y) * t,
      };
    }
  }
  return route[route.length - 1];
}

/**
 * The stretch of the route between two arc-length offsets, as its own
 * polyline.
 *
 * Any bend that falls inside the stretch is kept as a vertex, so the
 * piece follows the cable around corners instead of cutting across
 * them. That is what lets the state indicator bend with the cable.
 */
export function sliceRoute(route: Point[], from: number, to: number): Point[] {
  if (route.length < 2) return route.length ? [route[0], route[0]] : [];

  const lengths = arcLengths(route);
  const total = lengths[lengths.length - 1];
  const start = Math.max(0, Math.min(from, total));
  const end = Math.max(start, Math.min(to, total));

  const slice = [pointAt(route, start)];
  // Interior vertices only: the two ends come from pointAt, which
  // already returns route[0] / route[last] at the extremes.
  for (let i = 1; i < route.length - 1; i++) {
    if (lengths[i] > start && lengths[i] < end) slice.push(route[i]);
  }
  slice.push(pointAt(route, end));
  return slice;
}

/** Shortest distance from `p` to the segment `a`-`b`. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(p, a);
  // Projection of p onto the infinite line, clamped to the segment
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
  return distance(p, { x: a.x + dx * t, y: a.y + dy * t });
}

/**
 * Where a new bend dropped at `at` belongs in the waypoint list.
 *
 * `route` is the drawn cable (ends included), so segment *i* runs from
 * `route[i]` to `route[i + 1]` — and a bend added to that segment takes
 * waypoint index *i*, because waypoint 0 is the vertex right after the
 * first end.
 */
export function insertionIndex(route: Point[], at: Point): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < route.length - 1; i++) {
    const d = distanceToSegment(at, route[i], route[i + 1]);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  }
  return best;
}
