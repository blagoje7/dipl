/**
 * From the model to nodes and edges.
 *
 * These functions lived inside NetworkCanvas.tsx, where the only way to
 * exercise them was to click. What is pinned here is what their own
 * comments promise: the model owns positions, a device taken out of
 * service reads as inactive, React Flow's bookkeeping survives a
 * re-derive, annotations sit behind the diagram, and a cable that
 * cannot plug into one of its ports says so on the cable itself.
 */

import type { Edge, Node } from "@xyflow/react";
import { describe, expect, it } from "vitest";

import { createDevice } from "../../lib/devices";
import type { Annotation, Device, Link, Project } from "../../lib/types";
import { deriveAnnotationNodes, deriveEdges, deriveNodes, iconCentre } from "./graph";

const nothing = () => {};

function device(id: string, patch: Partial<Device> = {}): Device {
  return { ...createDevice("switch", [], 100, 200), id, hostname: id.toUpperCase(), ...patch };
}

function link(id: string, a: string, portA: string, b: string, portB: string): Link {
  return {
    id,
    device_a: a,
    interface_a: portA,
    device_b: b,
    interface_b: portB,
    medium: "straight_through",
    waypoints: [],
  };
}

function project(parts: Partial<Project>): Project {
  return {
    id: "p",
    name: "p",
    devices: [],
    links: [],
    annotations: [],
    ...parts,
  };
}

describe("device nodes", () => {
  it("take their position from the model", () => {
    const [node] = deriveNodes(project({ devices: [device("a")] }), [], nothing, null);
    expect(node.position).toEqual({ x: 100, y: 200 });
    expect(node.type).toBe("device");
  });

  it("read as inactive when out of service, and unknown otherwise", () => {
    const design = project({ devices: [device("a", { in_service: false }), device("b")] });
    const [a, b] = deriveNodes(design, [], nothing, null);
    expect(a.data.status).toBe("inactive");
    expect(b.data.status).toBe("unknown");
  });

  it("keep the selection and whatever React Flow measured", () => {
    const previous = [
      { id: "a", position: { x: 0, y: 0 }, data: {}, selected: true, measured: { width: 96, height: 70 } },
    ] as Node[];
    const [node] = deriveNodes(project({ devices: [device("a")] }), previous, nothing, null);
    expect(node.selected).toBe(true);
    expect(node.measured).toEqual({ width: 96, height: 70 });
    // ...but not the old position: the model has the last word on that.
    expect(node.position).toEqual({ x: 100, y: 200 });
  });

  it("mark the device a cable is being drawn from", () => {
    const design = project({ devices: [device("a"), device("b")] });
    const [a, b] = deriveNodes(design, [], nothing, "b");
    expect(a.data.isLinkSource).toBe(false);
    expect(b.data.isLinkSource).toBe(true);
  });
});

describe("annotation nodes", () => {
  const annotation = (id: string, kind: Annotation["kind"]): Annotation => ({
    id, kind, x: 10, y: 20, width: 300, height: 150, fill_opacity: 0.1,
  });

  it("sit behind the diagram, notes just above zones", () => {
    const design = project({ annotations: [annotation("z", "shape"), annotation("n", "note")] });
    const [zone, note] = deriveAnnotationNodes(design, [], nothing);
    expect(zone.type).toBe("shape");
    expect(note.type).toBe("note");
    expect(zone.zIndex).toBeLessThan(note.zIndex as number);
    expect(note.zIndex).toBeLessThan(0);
  });

  it("carry their size on the node, where React Flow resizes it", () => {
    const [zone] = deriveAnnotationNodes(project({ annotations: [annotation("z", "shape")] }), [], nothing);
    expect([zone.width, zone.height]).toEqual([300, 150]);
    expect(zone.position).toEqual({ x: 10, y: 20 });
  });

  it("tolerate a project saved before annotations existed", () => {
    const old = { ...project({}), annotations: undefined } as unknown as Project;
    expect(deriveAnnotationNodes(old, [], nothing)).toEqual([]);
  });
});

describe("cable edges", () => {
  const plain = device("c");

  it("are labelled with both ports, shortened", () => {
    const design = project({
      devices: [plain, device("d")],
      links: [link("l", "c", "GigabitEthernet0/1", "d", "GigabitEthernet0/2")],
    });
    const [edge] = deriveEdges(design, [], nothing, nothing);
    expect(edge.label).toBe("Gi0/1 — Gi0/2");
    expect(edge.data?.misfit).toBeNull();
    expect([edge.source, edge.target]).toEqual(["c", "d"]);
  });

  it("say on the cable when it cannot plug into a port, and which one", () => {
    // A copper cable into the 10G cage at the far end
    const design = project({
      devices: [plain, device("d")],
      links: [link("l", "c", "GigabitEthernet0/1", "d", "TenGigabitEthernet0/2")],
    });
    const [edge] = deriveEdges(design, [], nothing, nothing);
    expect(edge.data?.misfit).toContain("D Te0/2");
    expect(edge.data?.misfit).not.toContain("C Gi0/1");
  });

  it("notice a cable that stopped fitting when a port type changed", () => {
    const changed = device("d", {
      interfaces: device("d").interfaces.map((i) =>
        i.name === "GigabitEthernet0/2" ? { ...i, port_type: "sfp" as const } : i,
      ),
    });
    const design = project({
      devices: [plain, changed],
      links: [link("l", "c", "GigabitEthernet0/1", "d", "GigabitEthernet0/2")],
    });
    expect(deriveEdges(design, [], nothing, nothing)[0].data?.misfit).toContain("1G fiber");
  });

  it("give each end its own state", () => {
    const shut = device("d", {
      interfaces: device("d").interfaces.map((i) =>
        i.name === "GigabitEthernet0/1" ? { ...i, enabled: false } : i,
      ),
    });
    const design = project({
      devices: [plain, shut, device("e", { in_service: false })],
      links: [
        link("l1", "c", "GigabitEthernet0/1", "d", "GigabitEthernet0/1"),
        link("l2", "c", "GigabitEthernet0/2", "e", "GigabitEthernet0/1"),
      ],
    });
    const [first, second] = deriveEdges(design, [], nothing, nothing);
    expect([first.data?.sourceState, first.data?.targetState]).toEqual(["up", "down"]);
    expect(second.data?.targetState).toBe("out-of-service");
  });

  it("keep the selection across a re-derive", () => {
    const design = project({
      devices: [plain, device("d")],
      links: [link("l", "c", "GigabitEthernet0/1", "d", "GigabitEthernet0/1")],
    });
    const previous = [{ id: "l", source: "c", target: "d", selected: true }] as Edge[];
    expect(deriveEdges(design, previous, nothing, nothing)[0].selected).toBe(true);
    expect(deriveEdges(design, [], nothing, nothing)[0].selected).toBe(false);
  });
});

describe("the centre of a device's icon", () => {
  it("comes from the model, so a cable can be routed before anything is drawn", () => {
    const centre = iconCentre(device("a"));
    expect(centre.x).toBeGreaterThan(100);
    expect(centre.y).toBeGreaterThan(200);
  });
});
