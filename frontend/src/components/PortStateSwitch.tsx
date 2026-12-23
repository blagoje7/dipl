/**
 * PortStateSwitch — a port's administrative state as a rocker switch:
 * on is "no shutdown", off is "shutdown".
 *
 * It sits in the port's own row of the port table, so shutting a port
 * down or bringing it back is one click rather than a trip into its
 * editor. The colours are the cable end's: green while the port
 * forwards, red once it is shut, so the switch and the canvas say the
 * same thing the same way.
 */

interface Props {
  /** The port's full name, for the label a screen reader announces. */
  port: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

export default function PortStateSwitch({ port, enabled, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`${port}: ${enabled ? "no shutdown" : "shutdown"}`}
      className={`port-state${enabled ? " is-on" : ""}`}
      title={
        enabled
          ? "Enabled (no shutdown) — click to shut the port down"
          : "Shut down — click to enable the port (no shutdown)"
      }
      onClick={() => onChange(!enabled)}
    >
      <span className="port-state-track" aria-hidden="true">
        <span className="port-state-knob" />
      </span>
      <span className="port-state-text">{enabled ? "no shut" : "shut"}</span>
    </button>
  );
}
