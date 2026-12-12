import Monitor from "../models/Monitor.js";
import { runCheck } from "./checkService.js";

const TICK_MS = 5000;
const MAX_CONCURRENT = 10;

let timer = null;
const inFlight = new Set();

/**
 * Claims the next due monitor by pushing its nextCheckAt forward in one atomic update,
 * so a slow tick never checks the same monitor twice.
 */
function claimDueMonitor(now) {
  return Monitor.findOneAndUpdate(
    { active: true, nextCheckAt: { $lte: now } },
    [{ $set: { nextCheckAt: { $add: [now, { $multiply: ["$intervalSeconds", 1000] }] } } }],
    { sort: { nextCheckAt: 1 }, returnDocument: "after", updatePipeline: true },
  );
}

export async function tick() {
  const now = new Date();
  while (inFlight.size < MAX_CONCURRENT) {
    const monitor = await claimDueMonitor(now);
    if (!monitor) break;
    const job = runCheck(monitor)
      .catch((err) => console.error(`Check failed for monitor ${monitor.id}: ${err.message}`))
      .finally(() => inFlight.delete(job));
    inFlight.add(job);
  }
}

export function startScheduler() {
  if (timer) return;
  const loop = () =>
    tick()
      .catch((err) => console.error(`Scheduler tick failed: ${err.message}`))
      .finally(() => {
        if (timer) timer = setTimeout(loop, TICK_MS);
      });
  timer = setTimeout(loop, 0);
  console.log("Check scheduler started");
}

export async function stopScheduler() {
  clearTimeout(timer);
  timer = null;
  await Promise.allSettled([...inFlight]);
}
