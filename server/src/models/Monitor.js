import mongoose from "mongoose";

export const METHODS = ["GET", "HEAD", "POST"];
export const NAME_MAX = 100;
export const URL_MAX = 2048;
export const LIMITS = Object.freeze({
  expectedStatus: [100, 599],
  intervalSeconds: [30, 86400],
  timeoutMs: [1000, 30000],
});

const range = (field) => ({ min: LIMITS[field][0], max: LIMITS[field][1] });

const monitorSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: NAME_MAX },
    url: { type: String, required: true, trim: true, maxlength: URL_MAX },
    method: { type: String, enum: METHODS, default: "GET" },
    expectedStatus: { type: Number, ...range("expectedStatus"), default: 200 },
    intervalSeconds: { type: Number, ...range("intervalSeconds"), default: 60 },
    timeoutMs: { type: Number, ...range("timeoutMs"), default: 10000 },
    active: { type: Boolean, default: true },
    consecutiveFailures: { type: Number, default: 0 },
    lastCheckedAt: { type: Date },
    lastStatus: { type: String, enum: ["up", "down", null], default: null },
    lastResponseTimeMs: { type: Number, default: null },
    nextCheckAt: { type: Date, default: () => new Date() },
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
        lastStatus: ret.lastStatus ?? null,
        lastResponseTimeMs: ret.lastResponseTimeMs ?? null,
        createdAt: ret.createdAt,
        updatedAt: ret.updatedAt,
      }),
    },
  },
);

monitorSchema.index({ owner: 1, createdAt: -1, _id: -1 });
monitorSchema.index({ active: 1, nextCheckAt: 1 });

export default mongoose.model("Monitor", monitorSchema);
