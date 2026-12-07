import Badge from "../../../shared/components/ui/Badge";
import { formatTime } from "../../../shared/utils/format";

/** The label of each check-in method. */
const METHOD_LABELS = { face: "Face", qr: "QR", code: "Code" };

/**
 * The last check-ins made on this door page (this session only).
 * @param {Object} props
 * @param {Array<{ id: string, name: string, at: string, method: "face"|"qr"|"code" }>} props.items
 *   newest first
 * @returns {JSX.Element}
 */
const RecentCheckIns = ({ items }) => {
  return (
    <section className="card card-pad">
      <h3 className="card-title">Last check-ins</h3>
      {items.length === 0 ? (
        <p className="subtitle">Nobody checked in from this page yet.</p>
      ) : (
        <ul className="recent-checkins">
          {items.map((item) => (
            <li key={item.id}>
              <span className="recent-checkins-name">{item.name}</span>
              <Badge color="slate">{METHOD_LABELS[item.method]}</Badge>
              <time dateTime={item.at} className="small">
                {formatTime(item.at)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default RecentCheckIns;
