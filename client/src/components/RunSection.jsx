import { useState } from "react";
import { completeRun, runProject, setRunResult } from "../api/projects.js";
import { ErrorNote } from "./Feedback.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { formatAgo, formatDateTime, formatMs } from "../format.js";

const OUTCOME = {
  passed: ["up", "Passed"],
  failed: ["down", "Failed"],
  blocked: ["paused", "Blocked"],
  not_run: ["pending", "Not run"],
};
const RUN_STATE = { passed: ["up", "Passed"], failed: ["down", "Failed"], running: ["pending", "In progress"] };

function Outcome({ outcome }) {
  const [state, label] = OUTCOME[outcome] ?? OUTCOME.not_run;
  return <StatusBadge state={state} label={label} />;
}

function RunBadge({ status }) {
  const [state, label] = RUN_STATE[status] ?? RUN_STATE.running;
  return <StatusBadge state={state} label={label} />;
}

export default function RunSection({ projectId, runs, caseCount, onChanged, onNotice }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function act(action, message) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      onNotice(typeof message === "function" ? message(result) : message);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  const list = runs.data?.runs ?? [];
  const active = list.find((r) => r.status === "running");
  const latest = list.find((r) => r.status !== "running");
  const history = list.filter((r) => r !== active && r !== latest);

  return (
    <section className="section" aria-labelledby="runs-heading">
      <div className="section-head">
        <h2 id="runs-heading">Runs</h2>
        <div className="row-actions">
          <button type="button" className="btn" disabled={busy || Boolean(active) || caseCount === 0} onClick={() => act(() => runProject(projectId, "manual"), "Manual run started. Record a result for each test case.")}>
            Start manual run
          </button>
        </div>
      </div>
      <ErrorNote error={error ?? runs.error} onRetry={runs.reload} />

      {active && (
        <div className="panel">
          <h3>Manual run in progress</h3>
          <ul className="mini-incidents">
            {active.results.map((r) => (
              <li key={r.testCase}>
                <Outcome outcome={r.outcome} />
                <div>
                  <p>{r.name}</p>
                  <div className="row-actions">
                    {[
                      ["passed", "Pass"],
                      ["failed", "Fail"],
                      ["blocked", "Block"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className="btn btn-quiet"
                        aria-pressed={r.outcome === value}
                        disabled={busy}
                        onClick={() => act(() => setRunResult(projectId, active.id, r.testCase, value), `${r.name} marked ${value}.`)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act(() => completeRun(projectId, active.id), "Run completed.")}>
              {busy ? "Working" : "Complete run"}
            </button>
          </div>
        </div>
      )}

      {latest && (
        <>
          <p>
            <RunBadge status={latest.status} />{" "}
            <span className="muted">
              Latest {latest.type} run {formatAgo(latest.createdAt)}: {latest.passed} passed, {latest.failed} failed, {latest.blocked} blocked
              {latest.type === "automated" ? `, ${formatMs(latest.durationMs)}` : ""}
            </span>
          </p>
          <ul className="mini-incidents">
            {latest.results.map((r) => (
              <li key={r.testCase}>
                <Outcome outcome={r.outcome} />
                <div>
                  <p>{r.name}</p>
                  {latest.type === "automated" && (
                    <p className="row-host">
                      {r.statusCode ? `${r.statusCode}, ` : ""}
                      {formatMs(r.responseTimeMs)}
                      {r.error ? `: ${r.error}` : ""}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {history.length > 0 && (
        <ul className="mini-incidents">
          {history.map((r) => (
            <li key={r.id}>
              <RunBadge status={r.status} />
              <p className="row-host">
                {formatDateTime(r.createdAt)}, {r.type}, {r.passed} passed, {r.failed} failed, {r.blocked} blocked
              </p>
            </li>
          ))}
        </ul>
      )}
      {!list.length && !runs.loading && <p className="muted">No runs yet.</p>}
    </section>
  );
}
