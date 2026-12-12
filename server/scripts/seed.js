import bcrypt from "bcrypt";
import mongoose from "mongoose";
import config from "../src/config/index.js";
import Check from "../src/models/Check.js";
import Incident from "../src/models/Incident.js";
import Monitor from "../src/models/Monitor.js";
import User from "../src/models/User.js";

// Local demo account; documented in the README. Not for production use.
const DEMO_EMAIL = "demo@pingboard.dev";
const DEMO_PASSWORD = "pingboard-demo";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAYS = 7;
const STEP = 10 * MINUTE;

// Public endpoints that are safe to poll. `outages` are [hoursAgo, durationMinutes] windows of fake history.
const MONITORS = [
  { name: "Example homepage", url: "https://example.com", baseMs: 120, jitter: 60, outages: [] },
  { name: "GitHub API", url: "https://api.github.com", baseMs: 210, jitter: 90, outages: [[52, 40]] },
  { name: "JSONPlaceholder posts", url: "https://jsonplaceholder.typicode.com/posts/1", baseMs: 160, jitter: 80, outages: [[120, 70], [20, 30]] },
  { name: "httpbin status", url: "https://httpbin.org/status/200", method: "HEAD", baseMs: 420, jitter: 250, outages: [[90, 50]] },
  { name: "Cloudflare trace", url: "https://www.cloudflare.com/cdn-cgi/trace", baseMs: 70, jitter: 30, outages: [] },
  { name: "Payments sandbox (always 500)", url: "https://httpbin.org/status/500", baseMs: 380, jitter: 120, outages: [[3, 600]] },
];

const NOTES = ["Investigating elevated error rates.", "Upstream provider confirmed the issue.", "Fix deployed, monitoring recovery."];

function latency({ baseMs, jitter }, t) {
  // Daily traffic wave plus noise and the occasional spike.
  const wave = Math.sin((t / (24 * HOUR)) * Math.PI * 2) * jitter * 0.5;
  const spike = Math.random() < 0.02 ? baseMs * 3 : 0;
  return Math.max(15, Math.round(baseMs + wave + Math.random() * jitter + spike));
}

async function seed() {
  await mongoose.connect(config.mongoUri);
  await Promise.all([User, Monitor, Check, Incident].map((model) => model.syncIndexes()));

  const existing = await User.findOne({ email: DEMO_EMAIL });
  if (existing) {
    await Promise.all([Check, Incident, Monitor].map((model) => model.deleteMany({ owner: existing._id })));
    await existing.deleteOne();
  }
  const user = await User.create({ name: "Demo User", email: DEMO_EMAIL, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12) });

  const now = Date.now();
  const start = now - DAYS * 24 * HOUR;
  let checkCount = 0;

  for (const [index, spec] of MONITORS.entries()) {
    const windows = spec.outages.map(([hoursAgo, minutes]) => {
      const from = now - hoursAgo * HOUR;
      return { from, to: from + minutes * MINUTE };
    });
    const inOutage = (t) => windows.find((w) => t >= w.from && t < w.to);

    const monitor = await Monitor.create({
      owner: user._id,
      name: spec.name,
      url: spec.url,
      method: spec.method ?? "GET",
      intervalSeconds: 60,
      createdAt: new Date(start - (index + 1) * HOUR),
    });

    const checks = [];
    let streak = 0;
    for (let t = start; t <= now; t += STEP) {
      const outage = inOutage(t);
      const ok = !outage;
      streak = ok ? 0 : streak + 1;
      checks.push({
        monitor: monitor._id,
        owner: user._id,
        ok,
        statusCode: ok ? 200 : 503,
        responseTimeMs: ok ? latency(spec, t) : 5000 + Math.round(Math.random() * 3000),
        error: ok ? null : "Expected 200, got 503",
        createdAt: new Date(t),
      });
    }
    await Check.insertMany(checks);
    checkCount += checks.length;

    const last = checks.at(-1);
    await Monitor.updateOne(
      { _id: monitor._id },
      {
        lastCheckedAt: last.createdAt,
        lastStatus: last.ok ? "up" : "down",
        lastResponseTimeMs: last.responseTimeMs,
        consecutiveFailures: streak,
        nextCheckAt: new Date(),
      },
    );

    for (const w of windows) {
      const resolved = w.to <= now;
      await Incident.create({
        monitor: monitor._id,
        owner: user._id,
        monitorName: spec.name,
        status: resolved ? "resolved" : "open",
        startedAt: new Date(w.from),
        resolvedAt: resolved ? new Date(w.to) : null,
        durationMs: resolved ? w.to - w.from : null,
        cause: "Expected 200, got 503",
        notes: NOTES.slice(0, resolved ? 3 : 1).map((text, i) => ({ text, createdAt: new Date(w.from + (i + 1) * 5 * MINUTE) })),
      });
    }
  }

  console.log(`Seeded ${MONITORS.length} monitors and ${checkCount} checks for ${DEMO_EMAIL} (password: ${DEMO_PASSWORD})`);
}

seed()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
