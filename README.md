# NetEngineer

What it has:

- **Projects** - create, open, save, delete, export to a file and import from one.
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
- **Validate** - the full edition's checks for these parts of the model:
  - cable vs port type,
  - straight vs crossover,
  - speed mismatch,
  - dangling cables,
  - a port with two cables,
  - devices with no cable,
  - duplicate and unreadable addresses,
  - IPv6 mistakes,
  - loopbacks without an address or with a mask wider than a host route,
  - duplicate hostnames and port names from the wrong dialect.
- Zones and sticky notes on the canvas, undo and redo, light and dark
  theme.

How to start it:

Python 3 (developed with 3.13), Node.js 18.20.8+, 20.3+ or 22+

- *Optional (recommended)*: create a virtual environment and activate it
  - `python -m venv venv`
  - `venv\Scripts\Activate.ps1`
- **Install requirements** (first run only):
  - inside `backend`:
    - `python -m pip install -r requirements.txt`
- **Start backend** (first terminal):
  - inside `backend`:
    - `python -m uvicorn app.main:app --port 8100 --reload`
- **Start frontend** (second terminal):
  - inside `frontend`:
    - `npm install` (first run only)
    - `npm run dev`
- **Open** http://localhost:4400
- *Optional*: load the demo with **Import project…** → `examples/demo-osnovna-verzija.json`
