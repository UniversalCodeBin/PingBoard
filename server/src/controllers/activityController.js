import { matchedData } from "express-validator";
import * as activityService from "../services/activityService.js";

export async function list(req, res) {
  const filters = matchedData(req, { locations: ["query"] });
  res.json({ activity: await activityService.listActivity(req.user.id, filters) });
}
