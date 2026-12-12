import { useRef, useState } from "react";
import { disableStatusPage, enableStatusPage, getStatusPage } from "../api/statusPage.js";
import { ErrorNote, Loading, Notice } from "../components/Feedback.jsx";
import { useAuth } from "../hooks/useAuth.jsx";
import { useResource } from "../hooks/useResource.js";

export default function StatusPageSettings() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useResource(getStatusPage, "status-page");
  const [override, setOverride] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState(null);
  const linkRef = useRef(null);

  if (!data) return loading ? <Loading label="Loading status page" /> : <ErrorNote error={error} onRetry={reload} />;

  const page = override ?? data.statusPage;
  const link = page.enabled ? `${window.location.origin}/status/${page.slug}` : null;

  async function act(fn, success) {
    setBusy(true);
    setActionError(null);
    setCopied(false);
    setNotice(null);
    try {
      const { statusPage } = await fn();
      setOverride(statusPage);
      setNotice(success);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  function copyBySelection() {
    const range = document.createRange();
    range.selectNodeContents(linkRef.current);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return document.execCommand("copy");
  }

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(link);
      ok = true;
    } catch {
      ok = copyBySelection();
    }
    setCopied(ok);
    setActionError(ok ? null : new Error("Couldn't copy the link. It is selected, so press Ctrl+C or Cmd+C."));
  }

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <div>
          <h1>Status page</h1>
          <p className="lede">
            A read-only page you can share with your team or customers. It shows monitor names, current state and 24 hour uptime.
            It never shows URLs.
          </p>
        </div>
      </header>
      <ErrorNote error={actionError} />
      <Notice message={notice} />

      <section className="panel" aria-labelledby="sp-heading">
        <h2 id="sp-heading">{page.enabled ? "Your page is public" : "Your page is off"}</h2>
        {page.enabled ? (
          <>
            <p className="muted">Anyone with this link can see it. Rotate the link to cut off people who have the old one.</p>
            <div className="link-box">
              <code ref={linkRef}>{link}</code>
              <button type="button" className="btn" onClick={copy}>
                {copied ? "Copied" : "Copy link"}
              </button>
              <a className="btn btn-quiet" href={link} target="_blank" rel="noreferrer">
                Open
              </a>
            </div>
            <span className="visually-hidden" aria-live="polite">
              {copied ? "Link copied" : ""}
            </span>
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => window.confirm("Make a new link? The current one stops working.") && act(() => enableStatusPage(true), "New link created. The old link no longer works.")}
              >
                Rotate link
              </button>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => act(disableStatusPage, "Status page turned off. Its link no longer works.")}>
                Turn off
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="muted">Turn it on to get a private link. Paused monitors are left off the page.</p>
            <div className="form-actions">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act(() => enableStatusPage(false), "Status page turned on. Share the link below.")}>
                Turn on status page
              </button>
            </div>
          </>
        )}
      </section>

      <section className="panel" aria-labelledby="account-heading">
        <h2 id="account-heading">Account</h2>
        <p className="muted">
          Signed in as <strong>{user?.email}</strong>.
        </p>
      </section>
    </div>
  );
}
