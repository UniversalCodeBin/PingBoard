import supertest from "supertest";
import Check from "../src/models/Check.js";
import { clearDatabase, registerUser, startTestApp, stopTestApp } from "./helpers.js";

let request;

beforeAll(async () => {
  request = supertest(await startTestApp());
});
afterEach(clearDatabase);
afterAll(stopTestApp);

const sample = { name: "Example", url: "https://example.com/health" };

describe("monitor API", () => {
  test("creates, lists, updates, pauses and deletes a monitor", async () => {
    const { auth } = await registerUser(request);
    const created = await request.post("/api/monitors").set("Authorization", auth).send(sample);
    expect(created.status).toBe(201);
    const { id } = created.body.monitor;
    expect(created.body.monitor).toMatchObject({ method: "GET", expectedStatus: 200, active: true });

    const list = await request.get("/api/monitors").set("Authorization", auth);
    expect(list.body.monitors).toHaveLength(1);

    const updated = await request.patch(`/api/monitors/${id}`).set("Authorization", auth).send({ intervalSeconds: 120 });
    expect(updated.body.monitor.intervalSeconds).toBe(120);

    const paused = await request.post(`/api/monitors/${id}/pause`).set("Authorization", auth);
    expect(paused.body.monitor.active).toBe(false);

    const removed = await request.delete(`/api/monitors/${id}`).set("Authorization", auth);
    expect(removed.status).toBe(204);
    const gone = await request.get(`/api/monitors/${id}`).set("Authorization", auth);
    expect(gone.status).toBe(404);
  });

  test("rejects invalid fields and private URLs", async () => {
    const { auth } = await registerUser(request);
    const invalid = await request
      .post("/api/monitors")
      .set("Authorization", auth)
      .send({ name: "", url: "ftp://x", intervalSeconds: 5 });
    expect(invalid.status).toBe(400);
    const fields = invalid.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(["name", "url", "intervalSeconds"]));

    for (const url of ["http://127.0.0.1/", "http://169.254.169.254/latest", "http://10.0.0.5", "http://[::1]/"]) {
      const res = await request.post("/api/monitors").set("Authorization", auth).send({ name: "x", url });
      expect(res.status).toBe(400);
    }
  });

  test("returns 404 for another user's monitor and for malformed ids", async () => {
    const alice = await registerUser(request);
    const bob = await registerUser(request);
    const { body } = await request.post("/api/monitors").set("Authorization", alice.auth).send(sample);
    const id = body.monitor.id;

    for (const req of [
      request.get(`/api/monitors/${id}`),
      request.patch(`/api/monitors/${id}`).send({ name: "Hijack" }),
      request.delete(`/api/monitors/${id}`),
      request.get(`/api/monitors/${id}/stats`),
      request.get(`/api/monitors/${id}/checks.csv`),
    ]) {
      const res = await req.set("Authorization", bob.auth);
      expect(res.status).toBe(404);
    }
    const malformed = await request.get("/api/monitors/not-an-id").set("Authorization", alice.auth);
    expect(malformed.status).toBe(404);

    const bobList = await request.get("/api/monitors").set("Authorization", bob.auth);
    expect(bobList.body.monitors).toHaveLength(0);
  });

  test("returns stats and a CSV export of checks", async () => {
    const { auth, user } = await registerUser(request);
    const { body } = await request.post("/api/monitors").set("Authorization", auth).send(sample);
    const id = body.monitor.id;
    const now = Date.now();
    await Check.insertMany([
      { monitor: id, owner: user.id, ok: true, statusCode: 200, responseTimeMs: 100, createdAt: new Date(now - 60000) },
      { monitor: id, owner: user.id, ok: true, statusCode: 200, responseTimeMs: 300, createdAt: new Date(now - 30000) },
      { monitor: id, owner: user.id, ok: false, statusCode: 500, responseTimeMs: 200, error: "=cmd()", createdAt: new Date(now) },
    ]);

    const stats = await request.get(`/api/monitors/${id}/stats?range=24h`).set("Authorization", auth);
    expect(stats.status).toBe(200);
    expect(stats.body.stats).toMatchObject({ checks: 3, uptime: 66.67, avgMs: 200 });

    const badRange = await request.get(`/api/monitors/${id}/stats?range=1y`).set("Authorization", auth);
    expect(badRange.status).toBe(400);

    const csv = await request.get(`/api/monitors/${id}/checks.csv`).set("Authorization", auth);
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toMatch(/text\/csv/);
    expect(csv.headers["content-disposition"]).toMatch(/attachment/);
    const lines = csv.text.trim().split(/\r?\n/);
    expect(lines).toHaveLength(4);
    expect(csv.text).toContain(`"'=cmd()"`);
  });

  test("serves the dashboard and a public status page without URLs", async () => {
    const { auth } = await registerUser(request);
    await request.post("/api/monitors").set("Authorization", auth).send(sample);

    const dash = await request.get("/api/dashboard").set("Authorization", auth);
    expect(dash.status).toBe(200);
    expect(dash.body.totals).toMatchObject({ monitors: 1, pending: 1 });
    expect(dash.body.monitors[0].bars).toHaveLength(24);

    const enabled = await request.put("/api/status-page").set("Authorization", auth).send({});
    const { slug } = enabled.body.statusPage;
    const page = await request.get(`/api/public/status/${slug}`);
    expect(page.status).toBe(200);
    expect(page.body.status.monitors[0].name).toBe("Example");
    expect(JSON.stringify(page.body)).not.toContain("example.com");

    await request.delete("/api/status-page").set("Authorization", auth);
    const after = await request.get(`/api/public/status/${slug}`);
    expect(after.status).toBe(404);
  });
});
