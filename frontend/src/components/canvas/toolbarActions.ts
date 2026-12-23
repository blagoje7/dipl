/**
 * What the toolbar buttons do.
 *
 * Validating and exporting start the same way -- save, then ask the
 * backend about the saved design -- because the backend works from the
 * STORED project: checking unsaved edits would describe a design that
 * only exists on screen.
 *
 * Not a hook: it holds no state of its own. The canvas calls it on
 * every render with the state it needs.
 */

import { exportProject, saveProject, validateProject } from "../../lib/api";
import { downloadBlob } from "../../lib/download";
import type { Project } from "../../lib/types";
import type { ToastKind } from "../Toasts";
import type { ModalContent } from "./types";

interface Needs {
  project: Project | null;
  setModal: (modal: ModalContent | null) => void;
  notify: (message: string, kind?: ToastKind) => void;
}

export function toolbarActions({ project, setModal, notify }: Needs) {
  /** Persist the model to the backend. Returns the saved project. */
  async function save(): Promise<Project | null> {
    if (!project) return null;
    await saveProject(project);
    return project;
  }

  /** Toolbar: plain save with status feedback. */
  async function handleSave() {
    try {
      await save();
      notify("Saved.");
    } catch (err) {
      notify(`Save failed: ${(err as Error).message}`, "error");
    }
  }

  /** Toolbar: save, then run validation and show findings. */
  async function handleValidate() {
    try {
      const saved = await save();
      if (!saved) return;
      const findings = await validateProject(saved.id);
      setModal({ kind: "findings", findings });
    } catch (err) {
      notify(`Validation failed: ${(err as Error).message}`, "error");
    }
  }

  /** Toolbar: the whole design as a file, for keeping or moving. */
  async function handleExportProject() {
    try {
      const saved = await save();
      if (!saved) return;
      const document_ = await exportProject(saved.id);
      downloadBlob(
        JSON.stringify(document_, null, 2),
        "application/json",
        `${saved.name}.netengineer.json`,
      );
      notify("Project exported.");
    } catch (err) {
      notify(`Export failed: ${(err as Error).message}`, "error");
    }
  }

  return { handleSave, handleValidate, handleExportProject };
}
