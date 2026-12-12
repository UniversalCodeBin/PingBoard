import Activity from "../models/Activity.js";

export function recordActivity(ownerId, type, monitor = null) {
  return Activity.create({ owner: ownerId, type, monitor: monitor?._id ?? null, monitorName: monitor?.name ?? null });
}

export function listActivity(ownerId, { limit = 50, before } = {}) {
  const filter = { owner: ownerId };
  if (before) filter.createdAt = { $lt: before };
  return Activity.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit);
}
