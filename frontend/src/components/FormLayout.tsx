/**
 * The two pieces the device dialog is laid out with: a collapsible
 * section under a panel-style heading, and a grid for the form fields
 * inside one.
 *
 * They used to be private to DeviceDialog. Its sections are separate
 * components now, and a section that lays out its own fields needs the
 * same grid the dialog uses.
 */

import type { ReactNode } from "react";

/** Collapsible section with the panel-style uppercase heading. */
export function Section({ title, defaultOpen = false, children }: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={defaultOpen} style={{ borderTop: "1px solid var(--border)", padding: "8px 0" }}>
      <summary
        style={{
          cursor: "pointer",
          fontSize: 11,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color: "var(--text-faint)",
          padding: "4px 0",
        }}
      >
        {title}
      </summary>
      <div style={{ paddingTop: 8 }}>{children}</div>
    </details>
  );
}

/** N-column grid for form fields. */
export function Grid({ cols = 2, children }: { cols?: number; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: "0 14px" }}>
      {children}
    </div>
  );
}
