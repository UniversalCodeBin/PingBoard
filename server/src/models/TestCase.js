import mongoose from "mongoose";
import { LIMITS, METHODS, NAME_MAX, URL_MAX } from "./Monitor.js";

const testCaseSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    name: { type: String, required: true, trim: true, maxlength: NAME_MAX },
    url: { type: String, required: true, trim: true, maxlength: URL_MAX },
    method: { type: String, enum: METHODS, default: "GET" },
    expectedStatus: { type: Number, min: LIMITS.expectedStatus[0], max: LIMITS.expectedStatus[1], default: 200 },
    timeoutMs: { type: Number, min: LIMITS.timeoutMs[0], max: LIMITS.timeoutMs[1], default: 10000 },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        project: ret.project.toString(),
        name: ret.name,
        url: ret.url,
        method: ret.method,
        expectedStatus: ret.expectedStatus,
        timeoutMs: ret.timeoutMs,
        createdAt: ret.createdAt,
        updatedAt: ret.updatedAt,
      }),
    },
  },
);

testCaseSchema.index({ project: 1, createdAt: 1, _id: 1 });

export default mongoose.model("TestCase", testCaseSchema);
