import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

let mongod;

/** Starts an in-memory MongoDB, points the config at it, and returns the Express app. */
export async function startTestApp() {
  mongod = await MongoMemoryServer.create();
  process.env.NODE_ENV = "test";
  process.env.MONGODB_URI = mongod.getUri();
  process.env.JWT_SECRET = "test-secret-that-is-long-enough-for-config-checks";
  const { default: app } = await import("../src/app.js");
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.syncIndexes();
  return app;
}

export async function stopTestApp() {
  await mongoose.disconnect();
  await mongod?.stop();
}

export async function clearDatabase() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

let counter = 0;

/** Registers a fresh user and returns { token, auth } where auth is the header value. */
export async function registerUser(request) {
  counter += 1;
  const res = await request.post("/api/auth/register").send({ name: "Test User", email: `user${counter}@example.com`, password: "password123" });
  return { token: res.body.token, user: res.body.user, auth: `Bearer ${res.body.token}` };
}
