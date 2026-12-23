/**
 * DeviceNode — how a device is drawn on the canvas.
 *
 * Two independent visual channels, deliberately kept apart so they never
 * compete for meaning:
 *   - COLOUR encodes operational status (active / drift / inactive /
 *     unreachable / not yet checked)
 *   - a LETTER BADGE encodes the vendor (C = Cisco, H = Huawei,
 *     J = Juniper)
 *
 * The icon is a transparent PNG applied as a CSS mask, so a single
 * image file is painted in whatever colour the current status calls for
 * — no per-colour icon variants are needed.
 *
 * A single port indicator sits at the TOP of the icon. Clicking it
 * starts a cable and asks which port to use, the way Packet Tracer
 * does; the cable can also be dragged straight out of it. Where the
 * finished cable is drawn is decided by DeviceLink, not by this handle.
 */

import { Handle, Position, type NodeProps } from "@xyflow/react";

import { ROLE_META, STATUS_META, VENDOR_BADGE } from "../lib/devices";
import type { Device, DeviceStatus } from "../lib/types";

/** Payload carried in the React Flow node's `data` field. */
export interface DeviceNodeData extends Record<string, unknown> {
  device: Device;
  status: DeviceStatus;
  /** Clicking the port indicator starts a new cable from this device. */
  onStartLink?: (deviceId: string) => void;
  /** True while this device is the chosen starting point of a new cable. */
  isLinkSource?: boolean;
}

export default function DeviceNode({ data, selected }: NodeProps) {
  const { device, status, onStartLink, isLinkSource } = data as DeviceNodeData;
  const role = ROLE_META[device.role];
  const vendor = VENDOR_BADGE[device.vendor];
  const statusMeta = STATUS_META[status] ?? STATUS_META.unknown;

  // Servers and endpoints are design elements, not configured devices,
  // so they carry no vendor badge.
  const showVendor = device.role !== "server" && device.role !== "endpoint";

  return (
    <div
      className={`device-node${selected ? " is-selected" : ""}`}
      title={`${device.hostname} · ${role.label} · ${statusMeta.label}`}
    >
      <span className="device-node-figure">
        {/* One port indicator, at the top of the icon. Click it to pick
            a port and start a cable; dragging out of it works too.
            Top, because the icon body below it is the drag handle for
            moving the device — on the bottom edge the two gestures
            competed and the indicator could not be reached. */}
        <Handle
          id="port"
          type="source"
          position={Position.Top}
          className={`device-node-port${isLinkSource ? " is-active" : ""}`}
          title="Click to connect a cable"
          onClick={(event) => {
            event.stopPropagation();
            onStartLink?.(device.id);
          }}
        />
        <span
          className="device-node-icon"
          style={{
            WebkitMaskImage: `url(${role.icon})`,
            maskImage: `url(${role.icon})`,
            backgroundColor: statusMeta.color,
          }}
        />
        {showVendor && (
          <span className="device-node-vendor" title={vendor.label}>
            {vendor.letter}
          </span>
        )}
      </span>

      <span className="device-node-name">{device.hostname}</span>
      <span className="device-node-role">{role.label}</span>
    </div>
  );
}
