import { matchedData } from "express-validator";
import * as monitorService from "../services/monitorService.js";
import HttpError from "../utils/HttpError.js";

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
