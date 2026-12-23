/**
 * NetworkCanvas — the heart of the UI.
 *
 * Interactive drag & drop canvas built with React Flow (@xyflow/react):
 *   - DevicePalette  (left):   drag device types onto the canvas
 *   - React Flow     (center): devices as nodes, cables as edges
 *   - DeviceDialog   (window): opened by clicking a device node
 *
 * Mouse model, following the desktop conventions the user expects:
 *   - MIDDLE drag pans the canvas
 *   - LEFT drag on empty canvas draws a selection box; left drag on a
 *     device moves that device
 *   - RIGHT click opens a menu for whatever is under the pointer —
 *     the canvas, a device, or a cable
 *
 * Drawing a cable is a two-step click, the way Packet Tracer does it:
 * click a device's port indicator and choose the port, then click the
 * other device and choose its port. Moving an end of an existing cable
 * asks the same question with the same dialog, and that dialog refuses
 * a cable that cannot plug into the port.
 *
 * State strategy: the Project object is the single source of truth, and
 * it is held in an undoable history (see useHistory) — so every edit,
 * including ones written long after this comment, is undoable without
 * any per-feature work. Nodes/edges are DERIVED from the project
 * whenever it changes. Device positions live in the project too: React
 * Flow owns them while a drag is in flight and they are committed on
 * drag stop, which is what makes "undo a move" possible.
 *
 * This file is the state and the events: what a click, a drag, a drop
 * or a key means. Four parts that need none of that live beside it in
 * canvas/ -- graph.ts derives the nodes and edges, menus.ts says what
 * each right-click menu offers, toolbarActions.ts is what the toolbar
 * buttons do, and CanvasModals.tsx is the result window.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Background,
  ConnectionMode,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import type {
  Annotation,
  AnnotationKind,
  DeviceRole,
  Finding,
  LinkMedium,
  Point,
  Project,
} from "../lib/types";
import { getProject } from "../lib/api";
import { createAnnotation } from "../lib/annotations";
import { createDevice, shortName, usedPorts } from "../lib/devices";
import { useHistory } from "../lib/useHistory";
import { useTheme } from "../lib/useTheme";
import CanvasModals from "./canvas/CanvasModals";
import { deriveAnnotationNodes, deriveEdges, deriveNodes } from "./canvas/graph";
import { annotationMenu, cableMenu, deviceMenu, paneMenu } from "./canvas/menus";
import { toolbarActions } from "./canvas/toolbarActions";
import type { ModalContent, OpenMenu } from "./canvas/types";
import ContextMenu from "./ContextMenu";
import DeviceDialog from "./DeviceDialog";
import DeviceLink, { type LinkSide } from "./DeviceLink";
import DeviceNode from "./DeviceNode";
import DevicePalette from "./DevicePalette";
import NoteNode from "./NoteNode";
import PortPicker from "./PortPicker";
import ShapeNode from "./ShapeNode";
import Toasts, { type ToastKind, type ToastMessage } from "./Toasts";

interface Props {
  projectId?: string;
}

/**
 * Which port question is on screen. All three use the same dialog, so a
 * cable is attached the same way whether it is new or being moved.
 */
type PortPrompt =
  | { kind: "reconnect"; linkId: string; side: LinkSide; deviceId: string }
  | { kind: "new-source"; deviceId: string }
  | { kind: "new-target"; deviceId: string };

/** A cable started from a device, waiting for its far end to be picked. */
interface Drawing {
  deviceId: string;
  port: string;
}

/**
 * Devices are drawn by DeviceNode; zones and sticky notes are nodes too,
 * so React Flow moves, selects and resizes them with the same machinery
 * rather than needing a second overlay layer of its own.
 */
const NODE_TYPES = { device: DeviceNode, shape: ShapeNode, note: NoteNode };

/** Cables are straight icon-to-icon lines (see DeviceLink). */
const EDGE_TYPES = { device: DeviceLink };

function Canvas({ projectId }: Props) {
  // Fall back to the ?project= query parameter (static Astro build
  // cannot pass dynamic route params to the island)
  const resolvedId =
    projectId ?? new URLSearchParams(window.location.search).get("project") ?? undefined;

  // The project lives in an undoable history. `edit` is the labelled
  // wrapper handed to the side panels: successive keystrokes share the
  // label and fold into one undo step.
  const {
    state: project,
    set: setProject,
    replace: replaceProject,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useHistory<Project | null>(null);

  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  // Messages shown in the canvas corner. Errors stay until dismissed so
  // a long backend message can actually be read; see Toasts.
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  // Failing to load the project is different: there is no canvas to put
  // a toast on, so it replaces the whole view.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalContent | null>(null);
  const [portPrompt, setPortPrompt] = useState<PortPrompt | null>(null);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  // A cable whose first end is chosen, waiting for a device to finish on.
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  // Set when a cable was dragged rather than clicked: the far end is
  // already known, so the target port is asked for straight afterwards.
  const [autoTarget, setAutoTarget] = useState<string | null>(null);
  // Callbacks handed to nodes/edges must stay stable, so they read the
  // in-progress cable from a ref instead of closing over the state.
  const drawingRef = useRef<Drawing | null>(null);
  drawingRef.current = drawing;
  const theme = useTheme();
  const { screenToFlowPosition, fitView } = useReactFlow();

  /** Show a message in the corner of the canvas. */
  const notify = useCallback((message: string, kind: ToastKind = "info") => {
    setToasts((current) => [
      ...current,
      { id: Date.now() + Math.random(), kind, message },
    ]);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  /**
   * Edits coming from the side panels and dialogs. They fire once per
   * keystroke, so they share one label and collapse into a single undo
   * step per burst of typing.
   */
  const editProject = useCallback(
    (next: Project) => setProject(next, "edit"),
    [setProject],
  );

  const closeMenu = useCallback(() => setMenu(null), []);

  /** Add a zone or a note at a canvas position. */
  const addAnnotation = useCallback(
    (kind: AnnotationKind, at: Point, color?: string) => {
      setProject((current) =>
        current
          ? {
              ...current,
              annotations: [
                ...(current.annotations ?? []),
                createAnnotation(kind, at.x, at.y, color),
              ],
            }
          : current,
      );
    },
    [setProject],
  );

  /** Change one annotation (label, text, colour, size after a resize). */
  const updateAnnotation = useCallback(
    (id: string, patch: Partial<Annotation>) => {
      setProject(
        (current) =>
          current
            ? {
                ...current,
                annotations: (current.annotations ?? []).map((a) =>
                  a.id === id ? { ...a, ...patch } : a,
                ),
              }
            : current,
        // Labelled per annotation, so typing a label is one undo step
        `annotation:${id}`,
      );
    },
    [setProject],
  );

  /** Change the cable type of one link. */
  const setMedium = useCallback(
    (linkId: string, medium: LinkMedium) => {
      setProject((current) =>
        current
          ? {
              ...current,
              links: current.links.map((l) => (l.id === linkId ? { ...l, medium } : l)),
            }
          : current,
      );
    },
    [setProject],
  );

  /**
   * An end of a cable was dragged somewhere else.
   *
   * Only the dragged end is released — the other keeps its port, which is
   * the whole point of grabbing one end rather than the whole cable.
   * Dropping on empty canvas (newDeviceId === null) removes the cable.
   */
  const reconnectLink = useCallback(
    (linkId: string, side: LinkSide, newDeviceId: string | null) => {
      // Dropped on empty canvas: the cable goes away.
      if (newDeviceId === null) {
        setProject((current) =>
          current
            ? { ...current, links: current.links.filter((l) => l.id !== linkId) }
            : current,
        );
        notify("Link removed.");
        return;
      }
      // Dropped on a device: which port it lands on decides the addressing
      // and whether the cable fits, so the user picks it (see PortPicker).
      setPortPrompt({ kind: "reconnect", linkId, side, deviceId: newDeviceId });
    },
    [notify, setProject],
  );

  /** Bend points dragged on a cable (diagram readability only). */
  const setWaypoints = useCallback(
    (linkId: string, waypoints: Point[]) => {
      setProject(
        (current) =>
          current
            ? {
                ...current,
                links: current.links.map((l) => (l.id === linkId ? { ...l, waypoints } : l)),
              }
            : current,
        // Labelled per cable so dragging one bend around is one undo
        // step, while bending two different cables stays two.
        `bend:${linkId}`,
      );
    },
    [setProject],
  );

  /**
   * The port indicator on a device was clicked. First click picks where
   * the cable starts, the next one where it ends.
   */
  const startLink = useCallback((deviceId: string) => {
    const current = drawingRef.current;
    if (current && current.deviceId !== deviceId) {
      setPortPrompt({ kind: "new-target", deviceId });
      return;
    }
    setDrawing(null);
    setPortPrompt({ kind: "new-source", deviceId });
  }, []);

  /** Give up on a half-drawn cable. */
  const cancelDrawing = useCallback(() => {
    setDrawing(null);
    setAutoTarget(null);
    setPortPrompt(null);
  }, []);

  /** A port was chosen — finish whichever question was being asked. */
  function confirmPort(port: string, medium?: LinkMedium) {
    if (!portPrompt || !project) return;
    const device = project.devices.find((d) => d.id === portPrompt.deviceId);

    if (portPrompt.kind === "reconnect") {
      const { linkId, side } = portPrompt;
      setProject((current) => {
        if (!current) return current;
        return {
          ...current,
          links: current.links.map((l) =>
            l.id === linkId
              ? side === "a"
                ? { ...l, device_a: portPrompt.deviceId, interface_a: port }
                : { ...l, device_b: portPrompt.deviceId, interface_b: port }
              : l,
          ),
        };
      });
      setPortPrompt(null);
      if (device) notify(`Link connected to ${device.hostname} ${shortName(port)}.`);
      return;
    }

    if (portPrompt.kind === "new-source") {
      setDrawing({ deviceId: portPrompt.deviceId, port });
      // Dragged out of the indicator: the far end is already known.
      setPortPrompt(autoTarget ? { kind: "new-target", deviceId: autoTarget } : null);
      setAutoTarget(null);
      if (!autoTarget && device) {
        notify(`Cable started on ${device.hostname} ${shortName(port)} — now click the other device.`);
      }
      return;
    }

    // new-target: both ends are known, so the cable exists
    const from = drawingRef.current;
    if (!from) {
      setPortPrompt(null);
      return;
    }
    const fromDevice = project.devices.find((d) => d.id === from.deviceId);
    setProject((current) =>
      current
        ? {
            ...current,
            links: [
              ...current.links,
              {
                id: crypto.randomUUID(),
                device_a: from.deviceId,
                interface_a: from.port,
                device_b: portPrompt.deviceId,
                interface_b: port,
                medium: medium ?? "straight_through",
                waypoints: [],
              },
            ],
          }
        : current,
    );
    setDrawing(null);
    setPortPrompt(null);
    if (fromDevice && device) {
      notify(
        `Connected ${fromDevice.hostname} ${shortName(from.port)} to ` +
          `${device.hostname} ${shortName(port)}.`,
      );
    }
  }

  // Load the project once on mount. `replace` rather than `set`: this is
  // a new baseline, and undoing past it would mean another project.
  useEffect(() => {
    if (!resolvedId) return;
    getProject(resolvedId)
      .then(replaceProject)
      .catch((err) => setLoadError(err.message));
  }, [resolvedId, replaceProject]);

  // Re-derive nodes/edges whenever the model changes (add/rename/delete,
  // and every undo or redo, since those change the model too)
  useEffect(() => {
    if (!project) return;
    setNodes((prev) => [
      // Annotations first so they are painted before the devices; their
      // z-index does the real work, this is only tidiness.
      ...deriveAnnotationNodes(project, prev, updateAnnotation),
      ...deriveNodes(project, prev, startLink, drawing?.deviceId ?? null),
    ]);
    setEdges((prev) => deriveEdges(project, prev, reconnectLink, setWaypoints));
  }, [
    project,
    reconnectLink,
    setWaypoints,
    startLink,
    drawing,
    updateAnnotation,
  ]);

  /** React Flow position/selection changes (dragging nodes around). */
  const onNodesChange = useCallback(
    (changes: NodeChange[]) => setNodes((ns) => applyNodeChanges(changes, ns)),
    [],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => setEdges((es) => applyEdgeChanges(changes, es)),
    [],
  );

  /**
   * A drag finished: write the new positions into the model.
   *
   * Only on drag STOP, never on every pointer move — otherwise one drag
   * across the canvas would leave hundreds of undo steps behind.
   */
  const onNodeDragStop = useCallback(
    (_event: MouseEvent | TouchEvent, _node: Node, dragged: Node[]) => {
      const moved = new Map(dragged.map((n) => [n.id, n.position]));
      setProject((current) => {
        if (!current) return current;
        return {
          ...current,
          devices: current.devices.map((device) => {
            const at = moved.get(device.id);
            return at && (at.x !== device.x || at.y !== device.y)
              ? { ...device, x: at.x, y: at.y }
              : device;
          }),
          // Zones and notes are dragged the same way and have to be
          // written back the same way, or they would snap back.
          annotations: (current.annotations ?? []).map((annotation) => {
            const at = moved.get(annotation.id);
            return at && (at.x !== annotation.x || at.y !== annotation.y)
              ? { ...annotation, x: at.x, y: at.y }
              : annotation;
          }),
        };
      });
    },
    [setProject],
  );

  /**
   * Clicking a device opens its settings — unless a cable is half drawn,
   * in which case the click says where that cable ends.
   */
  const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
    // Zones and notes have no settings dialog and are not cable ends
    if (node.type !== "device") return;
    const current = drawingRef.current;
    if (current) {
      if (current.deviceId !== node.id) {
        setPortPrompt({ kind: "new-target", deviceId: node.id });
      }
      return;
    }
    setEditingDeviceId(node.id);
  }, []);

  /** A cable dragged out of the port indicator: both devices are known,
   *  so ask for the two ports back to back. */
  const onConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target) return;
    if (connection.source === connection.target) return; // no self-links
    setAutoTarget(connection.target);
    setPortPrompt({ kind: "new-source", deviceId: connection.source });
  }, []);

  /** Clicking empty canvas abandons a half-drawn cable. */
  const onPaneClick = useCallback(() => {
    closeMenu();
    if (drawingRef.current) {
      setDrawing(null);
      notify("Cable cancelled.");
    }
  }, [closeMenu, notify]);

  /** Devices deleted on the canvas (Delete key) — remove from the model. */
  const onNodesDelete = useCallback(
    (deleted: Node[]) => {
      // One selection box can catch devices, zones and notes at once, so
      // the deletion has to be sorted out by what each node actually is.
      const deviceIds = new Set(
        deleted.filter((n) => n.type === "device").map((n) => n.id),
      );
      const annotationIds = new Set(
        deleted.filter((n) => n.type !== "device").map((n) => n.id),
      );
      setEditingDeviceId(null);
      setProject((current) =>
        current
          ? {
              ...current,
              devices: current.devices.filter((d) => !deviceIds.has(d.id)),
              // Links attached to a deleted device must go too
              links: current.links.filter(
                (l) => !deviceIds.has(l.device_a) && !deviceIds.has(l.device_b),
              ),
              annotations: (current.annotations ?? []).filter(
                (a) => !annotationIds.has(a.id),
              ),
            }
          : current,
      );
    },
    [setProject],
  );

  const onEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      const ids = new Set(deleted.map((e) => e.id));
      setProject((current) =>
        current ? { ...current, links: current.links.filter((l) => !ids.has(l.id)) } : current,
      );
    },
    [setProject],
  );

  /** Add a device of `role` at a canvas position (palette drop, menu). */
  const addDevice = useCallback(
    (role: DeviceRole, at: Point) => {
      setProject((current) =>
        current
          ? {
              ...current,
              devices: [...current.devices, createDevice(role, current.devices, at.x, at.y)],
            }
          : current,
      );
    },
    [setProject],
  );

  /** Palette drop: create a device of the dragged role at the drop point. */
  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });

      // Zones and notes travel under their own key, carrying the colour
      // of the swatch that was dragged.
      const annotation = event.dataTransfer.getData("application/netengineer-annotation");
      if (annotation) {
        const [kind, color] = annotation.split(":");
        addAnnotation(kind as AnnotationKind, at, color);
        return;
      }

      const role = event.dataTransfer.getData("application/netengineer-role") as DeviceRole;
      if (!role) return;
      addDevice(role, at);
    },
    [addAnnotation, addDevice, screenToFlowPosition],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  /**
   * Point at whatever a finding is about.
   *
   * A message naming two hostnames still leaves the user scanning the
   * diagram for them. Selecting the cable or device and bringing it into
   * view turns a finding from a description into a place.
   */
  const revealFinding = useCallback(
    (finding: Finding) => {
      const link = finding.link_id
        ? project?.links.find((l) => l.id === finding.link_id)
        : undefined;
      // A finding about a cable is shown by its two ends: a cable alone
      // has nothing to fit the view around.
      const deviceIds = link
        ? [link.device_a, link.device_b]
        : finding.device_id
          ? [finding.device_id]
          : [];
      if (deviceIds.length === 0) return;

      setNodes((ns) => ns.map((n) => ({ ...n, selected: deviceIds.includes(n.id) })));
      setEdges((es) => es.map((e) => ({ ...e, selected: e.id === finding.link_id })));
      setModal(null);
      fitView({
        nodes: deviceIds.map((id) => ({ id })),
        duration: 300,
        padding: 0.45,
        maxZoom: 1.3,
      });
    },
    [fitView, project],
  );

  /** Select every device and cable (Ctrl+A, or the canvas menu). */
  const selectAll = useCallback((selected: boolean) => {
    setNodes((ns) => ns.map((n) => ({ ...n, selected })));
    setEdges((es) => es.map((e) => ({ ...e, selected })));
  }, []);

  // Keyboard: undo/redo and select-all. React Flow handles Delete
  // itself (and ignores keys typed into inputs); these shortcuts need
  // the same guard, or Ctrl+Z in a text field would revert the model
  // instead of the text the user is editing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        redo();
      } else if (key === "a") {
        event.preventDefault();
        selectAll(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, selectAll]);

  /* ---------------------------------------------------- right-click menus */

  /** Right-click on empty canvas. */
  const onPaneContextMenu = useCallback(
    (event: React.MouseEvent | MouseEvent) => {
      event.preventDefault();
      const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setMenu({
        x: event.clientX,
        y: event.clientY,
        items: paneMenu(at, {
          addDevice,
          addAnnotation,
          canUndo,
          canRedo,
          undo,
          redo,
          selectAll,
          fitView,
        }),
      });
    },
    [
      addAnnotation,
      addDevice,
      canRedo,
      canUndo,
      fitView,
      redo,
      screenToFlowPosition,
      selectAll,
      undo,
    ],
  );

  /** Right-click on a device. */
  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: Node) => {
      event.preventDefault();

      // Zones and notes are nodes too, and get a menu about colour and
      // fill rather than about ports and services.
      if (node.type !== "device") {
        const annotation = project?.annotations?.find((a) => a.id === node.id);
        if (!annotation) return;
        setMenu({
          x: event.clientX,
          y: event.clientY,
          items: annotationMenu(annotation, node, { updateAnnotation, onNodesDelete }),
        });
        return;
      }

      const device = project?.devices.find((d) => d.id === node.id);
      if (!device) return;

      setMenu({
        x: event.clientX,
        y: event.clientY,
        items: deviceMenu(device, node, {
          setEditingDeviceId,
          setProject,
          onNodesDelete,
        }),
      });
    },
    [onNodesDelete, project, setProject, updateAnnotation],
  );

  /** Right-click on a cable. */
  const onEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      event.preventDefault();
      if (!project) return;
      const link = project.links.find((l) => l.id === edge.id);
      if (!link) return;
      const deviceA = project.devices.find((d) => d.id === link.device_a);
      const deviceB = project.devices.find((d) => d.id === link.device_b);
      const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });

      setMenu({
        x: event.clientX,
        y: event.clientY,
        items: cableMenu(link, edge, deviceA, deviceB, at, {
          setMedium,
          setWaypoints,
          onEdgesDelete,
        }),
      });
    },
    [onEdgesDelete, project, screenToFlowPosition, setMedium, setWaypoints],
  );

  /* ---------------------------------------------------------- toolbar */

  const { handleSave, handleValidate, handleExportProject } = toolbarActions({
    project,
    setModal,
    notify,
  });

  if (!project) {
    return (
      <p style={{ padding: 16 }} className={loadError ? "error" : undefined}>
        {loadError ? `Load failed: ${loadError}` : "Loading project..."}
      </p>
    );
  }

  const promptDevice = portPrompt
    ? project.devices.find((d) => d.id === portPrompt.deviceId)
    : null;
  // Ports taken by other cables. When an end is being moved, the cable
  // being moved does not count against itself.
  const promptLinks =
    portPrompt?.kind === "reconnect"
      ? project.links.filter((l) => l.id !== portPrompt.linkId)
      : project.links;
  // Moving an end on the device it already sits on keeps its own port
  // selectable rather than showing it as "in use".
  // The far end of a cable being drawn, so the dialog can suggest the
  // right kind of cable for the pair.
  const promptPeer = (() => {
    if (portPrompt?.kind !== "new-target" || !drawing) return undefined;
    const from = project.devices.find((d) => d.id === drawing.deviceId);
    const iface = from?.interfaces.find((i) => i.name === drawing.port);
    return from && iface
      ? {
          role: from.role,
          portType: iface.port_type,
          label: `${from.hostname} ${shortName(iface.name)}`,
        }
      : undefined;
  })();
  const promptCurrentPort = (() => {
    if (portPrompt?.kind !== "reconnect") return null;
    const link = project.links.find((l) => l.id === portPrompt.linkId);
    if (!link) return null;
    return portPrompt.side === "a" ? link.interface_a : link.interface_b;
  })();
  // A cable being moved already has a type, and the port it moves to has
  // to take it.
  const promptFixedMedium =
    portPrompt?.kind === "reconnect"
      ? project.links.find((l) => l.id === portPrompt.linkId)?.medium
      : undefined;

  return (
    <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
      <DevicePalette />

      <section className="canvas-wrap">
        <div className="canvas-toolbar">
          <span className="project-title">{project.name}</span>
          <button className="btn-primary" onClick={handleSave}>Save</button>
          <button onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">↶</button>
          <button onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">↷</button>
          <button onClick={handleValidate} title="Check cables, addresses and port names">
            Validate
          </button>
          <button onClick={handleExportProject} title="Download the design as a file">
            Export project
          </button>
          <span className="edition-badge" title="Devices, ports, addresses, cables, loopbacks and routes">
            Basic edition
          </span>
        </div>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          // Loose mode: a cable can be drawn from whichever side is
          // closest, instead of only bottom -> top.
          connectionMode={ConnectionMode.Loose}
          colorMode={theme}
          // --- mouse model ---
          // Middle button (1) pans, so the left button is free for the
          // selection box; dragging a device still moves the device,
          // because React Flow gives node drags priority over it.
          panOnDrag={[1]}
          selectionOnDrag
          // Partial: touching a node with the box is enough to catch it,
          // which is how a desktop file manager behaves.
          selectionMode={SelectionMode.Partial}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          onNodeDragStop={onNodeDragStop}
          onPaneClick={onPaneClick}
          onPaneContextMenu={onPaneContextMenu}
          onNodeContextMenu={onNodeContextMenu}
          onEdgeContextMenu={onEdgeContextMenu}
          // Click-to-connect is handled by the port indicator, not by
          // React Flow, so its own click pairing stays out of the way.
          connectOnClick={false}
          onConnect={onConnect}
          onNodesDelete={onNodesDelete}
          onEdgesDelete={onEdgesDelete}
          onDrop={onDrop}
          onDragOver={onDragOver}
          fitView
          style={{ background: "transparent" }}
        >
          {/* Grid dots: React Flow needs a concrete colour, not a CSS variable */}
          <Background color={theme === "light" ? "#ccd6e6" : "#24304d"} gap={22} />
          <Controls />
        </ReactFlow>
        <Toasts toasts={toasts} onDismiss={dismissToast} />
      </section>

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={closeMenu} />}

      {editingDeviceId && (
        <DeviceDialog
          project={project}
          deviceId={editingDeviceId}
          onChange={editProject}
          onClose={() => setEditingDeviceId(null)}
        />
      )}

      {portPrompt && promptDevice && (
        <PortPicker
          device={promptDevice}
          taken={usedPorts(promptDevice, promptLinks)}
          currentPort={promptCurrentPort}
          // Only the second end of a NEW cable asks for the cable type:
          // by then both ports are known, and a cable has one type.
          askMedium={portPrompt.kind === "new-target"}
          fixedMedium={promptFixedMedium}
          peer={promptPeer}
          onConfirm={confirmPort}
          onCancel={cancelDrawing}
        />
      )}

      <CanvasModals modal={modal} setModal={setModal} revealFinding={revealFinding} />
    </div>
  );
}

/** ReactFlowProvider is required for useReactFlow (coordinate conversion). */
export default function NetworkCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
