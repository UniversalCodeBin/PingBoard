import mongoose from "mongoose";
import app from "./app.js";
import config from "./config/index.js";

try {
  await mongoose.connect(config.mongoUri);
} catch (err) {
  console.error(`MongoDB connection failed: ${err.message}`);
  process.exit(1);
}
console.log("MongoDB connected");

app.listen(config.port, () => {
  console.log(`API listening on port ${config.port}`);
});
