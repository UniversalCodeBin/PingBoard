import { matchedData } from "express-validator";
import { listChecks } from "../services/checkService.js";
import * as monitorService from "../services/monitorService.js";
import { monitorStats } from "../services/statsService.js";
import HttpError from "../utils/HttpError.js";
import { toCsv } from "../utils/csv.js";

const fields = () => ({ includeOptionalValues: false });

export async function create(req, res) {
  const monitor = await monitorService.createMonitor(req.user.id, matchedData(req, fields()));
  res.status(201).json({ monitor });
}

export async function list(req, res) {
  const monitors = await monitorService.listMonitors(req.user.id);
  res.json({ monitors });
}

export async function get(req, res) {
  const monitor = await monitorService.getMonitor(req.user.id, req.params.id);
  res.json({ monitor });
}

export async function update(req, res) {
  const data = matchedData(req, { ...fields(), locations: ["body"] });
  if (Object.keys(data).length === 0) {
    throw new HttpError(400, "Validation failed", [
      { field: "body", message: "Provide at least one field to update" },
    ]);
  }
  const monitor = await monitorService.updateMonitor(req.user.id, req.params.id, data);
  res.json({ monitor });
}

export async function remove(req, res) {
  await monitorService.deleteMonitor(req.user.id, req.params.id);
  res.status(204).end();
}

export async function pause(req, res) {
  const monitor = await monitorService.setMonitorActive(req.user.id, req.params.id, false);
  res.json({ monitor });
}

export async function resume(req, res) {
  const monitor = await monitorService.setMonitorActive(req.user.id, req.params.id, true);
  res.json({ monitor });
}

export async function checkNow(req, res) {
  const { result, monitor } = await monitorService.checkNow(req.user.id, req.params.id);
  res.json({ result, monitor });
}

export async function stats(req, res) {
  const { range = "24h" } = matchedData(req, { locations: ["query"] });
  const monitor = await monitorService.getMonitor(req.user.id, req.params.id);
  res.json({ stats: await monitorStats(monitor._id, range) });
}

export async function checks(req, res) {
  const { limit = 50, before } = matchedData(req, { locations: ["query"] });
  const monitor = await monitorService.getMonitor(req.user.id, req.params.id);
  res.json({ checks: await listChecks(monitor._id, { limit, before }) });
}

const CSV_ROW_LIMIT = 50000;

export async function checksCsv(req, res) {
  const monitor = await monitorService.getMonitor(req.user.id, req.params.id);
  const rows = await listChecks(monitor._id, { limit: CSV_ROW_LIMIT });
  const csv = toCsv(
    ["timestamp", "ok", "status_code", "response_time_ms", "error"],
    rows.map((c) => [c.createdAt, c.ok, c.statusCode, c.responseTimeMs, c.error]),
  );
  const safeName = monitor.name.replace(/[^a-z0-9-_]+/gi, "-").slice(0, 50) || "monitor";
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="${safeName}-checks.csv"`);
  res.send(csv);
}
