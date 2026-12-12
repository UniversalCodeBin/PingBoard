import { matchedData } from "express-validator";
import * as incidentService from "../services/incidentService.js";

export async function list(req, res) {
  const filters = matchedData(req, { locations: ["query"] });
  res.json({ incidents: await incidentService.listIncidents(req.user.id, filters) });
}

export async function get(req, res) {
  res.json({ incident: await incidentService.getIncident(req.user.id, req.params.id) });
}

export async function addNote(req, res) {
  const { text } = matchedData(req, { locations: ["body"] });
  res.status(201).json({ incident: await incidentService.addNote(req.user.id, req.params.id, text) });
}
