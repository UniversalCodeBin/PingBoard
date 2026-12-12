import mongoose from "mongoose";
import Check from "../src/models/Check.js";
import { monitorStats } from "../src/services/statsService.js";
import { clearDatabase, startTestApp, stopTestApp } from "./helpers.js";

const HOUR = 60 * 60 * 1000;

beforeAll(startTestApp);
afterEach(clearDatabase);
afterAll(stopTestApp);

const owner = new mongoose.Types.ObjectId();

function seedChecks(monitor, rows) {
  return Check.insertMany(
    rows.map(({ ok = true, responseTimeMs, createdAt }) => ({ monitor, owner, ok, responseTimeMs, createdAt })),
  );
}

describe("monitorStats", () => {
  test("p95 follows the slow tail, not the average", async () => {
    const monitor = new mongoose.Types.ObjectId();
    const now = Date.now();
    const rows = Array.from({ length: 99 }, (_, i) => ({ responseTimeMs: 100, createdAt: new Date(now - (i + 1) * 60 * 1000) }));
    rows.push({ responseTimeMs: 5000, createdAt: new Date(now - 100 * 60 * 1000) });
    await seedChecks(monitor, rows);

    const stats = await monitorStats(monitor, "24h");

    expect(stats.checks).toBe(100);
    expect(stats.avgMs).toBe(149);
    expect(stats.p95Ms).toBe(100);
  });

  test("p95 of an even spread lands near the 95th value", async () => {
    const monitor = new mongoose.Types.ObjectId();
    const now = Date.now();
    const rows = Array.from({ length: 100 }, (_, i) => ({
      responseTimeMs: (i + 1) * 10,
      createdAt: new Date(now - (i + 1) * 60 * 1000),
    }));
    await seedChecks(monitor, rows);

    const { p95Ms } = await monitorStats(monitor, "24h");

    expect(p95Ms).toBeGreaterThanOrEqual(940);
    expect(p95Ms).toBeLessThanOrEqual(960);
  });

  test("from and to bound the window, with to exclusive", async () => {
    const monitor = new mongoose.Types.ObjectId();
    const to = new Date("2026-06-10T12:00:00.000Z");
    const from = new Date(to.getTime() - 3 * HOUR);
    await seedChecks(monitor, [
      { responseTimeMs: 999, createdAt: new Date(from.getTime() - 1) },
      { responseTimeMs: 100, ok: true, createdAt: from },
      { responseTimeMs: 300, ok: false, createdAt: new Date(to.getTime() - HOUR) },
      { responseTimeMs: 999, createdAt: to },
    ]);

    const stats = await monitorStats(monitor, "24h", { from, to });

    expect(stats).toMatchObject({ checks: 2, uptime: 50, avgMs: 200, since: from, until: to });
  });

  test("only counts the requested monitor", async () => {
    const monitor = new mongoose.Types.ObjectId();
    const other = new mongoose.Types.ObjectId();
    const createdAt = new Date(Date.now() - 60 * 1000);
    await seedChecks(monitor, [{ responseTimeMs: 100, createdAt }]);
    await seedChecks(other, [{ responseTimeMs: 900, createdAt }]);

    const stats = await monitorStats(monitor, "24h");

    expect(stats).toMatchObject({ checks: 1, avgMs: 100, p95Ms: 100 });
  });

  test("an empty window returns nulls, not zeros", async () => {
    const stats = await monitorStats(new mongoose.Types.ObjectId(), "24h");

    expect(stats).toMatchObject({ checks: 0, uptime: null, avgMs: null, p95Ms: null, series: [] });
  });
});
