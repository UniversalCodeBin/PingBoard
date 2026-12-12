import crypto from "node:crypto";
import User from "../models/User.js";
import HttpError from "../utils/HttpError.js";
import { dashboard } from "./statsService.js";

const newSlug = () => crypto.randomBytes(12).toString("base64url");

export async function getSettings(ownerId) {
  const user = await User.findById(ownerId);
  return { enabled: Boolean(user?.statusSlug), slug: user?.statusSlug ?? null };
}

/** Enables the public page, or rotates its link when `rotate` is set. */
export async function enable(ownerId, { rotate = false } = {}) {
  const user = await User.findById(ownerId);
  if (!user.statusSlug || rotate) {
    user.statusSlug = newSlug();
    await user.save();
  }
  return { enabled: true, slug: user.statusSlug };
}

export async function disable(ownerId) {
  await User.updateOne({ _id: ownerId }, { $unset: { statusSlug: 1 } });
  return { enabled: false, slug: null };
}

/** Read-only view for anyone with the link: names and status only, never URLs. */
export async function publicStatus(slug) {
  const user = await User.findOne({ statusSlug: slug });
  if (!user) throw new HttpError(404, "Status page not found");
  const data = await dashboard(user._id);
  const monitors = data.monitors
    .filter((m) => m.active)
    .map((m) => ({ id: m.id, name: m.name, state: m.state, uptime24h: m.stats24h.uptime, bars: m.bars }));
  return {
    updatedAt: new Date(),
    allOperational: monitors.every((m) => m.state !== "down"),
    uptime24h: data.uptime24h,
    monitors,
    openIncidents: data.openIncidents.map((i) => ({ id: i.id, monitorName: i.monitorName, startedAt: i.startedAt })),
  };
}
