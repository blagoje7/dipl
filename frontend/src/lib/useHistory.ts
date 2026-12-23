/**
 * useHistory — undoable state, used for the Project document.
 *
 * The canvas keeps the whole project in one state value, so undo is
 * simply "go back to the previous value". That makes every feature
 * undoable for free: a change nobody wrote undo code for still ends up
 * in the history, because it had to go through `set` to be applied.
 *
 * Two ways to change the state, and the difference matters:
 *   - `set`     — a user edit. Pushes the previous value onto the past.
 *   - `replace` — a new baseline (loading a project from the server).
 *                 Clears the history, because undoing past a load would
 *                 mean reverting to a *different project*.
 *
 * COALESCING: typing in a text field fires one change per keystroke,
 * which would bury the history under 40 single-letter steps. Calls that
 * carry the same `label` within COALESCE_MS fold into the previous
 * entry instead of adding one, so a burst of typing is one undo step.
 * Pass a label for edits that repeat; leave it off for discrete actions
 * (adding a device, deleting a cable) that should always stand alone.
 */

import { useCallback, useMemo, useState } from "react";

/** How long two same-labelled changes may be apart and still merge. */
const COALESCE_MS = 500;

/** Undo steps kept. Each one holds a whole project, hence a cap. */
const LIMIT = 50;

/** Either a new value or a function of the current one, like useState. */
type Update<T> = T | ((previous: T) => T);

interface Entry<T> {
  value: T;
  /** What kind of change produced this value (used for coalescing). */
  label?: string;
  at: number;
}

interface Timeline<T> {
  past: Entry<T>[];
  present: Entry<T>;
  future: Entry<T>[];
}

export interface History<T> {
  state: T;
  /** Apply a user edit (undoable). */
  set: (update: Update<T>, label?: string) => void;
  /** Install a new baseline and forget the history. */
  replace: (update: Update<T>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Number of undo steps available (shown in the button tooltip). */
  depth: number;
}

function resolve<T>(update: Update<T>, previous: T): T {
  return typeof update === "function" ? (update as (p: T) => T)(previous) : update;
}

export function useHistory<T>(initial: T): History<T> {
  const [timeline, setTimeline] = useState<Timeline<T>>({
    past: [],
    present: { value: initial, at: 0 },
    future: [],
  });

  // Every mutator below works off the functional form of setState, so
  // none of them closes over the timeline — their identity stays stable
  // for the lifetime of the component. That matters because they are
  // handed down to nodes and edges, which would otherwise re-render on
  // every single change.
  const set = useCallback((update: Update<T>, label?: string) => {
    setTimeline((current) => {
      const value = resolve(update, current.present.value);
      // Nothing actually changed — don't manufacture an undo step.
      if (value === current.present.value) return current;

      const now = Date.now();
      const mergeable =
        label !== undefined &&
        label === current.present.label &&
        now - current.present.at < COALESCE_MS;

      // Merging rewrites the current entry, so the past is untouched and
      // the whole burst of typing undoes in one go.
      if (mergeable) {
        return { ...current, present: { value, label, at: now }, future: [] };
      }
      return {
        past: [...current.past, current.present].slice(-LIMIT),
        present: { value, label, at: now },
        // Any new edit abandons the redo branch, as every editor does.
        future: [],
      };
    });
  }, []);

  const replace = useCallback((update: Update<T>) => {
    setTimeline((current) => ({
      past: [],
      present: { value: resolve(update, current.present.value), at: Date.now() },
      future: [],
    }));
  }, []);

  const undo = useCallback(() => {
    setTimeline((current) => {
      const previous = current.past[current.past.length - 1];
      if (!previous) return current;
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setTimeline((current) => {
      const [next, ...rest] = current.future;
      if (!next) return current;
      return {
        past: [...current.past, current.present].slice(-LIMIT),
        present: next,
        future: rest,
      };
    });
  }, []);

  return useMemo(
    () => ({
      state: timeline.present.value,
      set,
      replace,
      undo,
      redo,
      canUndo: timeline.past.length > 0,
      canRedo: timeline.future.length > 0,
      depth: timeline.past.length,
    }),
    [timeline, set, replace, undo, redo],
  );
}
