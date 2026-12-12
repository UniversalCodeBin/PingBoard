import mongoose from "mongoose";
import Check from "../models/Check.js";
import Incident from "../models/Incident.js";
import Monitor from "../models/Monitor.js";

const HOUR = 60 * 60 * 1000;

export const RANGES = Object.freeze({
  "24h": { ms: 24 * HOUR, unit: "minute", binSize: 30 },
  "7d": { ms: 7 * 24 * HOUR, unit: "hour", binSize: 3 },
  "30d": { ms: 30 * 24 * HOUR, unit: "hour", binSize: 12 },
});

const oid = (id) => new mongoose.Types.ObjectId(String(id));

const round = (value, digits = 0) => (value == null ? null : Number(value.toFixed(digits)));

// Stage producing { total, up, avgMs, p95Ms } from Check documents.
const summaryGroup = (key) => ({
  $group: {
    _id: key,
    total: { $sum: 1 },
    up: { $sum: { $cond: ["$ok", 1, 0] } },
    avgMs: { $avg: "$responseTimeMs" },
    p95Ms: { $percentile: { input: "$responseTimeMs", p: [0.95], method: "approximate" } },
  },
});

function shapeSummary(row) {
  if (!row || row.total === 0) return { checks: 0, uptime: null, avgMs: null, p95Ms: null };
  return {
    checks: row.total,
    uptime: round((row.up / row.total) * 100, 2),
    avgMs: round(row.avgMs),
    p95Ms: round(row.p95Ms?.[0]),
  };
}

/**
 * Uptime %, avg and p95 latency, plus a bucketed time series for one monitor.
 * The window is [since, until): `until` defaults to now and `since` to `until` minus the preset range,
 * which also sets the series bucket size.
 */
export async function monitorStats(monitorId, rangeKey, { from, to } = {}) {
  const range = RANGES[rangeKey];
  const until = to ?? new Date();
  const since = from ?? new Date(until.getTime() - range.ms);
  const [result] = await Check.aggregate([
    { $match: { monitor: oid(monitorId), createdAt: { $gte: since, $lt: until } } },
    {
      $facet: {
        summary: [summaryGroup(null)],
        series: [
          summaryGroup({ $dateTrunc: { date: "$createdAt", unit: range.unit, binSize: range.binSize } }),
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);
  return {
    range: rangeKey,
    since,
    until,
    ...shapeSummary(result.summary[0]),
    series: result.series.map((row) => ({ t: row._id, ...shapeSummary(row) })),
  };
}

/** Per-monitor 24h stats and 24 hourly status bars for all of a user's monitors. */
async function perMonitor24h(ownerId) {
  const since = new Date(Date.now() - 24 * HOUR);
  const [result] = await Check.aggregate([
    { $match: { owner: oid(ownerId), createdAt: { $gte: since } } },
    {
      $facet: {
        summary: [summaryGroup("$monitor")],
        overall: [summaryGroup(null)],
        bars: [
          {
            $group: {
              _id: { monitor: "$monitor", hour: { $dateTrunc: { date: "$createdAt", unit: "hour" } } },
              total: { $sum: 1 },
              up: { $sum: { $cond: ["$ok", 1, 0] } },
            },
          },
          { $sort: { "_id.hour": 1 } },
        ],
      },
    },
  ]);
  return result;
}

function hourlyBars(rows) {
  const currentHour = Math.floor(Date.now() / HOUR) * HOUR;
  const byHour = new Map(rows.map((r) => [r._id.hour.getTime(), r]));
  return Array.from({ length: 24 }, (_, i) => {
    const t = currentHour - (23 - i) * HOUR;
    const row = byHour.get(t);
    return { t: new Date(t), checks: row?.total ?? 0, uptime: row ? round((row.up / row.total) * 100, 2) : null };
  });
}

export async function dashboard(ownerId) {
  const [monitors, aggregates, openIncidents] = await Promise.all([
    Monitor.find({ owner: ownerId }).sort({ createdAt: -1, _id: -1 }),
    perMonitor24h(ownerId),
    Incident.find({ owner: ownerId, status: "open" }).sort({ startedAt: -1 }),
  ]);
  const summaries = new Map(aggregates.summary.map((row) => [row._id.toString(), shapeSummary(row)]));
  const barRows = new Map();
  for (const row of aggregates.bars) {
    const key = row._id.monitor.toString();
    if (!barRows.has(key)) barRows.set(key, []);
    barRows.get(key).push(row);
  }

  const overall = shapeSummary(aggregates.overall[0]);
  const counts = { up: 0, down: 0, paused: 0, pending: 0 };
  const items = monitors.map((monitor) => {
    const json = monitor.toJSON();
    const state = !monitor.active ? "paused" : (monitor.lastStatus ?? "pending");
    counts[state] += 1;
    return {
      ...json,
      state,
      stats24h: summaries.get(json.id) ?? shapeSummary(null),
      bars: hourlyBars(barRows.get(json.id) ?? []),
    };
  });

  return {
    totals: { monitors: monitors.length, ...counts, openIncidents: openIncidents.length },
    uptime24h: overall.uptime,
    avgMs24h: overall.avgMs,
    p95Ms24h: overall.p95Ms,
    checks24h: overall.checks,
    monitors: items,
    openIncidents,
  };
}
