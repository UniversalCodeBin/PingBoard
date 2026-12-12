export const STATE_LABELS = { up: "Up", down: "Down", paused: "Paused", pending: "Pending" };

/** Shape that pairs with the state colour so status never relies on colour alone. */
export function StatusGlyph({ state, size = 12 }) {
  const common = { width: size, height: size, viewBox: "0 0 12 12", "aria-hidden": true, className: `glyph glyph-${state}` };
  switch (state) {
    case "up":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="5" fill="currentColor" />
        </svg>
      );
    case "down":
      return (
        <svg {...common}>
          <path d="M6 0.8 11.4 10.6H0.6Z" fill="currentColor" />
        </svg>
      );
    case "paused":
      return (
        <svg {...common}>
          <rect x="1.5" y="1" width="3" height="10" rx="1" fill="currentColor" />
          <rect x="7.5" y="1" width="3" height="10" rx="1" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.2 1.6" />
        </svg>
      );
  }
}

export default function StatusBadge({ state, label }) {
  return (
    <span className={`badge badge-${state}`}>
      <StatusGlyph state={state} />
      {label ?? STATE_LABELS[state] ?? state}
    </span>
  );
}
