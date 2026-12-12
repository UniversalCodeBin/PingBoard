import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { listMonitors, pauseMonitor, resumeMonitor } from "../api/monitors.js";
import { ErrorNote, Loading, Notice } from "../components/Feedback.jsx";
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

const SORTS = [
  { value: "name", label: "Name" },
  { value: "state", label: "State" },
  { value: "response", label: "Response time" },
  { value: "checked", label: "Last checked" },
];

const STATE_ORDER = { down: 0, pending: 1, paused: 2, up: 3 };
const PAGE_SIZE = 10;

const COMPARE = {
  name: (a, b) => a.name.localeCompare(b.name),
  state: (a, b) => STATE_ORDER[stateOf(a)] - STATE_ORDER[stateOf(b)] || a.name.localeCompare(b.name),
  response: (a, b) => (a.lastResponseTimeMs ?? Infinity) - (b.lastResponseTimeMs ?? Infinity),
  checked: (a, b) => new Date(b.lastCheckedAt ?? 0) - new Date(a.lastCheckedAt ?? 0),
};

export default function Monitors() {
  const { data, error, loading, reload } = useResource(listMonitors, "monitors", { refreshMs: 30000 });
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [sort, setSort] = useState("name");
  const [descending, setDescending] = useState(false);
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(useLocation().state?.notice ?? null);

  async function toggle(monitor) {
    setBusyId(monitor.id);
    setActionError(null);
    setNotice(null);
    try {
      await (monitor.active ? pauseMonitor : resumeMonitor)(monitor.id);
      setNotice(monitor.active ? `${monitor.name} paused.` : `${monitor.name} resumed.`);
      reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  }

  const needle = query.trim().toLowerCase();
  const matching = (data?.monitors ?? [])
    .filter(
      (m) =>
        (filter === "all" || stateOf(m) === filter) &&
        (!needle || m.name.toLowerCase().includes(needle) || m.url.toLowerCase().includes(needle)),
    )
    .sort((a, b) => (descending ? -1 : 1) * COMPARE[sort](a, b));
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const monitors = matching.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const restart = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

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
        <Segmented label="Filter by state" options={FILTERS} value={filter} onChange={restart(setFilter)} />
        <label className="search">
          <span className="visually-hidden">Search monitors</span>
          <input type="search" placeholder="Search by name or URL" value={query} onChange={(e) => restart(setQuery)(e.target.value)} />
        </label>
        <label className="select-inline">
          Sort by
          <select value={sort} onChange={(e) => restart(setSort)(e.target.value)}>
            {SORTS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn btn-quiet"
          aria-pressed={descending}
          onClick={() => restart(setDescending)(!descending)}
        >
          {descending ? "Descending" : "Ascending"}
        </button>
      </div>

      <ErrorNote error={actionError} />
      <Notice message={notice} />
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

      {pageCount > 1 && (
        <nav className="pager" aria-label="Monitor pages">
          <button type="button" className="btn btn-quiet" disabled={current === 1} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span className="num" aria-live="polite">
            Page {current} of {pageCount}
          </span>
          <button type="button" className="btn btn-quiet" disabled={current === pageCount} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
