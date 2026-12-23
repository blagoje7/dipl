/**
 * CanvasModals — the result window the canvas can open: the findings
 * of the design checks. `modal` says whether it is open and carries
 * what it shows; null is none.
 */

import type { Finding } from "../../lib/types";
import ResultsModal from "../ResultsModal";
import type { ModalContent } from "./types";

interface Props {
  modal: ModalContent | null;
  setModal: (modal: ModalContent | null) => void;
  /** Select what a finding is about and bring it into view. */
  revealFinding: (finding: Finding) => void;
}

export default function CanvasModals({ modal, setModal, revealFinding }: Props) {
  return (
    <>
      {modal?.kind === "findings" && (
        <ResultsModal title="Validation results" onClose={() => setModal(null)}>
          {modal.findings.length === 0 ? (
            <p>No issues found — the design passes all checks.</p>
          ) : (
            modal.findings.map((f, i) => (
              <FindingRow key={i} finding={f} onReveal={revealFinding} />
            ))
          )}
        </ResultsModal>
      )}
    </>
  );
}

/**
 * One validation finding.
 *
 * Clickable when it has something to point at, which most do; the few
 * that are about the project as a whole (a duplicate hostname, say)
 * have no one place on the canvas and stay plain text.
 */
function FindingRow({
  finding,
  onReveal,
}: {
  finding: Finding;
  onReveal: (finding: Finding) => void;
}) {
  const locatable = !!(finding.link_id || finding.device_id);
  return (
    <div
      className={`finding ${finding.severity}${locatable ? " is-locatable" : ""}`}
      role={locatable ? "button" : undefined}
      tabIndex={locatable ? 0 : undefined}
      title={locatable ? "Show this on the canvas" : undefined}
      onClick={locatable ? () => onReveal(finding) : undefined}
      onKeyDown={
        locatable
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") onReveal(finding);
            }
          : undefined
      }
    >
      <strong>[{finding.severity}]</strong> {finding.message}
      <span className="rule-tag">{finding.rule}</span>
    </div>
  );
}
