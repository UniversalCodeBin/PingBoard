import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { createMonitor, getMonitor, updateMonitor } from "../api/monitors.js";
import Field, { fieldErrors } from "../components/Field.jsx";
import { ErrorNote, Loading } from "../components/Feedback.jsx";

const DEFAULTS = { name: "", url: "", method: "GET", expectedStatus: 200, intervalSeconds: 60, timeoutMs: 10000 };

const INTERVALS = [
  [30, "30 seconds"],
  [60, "1 minute"],
  [300, "5 minutes"],
  [600, "10 minutes"],
  [1800, "30 minutes"],
  [3600, "1 hour"],
];

export default function MonitorForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [values, setValues] = useState(editing ? null : DEFAULTS);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const errors = fieldErrors(error);

  useEffect(() => {
    if (!editing) return;
    let cancelled = false;
    getMonitor(id)
      .then(({ monitor }) => {
        if (!cancelled) setValues(monitor);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [editing, id]);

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
      intervalSeconds: Number(values.intervalSeconds),
      timeoutMs: Number(values.timeoutMs),
    };
    try {
      const { monitor } = editing ? await updateMonitor(id, body) : await createMonitor(body);
      navigate(`/monitors/${monitor.id}`, { state: { notice: editing ? "Changes saved." : "Monitor added." } });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  if (loadError) return <ErrorNote error={loadError} />;
  if (!values) return <Loading label="Loading monitor" />;

  const intervalKnown = INTERVALS.some(([s]) => s === Number(values.intervalSeconds));

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <div>
          <h1>{editing ? `Edit ${values.name}` : "Add a monitor"}</h1>
          <p className="lede">
            PingBoard sends this request on the schedule you pick and counts it as up when the status code matches.
          </p>
        </div>
      </header>

      <form className="form" onSubmit={handleSubmit} noValidate>
        {error && !error.details && (
          <p className="note note-error" role="alert">
            {error.message}
          </p>
        )}
        <Field label="Name" error={errors.name}>
          {(props) => <input {...props} required maxLength={100} value={values.name} onChange={set("name")} placeholder="Payments API" />}
        </Field>
        <Field label="URL" hint="Public http or https address. Private and local addresses are blocked." error={errors.url}>
          {(props) => <input {...props} type="url" required inputMode="url" placeholder="https://api.example.com/health" value={values.url} onChange={set("url")} />}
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
            {(props) => (
              <input {...props} type="number" min={100} max={599} required value={values.expectedStatus} onChange={set("expectedStatus")} />
            )}
          </Field>
          <Field label="Check every" error={errors.intervalSeconds}>
            {(props) => (
              <select {...props} value={values.intervalSeconds} onChange={set("intervalSeconds")}>
                {!intervalKnown && <option value={values.intervalSeconds}>{values.intervalSeconds} seconds</option>}
                {INTERVALS.map(([seconds, label]) => (
                  <option key={seconds} value={seconds}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Timeout (ms)" hint="1,000 to 30,000" error={errors.timeoutMs}>
            {(props) => (
              <input {...props} type="number" min={1000} max={30000} step={500} required value={values.timeoutMs} onChange={set("timeoutMs")} />
            )}
          </Field>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving" : editing ? "Save changes" : "Add monitor"}
          </button>
          <Link to={editing ? `/monitors/${id}` : "/monitors"} className="btn btn-quiet">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
