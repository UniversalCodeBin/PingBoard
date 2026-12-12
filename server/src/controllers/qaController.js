import { matchedData } from "express-validator";
import HttpError from "../utils/HttpError.js";
import * as qa from "../services/qaService.js";

const body = (req) => matchedData(req, { includeOptionalValues: false, locations: ["body"] });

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

export async function runProject(req, res) {
  res.status(201).json({ run: await qa.runProject(req.user.id, req.params.id) });
}

export async function listRuns(req, res) {
  res.json({ runs: await qa.listRuns(req.user.id, req.params.id) });
}

export async function getRun(req, res) {
  res.json({ run: await qa.getRun(req.user.id, req.params.id, req.params.runId) });
}

export async function listBugs(req, res) {
  const { status } = matchedData(req, { locations: ["query"] });
  res.json({ bugs: await qa.listBugs(req.user.id, req.params.id, status) });
}

export async function updateBug(req, res) {
  const { status } = body(req);
  res.json({ bug: await qa.setBugStatus(req.user.id, req.params.id, req.params.bugId, status) });
}
