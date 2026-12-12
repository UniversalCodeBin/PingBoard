import http from "node:http";
import https from "node:https";
import net from "node:net";
import Check from "../models/Check.js";
import { recordOutcome } from "./incidentService.js";
import { isPublicAddress, safeLookup } from "./urlSafetyService.js";

const USER_AGENT = "PingBoard/1.0 (+uptime monitor)";
const ERROR_MAX = 500;

const ERROR_MESSAGES = {
  ENOTFOUND: "DNS lookup failed",
  ECONNREFUSED: "Connection refused",
  ECONNRESET: "Connection reset",
  EBLOCKED: "Blocked: host resolves to a non-public address",
  ETIMEDOUT: "Request timed out",
  EHOSTUNREACH: "Host unreachable",
  CERT_HAS_EXPIRED: "TLS certificate expired",
};

function describeError(err) {
  const message = ERROR_MESSAGES[err.code] || err.message || "Request failed";
  return message.slice(0, ERROR_MAX);
}

/**
 * Sends one request for the monitor and resolves with the outcome. Never throws.
 * Redirects are not followed (a 3xx is compared against expectedStatus like any code),
 * which also stops a public URL from redirecting the checker to a private one.
 */
export function performCheck(monitor) {
  return new Promise((resolve) => {
    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    const fail = (error, statusCode = null) =>
      resolve({ ok: false, statusCode, responseTimeMs: statusCode ? elapsed() : null, error });

    let url;
    try {
      url = new URL(monitor.url);
    } catch {
      return fail("Invalid URL");
    }
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // IP literals skip `lookup`, so they are vetted here.
    if (net.isIP(host) && !isPublicAddress(host)) return fail(ERROR_MESSAGES.EBLOCKED);

    const client = url.protocol === "https:" ? https : http;
    const req = client.request(url, {
      method: monitor.method,
      lookup: safeLookup,
      timeout: monitor.timeoutMs,
      headers: { "User-Agent": USER_AGENT, Accept: "*/*" },
    });

    const deadline = setTimeout(() => req.destroy(Object.assign(new Error(), { code: "ETIMEDOUT" })), monitor.timeoutMs);

    req.on("response", (res) => {
      // Response time is time to headers; the body is drained and discarded.
      const responseTimeMs = elapsed();
      res.resume();
      res.on("end", () => clearTimeout(deadline));
      res.on("error", () => clearTimeout(deadline));
      const ok = res.statusCode === monitor.expectedStatus;
      resolve({
        ok,
        statusCode: res.statusCode,
        responseTimeMs,
        error: ok ? null : `Expected ${monitor.expectedStatus}, got ${res.statusCode}`,
      });
      // Stop reading large bodies once the outcome is known.
      setTimeout(() => res.destroy(), 1000).unref();
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error(), { code: "ETIMEDOUT" })));
    req.on("error", (err) => {
      clearTimeout(deadline);
      fail(describeError(err));
    });
    req.end();
  });
}

/** Runs a check, stores it, updates the monitor and drives incident state. */
export async function runCheck(monitor) {
  const result = await performCheck(monitor);
  const now = new Date();
  await Check.create({ monitor: monitor._id, owner: monitor.owner, ...result, createdAt: now });
  await recordOutcome(monitor, result, now);
  return result;
}

export function listChecks(monitorId, { limit = 50, before } = {}) {
  const filter = { monitor: monitorId };
  if (before) filter.createdAt = { $lt: before };
  return Check.find(filter).sort({ createdAt: -1 }).limit(limit);
}

export async function deleteChecksForMonitor(monitorId) {
  await Check.deleteMany({ monitor: monitorId });
}
