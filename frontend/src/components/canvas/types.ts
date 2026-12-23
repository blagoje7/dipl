/**
 * Types the canvas shares with its parts: the menus, the toolbar
 * actions and the result window each need to name the same things the
 * canvas does.
 */

import type { Finding } from "../../lib/types";
import type { MenuItem } from "../ContextMenu";

/** Content shown in the results window. The basic edition has one: the checks. */
export type ModalContent = { kind: "findings"; findings: Finding[] };

/** An open right-click menu: where it sits and what is in it. */
export interface OpenMenu {
  x: number;
  y: number;
  items: MenuItem[];
}
