/**
 * ResultsModal — overlay dialog used to display generated
 * configurations and validation findings without leaving the canvas.
 * Styling comes from .modal* classes in global.css.
 */

import type { ReactNode } from "react";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function ResultsModal({ title, onClose, children }: Props) {
  return (
    // Clicking the dimmed backdrop closes the modal
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
