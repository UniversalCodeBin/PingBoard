import mongoose from "mongoose";
import config from "../config/index.js";
import Check from "../models/Check.js";
import Incident, { NOTES_PER_INCIDENT_MAX } from "../models/Incident.js";
import Monitor from "../models/Monitor.js";
import HttpError from "../utils/HttpError.js";
import { recordActivity } from "./activityService.js";

const notFound = () => new HttpError(404, "Incident not found");

async function firstFailureOfStreak(monitorId, streakLength, fallback) {
  const [first] = await Check.find({ monitor: monitorId })
    .sort({ createdAt: -1 })
    .skip(streakLength - 1)
    .limit(1)
    .select("createdAt");
  return first ? first.createdAt : fallback;
}

/**
 * Applies one check result to the monitor: updates its last-check fields and failure
 * streak, opens an incident when the streak reaches the threshold, and resolves the
 * open incident on the first success. Returns the updated monitor.
 */
export async function recordOutcome(monitor, result, at = new Date(), threshold = config.failureThreshold) {
  const last = { lastCheckedAt: at, lastStatus: result.ok ? "up" : "down", lastResponseTimeMs: result.responseTimeMs };

  if (result.ok) {
    const updated = await Monitor.findByIdAndUpdate(
      monitor._id,
      { $set: { ...last, consecutiveFailures: 0 } },
      { returnDocument: "after" },
    );
    const open = await Incident.findOne({ monitor: monitor._id, status: "open" });
    if (open) {
      open.status = "resolved";
      open.resolvedAt = at;
      open.durationMs = at.getTime() - open.startedAt.getTime();
      await open.save();
      await recordActivity(open.owner, "incident.resolved", updated);
    }
    return updated;
  }

  const updated = await Monitor.findByIdAndUpdate(
    monitor._id,
    { $set: last, $inc: { consecutiveFailures: 1 } },
    { returnDocument: "after" },
  );
  if (!updated || updated.consecutiveFailures < threshold) return updated;

  if (!(await Incident.exists({ monitor: monitor._id, status: "open" }))) {
    try {
      await Incident.create({
        monitor: monitor._id,
        owner: monitor.owner,
        monitorName: updated.name,
        startedAt: await firstFailureOfStreak(monitor._id, updated.consecutiveFailures, at),
        cause: result.error,
      });
      await recordActivity(monitor.owner, "incident.opened", updated);
    } catch (err) {
      // A concurrent check already opened it (partial unique index).
      if (err.code !== 11000) throw err;
    }
  }
  return updated;
}

export function listIncidents(ownerId, { status, monitor, limit = 100 } = {}) {
  const filter = { owner: ownerId };
  if (status) filter.status = status;
  if (monitor) filter.monitor = monitor;
  return Incident.find(filter).sort({ startedAt: -1, _id: -1 }).limit(limit);
}

export async function getIncident(ownerId, id) {
  const incident = await Incident.findOne({ _id: id, owner: ownerId });
  if (!incident) throw notFound();
  return incident;
}

export async function addNote(ownerId, id, text) {
  const incident = await Incident.findOneAndUpdate(
    { _id: id, owner: ownerId, [`notes.${NOTES_PER_INCIDENT_MAX - 1}`]: { $exists: false } },
    { $push: { notes: { text, createdAt: new Date() } } },
    { returnDocument: "after", runValidators: true },
  );
  if (incident) return incident;
  await getIncident(ownerId, id);
  throw new HttpError(409, `Note limit reached (${NOTES_PER_INCIDENT_MAX} per incident)`);
}

export function countOpenIncidents(ownerId) {
  return Incident.countDocuments({ owner: new mongoose.Types.ObjectId(String(ownerId)), status: "open" });
}

export async function deleteIncidentsForMonitor(monitorId) {
  await Incident.deleteMany({ monitor: monitorId });
}
