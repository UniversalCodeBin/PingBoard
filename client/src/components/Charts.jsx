import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart, Cell } from "recharts";
import { formatDateTime } from "../format.js";

// Charts sit inside the dark scope panel in both themes, so colours are fixed.
const INK = { grid: "#262E5A", tick: "#9AA3CC", avg: "#8B9DFF", p95: "#F5B942", up: "#5EE6B8", warn: "#F5B942", down: "#FF6B6B" };
const tick = { fill: INK.tick, fontSize: 11, fontFamily: "JetBrains Mono, monospace" };

const axisTime = (range) =>
  new Intl.DateTimeFormat(undefined, range === "24h" ? { hour: "2-digit", minute: "2-digit" } : { month: "short", day: "numeric" });

function ChartTooltip({ active, payload, label, unit }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <p>{formatDateTime(label)}</p>
      {payload.map((p) => (
        <p key={p.dataKey}>
          <span className="chart-key" style={{ background: p.color }} aria-hidden="true" />
          {p.name} <strong className="num">{p.value == null ? "–" : `${p.value}${unit}`}</strong>
        </p>
      ))}
    </div>
  );
}

export function LatencyChart({ series, range }) {
  const fmt = axisTime(range);
  const data = series.map((s) => ({ ...s, t: new Date(s.t).getTime() }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="avgFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={INK.avg} stopOpacity={0.45} />
            <stop offset="100%" stopColor={INK.avg} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={INK.grid} vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(v) => fmt.format(v)} tick={tick} stroke={INK.grid} minTickGap={40} />
        <YAxis tick={tick} stroke={INK.grid} width={52} tickFormatter={(v) => `${v} ms`} />
        <Tooltip content={<ChartTooltip unit=" ms" />} cursor={{ stroke: INK.tick, strokeDasharray: "3 3" }} />
        <Area type="monotone" dataKey="avgMs" name="Average" stroke={INK.avg} strokeWidth={2} fill="url(#avgFill)" connectNulls isAnimationActive={false} />
        <Line type="monotone" dataKey="p95Ms" name="95th percentile" stroke={INK.p95} strokeWidth={1.5} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function UptimeChart({ series, range }) {
  const fmt = axisTime(range);
  const data = series.map((s) => ({ ...s, t: new Date(s.t).getTime() }));
  return (
    <ResponsiveContainer width="100%" height={120}>
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }} barCategoryGap={1}>
        <XAxis dataKey="t" tickFormatter={(v) => fmt.format(v)} tick={tick} stroke={INK.grid} minTickGap={40} />
        <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={tick} stroke={INK.grid} width={52} tickFormatter={(v) => `${v}%`} />
        <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: "rgba(139,157,255,0.08)" }} />
        <Bar dataKey="uptime" name="Uptime" isAnimationActive={false} minPointSize={3}>
          {data.map((d) => (
            <Cell key={d.t} fill={d.uptime === 100 ? INK.up : d.uptime >= 90 ? INK.warn : INK.down} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
