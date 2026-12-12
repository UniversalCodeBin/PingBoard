import mongoose from "mongoose";

// Results copy the test case name so a run still reads correctly after the case is edited or deleted.
const resultSchema = new mongoose.Schema(
  {
    testCase: { type: mongoose.Schema.Types.ObjectId, ref: "TestCase", required: true },
    name: { type: String, required: true },
    ok: { type: Boolean, required: true },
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
    status: { type: String, enum: ["passed", "failed"], required: true },
    passed: { type: Number, required: true },
    failed: { type: Number, required: true },
    durationMs: { type: Number, required: true },
    results: { type: [resultSchema], default: [] },
    createdAt: { type: Date, default: () => new Date() },
  },
  {
    versionKey: false,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        project: ret.project.toString(),
        status: ret.status,
        passed: ret.passed,
        failed: ret.failed,
        durationMs: ret.durationMs,
        results: ret.results.map((r) => ({
          testCase: r.testCase.toString(),
          name: r.name,
          ok: r.ok,
          statusCode: r.statusCode,
          responseTimeMs: r.responseTimeMs,
          error: r.error,
        })),
        createdAt: ret.createdAt,
      }),
    },
  },
);

testRunSchema.index({ project: 1, createdAt: -1, _id: -1 });

export default mongoose.model("TestRun", testRunSchema);
