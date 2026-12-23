# NetEngineer — basic edition

A reduced edition of NetEngineer: the same canvas, icons and look, with
a simplified network model. It draws a network and checks it; it does
not generate configurations.

What it has:

- **Projects** — create, open, save, delete, export to a file and import
  from one.
- **Devices** on the canvas (router, firewall, L3 and L2 switch, server,
  PC), with a dialect that decides how their ports are named (Cisco IOS,
  Huawei VRP, Juniper Junos).
- **Ports** on each device: type (100M/1G copper, 1G/10G/40G fiber,
  serial), description, enabled or shut, an IPv4 and an IPv6 address.
- **Cables** between ports, with a type (copper straight-through,
  copper crossover, fiber, serial) that is **checked against the ports**:
  - the connect dialog refuses a cable that cannot plug into a port and
    says why;
  - the cable type menu does not offer a cable that does not fit;
  - a cable that stopped fitting after a port type was changed is marked
    on the canvas, with the reason on hover.
- **Loopbacks** and **routes** (default route for IPv4 and IPv6, static
  routes) on routing devices.
- **Validate** — the full edition's checks for these parts of the
  model: cable vs port type, straight vs crossover, speed mismatch,
  dangling cables, a port with two cables, devices with no cable,
  duplicate and unreadable addresses, IPv6 mistakes, loopbacks without
  an address or with a mask wider than a host route, duplicate
  hostnames and port names from the wrong dialect.
- Zones and sticky notes on the canvas, undo and redo, light and dark
  theme.

What it does not have, compared with the full edition: VLANs and
everything built on them, routing protocols, management and hardening,
QoS, NAT and the rest of the derived features, configuration
generation, IP allocation, the hardware catalogue, the report, packet
capture import, connecting to devices and the project history.

## Running it

Two terminals, from this folder. A virtual environment of its own:

```powershell
python -m venv venv
venv\Scripts\pip install -r backend\requirements.txt
cd backend
..\venv\Scripts\python -m uvicorn app.main:app --port 8100 --reload
```

```powershell
cd frontend
npm install
npm run dev
```

Then open <http://localhost:4400>. The ports differ from the full
edition's (8000 and 4321), so both editions can run side by side. The
backend keeps its projects in `backend/netengineer-osnovno.db`, separate
from the full edition's database.

## Demo project

[`examples/demo-osnovna-verzija.json`](examples/demo-osnovna-verzija.json)
is a small company network that uses every feature of this edition at
least once — every device role, all three dialects, every port type,
every cable type, IPv4 and IPv6, loopbacks, default and static routes,
a shut port, a device out of service, a bent cable, zones and notes —
and beside it a zone of deliberate mistakes, one per check that can
arise from the canvas. Validate on it reports those 12 mistakes and
nothing else. The notes on the canvas (in Serbian) say what to look at.

Open it with **Import project…** on the projects page. It is written by
`backend/tools/build_demo.py`; `backend/tests/test_demo.py` checks that
the file is what the script writes, that every feature is in it and
that Validate finds exactly the planted mistakes.

## Checks

```powershell
cd backend; ..\venv\Scripts\python -m pytest
cd frontend; npm run typecheck; npm test
```

`npm run types` regenerates `frontend/src/lib/schema.d.ts` from the
backend's models; `types.conformance.ts` then refuses to compile if the
hand-written types and the models disagree.

## Relation to the full edition

The model is a subset of the full edition's: every class and field here
has the same name and meaning. So:

- a project **exported from this edition imports into the full one**
  unchanged;
- a project from the full edition is **refused here, by name** — the
  import says which settings this edition does not have. Every model
  here forbids unknown fields, because the default would drop them and
  hand back a different network under the same name.

This folder was made from the full edition on 23 December 2026 and is a
copy, not a build of it. The canvas, the cable drawing, the dialogs and
the checks that were kept are the full edition's own code, trimmed to
this model; a fix made in one edition has to be carried to the other by
hand. Files changed in the copy: the model and the API, the validator
registry and the address checks, `NetworkCanvas.tsx`, `DeviceDialog.tsx`
and the editors it holds, `PortPicker.tsx`, the canvas menus, toolbar
and result window, `lib/types.ts`, `lib/api.ts`, `lib/devices.ts`.
