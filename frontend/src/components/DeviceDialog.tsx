/**
 * DeviceDialog — closable settings window for one device, opened by
 * clicking a node on the canvas.
 *
 * Organized into collapsible sections:
 *   General · Routes (routing roles) · Loopbacks (routing roles) · Ports
 *
 * This file is the list of those sections and the edits behind them:
 * which sections a role gets, in what order, and every function that
 * changes the device. What each section looks like is its own
 * component (the *Editor files beside this one), so no field is laid
 * out here.
 *
 * All edits produce a NEW Project via onChange; persistence happens
 * with the Save button on the canvas toolbar.
 */

import { useEffect, useState } from "react";
import type { Device, Interface, PortNaming, PortType, Project, StaticRoute, Vendor } from "../lib/types";
import { fetchPortNaming } from "../lib/api";
import {
  MANAGED_ROLES,
  PORT_TYPES,
  ROUTING_ROLES,
  VENDORS,
  makeInterface,
  nextPortName,
  renameInterface,
  respellPorts,
  templatesFor,
} from "../lib/devices";
import { Section } from "./FormLayout";
import GeneralEditor from "./GeneralEditor";
import LoopbackEditor from "./LoopbackEditor";
import PortsEditor from "./PortsEditor";
import RoutingEditor from "./RoutingEditor";

interface Props {
  project: Project;
  deviceId: string;
  onChange: (project: Project) => void;
  onClose: () => void;
}

export default function DeviceDialog({ project, deviceId, onChange, onClose }: Props) {
  const device = project.devices.find((d) => d.id === deviceId);
  const [newPortType, setNewPortType] = useState<PortType>("ge");
  const [expandedPort, setExpandedPort] = useState<string | null>(null);
  const [routeDraft, setRouteDraft] = useState<StaticRoute>({ prefix: "", next_hop: "" });
  // How each dialect spells a port, from the backend. Fetched once for
  // the page; until it lands, naming falls back on Cisco's spelling.
  const [naming, setNaming] = useState<PortNaming[] | null>(null);

  useEffect(() => {
    let dropped = false;
    fetchPortNaming()
      .then((tables) => {
        if (!dropped) setNaming(tables);
      })
      .catch(() => {
        if (!dropped) setNaming(null);
      });
    return () => {
      dropped = true;
    };
  }, []);

  if (!device) return null;

  const managed = MANAGED_ROLES.has(device.role);
  const routes = ROUTING_ROLES.has(device.role);
  const templates = templatesFor(naming, device.vendor);

  /** Replace this device in the project (immutably). */
  function updateDevice(patch: Partial<Device>) {
    if (!device) return;
    const updated = { ...device, ...patch };
    onChange({
      ...project,
      devices: project.devices.map((d) => (d.id === updated.id ? updated : d)),
    });
  }

  /** Update a single interface by name. */
  function updateInterface(name: string, patch: Partial<Interface>) {
    if (!device) return;
    updateDevice({
      interfaces: device.interfaces.map((i) => (i.name === name ? { ...i, ...patch } : i)),
    });
  }

  /**
   * Change a port's type — the hardware-swap action. The port gets a
   * new name matching its type (GigabitEthernet0/1 becomes
   * TenGigabitEthernet0/N) and every link referencing it is updated.
   * A cable on it that no longer fits is marked on the canvas.
   */
  function changePortType(oldName: string, portType: PortType) {
    if (!device) return;
    const iface = device.interfaces.find((i) => i.name === oldName);
    if (!iface || iface.port_type === portType) return;

    // Whether the name has to change is the dialect's business, not a
    // prefix comparison: on Junos a 1G and a 10G port differ by two
    // letters, on Huawei by a leading X.
    const spelledNow = templates?.[iface.port_type] ?? PORT_TYPES[iface.port_type].prefix;
    const spelledNext = templates?.[portType] ?? PORT_TYPES[portType].prefix;

    let updated = device;
    let links = project.links;
    let targetName = oldName;
    if (spelledNow !== spelledNext) {
      // Renaming needed (e.g. Gi -> Te); links keep pointing at the port
      targetName = nextPortName(device, portType, templates);
      ({ device: updated, links } = renameInterface(device, project.links, oldName, targetName));
    }
    updated = {
      ...updated,
      interfaces: updated.interfaces.map((i) =>
        i.name === targetName ? { ...i, port_type: portType } : i,
      ),
    };
    onChange({
      ...project,
      links,
      devices: project.devices.map((d) => (d.id === updated.id ? updated : d)),
    });
    if (expandedPort === oldName) setExpandedPort(targetName);
  }

  /**
   * Change the dialect — and re-spell the ports with it. A device is
   * named for the dialect it had at the time, so switching it to Junos
   * and leaving the names behind would leave ports called
   * `GigabitEthernet0/1` on a device that has no such thing. Without
   * the naming table there is nothing to re-spell with, and the
   * validator says so instead.
   */
  function changeVendor(next: Vendor) {
    if (!device || next === device.vendor) return;
    const from = templatesFor(naming, device.vendor);
    const to = templatesFor(naming, next);
    if (!from || !to) {
      updateDevice({ vendor: next });
      return;
    }
    const respelled = respellPorts(device, project.links, from, to);
    onChange({
      ...project,
      links: respelled.links,
      devices: project.devices.map((d) =>
        d.id === device.id ? { ...respelled.device, vendor: next } : d,
      ),
    });
  }

  /** Add a new port of the chosen type (next free name is generated). */
  function addPort() {
    if (!device) return;
    updateDevice({
      interfaces: [
        ...device.interfaces,
        makeInterface(nextPortName(device, newPortType, templates), newPortType),
      ],
    });
  }

  /** Remove a port (only when no link uses it — button disabled otherwise). */
  function removePort(name: string) {
    if (!device) return;
    if (expandedPort === name) setExpandedPort(null);
    updateDevice({ interfaces: device.interfaces.filter((i) => i.name !== name) });
  }

  /** Add a static route from the draft row. */
  function addStaticRoute() {
    if (!device || !routeDraft.prefix || !routeDraft.next_hop) return;
    updateDevice({ static_routes: [...device.static_routes, routeDraft] });
    setRouteDraft({ prefix: "", next_hop: "" });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width: "min(720px, 94vw)" }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            {device.hostname}
            <span style={{ color: "var(--text-faint)", fontWeight: 400 }}>
              {" "}· {device.role}{managed ? ` · ${VENDORS.find((v) => v.value === device.vendor)?.label}` : ""}
            </span>
          </h3>
          <button onClick={onClose}>Close</button>
        </div>

        {/* ================= General ================= */}
        <Section title="General" defaultOpen>
          <GeneralEditor device={device} onChange={updateDevice} onVendorChange={changeVendor} />
        </Section>

        {/* ================= Routes (routing roles) ================= */}
        {routes && (
          <Section title="Routes" defaultOpen>
            <RoutingEditor
              device={device}
              onChange={updateDevice}
              draft={routeDraft}
              onDraftChange={setRouteDraft}
              onAdd={addStaticRoute}
            />
          </Section>
        )}

        {/* ===================== Loopbacks ===================== */}
        {routes && (
          <Section title="Loopbacks" defaultOpen={device.loopbacks.length > 0}>
            <LoopbackEditor device={device} onChange={updateDevice} />
          </Section>
        )}

        {/* ================= Ports ================= */}
        <Section title="Ports" defaultOpen>
          <PortsEditor
            project={project}
            device={device}
            expandedPort={expandedPort}
            onExpand={setExpandedPort}
            newPortType={newPortType}
            onNewPortType={setNewPortType}
            updateInterface={updateInterface}
            changePortType={changePortType}
            addPort={addPort}
            removePort={removePort}
          />
        </Section>
      </div>
    </div>
  );
}
