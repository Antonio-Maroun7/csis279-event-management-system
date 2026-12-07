/**
 * How each kind of answer looks at the door.
 * success: green; warning: yellow (already checked in, lookalikes); danger: red.
 */
const TONES = {
  success: { icon: "✓", className: "scan-result-success" },
  warning: { icon: "!", className: "scan-result-warning" },
  danger: { icon: "✕", className: "scan-result-danger" },
};

/**
 * Big result card after each scan at the door, announced to screen readers
 * (role="status" for a success, role="alert" for a refusal).
 * @param {Object} props
 * @param {{ tone: string, title: string, detail: string }|null} props.scan
 *   what describeScan returned; nothing is shown when null
 * @returns {JSX.Element|null}
 */
const ScanResultCard = ({ scan }) => {
  if (!scan) return null;
  const tone = TONES[scan.tone];

  return (
    <div
      className={`scan-result ${tone.className}`}
      role={scan.tone === "success" ? "status" : "alert"}
    >
      <div className="scan-result-icon" aria-hidden="true">
        {tone.icon}
      </div>
      <div>
        <div className="scan-result-title">{scan.title}</div>
        <div className="scan-result-detail">{scan.detail}</div>
      </div>
    </div>
  );
};

export default ScanResultCard;
