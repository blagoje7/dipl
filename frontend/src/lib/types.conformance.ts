/**
 * The type roll call: the hand-written types held up against the
 * backend's own schema.
 *
 * Nothing here runs. The file exists to be compiled -- every check
 * below is a type that collapses to `never` while the two sides agree
 * and stops `npm run typecheck` with the offending NAME in the error
 * message when they do not.
 *
 * Why this and not generated types everywhere. The obvious fix for a
 * hand-written mirror is to delete it and use `schema.d.ts` directly.
 * Two things argue against it. The generated types carry no
 * explanations, and the explanations in `types.ts` are a good part of
 * what makes the model readable. And the schema's idea of "required" is
 * not the frontend's: a Pydantic field with a default is optional in
 * the schema and always present in what the API sends, so generated
 * types would make `device.interfaces` possibly-undefined in a few
 * hundred places that are never undefined in practice.
 *
 * So the mirror stays and the drift is made impossible to miss instead.
 * This is the same discipline the backend uses for its validation rules
 * and its command dictionary: not a note asking somebody to remember,
 * but a check that fails.
 *
 * What is checked, and what is not:
 *
 * - FIELD NAMES, both ways. A field added to a Pydantic model and not
 *   here, or left here after the model dropped it, is drift and fails.
 * - ENUM MEMBERS, both ways. A fourth vendor, or a renamed role, fails.
 * - EVERY SCHEMA IS ACCOUNTED FOR. A new Pydantic model is either
 *   mirrored below or named in `NOT_MIRRORED` with a reason. It cannot
 *   simply not be noticed.
 * - Field TYPES are not compared, for the required/optional reason
 *   above. The names and the enum members are where drift actually
 *   hurts: a mistyped field name silently reads `undefined`, and that
 *   is what this catches.
 *
 * When a check fails, the message names the model. To see which field:
 *
 *     type Gap = Exclude<keyof Backend["Device"], keyof Device>;
 *
 * and hover it.
 */

import type { ProjectSummary } from "./api";
import type { components } from "./schema";
import type {
  Annotation,
  AnnotationKind,
  Device,
  DeviceRole,
  Interface,
  Link,
  LinkMedium,
  LoopbackConfig,
  Point,
  PortNaming,
  PortType,
  Project,
  StaticRoute,
  Vendor,
} from "./types";

type Backend = components["schemas"];

/* ------------------------------------------------------------ the pairs */

/**
 * Hand-written object types, keyed by their name in the schema.
 *
 * The key is what the backend calls the model; the value is our mirror
 * of it. They are the same name in every case, and keeping the key
 * explicit is what lets the accounting check below work.
 */
interface MirroredObjects {
  Annotation: Annotation;
  Device: Device;
  Interface: Interface;
  Link: Link;
  LoopbackConfig: LoopbackConfig;
  Point: Point;
  PortNaming: PortNaming;
  Project: Project;
  ProjectSummary: ProjectSummary;
  StaticRoute: StaticRoute;
}

/** Hand-written string unions, keyed by the enum's name in the schema. */
interface MirroredUnions {
  AnnotationKind: AnnotationKind;
  DeviceRole: DeviceRole;
  LinkMedium: LinkMedium;
  PortType: PortType;
  Vendor: Vendor;
}

/**
 * Schemas the frontend deliberately does not mirror. Each one is here
 * because of a decision, not because nobody looked:
 *
 * - The request body for a new project is built inline where it is
 *   sent, from arguments the caller already holds.
 * - FastAPI's own error envelope is read as a message string by
 *   `request()` in api.ts, which is all the UI does with it.
 */
type NOT_MIRRORED =
  // request bodies
  | "ProjectCreate"
  // FastAPI's validation-error envelope
  | "HTTPValidationError"
  | "ValidationError";

/* ------------------------------------------------------- the checks */

/**
 * Fails to compile unless `T` is `never`. The error reads
 * "Type '"Device"' does not satisfy the constraint 'never'", which
 * names what drifted.
 */
type Nothing<T extends never> = T;

/** Models whose field names are not the same on both sides. */
type ObjectsThatDrifted = {
  [K in keyof MirroredObjects]: K extends keyof Backend
    ?
        | Exclude<keyof Backend[K], keyof MirroredObjects[K]>
        | Exclude<keyof MirroredObjects[K], keyof Backend[K]> extends never
      ? never
      : K
    : K;
}[keyof MirroredObjects];

/** Unions whose members are not the same on both sides. */
type UnionsThatDrifted = {
  [K in keyof MirroredUnions]: K extends keyof Backend
    ?
        | Exclude<Backend[K], MirroredUnions[K]>
        | Exclude<MirroredUnions[K], Backend[K]> extends never
      ? never
      : K
    : K;
}[keyof MirroredUnions];

/** Schemas that are neither mirrored nor declared unmirrored. */
type SchemasUnaccountedFor = Exclude<
  keyof Backend,
  keyof MirroredObjects | keyof MirroredUnions | NOT_MIRRORED
>;

/** Names declared unmirrored that the backend no longer has. */
type NamesThatNoLongerExist = Exclude<NOT_MIRRORED, keyof Backend>;

// Exported because they exist to be *checked*, not read: nothing
// imports them, and `noUnusedLocals` would otherwise object to the only
// four declarations in the project whose whole purpose is to fail.
export type _Objects = Nothing<ObjectsThatDrifted>;
export type _Unions = Nothing<UnionsThatDrifted>;
export type _Accounted = Nothing<SchemasUnaccountedFor>;
export type _Stale = Nothing<NamesThatNoLongerExist>;
