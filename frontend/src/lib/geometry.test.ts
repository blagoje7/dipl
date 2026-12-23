/**
 * Tests for the cable geometry.
 *
 * These are the calculations behind the state band that used to wander
 * about whenever a cable was bent, so they are worth pinning down: they
 * are pure functions, and getting them wrong is only visible as a
 * slightly-off drawing, which is exactly the kind of bug that survives
 * a visual check.
 */

import { describe, expect, it } from "vitest";

import {
  arcLengths,
  distanceToSegment,
  insertionIndex,
  pointAt,
  sliceRoute,
  totalLength,
} from "./geometry";
import type { Point } from "./types";

/** A straight horizontal cable, 100 long. */
const straight: Point[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
];

/** An L-shaped cable: 100 right, then 100 down. Total length 200. */
const bent: Point[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
];

describe("arcLengths / totalLength", () => {
  it("measures along the route, not across it", () => {
    expect(arcLengths(bent)).toEqual([0, 100, 200]);
    // Straight-line distance between the ends is ~141, the route is 200
    expect(totalLength(bent)).toBe(200);
  });

  it("treats a single point as zero length", () => {
    expect(totalLength([{ x: 5, y: 5 }])).toBe(0);
    expect(totalLength([])).toBe(0);
  });
});

describe("pointAt", () => {
  it("walks the requested distance along the cable", () => {
    expect(pointAt(straight, 25)).toEqual({ x: 25, y: 0 });
    // 150 along the L is 50 down the second leg
    expect(pointAt(bent, 150)).toEqual({ x: 100, y: 50 });
  });

  it("lands exactly on a corner", () => {
    expect(pointAt(bent, 100)).toEqual({ x: 100, y: 0 });
  });

  it("clamps instead of running off either end", () => {
    expect(pointAt(straight, -40)).toEqual({ x: 0, y: 0 });
    expect(pointAt(straight, 999)).toEqual({ x: 100, y: 0 });
  });

  it("survives a zero-length cable (two devices stacked)", () => {
    const degenerate: Point[] = [
      { x: 7, y: 7 },
      { x: 7, y: 7 },
    ];
    expect(pointAt(degenerate, 10)).toEqual({ x: 7, y: 7 });
  });
});

describe("sliceRoute", () => {
  it("cuts a fixed-length piece wherever it is asked for", () => {
    // This is the state band: 18 long, centred 14 from the end
    expect(sliceRoute(straight, 5, 23)).toEqual([
      { x: 5, y: 0 },
      { x: 23, y: 0 },
    ]);
  });

  it("is unaffected by how long the rest of the cable is", () => {
    const long: Point[] = [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
    ];
    // The whole point of the rewrite: the band near the start does not
    // care that the cable got ten times longer.
    expect(sliceRoute(long, 5, 23)).toEqual(sliceRoute(straight, 5, 23));
  });

  it("bends with the cable when a corner falls inside the slice", () => {
    // 90..110 straddles the corner at 100, so the slice keeps it as a
    // vertex rather than cutting across it
    expect(sliceRoute(bent, 90, 110)).toEqual([
      { x: 90, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 10 },
    ]);
  });

  it("leaves out a corner that falls outside the slice", () => {
    expect(sliceRoute(bent, 10, 50)).toEqual([
      { x: 10, y: 0 },
      { x: 50, y: 0 },
    ]);
  });

  it("clamps a slice that reaches past the ends", () => {
    expect(sliceRoute(straight, -10, 500)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
  });

  it("returns a degenerate slice rather than nothing when from > to", () => {
    // Happens on a very short cable, where the two bands are asked to
    // overlap. Drawing an empty path would throw away the cable.
    expect(sliceRoute(straight, 60, 40)).toEqual([
      { x: 60, y: 0 },
      { x: 60, y: 0 },
    ]);
  });
});

describe("distanceToSegment", () => {
  it("measures perpendicular distance when the foot is on the segment", () => {
    expect(distanceToSegment({ x: 50, y: 30 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(30);
  });

  it("measures to the nearer end when the foot is past it", () => {
    expect(distanceToSegment({ x: -30, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(30);
  });
});

describe("insertionIndex", () => {
  it("puts a bend on a straight cable at the front of the list", () => {
    expect(insertionIndex(straight, { x: 50, y: 20 })).toBe(0);
  });

  it("picks the segment the click actually landed on", () => {
    // Near the second leg of the L -> after the existing waypoint
    expect(insertionIndex(bent, { x: 110, y: 60 })).toBe(1);
    // Near the first leg -> before it
    expect(insertionIndex(bent, { x: 40, y: -15 })).toBe(0);
  });
});
