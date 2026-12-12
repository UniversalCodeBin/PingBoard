import { matchedData } from "express-validator";
import { dashboard } from "../services/statsService.js";
import * as statusPageService from "../services/statusPageService.js";

export async function summary(req, res) {
  res.json(await dashboard(req.user.id));
}

export async function getStatusPage(req, res) {
  res.json({ statusPage: await statusPageService.getSettings(req.user.id) });
}

export async function enableStatusPage(req, res) {
  const { rotate = false } = matchedData(req, { locations: ["body"] });
  res.json({ statusPage: await statusPageService.enable(req.user.id, { rotate }) });
}

export async function disableStatusPage(req, res) {
  res.json({ statusPage: await statusPageService.disable(req.user.id) });
}

export async function publicStatus(req, res) {
  res.json({ status: await statusPageService.publicStatus(req.params.slug) });
}
