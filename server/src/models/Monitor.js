import mongoose from "mongoose";

export const METHODS = ["GET", "HEAD", "POST"];

const monitorSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    method: { type: String, enum: METHODS, default: "GET" },
    expectedStatus: { type: Number, min: 100, max: 599, default: 200 },
    intervalSeconds: { type: Number, min: 30, max: 86400, default: 60 },
    timeoutMs: { type: Number, min: 1000, max: 30000, default: 10000 },
    active: { type: Boolean, default: true },
    consecutiveFailures: { type: Number, default: 0 },
    lastCheckedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        name: ret.name,
        url: ret.url,
        method: ret.method,
        expectedStatus: ret.expectedStatus,
        intervalSeconds: ret.intervalSeconds,
        timeoutMs: ret.timeoutMs,
        active: ret.active,
        consecutiveFailures: ret.consecutiveFailures,
        lastCheckedAt: ret.lastCheckedAt ?? null,
        createdAt: ret.createdAt,
        updatedAt: ret.updatedAt,
      }),
    },
  },
);

export default mongoose.model("Monitor", monitorSchema);
