/**
 * ContextMenu — the right-click menu on the canvas.
 *
 * One component serves all three menus (canvas, device, cable); the
 * canvas decides what goes in them. Items are plain data, so a menu is
 * built where the action lives rather than here.
 *
 * Positioned in screen coordinates and flipped when it would run off
 * the viewport, so a right-click near the bottom edge still shows the
 * whole menu.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** One row in a menu. Exactly one shape applies per item. */
export type MenuItem =
  | { separator: true }
  | { heading: string }
  | {
      label: string;
      onSelect?: () => void;
      /** Nested menu; shown on hover. Ignored when onSelect is set. */
      items?: MenuItem[];
      disabled?: boolean;
      /** Destructive actions are tinted (delete). */
      danger?: boolean;
      /** Right-aligned hint, e.g. a keyboard shortcut. */
      hint?: string;
      /** Shown on hover: why an entry is disabled, when it is. */
      title?: string;
    };

interface Props {
  /** Where the click happened, in client/screen coordinates. */
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

/** Keeps the menu inside the viewport by flipping it over the anchor. */
function useFlip(x: number, y: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const margin = 8;
    setAt({
      left: x + width > window.innerWidth - margin ? Math.max(margin, x - width) : x,
      top: y + height > window.innerHeight - margin ? Math.max(margin, y - height) : y,
    });
  }, [x, y]);

  return { ref, at };
}

export default function ContextMenu({ x, y, items, onClose }: Props) {
  const { ref, at } = useFlip(x, y);
  // Which submenu is open, by item index
  const [openSub, setOpenSub] = useState<number | null>(null);

  // Escape, a click anywhere else, or scrolling the canvas all dismiss
  // the menu — the same three ways every desktop menu closes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as globalThis.Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("wheel", onClose, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("wheel", onClose);
    };
  }, [onClose, ref]);

  function renderItems(list: MenuItem[], nested: boolean) {
    return list.map((item, index) => {
      if ("separator" in item) return <div key={index} className="context-menu-separator" />;
      if ("heading" in item) {
        return (
          <div key={index} className="context-menu-heading">
            {item.heading}
          </div>
        );
      }

      const hasSub = !!item.items?.length;
      return (
        <div
          key={index}
          className="context-menu-row"
          onMouseEnter={() => !nested && setOpenSub(hasSub ? index : null)}
        >
          <button
            type="button"
            className={`context-menu-item${item.danger ? " is-danger" : ""}`}
            disabled={item.disabled}
            title={item.title}
            onClick={() => {
              if (hasSub || !item.onSelect) return;
              item.onSelect();
              onClose();
            }}
          >
            <span className="context-menu-label">{item.label}</span>
            {item.hint && <span className="context-menu-hint">{item.hint}</span>}
            {hasSub && <span className="context-menu-arrow">›</span>}
          </button>

          {hasSub && openSub === index && (
            <div className="context-menu context-menu-sub">
              {renderItems(item.items ?? [], true)}
            </div>
          )}
        </div>
      );
    });
  }

  return (
    <div
      ref={ref}
      className="context-menu"
      style={{ left: at.left, top: at.top }}
      // The menu lives on the canvas, which has its own right-click
      // handler — without this, right-clicking the menu reopens it.
      onContextMenu={(event) => event.preventDefault()}
    >
      {renderItems(items, false)}
    </div>
  );
}
