/**
 * PortsEditor — the port table of a device: one row per port, the full
 * editor for the port that is expanded, and the row that adds one.
 *
 * Everything that changes a port is done by the dialog and arrives here
 * as a callback. Changing a port's type renames it and moves the cables
 * with it, so it is an edit to the project and not to one row.
 */

import { PORT_TYPES, shortName, usedPorts } from "../lib/devices";
import type { Device, Interface, PortType, Project } from "../lib/types";
import PortEditor from "./PortEditor";
import PortStateSwitch from "./PortStateSwitch";

interface Props {
  project: Project;
  device: Device;
  /** The port whose full editor is open, by name. */
  expandedPort: string | null;
  onExpand: (name: string | null) => void;
  /** The type the "Add port" row will create. */
  newPortType: PortType;
  onNewPortType: (portType: PortType) => void;
  updateInterface: (name: string, patch: Partial<Interface>) => void;
  changePortType: (name: string, portType: PortType) => void;
  addPort: () => void;
  removePort: (name: string) => void;
}

export default function PortsEditor({
  project,
  device,
  expandedPort,
  onExpand: setExpandedPort,
  newPortType,
  onNewPortType: setNewPortType,
  updateInterface,
  changePortType,
  addPort,
  removePort,
}: Props) {
  const linkedPorts = usedPorts(device, project.links);
  const expanded = expandedPort
    ? device.interfaces.find((i) => i.name === expandedPort)
    : undefined;

  return (
    <>
      <p className="hint">
        ⚙ opens the port editor. Changing a port's type swaps the
        "module" — the port is renamed and links follow it, and a cable
        that no longer fits is marked on the canvas. Ports in use by a
        link can't be removed. The switch beside a port's name shuts it
        down or brings it back (shutdown / no shutdown).
      </p>
      <table className="data-table">
        <thead>
          <tr>
            <th>Port</th>
            <th>State</th>
            <th>Type</th>
            <th>IP</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {device.interfaces.map((iface) => (
            <tr key={iface.name} className={iface.enabled ? undefined : "is-shut"}>
              <td title={iface.name}>{shortName(iface.name)}</td>
              <td className="port-state-cell">
                <PortStateSwitch
                  port={iface.name}
                  enabled={iface.enabled}
                  onChange={(enabled) => updateInterface(iface.name, { enabled })}
                />
              </td>
              <td>
                <select
                  value={iface.port_type}
                  onChange={(e) => changePortType(iface.name, e.target.value as PortType)}
                  title={PORT_TYPES[iface.port_type].label}
                >
                  {Object.entries(PORT_TYPES).map(([value, meta]) => (
                    <option key={value} value={value}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </td>
              <td className="mono" title={iface.ipv6_address ?? undefined}>
                {iface.ip_address ?? (iface.ipv6_address ? "" : "—")}
                {iface.ipv6_address && (
                  <span className="hint" style={{ marginLeft: iface.ip_address ? 4 : 0 }}>
                    +v6
                  </span>
                )}
              </td>
              <td style={{ whiteSpace: "nowrap" }}>
                <button
                  className="btn-danger-ghost"
                  title="Edit port"
                  onClick={() =>
                    setExpandedPort(expandedPort === iface.name ? null : iface.name)
                  }
                >
                  ⚙
                </button>
                <button
                  className="btn-danger-ghost"
                  title={
                    linkedPorts.has(iface.name)
                      ? "Port is used by a link — delete the link first"
                      : "Remove port"
                  }
                  disabled={linkedPorts.has(iface.name)}
                  onClick={() => removePort(iface.name)}
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Per-port editor for the expanded port */}
      {expanded && (
        <PortEditor iface={expanded} updateInterface={updateInterface} />
      )}

      <div className="inline-form" style={{ marginTop: 10 }}>
        <select
          value={newPortType}
          onChange={(e) => setNewPortType(e.target.value as PortType)}
          style={{ flex: 1 }}
        >
          {Object.entries(PORT_TYPES).map(([value, meta]) => (
            <option key={value} value={value}>
              {meta.label}
            </option>
          ))}
        </select>
        <button onClick={addPort}>Add port</button>
      </div>
    </>
  );
}
