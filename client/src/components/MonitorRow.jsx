import { Link } from "react-router-dom";
import { formatAgo, formatMs, formatPercent } from "../format.js";
import StatusBadge from "./StatusBadge.jsx";
import UptimeStrip from "./UptimeStrip.jsx";

export function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** One monitor in the overview list: state, name, 24h strip and readouts. */
export default function MonitorRow({ monitor }) {
  return (
    <li className={`row row-${monitor.state}`}>
      <StatusBadge state={monitor.state} />
      <div className="row-name">
        <Link to={`/monitors/${monitor.id}`} className="row-link">
          {monitor.name}
        </Link>
        <span className="row-host">{hostOf(monitor.url)}</span>
      </div>
      <UptimeStrip bars={monitor.bars} />
      <dl className="row-readouts">
        <div>
          <dt>Uptime</dt>
          <dd className="num">{formatPercent(monitor.stats24h.uptime)}</dd>
        </div>
        <div>
          <dt>Avg</dt>
          <dd className="num">{formatMs(monitor.stats24h.avgMs)}</dd>
        </div>
        <div>
          <dt>Checked</dt>
          <dd>{formatAgo(monitor.lastCheckedAt)}</dd>
        </div>
      </dl>
    </li>
  );
}
