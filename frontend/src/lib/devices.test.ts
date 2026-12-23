/**
 * Port naming in the browser.
 *
 * The bug these are about: a device drawn on the canvas got its port
 * names from a table of prefixes kept here, and that table was Cisco's
 * regardless of dialect. Switching such a device to Junos left it with
 * ports called `GigabitEthernet0/1` — a name Junos does not have, which
 * the validator reported and the user could only fix by renaming every
 * port by hand.
 *
 * The table now comes from the backend, beside the patterns that judge
 * a name, so there is nothing here to go out of date. What is worth
 * testing here is the part the backend cannot see: which names get
 * re-spelled when the dialect changes, and above all which ones are
 * left alone.
 */

import { describe, expect, it } from "vitest";

import {
  MEDIUM_META,
  VENDOR_BADGE,
  VENDORS,
  cableProblem,
  createDevice,
  fittingMedia,
  makeInterface,
  nextPortName,
  respellPorts,
  templatesFor,
} from "./devices";
import type { PortTemplates } from "./devices";
import type { Device, Link, LinkMedium, PortNaming, PortType } from "./types";

/** The three tables as GET /api/hardware/naming serves them. */
const TABLES: PortNaming[] = [
  {
    vendor: "cisco_ios",
    scheme: "cisco_catalyst_fixed",
    description: "Non-stacking Catalyst (2960): FastEthernet0/1",
    templates: {
      fe: "FastEthernet0/{n}",
      ge: "GigabitEthernet0/{n}",
      sfp: "GigabitEthernet0/{n}",
      sfp_plus: "TenGigabitEthernet0/{n}",
      qsfp: "FortyGigabitEthernet0/{n}",
      serial: "Serial0/{n}",
    },
  },
  {
    vendor: "juniper_junos",
    scheme: "juniper_junos",
    description: "Junos: ge-0/0/0 (medium-fpc/pic/port)",
    templates: {
      fe: "fe-0/0/{n}",
      ge: "ge-0/0/{n}",
      sfp: "ge-0/0/{n}",
      sfp_plus: "xe-0/0/{n}",
      qsfp: "et-0/0/{n}",
      serial: "se-0/0/{n}",
    },
  },
];

const CISCO = templatesFor(TABLES, "cisco_ios") as PortTemplates;
const JUNOS = templatesFor(TABLES, "juniper_junos") as PortTemplates;

/** A switch named the Cisco way, as the canvas creates one. */
function ciscoSwitch(extra: Device["interfaces"] = []): Device {
  return {
    ...createDevice("switch", [], 0, 0),
    id: "sw",
    hostname: "SW1",
    interfaces: [...createDevice("switch", [], 0, 0).interfaces, ...extra],
  };
}

describe("finding a dialect's table", () => {
  it("returns the templates for a dialect it was given", () => {
    expect(templatesFor(TABLES, "juniper_junos")?.ge).toBe("ge-0/0/{n}");
  });

  it("returns null rather than someone else's table", () => {
    // huawei_vrp is deliberately absent here: a missing table has to
    // read as "unknown", never as "use the first one".
    expect(templatesFor(TABLES, "huawei_vrp")).toBeNull();
    expect(templatesFor(null, "cisco_ios")).toBeNull();
  });
});

describe("naming the next free port", () => {
  it("uses the dialect's template", () => {
    const device = ciscoSwitch();
    expect(nextPortName(device, "ge", JUNOS)).toBe("ge-0/0/0");
    expect(nextPortName(device, "sfp_plus", JUNOS)).toBe("xe-0/0/0");
  });

  it("skips names already taken", () => {
    const device = ciscoSwitch();
    // The Cisco switch holds GigabitEthernet0/1..8, so 0 is free and 1 is not.
    expect(nextPortName(device, "ge", CISCO)).toBe("GigabitEthernet0/0");
  });

  it("falls back on Cisco's spelling with no table, as it always did", () => {
    expect(nextPortName(ciscoSwitch(), "ge", null)).toBe("GigabitEthernet0/0");
  });
});

describe("creating a device", () => {
  it("names the ports for the dialect it is given", () => {
    const device = createDevice("switch", [], 0, 0, "juniper_junos", JUNOS);
    const names = device.interfaces.map((i) => i.name);
    expect(names.slice(0, 8)).toEqual([
      "ge-0/0/1", "ge-0/0/2", "ge-0/0/3", "ge-0/0/4",
      "ge-0/0/5", "ge-0/0/6", "ge-0/0/7", "ge-0/0/8",
    ]);
    expect(names.slice(8)).toEqual(["xe-0/0/1", "xe-0/0/2"]);
  });

  it("produces exactly what it always produced with no table", () => {
    // Every project saved before the table moved to the backend holds
    // these names. If this changes, those projects change under them.
    const device = createDevice("switch", [], 0, 0);
    expect(device.interfaces.map((i) => i.name)).toEqual([
      "GigabitEthernet0/1", "GigabitEthernet0/2", "GigabitEthernet0/3",
      "GigabitEthernet0/4", "GigabitEthernet0/5", "GigabitEthernet0/6",
      "GigabitEthernet0/7", "GigabitEthernet0/8",
      "TenGigabitEthernet0/1", "TenGigabitEthernet0/2",
    ]);
    expect(createDevice("router", [], 0, 0).interfaces.map((i) => i.name)).toEqual([
      "GigabitEthernet0/0", "GigabitEthernet0/1",
      "GigabitEthernet0/2", "GigabitEthernet0/3",
    ]);
  });
});

describe("re-spelling a device for another dialect", () => {
  it("renames every port it named, keeping the numbers", () => {
    const { device } = respellPorts(ciscoSwitch(), [], CISCO, JUNOS);
    expect(device.interfaces.map((i) => i.name)).toEqual([
      "ge-0/0/1", "ge-0/0/2", "ge-0/0/3", "ge-0/0/4",
      "ge-0/0/5", "ge-0/0/6", "ge-0/0/7", "ge-0/0/8",
      "xe-0/0/1", "xe-0/0/2",
    ]);
  });

  it("carries the cables with it", () => {
    const links: Link[] = [
      {
        id: "l1",
        device_a: "sw", interface_a: "GigabitEthernet0/1",
        device_b: "other", interface_b: "eth0",
        medium: "straight_through", waypoints: [],
      },
    ];
    const result = respellPorts(ciscoSwitch(), links, CISCO, JUNOS);
    // A cable left pointing at a name nobody has is a broken design,
    // and check_link_consistency would be the one to say so.
    expect(result.links[0].interface_a).toBe("ge-0/0/1");
    expect(result.links[0].interface_b).toBe("eth0");
  });

  it("keeps whatever was configured on the port", () => {
    const device = ciscoSwitch();
    device.interfaces[0] = {
      ...device.interfaces[0],
      ip_address: "10.0.0.1/30",
      ipv6_address: "2001:db8::1/64",
      description: "to the core",
    };
    const result = respellPorts(device, [], CISCO, JUNOS);
    expect(result.device.interfaces[0].name).toBe("ge-0/0/1");
    expect(result.device.interfaces[0].ip_address).toBe("10.0.0.1/30");
    expect(result.device.interfaces[0].ipv6_address).toBe("2001:db8::1/64");
    expect(result.device.interfaces[0].description).toBe("to the core");
  });

  it("leaves names it did not write alone", () => {
    // A name typed by hand, a name out of a packet capture, and the
    // NIC of a machine that is not configured by this tool. None of
    // them is ours to rewrite, and renaming a port out from under an
    // address is worse than a port with an odd name.
    const device = ciscoSwitch([
      makeInterface("Gi0/9"),           // the abbreviation a person types
      makeInterface("mgmt0"),           // out of a capture
      makeInterface("eth0"),            // a plain NIC
    ]);
    const { device: after } = respellPorts(device, [], CISCO, JUNOS);
    const names = after.interfaces.map((i) => i.name);
    expect(names).toContain("Gi0/9");
    expect(names).toContain("mgmt0");
    expect(names).toContain("eth0");
  });

  it("does not merge two ports into one", () => {
    // Pathological but possible: a hand-typed name that happens to be
    // what another port is about to be renamed to. Renaming would make
    // two ports share a name, so that one rename is skipped.
    const device = ciscoSwitch([makeInterface("ge-0/0/1")]);
    const { device: after } = respellPorts(device, [], CISCO, JUNOS);
    const names = after.interfaces.map((i) => i.name);
    expect(names.filter((n) => n === "ge-0/0/1")).toHaveLength(1);
    expect(names).toContain("GigabitEthernet0/1");
    expect(new Set(names).size).toBe(names.length);
  });

  it("changes nothing when the dialect spells it the same way", () => {
    const device = ciscoSwitch();
    const { device: after } = respellPorts(device, [], CISCO, CISCO);
    expect(after.interfaces.map((i) => i.name)).toEqual(
      device.interfaces.map((i) => i.name),
    );
  });
});

describe("which cable fits which port", () => {
  const end = (label: string, portType: PortType) => ({ label, portType });

  it("refuses what cannot physically plug in, and names the port", () => {
    const problem = cableProblem("fiber", [end("R1 Gi0/0", "ge"), end("SW1 Te0/1", "sfp_plus")]);
    expect(problem).toContain("R1 Gi0/0 is 1G copper (RJ45)");
    expect(problem).not.toContain("SW1");
    expect(cableProblem("straight_through", [end("SW1 Te0/1", "sfp_plus")])).toContain("SFP+");
    expect(cableProblem("serial", [end("R1 Gi0/0", "ge")])).toMatch(/^A WAN serial cable/);
  });

  it("lets through every cable on the ports it is made for", () => {
    for (const kind of Object.keys(MEDIUM_META) as LinkMedium[]) {
      for (const portType of MEDIUM_META[kind].ports) {
        expect(cableProblem(kind, [end("A", portType), end("B", portType)])).toBeNull();
      }
    }
  });

  it("does not refuse a straight cable where a crossover belongs", () => {
    // Auto MDI-X sorts that out on real ports; the validator warns instead.
    expect(cableProblem("straight_through", [end("SW1", "ge"), end("SW2", "ge")])).toBeNull();
  });

  it("says no cable joins copper to fiber directly", () => {
    expect(fittingMedia("ge", "sfp")).toEqual([]);
    expect(fittingMedia("ge", "fe")).toEqual(["straight_through", "crossover"]);
    expect(fittingMedia("sfp", "qsfp")).toEqual(["fiber"]);
  });
});

describe("the list of dialects", () => {
  it("offers every dialect that has a badge, under the same label", () => {
    expect(VENDORS.map((v) => v.value)).toEqual(Object.keys(VENDOR_BADGE));
    for (const { value, label } of VENDORS) {
      expect(label).toBe(VENDOR_BADGE[value].label);
    }
  });
});
