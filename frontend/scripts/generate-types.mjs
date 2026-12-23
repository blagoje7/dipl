/**
 * Generate src/lib/schema.d.ts from the backend's own OpenAPI document.
 *
 * The hand-written types in src/lib/types.ts are not replaced by this.
 * They are kept, because they carry the explanations of what each field
 * means and because the frontend's view of "required" is often the more
 * useful one: a field with a default is optional to the schema and
 * always present in what the API actually sends. What the generated
 * file is for is src/lib/types.conformance.ts, which compares the two
 * field by field and refuses to compile when they disagree.
 *
 * The document comes from importing the FastAPI application, not from a
 * request to a running server. A generator that needs a server started
 * first is a generator nobody runs, and CI has no server.
 *
 *     npm run types        # rewrite src/lib/schema.d.ts
 *
 * The output is committed, so the conformance check runs for anyone who
 * has only Node. Python is needed to refresh it, and CI refreshes it on
 * every push to make sure the committed copy is still the truth.
 */

import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import openapiTS, { astToString } from "openapi-typescript";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const backend = join(root, "backend");
const target = join(here, "..", "src", "lib", "schema.d.ts");

/**
 * An interpreter that can import the backend. The project's own venv
 * when there is one; otherwise whatever `python` means here, which is
 * what CI has after installing the requirements.
 */
function interpreter() {
  const candidates = [
    join(root, "venv", "Scripts", "python.exe"),
    join(root, "venv", "bin", "python"),
    join(root, ".venv", "Scripts", "python.exe"),
    join(root, ".venv", "bin", "python"),
  ];
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return process.env.PYTHON ?? "python";
}

const BANNER = `/**
 * GENERATED FILE -- do not edit.
 *
 * The backend's OpenAPI document as TypeScript, written by
 * scripts/generate-types.mjs. Run \`npm run types\` after changing a
 * Pydantic model.
 *
 * Nothing in the application imports this directly. It exists so that
 * src/lib/types.conformance.ts can hold the hand-written types in
 * src/lib/types.ts up against it, and so a model that gains a field
 * stops the build instead of quietly leaving the UI behind.
 */

`;

const document = execFileSync(interpreter(), ["tools/openapi_schema.py"], {
  cwd: backend,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});

const ast = await openapiTS(JSON.parse(document));
writeFileSync(target, BANNER + astToString(ast), "utf8");

const schemas = Object.keys(JSON.parse(document).components?.schemas ?? {}).length;
console.log(`src/lib/schema.d.ts written: ${schemas} schemas`);
