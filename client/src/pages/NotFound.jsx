import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="page page-narrow not-found">
      <p className="not-found-code num" aria-hidden="true">
        404
      </p>
      <h1>Nothing answers at this address</h1>
      <p className="lede">The page may have moved, or the monitor was deleted.</p>
      <Link to="/" className="btn btn-primary">
        Back to overview
      </Link>
    </div>
  );
}
