import { useState } from "react";
import { Link } from "react-router-dom";
import { createProject, listProjects } from "../api/projects.js";
import Field, { fieldErrors } from "../components/Field.jsx";
import { ErrorNote, Loading, Notice } from "../components/Feedback.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { formatAgo } from "../format.js";
import { useResource } from "../hooks/useResource.js";

function NewProject({ onCreated }) {
  const [values, setValues] = useState({ name: "", description: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const errors = fieldErrors(error);
  const set = (key) => (event) => setValues((prev) => ({ ...prev, [key]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { project } = await createProject(values);
      setValues({ name: "", description: "" });
      onCreated(project);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form panel" onSubmit={handleSubmit} noValidate>
      <h2>New project</h2>
      {error && !error.details && <ErrorNote error={error} />}
      <Field label="Name" error={errors.name}>
        {(props) => <input {...props} required maxLength={100} value={values.name} onChange={set("name")} placeholder="Checkout flow" />}
      </Field>
      <Field label="Description" hint="Optional" error={errors.description}>
        {(props) => <input {...props} maxLength={500} value={values.description} onChange={set("description")} />}
      </Field>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Adding" : "Add project"}
        </button>
      </div>
    </form>
  );
}

export default function Projects() {
  const projects = useResource(listProjects, "projects");
  const [notice, setNotice] = useState(null);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>QA projects</h1>
          <p className="lede">
            A project groups saved HTTP test cases. Run them together, and PingBoard opens a bug for each case that fails and
            resolves it when the case passes again.
          </p>
        </div>
      </header>
      <Notice message={notice} />

      {!projects.data &&
        (projects.loading ? <Loading label="Loading projects" /> : <ErrorNote error={projects.error} onRetry={projects.reload} />)}
      {projects.data &&
        (projects.data.projects.length ? (
          <ul className="project-list">
            {projects.data.projects.map((p) => (
              <li key={p.id} className="project-row">
                <div>
                  <Link to={`/projects/${p.id}`} className="incident-title">
                    {p.name}
                  </Link>
                  {p.description && <p className="muted">{p.description}</p>}
                </div>
                <p className="muted num">
                  {p.testCases} test case{p.testCases === 1 ? "" : "s"}, {p.openBugs} open bug{p.openBugs === 1 ? "" : "s"}
                </p>
                {p.lastRun ? (
                  <p>
                    <StatusBadge state={p.lastRun.status === "passed" ? "up" : "down"} label={p.lastRun.status === "passed" ? "Passed" : "Failed"} />{" "}
                    <span className="muted">{formatAgo(p.lastRun.createdAt)}</span>
                  </p>
                ) : (
                  <p className="muted">Not run yet</p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No projects yet. Add one below to start saving test cases.</p>
        ))}

      <NewProject
        onCreated={(project) => {
          setNotice(`${project.name} added.`);
          projects.reload();
        }}
      />
    </div>
  );
}
