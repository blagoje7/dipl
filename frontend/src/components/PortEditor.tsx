/**
 * PortEditor — every setting of one port, shown under the port table
 * for the port that was expanded.
 */

import type { Interface } from "../lib/types";
import { Grid } from "./FormLayout";

interface Props {
  iface: Interface;
  updateInterface: (name: string, patch: Partial<Interface>) => void;
}

export default function PortEditor({ iface, updateInterface }: Props) {
  return (
    <div
      style={{
        border: "1px solid var(--border-strong)",
        borderRadius: 8,
        padding: 12,
        margin: "10px 0",
        background: "var(--surface-2)",
      }}
    >
      <strong style={{ fontSize: 13 }}>{iface.name}</strong>
      <Grid cols={3}>
        <label>
          Description
          <input
            value={iface.description ?? ""}
            placeholder="uplink to SW2…"
            onChange={(e) =>
              updateInterface(iface.name, { description: e.target.value || null })
            }
          />
        </label>
        <label>
          IP address <span className="label-note">(CIDR)</span>
          <input
            className="mono"
            value={iface.ip_address ?? ""}
            placeholder="10.0.0.1/30"
            onChange={(e) => updateInterface(iface.name, { ip_address: e.target.value || null })}
          />
        </label>
        <label>
          IPv6 address{" "}
          <span className="label-note">(beside the v4 one)</span>
          <input
            className="mono"
            value={iface.ipv6_address ?? ""}
            placeholder="2001:db8::1/64"
            onChange={(e) =>
              updateInterface(iface.name, { ipv6_address: e.target.value || null })
            }
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 16 }}>
          <input
            type="checkbox"
            checked={iface.enabled}
            onChange={(e) => updateInterface(iface.name, { enabled: e.target.checked })}
          />
          Enabled (no shutdown)
        </label>
      </Grid>
    </div>
  );
}
