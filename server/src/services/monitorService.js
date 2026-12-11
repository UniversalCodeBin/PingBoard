import Monitor from "../models/Monitor.js";
import HttpError from "../utils/HttpError.js";

function notFound() {
  return new HttpError(404, "Monitor not found");
}

function orFail(monitor) {
  if (!monitor) throw notFound();
  return monitor;
}

export function createMonitor(ownerId, data) {
  return Monitor.create({ ...data, owner: ownerId });
}

export function listMonitors(ownerId) {
  return Monitor.find({ owner: ownerId }).sort({ createdAt: -1 });
}

export async function getMonitor(ownerId, id) {
  return orFail(await Monitor.findOne({ _id: id, owner: ownerId }));
}

export async function updateMonitor(ownerId, id, data) {
  const monitor = await Monitor.findOneAndUpdate(
    { _id: id, owner: ownerId },
    { $set: data },
    { returnDocument: "after", runValidators: true },
  );
  return orFail(monitor);
}

export async function deleteMonitor(ownerId, id) {
  orFail(await Monitor.findOneAndDelete({ _id: id, owner: ownerId }));
}

export function setMonitorActive(ownerId, id, active) {
  return updateMonitor(ownerId, id, { active });
}
