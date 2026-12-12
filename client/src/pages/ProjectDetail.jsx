import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  createTestCase,
  deleteProject,
  deleteTestCase,
  getProject,
  listBugs,
  listRuns,
  listTestCases,
  runProject,
  setBugStatus,
  updateTestCase,
} from "../api/projects.js";
import Field, { fieldErrors } from "../components/Field.jsx";
import { ErrorNote, Loading, Notice } from "../components/Feedback.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { formatAgo, formatDateTime, formatMs } from "../format.js";
import { useResource } from "../hooks/useResource.js";

const EMPTY_CASE = { name: "", url: "", method: "GET", expectedStatus: 200, timeoutMs: 10000 };

function CaseForm({ projectId, editing, onDone, onCancel }) {
  const [values, setValues] = useState(editing ?? EMPTY_CASE);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const errors = fieldErrors(error);
  const set = (key) => (event) => setValues((prev) => ({ ...prev, [key]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      name: values.name,
      url: values.url,
      method: values.method,
      expectedStatus: Number(values.expectedStatus),
      timeoutMs: Number(values.timeoutMs),
    };
    try {
      if (editing) await updateTestCase(projectId, editing.id, body);
      else await createTestCase(projectId, body);
      onDone(editing ? "Test case saved." : "Test case added.");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="form panel" onSubmit={handleSubmit} noValidate>
      <h3>{editing ? `Edit ${editing.name}` : "Add a test case"}</h3>
      {error && !error.details && <ErrorNote error={error} />}
      <Field label="Name" error={errors.name}>
        {(props) => <input {...props} required maxLength={100} value={values.name} onChange={set("name")} placeholder="Login page loads" />}
      </Field>
      <Field label="URL" hint="Public http or https address. Private and local addresses are blocked." error={errors.url}>
        {(props) => <input {...props} type="url" required inputMode="url" value={values.url} onChange={set("url")} placeholder="https://example.com/login" />}
      </Field>
      <div className="form-grid">
        <Field label="Method" error={errors.method}>
          {(props) => (
            <select {...props} value={values.method} onChange={set("method")}>
              <option>GET</option>
              <option>HEAD</option>
              <option>POST</option>
            </select>
          )}
        </Field>
        <Field label="Expected status" error={errors.expectedStatus}>
          {(props) => <input {...props} type="number" min={100} max={599} required value={values.expectedStatus} onChange={set("expectedStatus")} />}
        </Field>
        <Field label="Timeout (ms)" hint="1,000 to 30,000" error={errors.timeoutMs}>
          {(props) => <input {...props} type="number" min={1000} max={30000} step={500} required value={values.timeoutMs} onChange={set("timeoutMs")} />}
        </Field>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Saving" : editing ? "Save changes" : "Add test case"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const project = useResource(() => getProject(id), `project:${id}`);
  const cases = useResource(() => listTestCases(id), `cases:${id}`);
  const runs = useResource(() => listRuns(id), `runs:${id}`);
  const bugs = useResource(() => listBugs(id), `bugs:${id}`);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);

  async function act(label, action, success) {
    setBusy(label);
    setActionError(null);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(null);
    }
  }

  const refreshAll = () => {
    cases.reload();
    runs.reload();
    bugs.reload();
  };

  if (!project.data) {
    return project.loading ? <Loading label="Loading project" /> : <ErrorNote error={project.error} onRetry={project.reload} />;
  }

  const p = project.data.project;
  const testCases = cases.data?.testCases ?? [];
  const latest = runs.data?.runs[0];

  const onRun = () =>
    act("run", async () => {
      const { run } = await runProject(id);
      setNotice(run.status === "passed" ? "Run passed. Every test case answered as expected." : `Run finished. ${run.failed} test case${run.failed === 1 ? "" : "s"} failed.`);
      refreshAll();
    });
  const onDeleteProject = () => {
    if (!window.confirm(`Delete ${p.name}? Its test cases, runs and bugs are removed too. This can't be undone.`)) return;
    act("delete", async () => {
      await deleteProject(id);
      navigate("/projects");
    });
  };
  const onDeleteCase = (c) => {
    if (!window.confirm(`Delete ${c.name}?`)) return;
    act("case", async () => {
      await deleteTestCase(id, c.id);
      refreshAll();
    }, `${c.name} deleted.`);
  };
  const onBug = (bug, status) =>
    act("bug", async () => {
      await setBugStatus(id, bug.id, status);
      bugs.reload();
    }, status === "resolved" ? "Bug marked resolved." : "Bug reopened.");

  return (
    <div className="page">
      <header className="page-head detail-head">
        <div>
          <p className="crumb">
            <Link to="/projects">QA projects</Link>
          </p>
          <h1>{p.name}</h1>
          {p.description && <p className="lede">{p.description}</p>}
        </div>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={onRun} disabled={Boolean(busy) || testCases.length === 0}>
            {busy === "run" ? "Running" : "Run all"}
          </button>
          <button type="button" className="btn btn-danger" onClick={onDeleteProject} disabled={Boolean(busy)}>
            Delete project
          </button>
        </div>
      </header>

      <ErrorNote error={actionError} />
      <Notice message={notice} />

      <section className="section" aria-labelledby="cases-heading">
        <div className="section-head">
          <h2 id="cases-heading">Test cases</h2>
          {!form && (
            <button type="button" className="btn" onClick={() => setForm({ editing: null })}>
              Add test case
            </button>
          )}
        </div>
        <ErrorNote error={cases.error} onRetry={cases.reload} />
        {form && (
          <CaseForm
            key={form.editing?.id ?? "new"}
            projectId={id}
            editing={form.editing}
            onCancel={() => setForm(null)}
            onDone={(message) => {
              setForm(null);
              setNotice(message);
              refreshAll();
            }}
          />
        )}
        {testCases.length ? (
          <div className="table-wrap">
            <table className="table table-compact">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Request</th>
                  <th scope="col">Expects</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {testCases.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>
                      <span className="num">{c.method}</span> <span className="row-host">{c.url}</span>
                    </td>
                    <td className="num">{c.expectedStatus}</td>
                    <td>
                      <button type="button" className="btn btn-quiet" onClick={() => setForm({ editing: c })}>
                        Edit
                      </button>
                      <button type="button" className="btn btn-quiet" onClick={() => onDeleteCase(c)} disabled={Boolean(busy)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !cases.loading && <p className="muted">No test cases yet. Add one, then use Run all.</p>
        )}
      </section>

      <div className="detail-grid">
        <section className="section" aria-labelledby="bugs-heading">
          <div className="section-head">
            <h2 id="bugs-heading">Bugs</h2>
          </div>
          <ErrorNote error={bugs.error} onRetry={bugs.reload} />
          {bugs.data?.bugs.length ? (
            <ul className="mini-incidents">
              {bugs.data.bugs.map((b) => (
                <li key={b.id}>
                  <StatusBadge state={b.status === "open" ? "down" : "up"} label={b.status === "open" ? "Open" : "Resolved"} />
                  <div>
                    <p>{b.title}</p>
                    {b.details && <p className="row-host">{b.details}</p>}
                    <p className="row-host">Opened {formatDateTime(b.createdAt)}</p>
                    <button type="button" className="btn btn-quiet" disabled={Boolean(busy)} onClick={() => onBug(b, b.status === "open" ? "resolved" : "open")}>
                      {b.status === "open" ? "Mark resolved" : "Reopen"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            !bugs.loading && <p className="muted">No bugs. A failing test case opens one automatically.</p>
          )}
        </section>

        <section className="section" aria-labelledby="runs-heading">
          <div className="section-head">
            <h2 id="runs-heading">Runs</h2>
          </div>
          <ErrorNote error={runs.error} onRetry={runs.reload} />
          {latest && (
            <>
              <p>
                <StatusBadge state={latest.status === "passed" ? "up" : "down"} label={latest.status === "passed" ? "Passed" : "Failed"} />{" "}
                <span className="muted">
                  Latest run {formatAgo(latest.createdAt)}, {latest.passed} passed, {latest.failed} failed, {formatMs(latest.durationMs)}
                </span>
              </p>
              <ul className="mini-incidents">
                {latest.results.map((r) => (
                  <li key={r.testCase}>
                    <StatusBadge state={r.ok ? "up" : "down"} label={r.ok ? "Passed" : "Failed"} />
                    <div>
                      <p>{r.name}</p>
                      <p className="row-host">
                        {r.statusCode ? `${r.statusCode}, ` : ""}
                        {formatMs(r.responseTimeMs)}
                        {r.error ? `: ${r.error}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {runs.data && runs.data.runs.length > 1 && (
            <ul className="mini-incidents">
              {runs.data.runs.slice(1).map((r) => (
                <li key={r.id}>
                  <StatusBadge state={r.status === "passed" ? "up" : "down"} label={r.status === "passed" ? "Passed" : "Failed"} />
                  <div>
                    <p className="row-host">
                      {formatDateTime(r.createdAt)}, {r.passed} passed, {r.failed} failed
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {!latest && !runs.loading && <p className="muted">No runs yet.</p>}
        </section>
      </div>
    </div>
  );
}
