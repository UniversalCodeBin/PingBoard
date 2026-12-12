import supertest from "supertest";
import { clearDatabase, startTestApp, stopTestApp } from "./helpers.js";

let request;

beforeAll(async () => {
  request = supertest(await startTestApp());
});
afterEach(clearDatabase);
afterAll(stopTestApp);

describe("auth API", () => {
  test("registers, logs in and returns the current user", async () => {
    const register = await request.post("/api/auth/register").send({ name: "Test User", email: "A@Example.com", password: "password123" });
    expect(register.status).toBe(201);
    expect(register.body.user.email).toBe("a@example.com");
    expect(register.body.user.passwordHash).toBeUndefined();

    const login = await request.post("/api/auth/login").send({ name: "Test User", email: "a@example.com", password: "password123" });
    expect(login.status).toBe(200);

    const me = await request.get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("a@example.com");
  });

  test("logout invalidates the token that was used", async () => {
    const { body } = await request.post("/api/auth/register").send({ name: "Test User", email: "c@example.com", password: "password123" });
    const auth = { Authorization: `Bearer ${body.token}` };
    expect((await request.post("/api/auth/logout").set(auth)).status).toBe(204);
    expect((await request.get("/api/auth/me").set(auth)).status).toBe(401);
    const login = await request.post("/api/auth/login").send({ name: "Test User", email: "c@example.com", password: "password123" });
    expect((await request.get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`)).status).toBe(200);
  });

  test("rejects non-string query params", async () => {
    const { body } = await request.post("/api/auth/register").send({ name: "Test User", email: "d@example.com", password: "password123" });
    const res = await request.get("/api/incidents?status=open&status=resolved").set("Authorization", `Bearer ${body.token}`);
    expect(res.status).toBe(400);
  });

  test("rejects a duplicate email and a wrong password", async () => {
    await request.post("/api/auth/register").send({ name: "Test User", email: "b@example.com", password: "password123" });
    const dup = await request.post("/api/auth/register").send({ name: "Test User", email: "b@example.com", password: "password123" });
    expect(dup.status).toBe(409);
    const bad = await request.post("/api/auth/login").send({ name: "Test User", email: "b@example.com", password: "nope-nope" });
    expect(bad.status).toBe(401);
    expect(bad.body.error.message).toBeDefined();
  });

  test("validates input with the standard error shape", async () => {
    const res = await request.post("/api/auth/register").send({ name: "Test User", email: "not-an-email", password: "short" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Validation failed");
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(["email", "password"]);
  });

  test("requires a token on protected routes", async () => {
    const res = await request.get("/api/monitors");
    expect(res.status).toBe(401);
  });

  test("reports health", async () => {
    const res = await request.get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "ok", db: "up" });
  });
});
