/**
 * RoutingEditor — default routes and static routes.
 *
 * The half-typed static route is held by the dialog, not here, so a
 * route that was being typed survives the section being folded away.
 */

import type { Device, StaticRoute } from "../lib/types";
import { Grid } from "./FormLayout";

interface Props {
  device: Device;
  onChange: (patch: Partial<Device>) => void;
  /** The static route being typed, and what happens when it is added. */
  draft: StaticRoute;
  onDraftChange: (draft: StaticRoute) => void;
  onAdd: () => void;
}

export default function RoutingEditor({
  device,
  onChange: updateDevice,
  draft: routeDraft,
  onDraftChange: setRouteDraft,
  onAdd: addStaticRoute,
}: Props) {
  return (
    <>
      <Grid>
        <label>
          Default route (next-hop)
          <input
            value={device.default_route ?? ""}
            placeholder="203.0.113.1"
            onChange={(e) => updateDevice({ default_route: e.target.value || null })}
          />
        </label>
        <label>
          IPv6 default route (next-hop)
          <input
            className="mono"
            value={device.default_route_v6 ?? ""}
            placeholder="2001:db8::1"
            onChange={(e) => updateDevice({ default_route_v6: e.target.value || null })}
          />
        </label>
      </Grid>

      <p className="hint" style={{ marginBottom: 4 }}>Static routes</p>
      {device.static_routes.length > 0 && (
        <table className="data-table" style={{ marginBottom: 6 }}>
          <thead>
            <tr><th>Prefix</th><th>Next hop</th><th></th></tr>
          </thead>
          <tbody>
            {device.static_routes.map((route, idx) => (
              <tr key={idx}>
                <td>{route.prefix}</td>
                <td className="mono">{route.next_hop}</td>
                <td>
                  <button
                    className="btn-danger-ghost"
                    onClick={() =>
                      updateDevice({
                        static_routes: device.static_routes.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="inline-form">
        <input
          value={routeDraft.prefix}
          placeholder="172.16.0.0/16"
          onChange={(e) => setRouteDraft({ ...routeDraft, prefix: e.target.value })}
        />
        <input
          value={routeDraft.next_hop}
          placeholder="next-hop IP"
          onChange={(e) => setRouteDraft({ ...routeDraft, next_hop: e.target.value })}
        />
        <button onClick={addStaticRoute}>Add</button>
      </div>
    </>
  );
}
