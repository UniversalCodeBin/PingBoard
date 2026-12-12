import supertest from "supertest";
import Bug from "../src/models/Bug.js";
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

async function projectWithBlockedCase(user, auth) {
  const { body } = await api(auth).post("", { name: "Checkout" });
  // The URL check rejects local addresses on create, so a case that always fails is seeded directly.
  const testCase = await TestCase.create({ owner: user.id, project: body.project.id, name: "Health", url: "http://127.0.0.1:9/" });
  return { projectId: body.project.id, caseId: testCase._id.toString() };
}

describe("QA tracker", () => {
  test("requires authentication", async () => {
    expect((await request.get("/api/projects")).status).toBe(401);
  });

  test("creates, lists, edits and validates projects", async () => {
    const { auth } = await registerUser(request);
    expect((await api(auth).post("", {})).status).toBe(400);
    const created = await api(auth).post("", { name: "  Checkout  ", description: "Payment flow" });
    expect(created.status).toBe(201);
    expect(created.body.project).toMatchObject({ name: "Checkout", description: "Payment flow" });

    const list = await api(auth).get("");
    expect(list.body.projects[0]).toMatchObject({ name: "Checkout", testCases: 0, openBugs: 0, lastRun: null });

    const edited = await api(auth).patch(`/${created.body.project.id}`, { name: "Checkout v2" });
    expect(edited.body.project.name).toBe("Checkout v2");
    expect((await api(auth).patch(`/${created.body.project.id}`, {})).status).toBe(400);
  });

  test("validates test cases and blocks private URLs", async () => {
    const { auth } = await registerUser(request);
    const { body } = await api(auth).post("", { name: "P" });
    const path = `/${body.project.id}/test-cases`;
    expect((await api(auth).post(path, { name: "x", url: "not a url" })).status).toBe(400);
    expect((await api(auth).post(path, { name: "x", url: "http://127.0.0.1/" })).status).toBe(400);
    const ok = await api(auth).post(path, { name: "Home", url: "https://example.com", expectedStatus: 200 });
    expect(ok.status).toBe(201);
    expect((await api(auth).get(path)).body.testCases).toHaveLength(1);
    expect((await api(auth).patch(`${path}/${ok.body.testCase.id}`, { expectedStatus: 700 })).status).toBe(400);
    expect((await api(auth).delete(`${path}/${ok.body.testCase.id}`)).status).toBe(204);
    expect((await api(auth).get(path)).body.testCases).toHaveLength(0);
  });

  test("refuses to run a project with no test cases", async () => {
    const { auth } = await registerUser(request);
    const { body } = await api(auth).post("", { name: "Empty" });
    expect((await api(auth).post(`/${body.project.id}/runs`)).status).toBe(409);
  });

  test("a failing run opens one bug that is reused by the next run", async () => {
    const { user, auth } = await registerUser(request);
    const { projectId, caseId } = await projectWithBlockedCase(user, auth);

    const first = await api(auth).post(`/${projectId}/runs`);
    expect(first.status).toBe(201);
    expect(first.body.run).toMatchObject({ status: "failed", passed: 0, failed: 1 });
    expect(first.body.run.results[0]).toMatchObject({ testCase: caseId, name: "Health", ok: false });

    await api(auth).post(`/${projectId}/runs`);
    const bugs = (await api(auth).get(`/${projectId}/bugs`)).body.bugs;
    expect(bugs).toHaveLength(1);
    expect(bugs[0]).toMatchObject({ title: "Health failed", status: "open", testCase: caseId, testRun: first.body.run.id });

    expect((await api(auth).get(`/${projectId}/runs`)).body.runs).toHaveLength(2);
    expect((await api(auth).get(`/${projectId}/runs/${first.body.run.id}`)).body.run.id).toBe(first.body.run.id);
    const summary = (await api(auth).get("")).body.projects[0];
    expect(summary).toMatchObject({ testCases: 1, openBugs: 1, lastRun: { status: "failed" } });
  });

  test("bugs can be resolved and reopened, and status values are validated", async () => {
    const { user, auth } = await registerUser(request);
    const { projectId } = await projectWithBlockedCase(user, auth);
    await api(auth).post(`/${projectId}/runs`);
    const bug = (await api(auth).get(`/${projectId}/bugs`)).body.bugs[0];

    expect((await api(auth).patch(`/${projectId}/bugs/${bug.id}`, { status: "nope" })).status).toBe(400);
    const resolved = await api(auth).patch(`/${projectId}/bugs/${bug.id}`, { status: "resolved" });
    expect(resolved.body.bug.status).toBe("resolved");
    expect(resolved.body.bug.resolvedAt).toBeTruthy();
    expect((await api(auth).get(`/${projectId}/bugs?status=open`)).body.bugs).toHaveLength(0);
    expect((await api(auth).get(`/${projectId}/bugs?status=resolved`)).body.bugs).toHaveLength(1);

    const reopened = await api(auth).patch(`/${projectId}/bugs/${bug.id}`, { status: "open" });
    expect(reopened.body.bug.resolvedAt).toBeNull();
  });

  test("a project's data is private to its owner", async () => {
    const owner = await registerUser(request);
    const other = await registerUser(request);
    const { projectId } = await projectWithBlockedCase(owner.user, owner.auth);
    await api(owner.auth).post(`/${projectId}/runs`);

    for (const res of [
      await api(other.auth).get(`/${projectId}`),
      await api(other.auth).get(`/${projectId}/test-cases`),
      await api(other.auth).post(`/${projectId}/runs`),
      await api(other.auth).get(`/${projectId}/bugs`),
      await api(other.auth).delete(`/${projectId}`),
      await api(other.auth).get("/not-an-id"),
    ]) {
      expect(res.status).toBe(404);
    }
    expect((await api(other.auth).get("")).body.projects).toEqual([]);
  });

  test("deleting a project removes its cases, runs and bugs", async () => {
    const { user, auth } = await registerUser(request);
    const { projectId } = await projectWithBlockedCase(user, auth);
    await api(auth).post(`/${projectId}/runs`);
    expect((await api(auth).delete(`/${projectId}`)).status).toBe(204);
    expect(await TestCase.countDocuments()).toBe(0);
    expect(await TestRun.countDocuments()).toBe(0);
    expect(await Bug.countDocuments()).toBe(0);
  });
});
