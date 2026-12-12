import mongoose from "mongoose";

export const ACTIVITY_TYPES = [
  "monitor.created",
  "monitor.updated",
  "monitor.paused",
  "monitor.resumed",
  "monitor.deleted",
  "incident.opened",
  "incident.resolved",
  "statusPage.enabled",
  "statusPage.rotated",
  "statusPage.disabled",
];

export const ACTIVITY_RETENTION_SECONDS = 30 * 24 * 60 * 60;

// monitorName is copied in so an entry still reads correctly after its monitor is deleted.
const activitySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: "Monitor", default: null },
    monitorName: { type: String, default: null, maxlength: 100 },
    createdAt: { type: Date, default: () => new Date() },
  },
  {
    versionKey: false,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        type: ret.type,
        monitor: ret.monitor ? ret.monitor.toString() : null,
        monitorName: ret.monitorName,
        createdAt: ret.createdAt,
      }),
    },
  },
);

activitySchema.index({ owner: 1, createdAt: -1 });
activitySchema.index({ createdAt: 1 }, { expireAfterSeconds: ACTIVITY_RETENTION_SECONDS });

export default mongoose.model("Activity", activitySchema);
