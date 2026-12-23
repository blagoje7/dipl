/**
 * GeneralEditor — what the device is: its name, role and dialect, and
 * whether it is meant to be in service.
 */

import { MANAGED_ROLES, ROLE_META, ROLE_ORDER, VENDORS } from "../lib/devices";
import type { Device, DeviceRole, Vendor } from "../lib/types";
import { Grid } from "./FormLayout";

interface Props {
  device: Device;
  onChange: (patch: Partial<Device>) => void;
  /** Not a plain patch: changing the dialect re-spells the ports too. */
  onVendorChange: (next: Vendor) => void;
}

export default function GeneralEditor({
  device,
  onChange: updateDevice,
  onVendorChange: changeVendor,
}: Props) {
  const managed = MANAGED_ROLES.has(device.role);

  return (
    <Grid>
      <label>
        Hostname
        <input
          value={device.hostname}
          onChange={(e) => updateDevice({ hostname: e.target.value })}
        />
      </label>
      <label>
        Role
        <select
          value={device.role}
          onChange={(e) => updateDevice({ role: e.target.value as DeviceRole })}
        >
          {ROLE_ORDER.map((r) => (
            <option key={r} value={r}>
              {ROLE_META[r].label}
            </option>
          ))}
        </select>
      </label>
      {managed && (
        <label>
          Vendor <span className="label-note">(how ports are named)</span>
          <select
            value={device.vendor}
            onChange={(e) => changeVendor(e.target.value as Vendor)}
          >
            {VENDORS.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 18 }}>
        <input
          type="checkbox"
          checked={device.in_service !== false}
          onChange={(e) => updateDevice({ in_service: e.target.checked })}
        />
        In service <span className="label-note">(untick = inactive)</span>
      </label>
      <label style={{ gridColumn: "1 / -1" }}>
        Description
        <input
          value={device.description ?? ""}
          placeholder="location, purpose…"
          onChange={(e) => updateDevice({ description: e.target.value || null })}
        />
      </label>
    </Grid>
  );
}
