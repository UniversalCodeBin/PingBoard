import { useState } from "react";
import { exportCsv, getAnalytics } from "../api/projects.js";
import { ErrorNote, Loading } from "./Feedback.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { formatDateTime, formatPercent } from "../format.js";
import { useResource } from "../hooks/useResource.js";

const SEVERITIES = ["critical", "high", "medium", "low"];
const STATUSES = [
  ["open", "Open"],
  ["in_progress", "In progress"],
  ["resolved", "Resolved"],
  ["closed", "Closed"],
  ["reopened", "Reopened"],
];

function Stat({ label, value }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}

export default function AnalyticsPanel({ projectId, projectName, refreshKey }) {
  const [range, setRange] = useState({ from: "", to: "" });
  const [exportError, setExportError] = useState(null);
  const [exporting, setExporting] = useState("");
  const analytics = useResource(() => getAnalytics(projectId, range), `analytics:${projectId}:${range.from}:${range.to}:${refreshKey}`);
  const a = analytics.data?.analytics;
  const set = (key) => (event) => setRange((prev) => ({ ...prev, [key]: event.target.value }));

  async function onExport(type) {
    if (exporting) return;
    setExporting(type);
    setExportError(null);
    try {
      const blob = await exportCsv(projectId, type);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${projectName.replace(/[^\w-]+/g, "-").toLowerCase()}-${type}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err);
    } finally {
      setExporting("");
    }
  }

  return (
    <section className="section" aria-labelledby="analytics-heading">
      <div className="section-head">
        <h2 id="analytics-heading">Analytics</h2>
        <div className="row-actions">
          <button type="button" className="btn btn-quiet" onClick={analytics.reload}>
            Refresh
          </button>
          {["cases", "runs", "bugs"].map((type) => (
            <button key={type} type="button" className="btn btn-quiet" disabled={Boolean(exporting)} onClick={() => onExport(type)}>
              {exporting === type ? "Exporting" : `Export ${type} CSV`}
            </button>
          ))}
        </div>
      </div>
      <ErrorNote error={exportError} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="range-from">Runs from</label>
          <input id="range-from" type="date" value={range.from} max={range.to || undefined} onChange={set("from")} />
        </div>
        <div className="field">
          <label htmlFor="range-to">Runs to</label>
          <input id="range-to" type="date" value={range.to} min={range.from || undefined} onChange={set("to")} />
        </div>
      </div>
      {!a && (analytics.loading ? <Loading label="Loading analytics" /> : <ErrorNote error={analytics.error} onRetry={analytics.reload} />)}
      {a && (
        <>
          <ErrorNote error={analytics.error} onRetry={analytics.reload} />
          <dl className="stat-grid">
            <Stat label="Pass rate" value={formatPercent(a.passRate)} />
            <Stat label="Coverage" value={formatPercent(a.coverage)} />
            <Stat label="Passed" value={a.passed} />
            <Stat label="Failed" value={a.failed} />
            <Stat label="Blocked" value={a.blocked} />
            <Stat label="Not run" value={a.notRun} />
            <Stat label="Open bugs" value={a.openBugs} />
          </dl>
          <p>
            <StatusBadge state={a.readiness.ready ? "up" : "down"} label={a.readiness.ready ? "Ready to release" : "Not ready"} />
            {a.readiness.reasons.length > 0 && <span className="muted"> {a.readiness.reasons.join("; ")}.</span>}
          </p>
          <div className="detail-grid">
            <div>
              <h3>Bugs by severity</h3>
              <ul className="plain-list">
                {SEVERITIES.map((s) => (
                  <li key={s}>
                    {s}: <span className="num">{a.bugsBySeverity[s]}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>Bugs by status</h3>
              <ul className="plain-list">
                {STATUSES.map(([value, label]) => (
                  <li key={value}>
                    {label}: <span className="num">{a.bugsByStatus[value]}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <h3>Run history</h3>
          {a.history.length ? (
            <div className="table-wrap">
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th scope="col">Completed</th>
                    <th scope="col">Type</th>
                    <th scope="col">Result</th>
                    <th scope="col">Pass rate</th>
                    <th scope="col">Passed</th>
                    <th scope="col">Failed</th>
                    <th scope="col">Blocked</th>
                  </tr>
                </thead>
                <tbody>
                  {a.history.map((r) => (
                    <tr key={r.id}>
                      <td>{formatDateTime(r.completedAt ?? r.createdAt)}</td>
                      <td>{r.type}</td>
                      <td>
                        <StatusBadge state={r.status === "passed" ? "up" : "down"} label={r.status === "passed" ? "Passed" : "Failed"} />
                      </td>
                      <td className="num">{formatPercent(r.passRate)}</td>
                      <td className="num">{r.passed}</td>
                      <td className="num">{r.failed}</td>
                      <td className="num">{r.blocked}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">No completed runs in this range.</p>
          )}
        </>
      )}
    </section>
  );
}
