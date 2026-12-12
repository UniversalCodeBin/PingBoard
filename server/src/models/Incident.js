import mongoose from "mongoose";

export const INCIDENT_STATUSES = ["open", "resolved"];
export const NOTE_MAX = 1000;
export const NOTES_PER_INCIDENT_MAX = 50;

const noteSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: NOTE_MAX },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: true },
);

const incidentSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: "Monitor", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    monitorName: { type: String, required: true },
    status: { type: String, enum: INCIDENT_STATUSES, default: "open" },
    startedAt: { type: Date, required: true },
    resolvedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    cause: { type: String, default: null, maxlength: 500 },
    notes: { type: [noteSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => ({
        id: ret._id.toString(),
        monitor: ret.monitor.toString(),
        monitorName: ret.monitorName,
        status: ret.status,
        startedAt: ret.startedAt,
        resolvedAt: ret.resolvedAt,
        durationMs: ret.durationMs,
        cause: ret.cause,
        notes: ret.notes.map((n) => ({ id: n._id.toString(), text: n.text, createdAt: n.createdAt })),
      }),
    },
  },
);

incidentSchema.index({ monitor: 1, status: 1 });
incidentSchema.index({ owner: 1, startedAt: -1 });
// At most one open incident per monitor, even if two checks race.
incidentSchema.index(
  { monitor: 1 },
  { unique: true, partialFilterExpression: { status: "open" }, name: "one_open_per_monitor" },
);

export default mongoose.model("Incident", incidentSchema);
