import { useState } from "react";
import useElementWidth from "../../../shared/hooks/useElementWidth";
import { formatNumber } from "../../../shared/utils/format";
import { formatDay, niceMax } from "../chartMath";

// the chart is drawn at the card's real width (text keeps its size), fixed height
const HEIGHT = 220;
const PAD = { top: 22, right: 8, bottom: 26, left: 34 };
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;
const GAP = 2; // surface gap between touching columns
const MAX_BAR = 24; // a column never fills its slot
const RADIUS = 4; // rounded data-end, square at the baseline

/**
 * SVG path of a column with a rounded top and a square base.
 * @param {number} x left edge
 * @param {number} y top
 * @param {number} w width
 * @param {number} h height
 * @returns {string} the path's d attribute
 */
const columnPath = (x, y, w, h) => {
  const r = Math.min(RADIUS, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
};

/**
 * Registrations per day for the last 30 days: one column per day (one series,
 * the brand color, so no legend: the title says what is plotted). Hovering or
 * focusing a column shows its day and count; only the busiest day is labelled
 * on the chart; "Show as a table" gives every number.
 * @param {Object} props
 * @param {Array<{ day: string, count: number }>} props.days oldest first, zeros included
 * @returns {JSX.Element}
 */
const RegistrationsChart = ({ days }) => {
  const [active, setActive] = useState(null);
  const [wrapRef, WIDTH] = useElementWidth(640);
  const PLOT_W = Math.max(WIDTH - PAD.left - PAD.right, 1);
  const max = Math.max(0, ...days.map((d) => d.count));
  const top = niceMax(max);
  const slot = PLOT_W / Math.max(days.length, 1);
  const barW = Math.min(MAX_BAR, slot - GAP);
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const peak = days.findIndex((d) => d.count === max && max > 0);
  const ticks = [0, top / 2, top];

  /** @param {number} value a count @returns {number} its y in the drawing */
  const yOf = (value) => PAD.top + PLOT_H - (value / top) * PLOT_H;
  /** @param {number} i the day index @returns {number} the left of its column */
  const xOf = (i) => PAD.left + i * slot + (slot - barW) / 2;

  const tip = active !== null ? days[active] : null;
  // near an edge the tooltip opens towards the middle, so it never leaves the card
  const tipX = tip ? xOf(active) + barW / 2 : 0;
  const tipSide =
    tipX > WIDTH * 0.75 ? "is-left" : tipX < WIDTH * 0.25 ? "is-right" : "";

  return (
    <section className="card card-pad chart-card">
      <div className="chart-head">
        <h3 className="card-title">Registrations per day</h3>
        <span className="small">
          Last 30 days · {formatNumber(total)} in total
        </span>
      </div>

      <div
        className="chart-wrap"
        ref={wrapRef}
        onMouseLeave={() => setActive(null)}
      >
        <svg
          width={WIDTH}
          height={HEIGHT}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="chart-svg"
          role="img"
          aria-label={`Registrations per day over the last 30 days: ${total} in total, at most ${max} on one day`}
        >
          {/* recessive hairline grid and y ticks */}
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={yOf(tick)}
                y2={yOf(tick)}
                className="chart-grid"
              />
              <text
                x={PAD.left - 6}
                y={yOf(tick) + 4}
                textAnchor="end"
                className="chart-tick"
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}

          {days.map((d, i) => {
            const h = (d.count / top) * PLOT_H;
            return (
              <g key={d.day}>
                {d.count > 0 && (
                  <path
                    d={columnPath(xOf(i), yOf(d.count), barW, h)}
                    className={`chart-bar ${active === i ? "is-active" : ""}`}
                  />
                )}
                {/* the hit target: the whole slot, bigger than the column */}
                <rect
                  x={PAD.left + i * slot}
                  y={PAD.top}
                  width={slot}
                  height={PLOT_H}
                  className="chart-hit"
                  tabIndex={0}
                  aria-label={`${formatDay(d.day)}: ${d.count} registration${d.count === 1 ? "" : "s"}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                />
              </g>
            );
          })}

          {/* one direct label: the busiest day */}
          {peak >= 0 && (
            <text
              x={xOf(peak) + barW / 2}
              y={yOf(max) - 6}
              textAnchor="middle"
              className="chart-label"
            >
              {formatNumber(max)}
            </text>
          )}

          {/* x axis: first, middle and last day */}
          {[0, Math.floor((days.length - 1) / 2), days.length - 1]
            .filter((i, index, all) => days[i] && all.indexOf(i) === index)
            .map((i) => (
              <text
                key={i}
                x={xOf(i) + barW / 2}
                y={HEIGHT - 8}
                textAnchor="middle"
                className="chart-tick"
              >
                {formatDay(days[i].day)}
              </text>
            ))}
        </svg>

        {tip && (
          <div
            className={`chart-tooltip ${tipSide}`}
            style={{
              left: xOf(active) + barW / 2,
              top: yOf(tip.count),
            }}
            role="status"
          >
            <b>{formatDay(tip.day)}</b>
            <span>
              {formatNumber(tip.count)} registration
              {tip.count === 1 ? "" : "s"}
            </span>
          </div>
        )}
      </div>

      <details className="chart-table mt-3">
        <summary>Show as a table</summary>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Registrations</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <td>{formatDay(d.day)}</td>
                <td>{formatNumber(d.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
};

export default RegistrationsChart;
