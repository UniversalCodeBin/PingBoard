import { matchedData } from "express-validator";
import HttpError from "../utils/HttpError.js";
import { toCsv } from "../utils/csv.js";
import * as qa from "../services/qaService.js";

const body = (req) => matchedData(req, { includeOptionalValues: false, locations: ["body"] });
const query = (req) => matchedData(req, { includeOptionalValues: false, locations: ["query"] });

function requireFields(data) {
  if (Object.keys(data).length === 0) {
    throw new HttpError(400, "Validation failed", [{ field: "body", message: "Provide at least one field to update" }]);
  }
  return data;
}

export async function createProject(req, res) {
  res.status(201).json({ project: await qa.createProject(req.user.id, body(req)) });
}

export async function listProjects(req, res) {
  const projects = await qa.listProjects(req.user.id);
  res.json({ projects: await qa.projectSummaries(req.user.id, projects) });
}

export async function getProject(req, res) {
  res.json({ project: await qa.getProject(req.user.id, req.params.id) });
}

export async function updateProject(req, res) {
  res.json({ project: await qa.updateProject(req.user.id, req.params.id, requireFields(body(req))) });
}

export async function deleteProject(req, res) {
  await qa.deleteProject(req.user.id, req.params.id);
  res.status(204).end();
}

export async function createTestCase(req, res) {
  res.status(201).json({ testCase: await qa.createTestCase(req.user.id, req.params.id, body(req)) });
}

export async function listTestCases(req, res) {
  res.json({ testCases: await qa.listTestCases(req.user.id, req.params.id) });
}

export async function updateTestCase(req, res) {
  const testCase = await qa.updateTestCase(req.user.id, req.params.id, req.params.caseId, requireFields(body(req)));
  res.json({ testCase });
}

export async function deleteTestCase(req, res) {
  await qa.deleteTestCase(req.user.id, req.params.id, req.params.caseId);
  res.status(204).end();
}

export async function startRun(req, res) {
  res.status(201).json({ run: await qa.startRun(req.user.id, req.params.id, body(req).type) });
}

export async function listRuns(req, res) {
  res.json({ runs: await qa.listRuns(req.user.id, req.params.id) });
}

export async function getRun(req, res) {
  res.json({ run: await qa.getRun(req.user.id, req.params.id, req.params.runId) });
}

export async function setResult(req, res) {
  const { result } = body(req);
  res.json({ run: await qa.setResult(req.user.id, req.params.id, req.params.runId, req.params.caseId, result) });
}

export async function completeRun(req, res) {
  res.json({ run: await qa.completeRun(req.user.id, req.params.id, req.params.runId) });
}

export async function listBugs(req, res) {
  res.json({ bugs: await qa.listBugs(req.user.id, req.params.id, query(req).status) });
}

export async function createBug(req, res) {
  res.status(201).json({ bug: await qa.createBug(req.user.id, req.params.id, body(req)) });
}

export async function updateBug(req, res) {
  res.json({ bug: await qa.updateBug(req.user.id, req.params.id, req.params.bugId, requireFields(body(req))) });
}

export async function deleteBug(req, res) {
  await qa.deleteBug(req.user.id, req.params.id, req.params.bugId);
  res.status(204).end();
}

export async function projectAnalytics(req, res) {
  const { from, to } = query(req);
  res.json({ analytics: await qa.getAnalytics(req.user.id, req.params.id, { from, to }) });
}

export async function dashboard(req, res) {
  res.json(await qa.dashboard(req.user.id));
}

export async function exportCsv(req, res) {
  const { type } = query(req);
  const { project, header, rows } = await qa.exportRows(req.user.id, req.params.id, type);
  const safeName = project.name.replace(/[^a-z0-9-_]+/gi, "-").slice(0, 50) || "project";
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="${safeName}-${type}.csv"`);
  res.send(toCsv(header, rows));
}
