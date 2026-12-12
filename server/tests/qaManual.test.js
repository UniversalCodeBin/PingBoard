import supertest from "supertest";
import TestCase from "../src/models/TestCase.js";
import TestRun from "../src/models/TestRun.js";
import { clearDatabase, registerUser, startTestApp, stopTestApp } from "./helpers.js";

let request;

beforeAll(async () => {
  request = supertest(await startTestApp());
});
afterEach(clearDatabase);
afterAll(stopTestApp);

const api = (auth) => ({
  get: (path) => request.get(`/api/projects${path}`).set("Authorization", auth),
  post: (path, body) => request.post(`/api/projects${path}`).set("Authorization", auth).send(body),
  patch: (path, body) => request.patch(`/api/projects${path}`).set("Authorization", auth).send(body),
  delete: (path) => request.delete(`/api/projects${path}`).set("Authorization", auth),
});

async function setup(caseCount = 4) {
  const user = await registerUser(request);
  const a = api(user.auth);
  const { body } = await a.post("", { name: "Checkout" });
  const projectId = body.project.id;
  const cases = [];
  for (let i = 1; i <= caseCount; i += 1) {
    const res = await a.post(`/${projectId}/test-cases`, {
      name: `Case ${i}`,
      steps: "Open the page\nClick pay",
      expectedResult: "Order is placed",
      priority: "high",
    });
    cases.push(res.body.testCase);
  }
  return { ...user, a, projectId, cases };
}

const setResult = (ctx, runId, caseId, result) => ctx.a.patch(`/${ctx.projectId}/runs/${runId}/results/${caseId}`, { result });

describe("registration name", () => {
  test("requires a name and returns it", async () => {
    const base = { email: "named@example.com", password: "password123" };
    const missing = await request.post("/api/auth/register").send(base);
    expect(missing.status).toBe(400);
    expect(missing.body.error.details.map((d) => d.field)).toContain("name");
    expect((await request.post("/api/auth/register").send({ ...base, name: "   " })).status).toBe(400);
    const ok = await request.post("/api/auth/register").send({ ...base, name: "  Ada Lovelace " });
    expect(ok.status).toBe(201);
    expect(ok.body.user.name).toBe("Ada Lovelace");
  });
});

describe("manual test cases", () => {
  test("stores steps, expected result and priority and validates them", async () => {
    const ctx = await setup(1);
    expect(ctx.cases[0]).toMatchObject({ name: "Case 1", steps: "Open the page\nClick pay", expectedResult: "Order is placed", priority: "high", url: null });
    const path = `/${ctx.projectId}/test-cases`;
    expect((await ctx.a.post(path, { name: "Bad", priority: "urgent" })).status).toBe(400);
    expect((await ctx.a.post(path, { name: "Bad", steps: 5 })).status).toBe(400);
    expect((await ctx.a.post(path, { name: "Bad", steps: "x".repeat(2001) })).status).toBe(400);
    expect((await ctx.a.post(path, { steps: "no title" })).status).toBe(400);
    const edited = await ctx.a.patch(`${path}/${ctx.cases[0].id}`, { priority: "low", expectedResult: "Changed" });
    expect(edited.body.testCase).toMatchObject({ priority: "low", expectedResult: "Changed" });
    expect((await ctx.a.post(path, { name: "Defaulted" })).body.testCase.priority).toBe("medium");
  });

  test("rejects duplicate names within a project", async () => {
    const ctx = await setup(1);
    expect((await ctx.a.post(`/${ctx.projectId}/test-cases`, { name: "Case 1" })).status).toBe(409);
    expect((await ctx.a.post("", { name: "Checkout" })).status).toBe(409);
  });
});

describe("manual runs", () => {
  test("start with every case not run, update results, and complete", async () => {
    const ctx = await setup(4);
    const start = await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" });
    expect(start.status).toBe(201);
    const run = start.body.run;
    expect(run).toMatchObject({ type: "manual", status: "running", passed: 0, failed: 0, blocked: 0, notRun: 4 });
    expect(run.results.every((r) => r.outcome === "not_run")).toBe(true);

    expect((await setResult(ctx, run.id, ctx.cases[0].id, "passed")).body.run).toMatchObject({ passed: 1, notRun: 3 });
    await setResult(ctx, run.id, ctx.cases[1].id, "failed");
    await setResult(ctx, run.id, ctx.cases[2].id, "blocked");
    const changed = await setResult(ctx, run.id, ctx.cases[1].id, "passed");
    expect(changed.body.run).toMatchObject({ passed: 2, failed: 0, blocked: 1, notRun: 1 });

    expect((await setResult(ctx, run.id, ctx.cases[0].id, "maybe")).status).toBe(400);
    expect((await setResult(ctx, run.id, "not-an-id", "passed")).status).toBe(404);
    expect((await setResult(ctx, run.id, "507f1f77bcf86cd799439011", "passed")).status).toBe(404);

    const done = await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`);
    expect(done.status).toBe(200);
    expect(done.body.run.status).toBe("failed");
    expect(done.body.run.completedAt).toBeTruthy();
    expect((await setResult(ctx, run.id, ctx.cases[3].id, "passed")).status).toBe(409);
    expect((await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`)).status).toBe(409);
  });

  test("a run with only passes completes as passed and history lists runs", async () => {
    const ctx = await setup(2);
    const { run } = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body;
    for (const c of ctx.cases) await setResult(ctx, run.id, c.id, "passed");
    expect((await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`)).body.run.status).toBe("passed");
    const history = (await ctx.a.get(`/${ctx.projectId}/runs`)).body.runs;
    expect(history).toHaveLength(1);
    expect(history[0].results).toHaveLength(2);
  });

  test("rejects an unknown run type and an automated run with no URL cases", async () => {
    const ctx = await setup(1);
    expect((await ctx.a.post(`/${ctx.projectId}/runs`, { type: "weird" })).status).toBe(400);
    expect((await ctx.a.post(`/${ctx.projectId}/runs`, { type: "automated" })).status).toBe(409);
  });

  test("another user cannot touch a run", async () => {
    const ctx = await setup(1);
    const { run } = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body;
    const other = await registerUser(request);
    const res = await api(other.auth).patch(`/${ctx.projectId}/runs/${run.id}/results/${ctx.cases[0].id}`, { result: "passed" });
    expect(res.status).toBe(404);
    expect((await api(other.auth).post(`/${ctx.projectId}/runs/${run.id}/complete`)).status).toBe(404);
  });
});

describe("bugs", () => {
  test("create, edit, resolve, close, reopen and delete with all fields", async () => {
    const ctx = await setup(1);
    const path = `/${ctx.projectId}/bugs`;
    expect((await ctx.a.post(path, {})).status).toBe(400);
    expect((await ctx.a.post(path, { title: "x", severity: "huge" })).status).toBe(400);
    const created = await ctx.a.post(path, {
      title: "Pay button dead",
      details: "Nothing happens",
      severity: "critical",
      priority: "high",
      assignee: "Sam",
      testCase: ctx.cases[0].id,
    });
    expect(created.status).toBe(201);
    expect(created.body.bug).toMatchObject({ title: "Pay button dead", severity: "critical", priority: "high", assignee: "Sam", status: "open", testCase: ctx.cases[0].id, testRun: null });
    expect((await ctx.a.post(path, { title: "Other", testCase: "507f1f77bcf86cd799439011" })).status).toBe(404);

    const id = created.body.bug.id;
    const edited = await ctx.a.patch(`${path}/${id}`, { title: "Pay button broken", severity: "low", assignee: "Alex", status: "in_progress" });
    expect(edited.body.bug).toMatchObject({ title: "Pay button broken", severity: "low", assignee: "Alex", status: "in_progress", resolvedAt: null });
    expect((await ctx.a.patch(`${path}/${id}`, {})).status).toBe(400);
    expect((await ctx.a.patch(`${path}/${id}`, { status: "nope" })).status).toBe(400);

    expect((await ctx.a.patch(`${path}/${id}`, { status: "resolved" })).body.bug.resolvedAt).toBeTruthy();
    expect((await ctx.a.patch(`${path}/${id}`, { status: "closed" })).body.bug.status).toBe("closed");
    expect((await ctx.a.patch(`${path}/${id}`, { status: "reopened" })).body.bug).toMatchObject({ status: "reopened", resolvedAt: null });
    expect((await ctx.a.get(`${path}?status=reopened`)).body.bugs).toHaveLength(1);

    expect((await ctx.a.delete(`${path}/${id}`)).status).toBe(204);
    expect((await ctx.a.delete(`${path}/${id}`)).status).toBe(404);
    expect((await ctx.a.get(path)).body.bugs).toHaveLength(0);
  });

  test("cross-user bug access is a 404", async () => {
    const ctx = await setup(1);
    const { body } = await ctx.a.post(`/${ctx.projectId}/bugs`, { title: "Private" });
    const other = await registerUser(request);
    expect((await api(other.auth).patch(`/${ctx.projectId}/bugs/${body.bug.id}`, { title: "Hax" })).status).toBe(404);
    expect((await api(other.auth).delete(`/${ctx.projectId}/bugs/${body.bug.id}`)).status).toBe(404);
  });
});

describe("analytics", () => {
  test("returns zeros, never NaN, when nothing has run", async () => {
    const empty = await setup(0);
    const none = (await empty.a.get(`/${empty.projectId}/analytics`)).body.analytics;
    expect(none).toMatchObject({ totalCases: 0, executed: 0, passRate: 0, coverage: 0, failed: 0, blocked: 0, notRun: 0, latestRun: null, history: [] });
    expect(none.readiness.ready).toBe(false);

    const ctx = await setup(2);
    const { run } = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body;
    await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`);
    const blockedOnly = (await ctx.a.get(`/${ctx.projectId}/analytics`)).body.analytics;
    expect(blockedOnly).toMatchObject({ executed: 0, passRate: 0, coverage: 0, notRun: 2 });
  });

  test("pass rate excludes blocked and not-run; coverage counts executed cases", async () => {
    const ctx = await setup(5);
    const { run } = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body;
    await setResult(ctx, run.id, ctx.cases[0].id, "passed");
    await setResult(ctx, run.id, ctx.cases[1].id, "passed");
    await setResult(ctx, run.id, ctx.cases[2].id, "failed");
    await setResult(ctx, run.id, ctx.cases[3].id, "blocked");
    await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`);

    const { analytics } = (await ctx.a.get(`/${ctx.projectId}/analytics`)).body;
    expect(analytics).toMatchObject({ totalCases: 5, passed: 2, failed: 1, blocked: 1, notRun: 1, executed: 3 });
    expect(analytics.passRate).toBeCloseTo(66.7, 1);
    expect(analytics.coverage).toBe(60);
    expect(analytics.latestRun.id).toBe(run.id);
    expect(analytics.history).toHaveLength(1);
    expect(analytics.history[0]).toMatchObject({ id: run.id, status: "failed" });
    expect(analytics.readiness.ready).toBe(false);
    expect(analytics.readiness.reasons.length).toBeGreaterThan(0);
  });

  test("uses the latest completed run and keeps running runs out of the numbers", async () => {
    const ctx = await setup(2);
    const first = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body.run;
    await setResult(ctx, first.id, ctx.cases[0].id, "failed");
    await setResult(ctx, first.id, ctx.cases[1].id, "passed");
    await ctx.a.post(`/${ctx.projectId}/runs/${first.id}/complete`);
    const second = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body.run;
    for (const c of ctx.cases) await setResult(ctx, second.id, c.id, "passed");
    await ctx.a.post(`/${ctx.projectId}/runs/${second.id}/complete`);
    await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" });

    const { analytics } = (await ctx.a.get(`/${ctx.projectId}/analytics`)).body;
    expect(analytics.latestRun.id).toBe(second.id);
    expect(analytics.passRate).toBe(100);
    expect(analytics.history.map((h) => h.id)).toEqual([first.id, second.id]);
    expect(analytics.readiness).toEqual({ ready: true, reasons: [] });
  });

  test("readiness is blocked by unresolved critical or high bugs", async () => {
    const ctx = await setup(1);
    const { run } = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body;
    await setResult(ctx, run.id, ctx.cases[0].id, "passed");
    await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`);
    const { body } = await ctx.a.post(`/${ctx.projectId}/bugs`, { title: "Crash", severity: "critical" });
    const blocked = (await ctx.a.get(`/${ctx.projectId}/analytics`)).body.analytics.readiness;
    expect(blocked.ready).toBe(false);
    await ctx.a.patch(`/${ctx.projectId}/bugs/${body.bug.id}`, { status: "resolved" });
    expect((await ctx.a.get(`/${ctx.projectId}/analytics`)).body.analytics.readiness.ready).toBe(true);
  });

  test("bug distributions include every severity and status", async () => {
    const ctx = await setup(1);
    await ctx.a.post(`/${ctx.projectId}/bugs`, { title: "A", severity: "critical" });
    const b = (await ctx.a.post(`/${ctx.projectId}/bugs`, { title: "B", severity: "low" })).body.bug;
    await ctx.a.patch(`/${ctx.projectId}/bugs/${b.id}`, { status: "in_progress" });
    const { analytics } = (await ctx.a.get(`/${ctx.projectId}/analytics`)).body;
    expect(analytics.bugsBySeverity).toEqual({ critical: 1, high: 0, medium: 0, low: 1 });
    expect(analytics.bugsByStatus).toEqual({ open: 1, in_progress: 1, resolved: 0, closed: 0, reopened: 0 });
  });

  test("filters runs by date, honours time zones, and validates dates", async () => {
    const ctx = await setup(1);
    const stamp = (iso) => TestRun.create({ owner: ctx.user.id, project: ctx.projectId, type: "manual", status: "passed", passed: 1, failed: 0, blocked: 0, notRun: 0, durationMs: 0, completedAt: new Date(iso), createdAt: new Date(iso), results: [{ testCase: ctx.cases[0].id, name: "Case 1", outcome: "passed", ok: true }] });
    await stamp("2026-03-10T23:30:00Z");
    await stamp("2026-03-12T10:00:00Z");
    const get = (qs) => ctx.a.get(`/${ctx.projectId}/analytics?${qs}`);
    const count = async (qs) => (await get(qs)).body.analytics.history.length;

    expect(await count("from=2026-03-11&to=2026-03-12")).toBe(1);
    expect(await count("from=2026-03-10&to=2026-03-10")).toBe(1);
    expect(await count("to=2026-03-12")).toBe(2);
    expect(await count("from=2026-03-13")).toBe(0);
    expect(await count(`from=${encodeURIComponent("2026-03-11T00:00:00+05:00")}&to=2026-03-11`)).toBe(1);
    expect(await count(`from=${encodeURIComponent("2026-03-10T00:00:00+05:00")}&to=2026-03-10`)).toBe(1);
    expect(await count(`from=${encodeURIComponent("2026-03-11T00:00:00+05:00")}`)).toBe(2);
    expect((await get("from=yesterday")).status).toBe(400);
    expect((await get("from=2026-03-12&to=2026-03-01")).status).toBe(400);
    expect((await get("from=2026-03-12&from=2026-03-13")).status).toBe(400);
    expect((await get("from=2026-13-45")).status).toBe(400);
  });

  test("project analytics are isolated and the dashboard summarises all projects", async () => {
    const ctx = await setup(2);
    const { run } = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body;
    await setResult(ctx, run.id, ctx.cases[0].id, "passed");
    await setResult(ctx, run.id, ctx.cases[1].id, "failed");
    await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`);

    const other = await registerUser(request);
    expect((await api(other.auth).get(`/${ctx.projectId}/analytics`)).status).toBe(404);
    expect((await api(other.auth).get("/analytics")).body.summary).toMatchObject({ projects: 0, testCases: 0, passRate: 0, openBugs: 0 });

    const dash = (await ctx.a.get("/analytics")).body;
    expect(dash.summary).toMatchObject({ projects: 1, testCases: 2, passed: 1, failed: 1, passRate: 50 });
    expect(dash.projects[0]).toMatchObject({ id: ctx.projectId, name: "Checkout", passRate: 50 });
    expect((await ctx.a.get("/not-an-id/analytics")).status).toBe(404);
  });
});

describe("csv export", () => {
  test("exports cases, runs and bugs consistently with the data", async () => {
    const ctx = await setup(2);
    const { run } = (await ctx.a.post(`/${ctx.projectId}/runs`, { type: "manual" })).body;
    await setResult(ctx, run.id, ctx.cases[0].id, "passed");
    await setResult(ctx, run.id, ctx.cases[1].id, "failed");
    await ctx.a.post(`/${ctx.projectId}/runs/${run.id}/complete`);
    await ctx.a.post(`/${ctx.projectId}/bugs`, { title: "=SUM(1,1)", severity: "high" });

    const cases = await ctx.a.get(`/${ctx.projectId}/export?type=cases`);
    expect(cases.status).toBe(200);
    expect(cases.headers["content-type"]).toMatch(/text\/csv/);
    expect(cases.headers["content-disposition"]).toMatch(/attachment/);
    const caseLines = cases.text.trim().split("\r\n");
    expect(caseLines).toHaveLength(3);
    expect(caseLines[0]).toBe('"Title","Priority","Type","Steps","Expected result"');

    const runs = await ctx.a.get(`/${ctx.projectId}/export?type=runs`);
    const runLines = runs.text.trim().split("\n");
    expect(runLines[0]).toContain("Pass rate");
    expect(runLines).toHaveLength(2);
    expect(runLines[1]).toContain('"50"');

    const bugs = await ctx.a.get(`/${ctx.projectId}/export?type=bugs`);
    expect(bugs.text).toContain("'=SUM(1,1)");
    expect(bugs.text.split("\n")[0]).toContain("Severity");

    expect((await ctx.a.get(`/${ctx.projectId}/export?type=other`)).status).toBe(400);
    expect((await ctx.a.get(`/${ctx.projectId}/export`)).status).toBe(400);
    const other = await registerUser(request);
    expect((await api(other.auth).get(`/${ctx.projectId}/export?type=cases`)).status).toBe(404);
  });
});

describe("api behaviour", () => {
  test("wrong methods and unknown routes return a JSON 404", async () => {
    const ctx = await setup(1);
    for (const res of [
      await request.put(`/api/projects/${ctx.projectId}`).set("Authorization", ctx.auth).send({}),
      await request.delete("/api/projects").set("Authorization", ctx.auth),
      await request.post(`/api/projects/${ctx.projectId}/analytics`).set("Authorization", ctx.auth).send({}),
      await request.get("/api/projects/nothing/here/at/all").set("Authorization", ctx.auth),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body.error.message).toBeTruthy();
    }
  });

  test("malformed ids and missing records are 404, bad bodies are 400, no token is 401", async () => {
    const ctx = await setup(1);
    for (const path of ["/zzz/test-cases", "/zzz/runs", "/zzz/bugs", "/zzz/analytics", `/${ctx.projectId}/runs/zzz`, `/${ctx.projectId}/bugs/zzz`]) {
      expect((await ctx.a.get(path)).status).toBe(404);
    }
    expect((await ctx.a.get("/507f1f77bcf86cd799439011")).status).toBe(404);
    expect((await ctx.a.patch(`/${ctx.projectId}/bugs/507f1f77bcf86cd799439011`, { title: "x" })).status).toBe(404);
    expect((await ctx.a.post("", { name: ["a"] })).status).toBe(400);
    expect((await request.get(`/api/projects/${ctx.projectId}/analytics`)).status).toBe(401);
    expect((await request.get(`/api/projects/${ctx.projectId}/export?type=cases`)).status).toBe(401);
  });

  test("a double submit of the same test case creates only one", async () => {
    const ctx = await setup(0);
    const results = await Promise.all([1, 2, 3].map(() => ctx.a.post(`/${ctx.projectId}/test-cases`, { name: "Once" })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await TestCase.countDocuments({ project: ctx.projectId })).toBe(1);
  });
});
