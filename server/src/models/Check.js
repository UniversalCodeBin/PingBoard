import mongoose from "mongoose";

export const CHECK_RETENTION_SECONDS = 30 * 24 * 60 * 60;

const checkSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: "Monitor", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    ok: { type: Boolean, required: true },
    statusCode: { type: Number, default: null },
    responseTimeMs: { type: Number, default: null },
    error: { type: String, default: null, maxlength: 500 },
    createdAt: { type: Date, default: () => new Date() },
  },
  {
    versionKey: false,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        monitor: ret.monitor.toString(),
        ok: ret.ok,
        statusCode: ret.statusCode,
        responseTimeMs: ret.responseTimeMs,
        error: ret.error,
        createdAt: ret.createdAt,
      }),
    },
  },
);

checkSchema.index({ monitor: 1, createdAt: -1 });
checkSchema.index({ owner: 1, createdAt: -1 });
checkSchema.index({ createdAt: 1 }, { expireAfterSeconds: CHECK_RETENTION_SECONDS });

export default mongoose.model("Check", checkSchema);
