import mongoose from "mongoose";

export const BUG_STATUSES = ["open", "in_progress", "resolved", "closed", "reopened"];
export const UNRESOLVED_STATUSES = ["open", "in_progress", "reopened"];
export const BUG_LEVELS = ["critical", "high", "medium", "low"];
export const ASSIGNEE_MAX = 100;

const bugSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    testCase: { type: mongoose.Schema.Types.ObjectId, ref: "TestCase", default: null },
    testRun: { type: mongoose.Schema.Types.ObjectId, ref: "TestRun", default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    details: { type: String, default: null, maxlength: 500 },
    severity: { type: String, enum: BUG_LEVELS, default: "medium" },
    priority: { type: String, enum: BUG_LEVELS, default: "medium" },
    assignee: { type: String, trim: true, maxlength: ASSIGNEE_MAX, default: "" },
    status: { type: String, enum: BUG_STATUSES, default: "open" },
    resolvedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        project: ret.project.toString(),
        testCase: ret.testCase ? ret.testCase.toString() : null,
        testRun: ret.testRun ? ret.testRun.toString() : null,
        title: ret.title,
        details: ret.details,
        severity: ret.severity,
        priority: ret.priority,
        assignee: ret.assignee,
        status: ret.status,
        resolvedAt: ret.resolvedAt,
        createdAt: ret.createdAt,
        updatedAt: ret.updatedAt,
      }),
    },
  },
);

bugSchema.index({ project: 1, createdAt: -1, _id: -1 });
bugSchema.index({ testCase: 1, status: 1 });

export default mongoose.model("Bug", bugSchema);
