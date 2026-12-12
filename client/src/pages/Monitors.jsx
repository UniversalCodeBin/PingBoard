import { useState } from "react";
import { Link } from "react-router-dom";
import { listMonitors, pauseMonitor, resumeMonitor } from "../api/monitors.js";
import { ErrorNote, Loading } from "../components/Feedback.jsx";
import { hostOf } from "../components/MonitorRow.jsx";
import Segmented from "../components/Segmented.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { formatAgo, formatInterval, formatMs } from "../format.js";
import { useResource } from "../hooks/useResource.js";

const stateOf = (m) => (!m.active ? "paused" : (m.lastStatus ?? "pending"));

const FILTERS = [
  { value: "all", label: "All" },
  { value: "down", label: "Down" },
  { value: "up", label: "Up" },
  { value: "paused", label: "Paused" },
];

export default function Monitors() {
  const { data, error, loading, reload } = useResource(listMonitors, "monitors", { refreshMs: 30000 });
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  async function toggle(monitor) {
    setBusyId(monitor.id);
    setActionError(null);
    try {
      await (monitor.active ? pauseMonitor : resumeMonitor)(monitor.id);
      reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  const needle = query.trim().toLowerCase();
  const monitors = (data?.monitors ?? []).filter(
    (m) =>
      (filter === "all" || stateOf(m) === filter) &&
      (!needle || m.name.toLowerCase().includes(needle) || m.url.toLowerCase().includes(needle)),
  );

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Monitors</h1>
          <p className="lede">Every endpoint PingBoard checks for you, and how often.</p>
        </div>
        <Link to="/monitors/new" className="btn btn-primary">
          Add monitor
        </Link>
      </header>

      <div className="toolbar">
        <Segmented label="Filter by state" options={FILTERS} value={filter} onChange={setFilter} />
        <label className="search">
          <span className="visually-hidden">Search monitors</span>
          <input type="search" placeholder="Search by name or URL" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      <ErrorNote error={actionError} />
      {!data && (loading ? <Loading label="Loading monitors" /> : <ErrorNote error={error} onRetry={reload} />)}

      {data && data.monitors.length === 0 && (
        <div className="empty">
          <h3>No monitors yet</h3>
          <p>Add the first endpoint you want to keep an eye on.</p>
          <Link to="/monitors/new" className="btn btn-primary">
            Add monitor
          </Link>
        </div>
      )}
      {data && data.monitors.length > 0 && monitors.length === 0 && <p className="muted">No monitors match this filter.</p>}

      {monitors.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">State</th>
                <th scope="col">Monitor</th>
                <th scope="col">Request</th>
                <th scope="col">Every</th>
                <th scope="col">Last response</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {monitors.map((m) => (
                <tr key={m.id}>
                  <td>
                    <StatusBadge state={stateOf(m)} />
                  </td>
                  <td>
                    <Link to={`/monitors/${m.id}`} className="row-link">
                      {m.name}
                    </Link>
                    <span className="row-host">{hostOf(m.url)}</span>
                  </td>
                  <td className="num">
                    {m.method} expects {m.expectedStatus}
                  </td>
                  <td>{formatInterval(m.intervalSeconds)}</td>
                  <td>
                    <span className="num">{formatMs(m.lastResponseTimeMs)}</span>
                    <span className="row-host">{formatAgo(m.lastCheckedAt)}</span>
                  </td>
                  <td className="table-actions">
                    <button type="button" className="btn btn-quiet" disabled={busyId === m.id} onClick={() => toggle(m)}>
                      {m.active ? "Pause" : "Resume"}
                    </button>
                    <Link to={`/monitors/${m.id}/edit`} className="btn btn-quiet">
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
