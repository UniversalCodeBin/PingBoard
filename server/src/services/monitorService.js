import Monitor from "../models/Monitor.js";
import HttpError from "../utils/HttpError.js";
import { recordActivity } from "./activityService.js";
import { deleteChecksForMonitor, runCheck } from "./checkService.js";
import { deleteIncidentsForMonitor } from "./incidentService.js";
import { validateMonitorUrl } from "./urlSafetyService.js";

export const MAX_MONITORS_PER_USER = 20;

function notFound() {
  return new HttpError(404, "Monitor not found");
}

function orFail(monitor) {
  if (!monitor) throw notFound();
  return monitor;
}

export async function createMonitor(ownerId, data) {
  if ((await Monitor.countDocuments({ owner: ownerId })) >= MAX_MONITORS_PER_USER) {
    throw new HttpError(409, `Monitor limit reached (${MAX_MONITORS_PER_USER} per user)`);
  }
  await validateMonitorUrl(data.url);
  const monitor = await Monitor.create({ ...data, owner: ownerId, nextCheckAt: new Date() });
  await recordActivity(ownerId, "monitor.created", monitor);
  return monitor;
}

export function listMonitors(ownerId) {
  return Monitor.find({ owner: ownerId }).sort({ createdAt: -1, _id: -1 });
}

export async function getMonitor(ownerId, id) {
  return orFail(await Monitor.findOne({ _id: id, owner: ownerId }));
}

async function applyUpdate(ownerId, id, data) {
  if (data.url !== undefined) await validateMonitorUrl(data.url);
  const set = { ...data };
  // A new target, schedule or resume should be checked promptly rather than after the old interval.
  if (data.url !== undefined || data.intervalSeconds !== undefined || data.active === true) {
    set.nextCheckAt = new Date();
  }
  if (data.url !== undefined) set.consecutiveFailures = 0;
  const monitor = await Monitor.findOneAndUpdate(
    { _id: id, owner: ownerId },
    { $set: set },
    { returnDocument: "after", runValidators: true },
  );
  return orFail(monitor);
}

export async function updateMonitor(ownerId, id, data) {
  const monitor = await applyUpdate(ownerId, id, data);
  await recordActivity(ownerId, "monitor.updated", monitor);
  return monitor;
}

export async function deleteMonitor(ownerId, id) {
  const monitor = orFail(await Monitor.findOneAndDelete({ _id: id, owner: ownerId }));
  await Promise.all([deleteChecksForMonitor(monitor._id), deleteIncidentsForMonitor(monitor._id)]);
  await recordActivity(ownerId, "monitor.deleted", monitor);
}

export async function setMonitorActive(ownerId, id, active) {
  const monitor = await applyUpdate(ownerId, id, { active });
  await recordActivity(ownerId, active ? "monitor.resumed" : "monitor.paused", monitor);
  return monitor;
}

/** Runs one check immediately, outside the schedule. */
export async function checkNow(ownerId, id) {
  const monitor = await getMonitor(ownerId, id);
  const result = await runCheck(monitor);
  return { result, monitor: await getMonitor(ownerId, id) };
}
