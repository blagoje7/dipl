/**
 * Backend API client.
 *
 * All HTTP communication with the FastAPI backend goes through this
 * module so components never build URLs themselves.
 */

import type { Finding, PortNaming, Project, ProjectExport } from "./types";

// Where the backend is. The default is the other half of this tool on
// the same machine, which is how it is normally run; PUBLIC_API_URL
// moves it without a code change. See src/env.d.ts. Port 8100 rather
// than the full edition's 8000, so the two editions can run side by side.
const API_BASE = `${import.meta.env.PUBLIC_API_URL ?? "http://localhost:8100"}/api`;

/** Summary row returned by the project list endpoint. */
export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  device_count: number;
  updated_at: string;
}

/** Generic JSON fetch helper with basic error handling. */
async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    // Try to surface FastAPI's {detail: ...} error message
    let detail = response.statusText;
    try {
      const body = await response.json();
      if (body.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      /* non-JSON error body — keep statusText */
    }
    throw new Error(`API error ${response.status}: ${detail}`);
  }
  return response.json() as Promise<T>;
}

/* --- projects ---------------------------------------------------------- */

/** List all saved projects (summary info). */
export function listProjects() {
  return request<ProjectSummary[]>("/topology/projects");
}

/** Create a new empty project. */
export function createProject(name: string, description?: string) {
  return request<Project>("/topology/projects", {
    method: "POST",
    body: JSON.stringify({ name, description }),
  });
}

/** Load the full topology of one project. */
export function getProject(projectId: string) {
  return request<Project>(`/topology/projects/${projectId}`);
}

/** Save the full topology of a project. */
export function saveProject(project: Project) {
  return request<Project>(`/topology/projects/${project.id}`, {
    method: "PUT",
    body: JSON.stringify(project),
  });
}

/** Delete a project. */
export function deleteProject(projectId: string) {
  return request<{ deleted: string }>(`/topology/projects/${projectId}`, {
    method: "DELETE",
  });
}

/* --- export / import ---------------------------------------------------- */

/** The whole design as one document, for keeping or moving. */
export function exportProject(projectId: string) {
  return request<ProjectExport>(`/topology/projects/${projectId}/export`);
}

/**
 * Create a project from an exported document.
 *
 * The result is always a NEW project: importing an export taken from
 * this same installation copies it rather than overwriting the original.
 */
export function importProject(document: ProjectExport) {
  return request<Project>("/topology/projects/import", {
    method: "POST",
    body: JSON.stringify(document),
  });
}

/* --- checks and naming --------------------------------------------------- */

/** Run the design checks on the stored project. */
export function validateProject(projectId: string) {
  return request<Finding[]>(`/validation/${projectId}`, { method: "POST" });
}

/**
 * How every dialect spells its ports. Fetched once per page and shared:
 * the table cannot change while the page is open. A failed fetch is
 * forgotten, so the next caller tries again.
 */
let portNaming: Promise<PortNaming[]> | null = null;

export function fetchPortNaming(): Promise<PortNaming[]> {
  if (!portNaming) {
    portNaming = request<PortNaming[]>("/hardware/naming");
    portNaming.catch(() => {
      portNaming = null;
    });
  }
  return portNaming;
}
