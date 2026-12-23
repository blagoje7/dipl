// Astro configuration.
// React integration is enabled only for interactive "islands"
// (the network canvas); everything else stays static Astro.
import { defineConfig } from "astro/config";
import react from "@astrojs/react";

export default defineConfig({
  integrations: [react()],
  // Port 4400 rather than Astro's 4321, which the full edition uses, so
  // the two editions can run side by side. The backend's CORS list
  // names this origin (NETENGINEER_FRONTEND_ORIGIN).
  server: { port: 4400 },
  // No dev proxy for the API. The browser talks to the backend
  // directly, at PUBLIC_API_URL or localhost:8100 by default (see
  // src/lib/api.ts), and the backend names this origin in its CORS
  // list. A proxy would hide that the two are separate services, which
  // they are -- the API is usable, and documented at /docs, without
  // this frontend running at all.
});
