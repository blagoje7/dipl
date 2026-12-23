/**
 * LoopbackEditor — the interfaces that cannot go down.
 *
 * A loopback is not attached to anything that can fail, which is the
 * whole reason to have one: an address taken from a physical port stops
 * answering the moment that port goes down, and one on a loopback
 * answers as long as the device is up and any path leads to it. That is
 * why management, a router-id and a routing session are anchored there.
 */

import type { Device, LoopbackConfig } from "../lib/types";

interface Props {
  device: Device;
  onChange: (device: Partial<Device>) => void;
}

/** What this vendor calls a loopback, so the panel says what will be generated. */
function loopbackName(device: Device, id: number): string {
  if (device.vendor === "huawei_vrp") return `LoopBack${id}`;
  if (device.vendor === "juniper_junos") return `lo0.${id}`;
  return `Loopback${id}`;
}

/** The lowest number this device is not already using. */
function firstFreeId(device: Device): number {
  const taken = new Set(device.loopbacks.map((l) => l.id));
  let id = 0;
  while (taken.has(id)) id++;
  return id;
}

export default function LoopbackEditor({ device, onChange }: Props) {
  function update(id: number, patch: Partial<LoopbackConfig>) {
    onChange({
      loopbacks: device.loopbacks.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  }

  function add() {
    onChange({
      loopbacks: [
        ...device.loopbacks,
        { id: firstFreeId(device), ip_address: null, ipv6_address: null, description: null },
      ],
    });
  }

  return (
    <>
      {device.loopbacks.length === 0 && (
        <p className="hint">
          A loopback is an address that stays up as long as the device does. An
          address borrowed from a physical port stops answering the moment that
          port goes down; one on a loopback does not.
        </p>
      )}

      {device.loopbacks.map((loopback) => (
        <div key={loopback.id} className="svi-entry">
          <div className="svi-head">
            <strong className="mono">{loopbackName(device, loopback.id)}</strong>
            <span className="hint">
              {loopback.ip_address ?? "no address yet"}
            </span>
            <button
              className="btn-danger-ghost"
              title="Remove this loopback"
              onClick={() =>
                onChange({
                  loopbacks: device.loopbacks.filter((l) => l.id !== loopback.id),
                })
              }
            >
              ✕
            </button>
          </div>

          <div className="svi-grid">
            <label>
              Number
              <input
                type="number"
                min={0}
                max={255}
                value={loopback.id}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!Number.isInteger(next) || next < 0 || next > 255) return;
                  if (device.loopbacks.some((l) => l.id === next)) return;
                  update(loopback.id, { id: next });
                }}
              />
            </label>

            <label>
              Address <span className="hint">(/32)</span>
              <input
                className="mono"
                value={loopback.ip_address ?? ""}
                placeholder="10.255.0.1/32"
                onChange={(e) =>
                  update(loopback.id, { ip_address: e.target.value || null })
                }
              />
            </label>

            <label>
              IPv6 address <span className="hint">(/128)</span>
              <input
                className="mono"
                value={loopback.ipv6_address ?? ""}
                placeholder="2001:db8::1/128"
                onChange={(e) =>
                  update(loopback.id, { ipv6_address: e.target.value || null })
                }
              />
            </label>

            <label>
              Description
              <input
                value={loopback.description ?? ""}
                placeholder="router id"
                onChange={(e) =>
                  update(loopback.id, { description: e.target.value || null })
                }
              />
            </label>
          </div>
        </div>
      ))}

      <button onClick={add} style={{ marginTop: 8 }}>
        + Loopback
      </button>
    </>
  );
}
