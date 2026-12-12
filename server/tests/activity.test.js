import supertest from "supertest";
import Activity from "../src/models/Activity.js";
import Monitor from "../src/models/Monitor.js";
import { recordOutcome } from "../src/services/incidentService.js";
import { clearDatabase, registerUser, startTestApp, stopTestApp } from "./helpers.js";

let request;

beforeAll(async () => {
  request = supertest(await startTestApp());
});
afterEach(clearDatabase);
afterAll(stopTestApp);

const FAIL = { ok: false, statusCode: 503, responseTimeMs: 80, error: "Expected 200, got 503" };
const PASS = { ok: true, statusCode: 200, responseTimeMs: 50, error: null };

const feed = async (auth, query = "") => (await request.get(`/api/activity${query}`).set("Authorization", auth)).body.activity;

describe("activity feed", () => {
  test("requires authentication", async () => {
    expect((await request.get("/api/activity")).status).toBe(401);
  });

  test("records monitor changes, newest first, and keeps deletions readable", async () => {
    const { auth } = await registerUser(request);
    const created = await request.post("/api/monitors").set("Authorization", auth).send({ name: "API", url: "https://example.com" });
    const id = created.body.monitor.id;
    await request.patch(`/api/monitors/${id}`).set("Authorization", auth).send({ name: "API v2" });
    await request.post(`/api/monitors/${id}/pause`).set("Authorization", auth);
    await request.post(`/api/monitors/${id}/resume`).set("Authorization", auth);
    await request.delete(`/api/monitors/${id}`).set("Authorization", auth);

    const items = await feed(auth);
    expect(items.map((a) => a.type)).toEqual([
      "monitor.deleted",
      "monitor.resumed",
      "monitor.paused",
      "monitor.updated",
      "monitor.created",
    ]);
    expect(items[0].monitorName).toBe("API v2");
  });

  test("records incidents and status page changes", async () => {
    const { auth } = await registerUser(request);
    const created = await request.post("/api/monitors").set("Authorization", auth).send({ name: "API", url: "https://example.com" });
    const monitor = await Monitor.findById(created.body.monitor.id);
    for (let i = 0; i < 3; i += 1) await recordOutcome(monitor, FAIL, new Date(), 3);
    await recordOutcome(monitor, PASS, new Date(), 3);

    await request.put("/api/status-page").set("Authorization", auth).send({});
    await request.put("/api/status-page").set("Authorization", auth).send({ rotate: true });
    await request.delete("/api/status-page").set("Authorization", auth);

    const types = (await feed(auth)).map((a) => a.type);
    expect(types).toEqual([
      "statusPage.disabled",
      "statusPage.rotated",
      "statusPage.enabled",
      "incident.resolved",
      "incident.opened",
      "monitor.created",
    ]);
  });

  test("only shows the signed-in user's activity", async () => {
    const a = await registerUser(request);
    const b = await registerUser(request);
    await request.post("/api/monitors").set("Authorization", a.auth).send({ name: "Mine", url: "https://example.com" });
    expect(await feed(b.auth)).toEqual([]);
    expect(await Activity.countDocuments()).toBe(1);
  });

  test("honours limit and validates its query", async () => {
    const { auth } = await registerUser(request);
    for (const name of ["One", "Two", "Three"]) {
      await request.post("/api/monitors").set("Authorization", auth).send({ name, url: "https://example.com" });
    }
    expect(await feed(auth, "?limit=2")).toHaveLength(2);
    expect((await request.get("/api/activity?limit=0").set("Authorization", auth)).status).toBe(400);
    expect((await request.get("/api/activity?before=nope").set("Authorization", auth)).status).toBe(400);
  });
});
