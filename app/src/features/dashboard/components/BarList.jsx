import { Link } from "react-router-dom";
import { formatNumber } from "../../../shared/utils/format";

/**
 * A ranked horizontal bar list (one series, one hue): label on the left, a
 * thin bar scaled to the largest value, the value at the tip. Each row is a
 * list item, so screen readers read "Technology, 42".
 * @param {Object} props
 * @param {string} props.title the chart title (says what is plotted: no legend needed)
 * @param {Array<{ key: string|number, label: string, sublabel?: string, value: number }>} props.items
 *   the rows, already in display order
 * @param {string} [props.emptyText] shown when there is no row (or all are 0)
 * @param {{ to: string, label: string }} [props.link] a link to the related admin page
 * @returns {JSX.Element}
 */
const BarList = ({ title, items, emptyText = "Nothing yet.", link }) => {
  const max = Math.max(0, ...items.map((item) => item.value));

  return (
    <section className="card card-pad chart-card">
      <div className="chart-head">
        <h3 className="card-title">{title}</h3>
        {link && (
          <Link to={link.to} className="link small">
            {link.label}
          </Link>
        )}
      </div>
      {items.length === 0 || max === 0 ? (
        <p className="subtitle">{emptyText}</p>
      ) : (
        <ul className="bar-list">
          {items.map((item) => (
            <li key={item.key} className="bar-row">
              <span className="bar-label">
                {item.label}
                {item.sublabel && (
                  <span className="small"> · {item.sublabel}</span>
                )}
              </span>
              <span className="bar-track" aria-hidden="true">
                <span
                  className="bar-fill"
                  style={{ width: `${(item.value / max) * 100}%` }}
                />
              </span>
              <span className="bar-value">{formatNumber(item.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default BarList;
