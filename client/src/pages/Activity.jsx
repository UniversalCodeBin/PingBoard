import { useState } from "react";
import { Link } from "react-router-dom";
import { listActivity } from "../api/activity.js";
import { ErrorNote, Loading } from "../components/Feedback.jsx";
import { formatAgo, formatDateTime } from "../format.js";
import { useResource } from "../hooks/useResource.js";

const PAGE_SIZE = 15;

const DESCRIPTIONS = {
  "monitor.created": (name) => `Added monitor ${name}`,
  "monitor.updated": (name) => `Edited monitor ${name}`,
  "monitor.paused": (name) => `Paused ${name}`,
  "monitor.resumed": (name) => `Resumed ${name}`,
  "monitor.deleted": (name) => `Deleted monitor ${name}`,
  "incident.opened": (name) => `Incident opened for ${name}`,
  "incident.resolved": (name) => `Incident resolved for ${name}`,
  "statusPage.enabled": () => "Turned on the status page",
  "statusPage.rotated": () => "Made a new status page link",
  "statusPage.disabled": () => "Turned off the status page",
};

export default function Activity() {
  const activity = useResource(() => listActivity(), "activity", { refreshMs: 30000 });
  const [page, setPage] = useState(1);

  const items = activity.data?.activity ?? [];
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const visible = items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <div>
          <h1>Activity</h1>
          <p className="lede">Changes to your monitors and status page, and incidents opened or resolved. Entries are kept for 30 days.</p>
        </div>
      </header>

      {!activity.data &&
        (activity.loading ? <Loading label="Loading activity" /> : <ErrorNote error={activity.error} onRetry={activity.reload} />)}
      {activity.data && (
        <>
          {items.length === 0 ? (
            <p className="muted">No activity yet. Add a monitor to get started.</p>
          ) : (
            <ol className="activity-list">
              {visible.map((item) => (
                <li key={item.id}>
                  <p>
                    {DESCRIPTIONS[item.type](item.monitorName ?? "a monitor")}
                    {item.monitor && item.type !== "monitor.deleted" && (
                      <>
                        {" "}
                        <Link to={`/monitors/${item.monitor}`}>View</Link>
                      </>
                    )}
                  </p>
                  <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)}>
                    {formatAgo(item.createdAt)}
                  </time>
                </li>
              ))}
            </ol>
          )}
          {pageCount > 1 && (
            <nav className="pager" aria-label="Activity pages">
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
