import supertest from "supertest";
import Check from "../src/models/Check.js";
import Incident from "../src/models/Incident.js";
import Monitor from "../src/models/Monitor.js";
import { performCheck } from "../src/services/checkService.js";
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

async function makeMonitor(auth) {
  const res = await request.post("/api/monitors").set("Authorization", auth).send({ name: "API", url: "https://example.com" });
  return Monitor.findById(res.body.monitor.id);
}

/** Records a check the way runCheck does, at a given time. */
async function record(monitor, result, at) {
  await Check.create({ monitor: monitor._id, owner: monitor.owner, ...result, createdAt: at });
  return recordOutcome(monitor, result, at, 3);
}

describe("incident detection", () => {
  test("opens after 3 consecutive failures and resolves on recovery", async () => {
    const { auth } = await registerUser(request);
    const monitor = await makeMonitor(auth);
    const t0 = new Date("2026-01-01T00:00:00Z");
    const at = (s) => new Date(t0.getTime() + s * 1000);

    await record(monitor, FAIL, at(0));
    await record(monitor, FAIL, at(60));
    expect(await Incident.countDocuments()).toBe(0);

    const updated = await record(monitor, FAIL, at(120));
    expect(updated.consecutiveFailures).toBe(3);
    expect(updated.lastStatus).toBe("down");
    const open = await Incident.findOne({ status: "open" });
    expect(open.startedAt).toEqual(at(0));
    expect(open.cause).toBe(FAIL.error);

    await record(monitor, FAIL, at(180));
    expect(await Incident.countDocuments()).toBe(1);

    const recovered = await record(monitor, PASS, at(240));
    expect(recovered.consecutiveFailures).toBe(0);
    const resolved = await Incident.findById(open._id);
    expect(resolved.status).toBe("resolved");
    expect(resolved.durationMs).toBe(240000);
  });

  test("a success inside the streak resets the count", async () => {
    const { auth } = await registerUser(request);
    const monitor = await makeMonitor(auth);
    const base = Date.now();
    await record(monitor, FAIL, new Date(base));
    await record(monitor, FAIL, new Date(base + 1000));
    await record(monitor, PASS, new Date(base + 2000));
    await record(monitor, FAIL, new Date(base + 3000));
    expect(await Incident.countDocuments()).toBe(0);
  });

  test("lists, filters, scopes and annotates incidents", async () => {
    const alice = await registerUser(request);
    const bob = await registerUser(request);
    const monitor = await makeMonitor(alice.auth);
    for (let i = 0; i < 3; i += 1) await record(monitor, FAIL, new Date(Date.now() + i));

    const open = await request.get("/api/incidents?status=open").set("Authorization", alice.auth);
    expect(open.body.incidents).toHaveLength(1);
    const resolved = await request.get("/api/incidents?status=resolved").set("Authorization", alice.auth);
    expect(resolved.body.incidents).toHaveLength(0);
    const byMonitor = await request.get(`/api/incidents?monitor=${monitor.id}`).set("Authorization", alice.auth);
    expect(byMonitor.body.incidents).toHaveLength(1);

    const { id } = open.body.incidents[0];
    const note = await request.post(`/api/incidents/${id}/notes`).set("Authorization", alice.auth).send({ text: "  Rolled back  " });
    expect(note.status).toBe(201);
    expect(note.body.incident.notes[0].text).toBe("Rolled back");

    const empty = await request.post(`/api/incidents/${id}/notes`).set("Authorization", alice.auth).send({ text: "   " });
    expect(empty.status).toBe(400);

    const bobView = await request.get(`/api/incidents/${id}`).set("Authorization", bob.auth);
    expect(bobView.status).toBe(404);
    const bobNote = await request.post(`/api/incidents/${id}/notes`).set("Authorization", bob.auth).send({ text: "hi" });
    expect(bobNote.status).toBe(404);
    const bobList = await request.get("/api/incidents").set("Authorization", bob.auth);
    expect(bobList.body.incidents).toHaveLength(0);
  });

  test("deleting a monitor removes its checks and incidents", async () => {
    const { auth } = await registerUser(request);
    const monitor = await makeMonitor(auth);
    for (let i = 0; i < 3; i += 1) await record(monitor, FAIL, new Date(Date.now() + i));
    await request.delete(`/api/monitors/${monitor.id}`).set("Authorization", auth);
    expect(await Check.countDocuments()).toBe(0);
    expect(await Incident.countDocuments()).toBe(0);
  });
});

describe("check engine", () => {
  test("refuses to contact private addresses", async () => {
    const result = await performCheck({ url: "http://127.0.0.1:9/", method: "GET", expectedStatus: 200, timeoutMs: 2000 });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/non-public/);
  });

  test("reports DNS failures without throwing", async () => {
    const result = await performCheck({ url: "https://does-not-exist.invalid/", method: "GET", expectedStatus: 200, timeoutMs: 2000 });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
