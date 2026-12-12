import mongoose from "mongoose";
import { LIMITS, METHODS, NAME_MAX, URL_MAX } from "./Monitor.js";

export const CASE_PRIORITIES = ["low", "medium", "high", "critical"];
export const STEPS_MAX = 2000;
export const EXPECTED_RESULT_MAX = 1000;

// A case with a url is checked automatically; one without is run by hand.
const testCaseSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    name: { type: String, required: true, trim: true, maxlength: NAME_MAX },
    steps: { type: String, trim: true, maxlength: STEPS_MAX, default: "" },
    expectedResult: { type: String, trim: true, maxlength: EXPECTED_RESULT_MAX, default: "" },
    priority: { type: String, enum: CASE_PRIORITIES, default: "medium" },
    url: { type: String, trim: true, maxlength: URL_MAX, default: null },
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
        steps: ret.steps,
        expectedResult: ret.expectedResult,
        priority: ret.priority,
        url: ret.url ?? null,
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
testCaseSchema.index({ project: 1, name: 1 }, { unique: true });

export default mongoose.model("TestCase", testCaseSchema);
