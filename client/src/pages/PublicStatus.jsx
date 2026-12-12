import { useParams } from "react-router-dom";
import { getPublicStatus } from "../api/statusPage.js";
import { ErrorNote, Loading } from "../components/Feedback.jsx";
import Logo from "../components/Logo.jsx";
import StatusBadge, { StatusGlyph } from "../components/StatusBadge.jsx";
import UptimeStrip from "../components/UptimeStrip.jsx";
import { formatAgo, formatDateTime, formatPercent } from "../format.js";
import { useResource } from "../hooks/useResource.js";

export default function PublicStatus() {
  const { slug } = useParams();
  const { data, error, loading, reload } = useResource(() => getPublicStatus(slug), `public:${slug}`, { refreshMs: 60000 });

  if (!data) {
    return (
      <div className="public">
        {loading ? (
          <Loading label="Loading status" />
        ) : (
          <div className="public-missing">
            <h1>{error?.status === 404 ? "This status page doesn't exist" : "Status unavailable"}</h1>
            <p className="muted">
              {error?.status === 404 ? "The link may have been turned off or replaced. Ask whoever shared it for the new one." : error?.message}
            </p>
            {error?.status !== 404 && <ErrorNote error={error} onRetry={reload} />}
          </div>
        )}
      </div>
    );
  }

  const { status } = data;
  return (
    <div className="public">
      <header className="public-head">
        <span className="brand">
          <Logo />
          <span>Service status</span>
        </span>
        <p className="muted">Updated {formatAgo(status.updatedAt)}</p>
      </header>

      <section className={`scope public-hero ${status.allOperational ? "is-up" : "is-down"}`}>
        <StatusGlyph state={status.allOperational ? "up" : "down"} size={28} />
        <div>
          <h1>{status.allOperational ? "All systems operational" : "Some systems are down"}</h1>
          <p>
            <span className="num">{formatPercent(status.uptime24h)}</span> uptime across {status.monitors.length} services in the last 24
            hours
          </p>
        </div>
      </section>

      {status.openIncidents.length > 0 && (
        <section className="section" aria-labelledby="pub-incidents">
          <h2 id="pub-incidents">Ongoing incidents</h2>
          <ul className="alerts">
            {status.openIncidents.map((i) => (
              <li key={i.id} className="alert">
                <StatusGlyph state="down" size={14} />
                <div>
                  <p className="alert-title">{i.monitorName}</p>
                  <p>Investigating since {formatDateTime(i.startedAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section" aria-labelledby="pub-services">
        <h2 id="pub-services">Services</h2>
        <ul className="rows">
          {status.monitors.map((m) => (
            <li key={m.id} className={`row row-${m.state}`}>
              <StatusBadge state={m.state} />
              <div className="row-name">
                <span className="row-link">{m.name}</span>
              </div>
              <UptimeStrip bars={m.bars} />
              <dl className="row-readouts">
                <div>
                  <dt>Uptime 24 h</dt>
                  <dd className="num">{formatPercent(m.uptime24h)}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </section>
      <footer className="public-foot muted">Monitored with PingBoard</footer>
    </div>
  );
}
