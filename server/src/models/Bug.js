import mongoose from "mongoose";

export const BUG_STATUSES = ["open", "resolved"];

const bugSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    testCase: { type: mongoose.Schema.Types.ObjectId, ref: "TestCase", required: true },
    testRun: { type: mongoose.Schema.Types.ObjectId, ref: "TestRun", required: true },
    title: { type: String, required: true, maxlength: 200 },
    details: { type: String, default: null, maxlength: 500 },
    status: { type: String, enum: BUG_STATUSES, default: "open" },
    resolvedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        project: ret.project.toString(),
        testCase: ret.testCase.toString(),
        testRun: ret.testRun.toString(),
        title: ret.title,
        details: ret.details,
        status: ret.status,
        resolvedAt: ret.resolvedAt,
        createdAt: ret.createdAt,
      }),
    },
  },
);

bugSchema.index({ project: 1, createdAt: -1, _id: -1 });
bugSchema.index({ testCase: 1, status: 1 });

export default mongoose.model("Bug", bugSchema);
