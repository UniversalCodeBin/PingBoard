import { lazy, Suspense } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getDashboard } from "../api/dashboard.js";
import { ErrorNote, Loading } from "../components/Feedback.jsx";
import MonitorRow from "../components/MonitorRow.jsx";
import { STATE_LABELS, StatusGlyph } from "../components/StatusBadge.jsx";
import { formatAgo, formatDuration, formatMs, formatPercent } from "../format.js";
import { useResource } from "../hooks/useResource.js";

const Orbit = lazy(() => import("../components/Orbit.jsx"));

const ORDER = ["down", "up", "pending", "paused"];

function headline(totals) {
  if (totals.monitors === 0) return "No monitors yet";
  if (totals.down === 1) return "1 monitor is down";
  if (totals.down > 1) return `${totals.down} monitors are down`;
  if (totals.up === 0) return "Waiting for the first checks";
  return "Everything is answering";
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useResource(getDashboard, "dashboard", { refreshMs: 30000 });

  if (!data) return loading ? <Loading label="Loading overview" /> : <ErrorNote error={error} onRetry={reload} />;

  const { totals } = data;
  const satellites = data.monitors.map((m) => ({ id: m.id, name: m.name, state: m.state, avgMs: m.stats24h.avgMs }));
  const sorted = [...data.monitors].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{headline(totals)}</h1>
          <p className="lede">
            {data.checks24h.toLocaleString()} checks across {totals.monitors} monitors in the last 24 hours.
          </p>
        </div>
        <Link to="/monitors/new" className="btn btn-primary">
          Add monitor
        </Link>
      </header>
      <ErrorNote error={error} onRetry={reload} />

      <section className="scope overview-scope" aria-label="Last 24 hours">
        <figure className="overview-orbit">
          {totals.monitors > 0 ? (
            <Suspense fallback={<div className="orbit" />}>
              <Orbit satellites={satellites} onSelect={(id) => navigate(`/monitors/${id}`)} />
            </Suspense>
          ) : (
            <div className="orbit orbit-empty">Add a monitor and it will appear here in orbit.</div>
          )}
          <figcaption className="orbit-legend">
            {ORDER.map((state) => (
              <span key={state}>
                <StatusGlyph state={state} />
                {STATE_LABELS[state]} {totals[state]}
              </span>
            ))}
            <span className="orbit-hint">Farther out means slower. Drag to turn, select a satellite to open it.</span>
          </figcaption>
        </figure>

        <dl className="readouts">
          <div className="readout readout-lead">
            <dt>Uptime, 24 h</dt>
            <dd className="num">{formatPercent(data.uptime24h)}</dd>
          </div>
          <div className="readout">
            <dt>Average response</dt>
            <dd className="num">{formatMs(data.avgMs24h)}</dd>
          </div>
          <div className="readout">
            <dt>95th percentile</dt>
            <dd className="num">{formatMs(data.p95Ms24h)}</dd>
          </div>
          <div className="readout">
            <dt>Open incidents</dt>
            <dd className="num">{totals.openIncidents}</dd>
          </div>
        </dl>
      </section>

      {data.openIncidents.length > 0 && (
        <section className="section" aria-labelledby="open-incidents">
          <div className="section-head">
            <h2 id="open-incidents">Open incidents</h2>
            <Link to="/incidents?status=open">All incidents</Link>
          </div>
          <ul className="alerts">
            {data.openIncidents.map((incident) => (
              <li key={incident.id} className="alert">
                <StatusGlyph state="down" size={14} />
                <div>
                  <Link to={`/monitors/${incident.monitor}`} className="alert-title">
                    {incident.monitorName}
                  </Link>
                  <p>{incident.cause || "Failing checks"}</p>
                </div>
                <p className="alert-time">
                  Down for {formatDuration(Date.now() - new Date(incident.startedAt).getTime())}, since{" "}
                  {formatAgo(incident.startedAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section" aria-labelledby="monitors-heading">
        <div className="section-head">
          <h2 id="monitors-heading">Monitors</h2>
          <Link to="/monitors">Manage</Link>
        </div>
        {sorted.length ? (
          <ul className="rows">
            {sorted.map((monitor) => (
              <MonitorRow key={monitor.id} monitor={monitor} />
            ))}
          </ul>
        ) : (
          <div className="empty">
            <h3>Start with one endpoint</h3>
            <p>Add the URL of an API you depend on. PingBoard checks it every minute by default.</p>
            <Link to="/monitors/new" className="btn btn-primary">
              Add monitor
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
