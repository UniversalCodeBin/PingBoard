import mongoose from "mongoose";

export const RUN_TYPES = ["automated", "manual"];
export const RESULT_OUTCOMES = ["passed", "failed", "blocked", "not_run"];

// Results copy the test case name so a run still reads correctly after the case is edited or deleted.
const resultSchema = new mongoose.Schema(
  {
    testCase: { type: mongoose.Schema.Types.ObjectId, ref: "TestCase", required: true },
    name: { type: String, required: true },
    outcome: { type: String, enum: RESULT_OUTCOMES, default: "not_run" },
    ok: { type: Boolean, default: false },
    statusCode: { type: Number, default: null },
    responseTimeMs: { type: Number, default: null },
    error: { type: String, default: null },
  },
  { _id: false },
);

const testRunSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    type: { type: String, enum: RUN_TYPES, default: "automated" },
    status: { type: String, enum: ["running", "passed", "failed"], required: true },
    passed: { type: Number, required: true },
    failed: { type: Number, required: true },
    blocked: { type: Number, default: 0 },
    notRun: { type: Number, default: 0 },
    durationMs: { type: Number, required: true },
    results: { type: [resultSchema], default: [] },
    createdAt: { type: Date, default: () => new Date() },
    completedAt: { type: Date, default: null },
  },
  {
    versionKey: false,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        project: ret.project.toString(),
        type: ret.type,
        status: ret.status,
        passed: ret.passed,
        failed: ret.failed,
        blocked: ret.blocked,
        notRun: ret.notRun,
        durationMs: ret.durationMs,
        results: ret.results.map((r) => ({
          testCase: r.testCase.toString(),
          name: r.name,
          outcome: r.outcome,
          ok: r.ok,
          statusCode: r.statusCode,
          responseTimeMs: r.responseTimeMs,
          error: r.error,
        })),
        createdAt: ret.createdAt,
        completedAt: ret.completedAt,
      }),
    },
  },
);

testRunSchema.index({ project: 1, createdAt: -1, _id: -1 });

export default mongoose.model("TestRun", testRunSchema);
