/**
 * PortPicker — asks which port a cable should land on.
 *
 * Shown when one end of a cable is dropped on a device, the way Packet
 * Tracer asks before it connects. Picking the port explicitly matters:
 * which interface a cable uses decides the addressing, and whether the
 * cable can plug in at all.
 *
 * Ports already taken by another cable are listed but disabled, so the
 * user can see the whole panel and why a port is unavailable.
 *
 * A cable that cannot physically plug into a port is refused here,
 * before it exists: fiber into an RJ45 socket, copper into an SFP cage,
 * serial into ethernet. A straight cable where a crossover belongs is
 * not refused -- ports sort that out themselves (auto MDI-X) -- and the
 * validator warns about it instead.
 */

import { useState } from "react";

import {
  MEDIUM_META,
  PORT_TYPES,
  cableProblem,
  fittingMedia,
  shortName,
  suggestMedium,
} from "../lib/devices";
import type { Device, DeviceRole, LinkMedium, PortType } from "../lib/types";

interface Props {
  device: Device;
  /** Ports already used by other cables. */
  taken: Set<string>;
  /** Port this end currently sits on, when it is being moved on the same device. */
  currentPort?: string | null;
  /**
   * Ask for the cable type as well. Set only on the SECOND end of a new
   * cable, where both ports are known and a sensible default can be
   * worked out; a cable has one type, so asking twice would be wrong.
   */
  askMedium?: boolean;
  /**
   * The type of a cable that already exists, when one of its ends is
   * being moved: the port it moves to has to take it.
   */
  fixedMedium?: LinkMedium;
  /**
   * The OTHER end of this cable, when there is one. Used to suggest a
   * cable type and to check that the cable fits both ends -- and so has
   * to be recomputed as the port here changes.
   */
  peer?: { role: DeviceRole; portType: PortType; label: string };
  onConfirm: (port: string, medium?: LinkMedium) => void;
  onCancel: () => void;
}

const MEDIA = Object.keys(MEDIUM_META) as LinkMedium[];

export default function PortPicker({
  device,
  taken,
  currentPort,
  askMedium,
  fixedMedium,
  peer,
  onConfirm,
  onCancel,
}: Props) {
  const free = device.interfaces.filter((i) => !taken.has(i.name) || i.name === currentPort);
  const [port, setPort] = useState(currentPort ?? free[0]?.name ?? "");
  // Once the user picks a cable themselves, stop second-guessing them
  const [chosenMedium, setChosenMedium] = useState<LinkMedium | null>(null);

  // The suggestion depends on BOTH ends, so it has to follow the port
  // selected right here: switching from a copper port to an SFP cage
  // changes the answer from copper to fiber.
  const selected = device.interfaces.find((i) => i.name === port);
  const suggestedMedium =
    peer && selected
      ? suggestMedium(peer.role, peer.portType, device.role, selected.port_type)
      : undefined;
  const medium = chosenMedium ?? suggestedMedium ?? "straight_through";

  // The ends the cable has to plug into, as far as they are known.
  const here = selected
    ? [{ label: `${device.hostname} ${shortName(selected.name)}`, portType: selected.port_type }]
    : [];
  const problem = askMedium
    ? cableProblem(medium, [...(peer ? [peer] : []), ...here])
    : fixedMedium
      ? cableProblem(fixedMedium, here)
      : null;

  /** Whether a port can take the cable, so the list can say so before it is picked. */
  function fits(portType: PortType): boolean {
    if (fixedMedium && !askMedium) return MEDIUM_META[fixedMedium].ports.includes(portType);
    if (askMedium && peer) return fittingMedia(peer.portType, portType).length > 0;
    return true;
  }

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" style={{ width: "min(420px, 92vw)" }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            Connect to {device.hostname}
            <span style={{ color: "var(--text-faint)", fontWeight: 400 }}> · {device.role}</span>
          </h3>
          <button onClick={onCancel}>Cancel</button>
        </div>

        {free.length === 0 ? (
          <p className="error">
            Every port on {device.hostname} is already used by another cable. Free one up,
            or add a port in the device settings.
          </p>
        ) : (
          <>
            <label>
              Port
              <select value={port} onChange={(e) => setPort(e.target.value)}>
                {device.interfaces.map((iface) => {
                  const used = taken.has(iface.name) && iface.name !== currentPort;
                  return (
                    <option key={iface.name} value={iface.name} disabled={used}>
                      {shortName(iface.name)} · {PORT_TYPES[iface.port_type].label}
                      {used ? " (in use)" : ""}
                      {!used && !fits(iface.port_type) ? " (cable does not fit)" : ""}
                      {iface.enabled ? "" : " (shut)"}
                    </option>
                  );
                })}
              </select>
            </label>
            {askMedium && (
              <label style={{ marginTop: 10 }}>
                Cable
                <select
                  value={medium}
                  onChange={(e) => setChosenMedium(e.target.value as LinkMedium)}
                >
                  {MEDIA.map((kind) => (
                    <option key={kind} value={kind}>
                      {MEDIUM_META[kind].label}
                      {kind === suggestedMedium ? " (suggested)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {fixedMedium && !askMedium && (
              <p className="hint" style={{ marginTop: 10 }}>
                Cable: {MEDIUM_META[fixedMedium].label}
              </p>
            )}
            {problem ? (
              <p className="error" role="alert">{problem}</p>
            ) : (
              askMedium && (
                <p className="hint">
                  A cable that cannot plug into both ports is refused. A straight cable
                  where a crossover belongs is allowed — ports sort that out themselves —
                  and Validate warns about it.
                </p>
              )
            )}
            <p className="hint">
              A port that is shut will show the cable end in red until it is enabled.
            </p>
          </>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
          <button onClick={onCancel}>Cancel</button>
          <button
            className="btn-primary"
            disabled={!port || problem !== null}
            title={problem ?? undefined}
            onClick={() => onConfirm(port, askMedium ? medium : undefined)}
          >
            Connect
          </button>
        </div>
      </div>
    </div>
  );
}
