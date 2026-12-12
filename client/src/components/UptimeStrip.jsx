import { formatPercent, formatTime } from "../format.js";

function barClass(uptime) {
  if (uptime == null) return "bar-empty";
  if (uptime === 100) return "bar-up";
  if (uptime >= 50) return "bar-partial";
  return "bar-down";
}

/** 24 hourly bars; bar height tracks uptime, so a bad hour reads as a dip as well as a colour. */
export default function UptimeStrip({ bars, compact = false }) {
  const withData = bars.filter((b) => b.uptime != null);
  const failing = withData.filter((b) => b.uptime < 100).length;
  const label = withData.length
    ? `Last 24 hours: ${failing ? `${failing} of ${withData.length} hours had failed checks` : "every checked hour fully up"}`
    : "Last 24 hours: no checks yet";

  return (
    <div className={`strip${compact ? " strip-compact" : ""}`} role="img" aria-label={label}>
      {bars.map((bar) => (
        <span
          key={bar.t}
          className={`bar ${barClass(bar.uptime)}`}
          style={{ "--h": bar.uptime == null ? 100 : Math.max(14, bar.uptime) }}
          title={`${formatTime(bar.t)}: ${bar.uptime == null ? "no checks" : `${formatPercent(bar.uptime)} of ${bar.checks} checks`}`}
        />
      ))}
    </div>
  );
}
