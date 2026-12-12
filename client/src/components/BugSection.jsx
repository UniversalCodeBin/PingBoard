import { useState } from "react";
import { createBug, deleteBug, updateBug } from "../api/projects.js";
import Field, { fieldErrors } from "./Field.jsx";
import { ErrorNote } from "./Feedback.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { formatDateTime } from "../format.js";

const LEVELS = ["critical", "high", "medium", "low"];
const STATUSES = [
  ["open", "Open"],
  ["in_progress", "In progress"],
  ["resolved", "Resolved"],
  ["closed", "Closed"],
  ["reopened", "Reopened"],
];
const STATUS_LABEL = Object.fromEntries(STATUSES);
const UNRESOLVED = ["open", "in_progress", "reopened"];
const EMPTY = { title: "", details: "", severity: "medium", priority: "medium", assignee: "" };

function BugForm({ projectId, editing, onDone, onCancel }) {
  const [values, setValues] = useState(
    editing ? { title: editing.title, details: editing.details ?? "", severity: editing.severity, priority: editing.priority, assignee: editing.assignee ?? "" } : EMPTY,
  );
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const errors = fieldErrors(error);
  const set = (key) => (event) => setValues((prev) => ({ ...prev, [key]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (editing) await updateBug(projectId, editing.id, values);
      else await createBug(projectId, values);
      onDone(editing ? "Bug saved." : "Bug reported.");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="form panel" onSubmit={handleSubmit} noValidate>
      <h3>{editing ? "Edit bug" : "Report a bug"}</h3>
      {error && !error.details && <ErrorNote error={error} />}
      <Field label="Title" error={errors.title}>
        {(props) => <input {...props} required maxLength={200} value={values.title} onChange={set("title")} />}
      </Field>
      <Field label="Details" hint="Optional" error={errors.details}>
        {(props) => <textarea {...props} rows={3} maxLength={500} value={values.details} onChange={set("details")} />}
      </Field>
      <div className="form-grid">
        <Field label="Severity" error={errors.severity}>
          {(props) => (
            <select {...props} value={values.severity} onChange={set("severity")}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Priority" error={errors.priority}>
          {(props) => (
            <select {...props} value={values.priority} onChange={set("priority")}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Assignee" hint="Optional" error={errors.assignee}>
          {(props) => <input {...props} maxLength={100} value={values.assignee} onChange={set("assignee")} />}
        </Field>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Saving" : editing ? "Save changes" : "Report bug"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function BugSection({ projectId, bugs, onChanged, onNotice }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function act(action, message) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      onNotice(message);
      onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const list = bugs.data?.bugs ?? [];
  return (
    <section className="section" aria-labelledby="bugs-heading">
      <div className="section-head">
        <h2 id="bugs-heading">Bugs</h2>
        {!form && (
          <button type="button" className="btn" onClick={() => setForm({ editing: null })}>
            Report bug
          </button>
        )}
      </div>
      <ErrorNote error={error ?? bugs.error} onRetry={bugs.reload} />
      {form && (
        <BugForm
          key={form.editing?.id ?? "new"}
          projectId={projectId}
          editing={form.editing}
          onCancel={() => setForm(null)}
          onDone={(message) => {
            setForm(null);
            onNotice(message);
            onChanged();
          }}
        />
      )}
      {list.length ? (
        <ul className="mini-incidents">
          {list.map((b) => {
            const open = UNRESOLVED.includes(b.status);
            return (
              <li key={b.id}>
                <StatusBadge state={open ? "down" : "up"} label={STATUS_LABEL[b.status]} />
                <div>
                  <p>{b.title}</p>
                  {b.details && <p className="row-host">{b.details}</p>}
                  <p className="row-host">
                    Severity {b.severity}, priority {b.priority}
                    {b.assignee ? `, assigned to ${b.assignee}` : ""}
                  </p>
                  <p className="row-host">Opened {formatDateTime(b.createdAt)}</p>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-quiet"
                      disabled={busy}
                      onClick={() =>
                        act(() => updateBug(projectId, b.id, { status: open ? "resolved" : "reopened" }), open ? "Bug marked resolved." : "Bug reopened.")
                      }
                    >
                      {open ? "Mark resolved" : "Reopen"}
                    </button>
                    <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setForm({ editing: b })}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-quiet"
                      disabled={busy}
                      onClick={() => window.confirm(`Delete "${b.title}"?`) && act(() => deleteBug(projectId, b.id), "Bug deleted.")}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        !bugs.loading && <p className="muted">No bugs. A failing test case opens one automatically, or report one yourself.</p>
      )}
    </section>
  );
}
