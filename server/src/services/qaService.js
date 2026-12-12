import mongoose from "mongoose";
import Bug from "../models/Bug.js";
import Project from "../models/Project.js";
import TestCase from "../models/TestCase.js";
import TestRun from "../models/TestRun.js";
import HttpError from "../utils/HttpError.js";
import { performCheck } from "./checkService.js";
import { validateMonitorUrl } from "./urlSafetyService.js";

export const MAX_PROJECTS_PER_USER = 10;
export const MAX_CASES_PER_PROJECT = 20;

const notFound = (what) => new HttpError(404, `${what} not found`);

function orFail(doc, what) {
  if (!doc) throw notFound(what);
  return doc;
}

const validId = (id) => mongoose.isValidObjectId(id);

// Projects

export async function createProject(ownerId, data) {
  if ((await Project.countDocuments({ owner: ownerId })) >= MAX_PROJECTS_PER_USER) {
    throw new HttpError(409, `Project limit reached (${MAX_PROJECTS_PER_USER} per user)`);
  }
  return Project.create({ ...data, owner: ownerId });
}

export function listProjects(ownerId) {
  return Project.find({ owner: ownerId }).sort({ createdAt: -1, _id: -1 });
}

export async function getProject(ownerId, id) {
  return orFail(validId(id) && (await Project.findOne({ _id: id, owner: ownerId })), "Project");
}

export async function updateProject(ownerId, id, data) {
  const project = await Project.findOneAndUpdate(
    { _id: id, owner: ownerId },
    { $set: data },
    { returnDocument: "after", runValidators: true },
  );
  return orFail(project, "Project");
}

export async function deleteProject(ownerId, id) {
  const project = orFail(await Project.findOneAndDelete({ _id: id, owner: ownerId }), "Project");
  await Promise.all(
    [TestCase, TestRun, Bug].map((model) => model.deleteMany({ project: project._id })),
  );
}

/** Per-project counts for the project list. */
export async function projectSummaries(ownerId, projects) {
  const ids = projects.map((p) => p._id);
  const [cases, bugs, runs] = await Promise.all([
    TestCase.aggregate([{ $match: { owner: new mongoose.Types.ObjectId(ownerId), project: { $in: ids } } }, { $group: { _id: "$project", n: { $sum: 1 } } }]),
    Bug.aggregate([{ $match: { project: { $in: ids }, status: "open" } }, { $group: { _id: "$project", n: { $sum: 1 } } }]),
    TestRun.aggregate([
      { $match: { project: { $in: ids } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$project", status: { $first: "$status" }, createdAt: { $first: "$createdAt" } } },
    ]),
  ]);
  const by = (rows) => new Map(rows.map((r) => [r._id.toString(), r]));
  const [c, b, r] = [by(cases), by(bugs), by(runs)];
  return projects.map((p) => {
    const key = p._id.toString();
    return {
      ...p.toJSON(),
      testCases: c.get(key)?.n ?? 0,
      openBugs: b.get(key)?.n ?? 0,
      lastRun: r.get(key) ? { status: r.get(key).status, createdAt: r.get(key).createdAt } : null,
    };
  });
}

// Test cases

export async function createTestCase(ownerId, projectId, data) {
  const project = await getProject(ownerId, projectId);
  if ((await TestCase.countDocuments({ project: project._id })) >= MAX_CASES_PER_PROJECT) {
    throw new HttpError(409, `Test case limit reached (${MAX_CASES_PER_PROJECT} per project)`);
  }
  await validateMonitorUrl(data.url);
  return TestCase.create({ ...data, owner: ownerId, project: project._id });
}

export async function listTestCases(ownerId, projectId) {
  const project = await getProject(ownerId, projectId);
  return TestCase.find({ project: project._id }).sort({ createdAt: 1, _id: 1 });
}

export async function updateTestCase(ownerId, projectId, caseId, data) {
  const project = await getProject(ownerId, projectId);
  if (data.url !== undefined) await validateMonitorUrl(data.url);
  const testCase = validId(caseId)
    ? await TestCase.findOneAndUpdate(
        { _id: caseId, project: project._id },
        { $set: data },
        { returnDocument: "after", runValidators: true },
      )
    : null;
  return orFail(testCase, "Test case");
}

export async function deleteTestCase(ownerId, projectId, caseId) {
  const project = await getProject(ownerId, projectId);
  const testCase = validId(caseId) ? await TestCase.findOneAndDelete({ _id: caseId, project: project._id }) : null;
  orFail(testCase, "Test case");
}

// Runs and bugs

/**
 * Runs every test case in the project, records the run, then keeps bugs in step:
 * a failing case gets one open bug (not a new one each run) and a passing case closes its open bug.
 */
export async function runProject(ownerId, projectId) {
  const project = await getProject(ownerId, projectId);
  const cases = await TestCase.find({ project: project._id }).sort({ createdAt: 1, _id: 1 });
  if (cases.length === 0) throw new HttpError(409, "Add a test case before running this project");

  const started = performance.now();
  const results = await Promise.all(
    cases.map(async (testCase) => ({ testCase: testCase._id, name: testCase.name, ...(await performCheck(testCase)) })),
  );
  const failed = results.filter((r) => !r.ok).length;
  const run = await TestRun.create({
    owner: ownerId,
    project: project._id,
    status: failed ? "failed" : "passed",
    passed: results.length - failed,
    failed,
    durationMs: Math.round(performance.now() - started),
    results,
  });

  await Promise.all(
    results.map(async (result) => {
      const open = await Bug.findOne({ testCase: result.testCase, status: "open" });
      if (result.ok && open) {
        open.status = "resolved";
        open.resolvedAt = new Date();
        await open.save();
      } else if (!result.ok && !open) {
        await Bug.create({
          owner: ownerId,
          project: project._id,
          testCase: result.testCase,
          testRun: run._id,
          title: `${result.name} failed`.slice(0, 200),
          details: result.error,
        });
      }
    }),
  );
  return run;
}

export async function listRuns(ownerId, projectId, limit = 20) {
  const project = await getProject(ownerId, projectId);
  return TestRun.find({ project: project._id }).sort({ createdAt: -1, _id: -1 }).limit(limit);
}

export async function getRun(ownerId, projectId, runId) {
  const project = await getProject(ownerId, projectId);
  return orFail(validId(runId) && (await TestRun.findOne({ _id: runId, project: project._id })), "Test run");
}

export async function listBugs(ownerId, projectId, status) {
  const project = await getProject(ownerId, projectId);
  const filter = { project: project._id };
  if (status) filter.status = status;
  return Bug.find(filter).sort({ createdAt: -1, _id: -1 });
}

export async function setBugStatus(ownerId, projectId, bugId, status) {
  const project = await getProject(ownerId, projectId);
  const bug = orFail(validId(bugId) && (await Bug.findOne({ _id: bugId, project: project._id })), "Bug");
  bug.status = status;
  bug.resolvedAt = status === "resolved" ? new Date() : null;
  await bug.save();
  return bug;
}
