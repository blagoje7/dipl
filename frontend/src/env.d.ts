/// <reference types="astro/client" />

/**
 * The settings the browser is allowed to see.
 *
 * Astro only exposes variables prefixed `PUBLIC_` to client code, which
 * is the right boundary here: the API's address is something the browser
 * has to know by definition, and nothing else about the deployment is.
 */
interface ImportMetaEnv {
  /**
   * Where the backend is, without the `/api` suffix. Unset means
   * http://localhost:8100 — the two halves on one machine, which is how
   * this tool is normally run (8100 rather than the full edition's 8000,
   * so the two editions can run side by side).
   */
  readonly PUBLIC_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
