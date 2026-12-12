import mongoose from "mongoose";
import supertest from "supertest";
import Project from "../src/models/Project.js";
import User from "../src/models/User.js";
import { clearDatabase, registerUser, startTestApp, stopTestApp } from "./helpers.js";

let request;

beforeAll(async () => {
  request = supertest(await startTestApp());
});
afterEach(clearDatabase);
afterAll(stopTestApp);

describe("models", () => {
  test("User requires an email and a password hash, and lowercases the email", async () => {
    await expect(User.create({ name: "x" })).rejects.toThrow(/email/);
    const user = await User.create({ email: " Mixed@Example.COM ", passwordHash: "h" });
    expect(user.email).toBe("mixed@example.com");
    expect(user.toJSON().passwordHash).toBeUndefined();
  });

  test("unique indexes are built: duplicate email and duplicate project name per owner", async () => {
    await User.create({ email: "dup@example.com", passwordHash: "h" });
    await expect(User.create({ email: "dup@example.com", passwordHash: "h" })).rejects.toMatchObject({ code: 11000 });
    const owner = new mongoose.Types.ObjectId();
    await Project.create({ owner, name: "Same" });
    await expect(Project.create({ owner, name: "Same" })).rejects.toMatchObject({ code: 11000 });
    await expect(Project.create({ owner: new mongoose.Types.ObjectId(), name: "Same" })).resolves.toBeDefined();
  });

  test("Project enforces its name length", async () => {
    await expect(Project.create({ owner: new mongoose.Types.ObjectId(), name: "n".repeat(101) })).rejects.toThrow(/name/);
  });
});

describe("large and malformed input", () => {
  test("an oversized body is refused with a JSON 413", async () => {
    const res = await request.post("/api/auth/login").send({ email: "a@example.com", password: "x".repeat(200_000) });
    expect(res.status).toBe(413);
    expect(res.body.error.message).toBeDefined();
  });

  test("malformed JSON is a JSON 400", async () => {
    const res = await request.post("/api/auth/login").set("Content-Type", "application/json").send("{not json");
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Malformed JSON body");
  });

  test("over-long fields are validation errors, not server errors", async () => {
    const { auth } = await registerUser(request);
    const res = await request.post("/api/projects").set("Authorization", auth).send({ name: "n".repeat(5000) });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe("name");
  });
});

describe("data consistency and concurrency", () => {
  test("simultaneous registrations of one email create exactly one user", async () => {
    const send = () => request.post("/api/auth/register").send({ name: "Race", email: "race@example.com", password: "password123" });
    const results = await Promise.all([send(), send(), send()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await User.countDocuments({ email: "race@example.com" })).toBe(1);
  });

  test("repeated reads return the same data", async () => {
    const { auth } = await registerUser(request);
    await request.post("/api/projects").set("Authorization", auth).send({ name: "Stable" });
    const reads = await Promise.all([1, 2, 3, 4, 5].map(() => request.get("/api/projects").set("Authorization", auth)));
    expect(new Set(reads.map((r) => JSON.stringify(r.body))).size).toBe(1);
  });
});

describe("database outage", () => {
  test("health reports 503 while MongoDB is disconnected and recovers after reconnect", async () => {
    const uri = process.env.MONGODB_URI;
    await mongoose.disconnect();
    const down = await request.get("/api/health");
    expect(down.status).toBe(503);
    expect(down.body).toMatchObject({ status: "degraded", db: "down" });

    await mongoose.connect(uri);
    const up = await request.get("/api/health");
    expect(up.status).toBe(200);
    expect(up.body).toMatchObject({ status: "ok", db: "up" });
  });
});
