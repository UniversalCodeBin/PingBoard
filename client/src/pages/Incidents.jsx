import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { addNote, listIncidents } from "../api/incidents.js";
import { listMonitors } from "../api/monitors.js";
import { ErrorNote, Loading } from "../components/Feedback.jsx";
import Segmented from "../components/Segmented.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { formatDateTime, formatDuration } from "../format.js";
import { useResource } from "../hooks/useResource.js";

const STATUSES = [
  { value: "", label: "All" },
  { value: "open", label: "Ongoing" },
  { value: "resolved", label: "Resolved" },
];

const PAGE_SIZE = 10;

function NoteForm({ incidentId, onAdded }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [added, setAdded] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    setAdded(false);
    try {
      const { incident } = await addNote(incidentId, text.trim());
      setText("");
      setAdded(true);
      onAdded(incident);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="note-form" onSubmit={handleSubmit}>
      <label className="visually-hidden" htmlFor={`note-${incidentId}`}>
        Add a note
      </label>
      <input
        id={`note-${incidentId}`}
        value={text}
        maxLength={1000}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add a note, like what you found or what fixed it"
      />
      <button type="submit" className="btn" disabled={busy || !text.trim()}>
        {busy ? "Adding" : "Add note"}
      </button>
      {error && (
        <p className="field-error" role="alert">
          {error.message}
        </p>
      )}
      <p className="visually-hidden" role="status">
        {added ? "Note added." : ""}
      </p>
    </form>
  );
}

function IncidentItem({ incident, onChange }) {
  const open = incident.status === "open";
  const duration = open ? Date.now() - new Date(incident.startedAt).getTime() : incident.durationMs;
  return (
    <li className={`incident incident-${incident.status}`}>
      <div className="incident-marker" aria-hidden="true" />
      <div className="incident-body">
        <div className="incident-head">
          <StatusBadge state={open ? "down" : "up"} label={open ? "Ongoing" : "Resolved"} />
          <Link to={`/monitors/${incident.monitor}`} className="incident-title">
            {incident.monitorName}
          </Link>
          <span className="incident-duration num">{open ? `${formatDuration(duration)} so far` : formatDuration(duration)}</span>
        </div>
        <p className="incident-cause">{incident.cause || "Failing checks"}</p>
        <p className="incident-times">
          Started {formatDateTime(incident.startedAt)}
          {incident.resolvedAt && `, resolved ${formatDateTime(incident.resolvedAt)}`}
        </p>
        {incident.notes.length > 0 && (
          <ol className="notes">
            {incident.notes.map((note) => (
              <li key={note.id}>
                <p>{note.text}</p>
                <time dateTime={note.createdAt}>{formatDateTime(note.createdAt)}</time>
              </li>
            ))}
          </ol>
        )}
        <NoteForm incidentId={incident.id} onAdded={onChange} />
      </div>
    </li>
  );
}

export default function Incidents() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const monitor = params.get("monitor") ?? "";
  const [edited, setEdited] = useState({});
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const incidents = useResource(() => listIncidents({ status, monitor }), `incidents:${status}:${monitor}`, { refreshMs: 30000 });
  const monitors = useResource(listMonitors, "monitors");

  const update = (key, value) => {
    setPage(1);
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const needle = query.trim().toLowerCase();
  const items = (incidents.data?.incidents ?? [])
    .map((i) => edited[i.id] ?? i)
    .filter(
      (i) =>
        !needle ||
        i.monitorName.toLowerCase().includes(needle) ||
        (i.cause ?? "").toLowerCase().includes(needle) ||
        i.notes.some((n) => n.text.toLowerCase().includes(needle)),
    );
  const openCount = items.filter((i) => i.status === "open").length;
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const visible = items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Incidents</h1>
          <p className="lede">
            PingBoard opens an incident after 3 failed checks in a row and resolves it on the next good one. Notes stay with the
            incident.
          </p>
        </div>
      </header>

      <div className="toolbar">
        <Segmented label="Filter by status" options={STATUSES} value={status} onChange={(v) => update("status", v)} />
        <label className="select-inline">
          <span>Monitor</span>
          <select value={monitor} onChange={(e) => update("monitor", e.target.value)}>
            <option value="">All monitors</option>
            {(monitors.data?.monitors ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="search">
          <span className="visually-hidden">Search incidents</span>
          <input
            type="search"
            placeholder="Search by monitor, cause or note"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      {!incidents.data &&
        (incidents.loading ? <Loading label="Loading incidents" /> : <ErrorNote error={incidents.error} onRetry={incidents.reload} />)}
      {incidents.data && (
        <>
          <p className="muted" aria-live="polite">
            {items.length === 0
              ? "No incidents match these filters."
              : `${items.length} incident${items.length === 1 ? "" : "s"}${openCount ? `, ${openCount} ongoing` : ""}.`}
          </p>
          <ol className="timeline">
            {visible.map((incident) => (
              <IncidentItem
                key={incident.id}
                incident={incident}
                onChange={(next) => setEdited((prev) => ({ ...prev, [next.id]: next }))}
              />
            ))}
          </ol>
          {pageCount > 1 && (
            <nav className="pager" aria-label="Incident pages">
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
        </>
      )}
    </div>
  );
}
