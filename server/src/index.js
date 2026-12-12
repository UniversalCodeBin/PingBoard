import mongoose from "mongoose";
import app from "./app.js";
import config from "./config/index.js";
import { startScheduler, stopScheduler } from "./services/schedulerService.js";

try {
  await mongoose.connect(config.mongoUri);
} catch (err) {
  console.error(`MongoDB connection failed: ${err.message}`);
  process.exit(1);
}
console.log("MongoDB connected");

const server = app.listen(config.port, (err) => {
  if (err) {
    console.error(`API failed to listen on port ${config.port}: ${err.message}`);
    process.exit(1);
  }
  console.log(`API listening on port ${config.port}`);
  if (config.schedulerEnabled) startScheduler();
});

async function shutdown() {
  await stopScheduler();
  server.close();
  await mongoose.disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
