import { useId } from "react";

/** Labelled form control with hint and error text wired up for screen readers. */
export default function Field({ label, hint, error, children }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`field${error ? " field-invalid" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Maps an ApiError's `details` to { field: message }. */
export function fieldErrors(error) {
  const out = {};
  for (const detail of error?.details ?? []) {
    if (detail.field && !out[detail.field]) out[detail.field] = detail.message;
  }
  return out;
}
