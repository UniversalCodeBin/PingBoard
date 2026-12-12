import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { listIncidents } from "../api/incidents.js";
import { checkNow, deleteMonitor, downloadChecksCsv, getMonitor, getStats, listChecks, pauseMonitor, resumeMonitor } from "../api/monitors.js";
import { LatencyChart, UptimeChart } from "../components/Charts.jsx";
import { ErrorNote, Loading, Notice } from "../components/Feedback.jsx";
import Segmented from "../components/Segmented.jsx";
import StatusBadge, { StatusGlyph } from "../components/StatusBadge.jsx";
import { formatAgo, formatDateTime, formatDuration, formatInterval, formatMs, formatPercent } from "../format.js";
import { useResource } from "../hooks/useResource.js";

const RANGES = [
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

const stateOf = (m) => (!m.active ? "paused" : (m.lastStatus ?? "pending"));

export default function MonitorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState("24h");
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const location = useLocation();
  const [notice, setNotice] = useState(location.state?.notice ?? null);

  const monitor = useResource(() => getMonitor(id), `monitor:${id}`, { refreshMs: 30000 });
  const stats = useResource(() => getStats(id, range), `stats:${id}:${range}`, { refreshMs: 60000 });
  const checks = useResource(() => listChecks(id, 25), `checks:${id}`, { refreshMs: 30000 });
  const incidents = useResource(() => listIncidents({ monitor: id }), `incidents:${id}`, { refreshMs: 60000 });

  async function run(label, action) {
    setBusy(label);
    setActionError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(null);
    }
  }

  const refreshAll = () => {
    monitor.reload();
    stats.reload();
    checks.reload();
    incidents.reload();
  };

  if (!monitor.data) {
    return monitor.loading ? <Loading label="Loading monitor" /> : <ErrorNote error={monitor.error} onRetry={monitor.reload} />;
  }

  const m = monitor.data.monitor;
  const state = stateOf(m);
  const s = stats.data?.stats;

  const onCheck = () =>
    run("check", async () => {
      const { result } = await checkNow(id);
      setLastResult(result);
      refreshAll();
    });
  const onToggle = () =>
    run("toggle", async () => {
      await (m.active ? pauseMonitor : resumeMonitor)(id);
      setNotice(m.active ? "Monitor paused. No checks will run until you resume it." : "Monitor resumed.");
      monitor.reload();
    });
  const onDelete = () => {
    if (!window.confirm(`Delete ${m.name}? Its checks and incidents are removed too. This can't be undone.`)) return;
    run("delete", async () => {
      await deleteMonitor(id);
      navigate("/monitors", { state: { notice: `${m.name} deleted.` } });
    });
  };
  const onExport = () =>
    run("export", async () => {
      const blob = await downloadChecksCsv(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${m.name.replace(/[^\w-]+/g, "-").toLowerCase()}-checks.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice("CSV export downloaded.");
    });

  return (
    <div className="page">
      <header className="page-head detail-head">
        <div>
          <p className="crumb">
            <Link to="/monitors">Monitors</Link>
          </p>
          <h1>{m.name}</h1>
          <p className="detail-meta">
            <StatusBadge state={state} />
            <span className="num">{m.method}</span>
            <a href={m.url} target="_blank" rel="noreferrer noopener" className="detail-url">
              {m.url}
            </a>
          </p>
          <p className="lede">
            Checked every {formatInterval(m.intervalSeconds)}, expects {m.expectedStatus}, times out after {m.timeoutMs / 1000} s. Last
            checked {formatAgo(m.lastCheckedAt)}.
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={onCheck} disabled={Boolean(busy)}>
            {busy === "check" ? "Checking" : "Check now"}
          </button>
          <button type="button" className="btn" onClick={onToggle} disabled={Boolean(busy)}>
            {m.active ? "Pause" : "Resume"}
          </button>
          <Link to={`/monitors/${id}/edit`} className="btn">
            Edit
          </Link>
          <button type="button" className="btn btn-danger" onClick={onDelete} disabled={Boolean(busy)}>
            Delete
          </button>
        </div>
      </header>

      <ErrorNote error={actionError} />
      <Notice message={notice} />
      {lastResult && (
        <p className={`note ${lastResult.ok ? "note-ok" : "note-error"}`} role="status">
          <StatusGlyph state={lastResult.ok ? "up" : "down"} />
          {lastResult.ok ? "Answered" : "Failed"}
          {lastResult.statusCode ? ` with ${lastResult.statusCode}` : ""} in {formatMs(lastResult.responseTimeMs)}
          {lastResult.error ? `: ${lastResult.error}` : "."}
        </p>
      )}

      <section className="scope detail-scope" aria-labelledby="perf-heading">
        <div className="scope-head">
          <h2 id="perf-heading">Performance</h2>
          <Segmented label="Time range" options={RANGES} value={range} onChange={setRange} />
        </div>
        <dl className="readouts">
          <div className="readout readout-lead">
            <dt>Uptime</dt>
            <dd className="num">{formatPercent(s?.uptime)}</dd>
          </div>
          <div className="readout">
            <dt>Average</dt>
            <dd className="num">{formatMs(s?.avgMs)}</dd>
          </div>
          <div className="readout">
            <dt>95th percentile</dt>
            <dd className="num">{formatMs(s?.p95Ms)}</dd>
          </div>
          <div className="readout">
            <dt>Checks</dt>
            <dd className="num">{s ? s.checks.toLocaleString() : "–"}</dd>
          </div>
        </dl>
        {s && s.series.length > 0 ? (
          <>
            <figure className="chart">
              <figcaption>
                Response time
                <span className="chart-legend">
                  <span className="legend-avg">Average</span>
                  <span className="legend-p95">95th percentile</span>
                </span>
              </figcaption>
              <LatencyChart series={s.series} range={range} />
            </figure>
            <figure className="chart">
              <figcaption>Uptime per interval</figcaption>
              <UptimeChart series={s.series} range={range} />
            </figure>
          </>
        ) : (
          <p className="scope-empty">{stats.loading ? "Loading checks" : "No checks in this range yet."}</p>
        )}
        <ErrorNote error={stats.error} onRetry={stats.reload} />
      </section>

      <div className="detail-grid">
        <section className="section" aria-labelledby="checks-heading">
          <div className="section-head">
            <h2 id="checks-heading">Recent checks</h2>
            <button type="button" className="btn btn-quiet" onClick={onExport} disabled={Boolean(busy)}>
              {busy === "export" ? "Exporting" : "Export CSV"}
            </button>
          </div>
          <ErrorNote error={checks.error} onRetry={checks.reload} />
          {checks.data?.checks.length ? (
            <div className="table-wrap">
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th scope="col">Result</th>
                    <th scope="col">Status</th>
                    <th scope="col">Time</th>
                    <th scope="col">When</th>
                  </tr>
                </thead>
                <tbody>
                  {checks.data.checks.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <StatusBadge state={c.ok ? "up" : "down"} label={c.ok ? "Passed" : "Failed"} />
                        {c.error && <span className="row-host">{c.error}</span>}
                      </td>
                      <td className="num">{c.statusCode ?? "–"}</td>
                      <td className="num">{formatMs(c.responseTimeMs)}</td>
                      <td title={formatDateTime(c.createdAt)}>{formatAgo(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            !checks.loading && <p className="muted">No checks yet. Use Check now to run the first one.</p>
          )}
        </section>

        <section className="section" aria-labelledby="incidents-heading">
          <div className="section-head">
            <h2 id="incidents-heading">Incidents</h2>
            <Link to={`/incidents?monitor=${id}`}>Open log</Link>
          </div>
          <ErrorNote error={incidents.error} onRetry={incidents.reload} />
          {incidents.data?.incidents.length ? (
            <ul className="mini-incidents">
              {incidents.data.incidents.slice(0, 8).map((i) => (
                <li key={i.id}>
                  <StatusBadge state={i.status === "open" ? "down" : "up"} label={i.status === "open" ? "Ongoing" : "Resolved"} />
                  <div>
                    <p>{i.cause || "Failing checks"}</p>
                    <p className="row-host">
                      {formatDateTime(i.startedAt)}, {i.status === "open" ? `${formatDuration(Date.now() - new Date(i.startedAt).getTime())} so far` : `lasted ${formatDuration(i.durationMs)}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            !incidents.loading && <p className="muted">No incidents. PingBoard opens one after 3 failed checks in a row.</p>
          )}
        </section>
      </div>
    </div>
  );
}
