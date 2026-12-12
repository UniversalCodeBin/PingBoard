import mongoose from "mongoose";
import Bug, { BUG_LEVELS, UNRESOLVED_STATUSES } from "../models/Bug.js";
import Project from "../models/Project.js";
import TestCase from "../models/TestCase.js";
import TestRun from "../models/TestRun.js";
import HttpError from "../utils/HttpError.js";
import { performCheck } from "./checkService.js";
import { validateMonitorUrl } from "./urlSafetyService.js";

export const MAX_PROJECTS_PER_USER = 10;
export const MAX_CASES_PER_PROJECT = 20;
const HISTORY_LIMIT = 100;
const EXPORT_LIMIT = 500;
const COMPLETED = ["passed", "failed"];

const notFound = (what) => new HttpError(404, `${what} not found`);

function orFail(doc, what) {
  if (!doc) throw notFound(what);
  return doc;
}

const validId = (id) => mongoose.isValidObjectId(id);

/** Percentage rounded to one decimal; 0 (never NaN) when there is nothing to divide by. */
const pct = (part, whole) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 1000) / 10) : 0);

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
  const project = validId(id)
    ? await Project.findOneAndUpdate({ _id: id, owner: ownerId }, { $set: data }, { returnDocument: "after", runValidators: true })
    : null;
  return orFail(project, "Project");
}

export async function deleteProject(ownerId, id) {
  const project = orFail(validId(id) && (await Project.findOneAndDelete({ _id: id, owner: ownerId })), "Project");
  await Promise.all(
    [TestCase, TestRun, Bug].map((model) => model.deleteMany({ project: project._id })),
  );
}

/** Per-project counts for the project list. */
export async function projectSummaries(ownerId, projects) {
  const ids = projects.map((p) => p._id);
  const [cases, bugs, runs] = await Promise.all([
    TestCase.aggregate([{ $match: { owner: new mongoose.Types.ObjectId(ownerId), project: { $in: ids } } }, { $group: { _id: "$project", n: { $sum: 1 } } }]),
    Bug.aggregate([{ $match: { project: { $in: ids }, status: { $in: UNRESOLVED_STATUSES } } }, { $group: { _id: "$project", n: { $sum: 1 } } }]),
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
  if (data.url) await validateMonitorUrl(data.url);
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

// Runs

function tally(run) {
  const count = (outcome) => run.results.filter((r) => r.outcome === outcome).length;
  run.passed = count("passed");
  run.failed = count("failed");
  run.blocked = count("blocked");
  run.notRun = count("not_run");
}

/**
 * Automated: checks every case that has a URL and records the run. A failing case gets one
 * open bug (not a new one each run) and a passing case closes its unresolved bug.
 * Manual: opens a running run with every case "not run" for the tester to fill in.
 */
export async function startRun(ownerId, projectId, type = "automated") {
  const project = await getProject(ownerId, projectId);
  const all = await TestCase.find({ project: project._id }).sort({ createdAt: 1, _id: 1 });
  if (all.length === 0) throw new HttpError(409, "Add a test case before running this project");
  return type === "manual" ? startManualRun(ownerId, project, all) : runAutomated(ownerId, project, all);
}

async function startManualRun(ownerId, project, cases) {
  const run = new TestRun({
    owner: ownerId,
    project: project._id,
    type: "manual",
    status: "running",
    durationMs: 0,
    results: cases.map((c) => ({ testCase: c._id, name: c.name, outcome: "not_run", ok: false })),
  });
  tally(run);
  return run.save();
}

async function runAutomated(ownerId, project, all) {
  const cases = all.filter((c) => c.url);
  if (cases.length === 0) throw new HttpError(409, "Add a test case with a URL to run it automatically");

  const started = performance.now();
  const results = await Promise.all(
    cases.map(async (testCase) => {
      const result = await performCheck(testCase);
      return { testCase: testCase._id, name: testCase.name, ...result, outcome: result.ok ? "passed" : "failed" };
    }),
  );
  const run = new TestRun({
    owner: ownerId,
    project: project._id,
    type: "automated",
    status: "passed",
    durationMs: Math.round(performance.now() - started),
    results,
    completedAt: new Date(),
  });
  tally(run);
  run.status = run.failed ? "failed" : "passed";
  await run.save();

  await Promise.all(
    results.map(async (result) => {
      const open = await Bug.findOne({ testCase: result.testCase, status: { $in: UNRESOLVED_STATUSES } });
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

async function findRunningRun(ownerId, projectId, runId) {
  const run = await getRun(ownerId, projectId, runId);
  if (run.status !== "running") throw new HttpError(409, "This run is already complete");
  return run;
}

export async function setResult(ownerId, projectId, runId, caseId, outcome) {
  const run = await findRunningRun(ownerId, projectId, runId);
  const result = validId(caseId) && run.results.find((r) => r.testCase.equals(caseId));
  orFail(result, "Test case");
  result.outcome = outcome;
  result.ok = outcome === "passed";
  tally(run);
  await run.save();
  return run;
}

export async function completeRun(ownerId, projectId, runId) {
  const run = await findRunningRun(ownerId, projectId, runId);
  run.status = run.failed || run.blocked ? "failed" : "passed";
  run.completedAt = new Date();
  run.durationMs = run.completedAt - run.createdAt;
  await run.save();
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

// Bugs

export async function listBugs(ownerId, projectId, status) {
  const project = await getProject(ownerId, projectId);
  const filter = { project: project._id };
  if (status) filter.status = status;
  return Bug.find(filter).sort({ createdAt: -1, _id: -1 });
}

export async function createBug(ownerId, projectId, data) {
  const project = await getProject(ownerId, projectId);
  if (data.testCase) {
    orFail(await TestCase.exists({ _id: data.testCase, project: project._id }), "Test case");
  }
  return Bug.create({ ...data, owner: ownerId, project: project._id });
}

export async function updateBug(ownerId, projectId, bugId, data) {
  const project = await getProject(ownerId, projectId);
  const bug = orFail(validId(bugId) && (await Bug.findOne({ _id: bugId, project: project._id })), "Bug");
  bug.set(data);
  if (data.status) {
    const done = data.status === "resolved" || data.status === "closed";
    bug.resolvedAt = done ? (bug.resolvedAt ?? new Date()) : null;
  }
  await bug.save();
  return bug;
}

export async function deleteBug(ownerId, projectId, bugId) {
  const project = await getProject(ownerId, projectId);
  orFail(validId(bugId) && (await Bug.findOneAndDelete({ _id: bugId, project: project._id })), "Bug");
}

// Analytics

const runSummary = (run) => ({
  id: run._id.toString(),
  type: run.type,
  status: run.status,
  passed: run.passed,
  failed: run.failed,
  blocked: run.blocked,
  notRun: run.notRun,
  passRate: pct(run.passed, run.passed + run.failed),
  createdAt: run.createdAt,
  completedAt: run.completedAt,
});

/**
 * Pass rate is passed / (passed + failed): blocked and not-run cases are not executed, so they
 * stay out of the denominator. Coverage is executed cases over all cases.
 */
async function computeAnalytics(project, { from, to } = {}) {
  const runFilter = { project: project._id, status: { $in: COMPLETED } };
  if (from || to) runFilter.createdAt = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const [totalCases, recent, bugRows] = await Promise.all([
    TestCase.countDocuments({ project: project._id }),
    TestRun.find(runFilter).sort({ createdAt: -1, _id: -1 }).limit(HISTORY_LIMIT),
    Bug.aggregate([
      { $match: { project: project._id } },
      { $group: { _id: { severity: "$severity", status: "$status" }, n: { $sum: 1 } } },
    ]),
  ]);

  const bugsBySeverity = Object.fromEntries(BUG_LEVELS.map((s) => [s, 0]));
  const bugsByStatus = { open: 0, in_progress: 0, resolved: 0, closed: 0, reopened: 0 };
  let openBugs = 0;
  let blockingBugs = 0;
  for (const { _id, n } of bugRows) {
    bugsBySeverity[_id.severity] += n;
    bugsByStatus[_id.status] += n;
    if (UNRESOLVED_STATUSES.includes(_id.status)) {
      openBugs += n;
      if (_id.severity === "critical" || _id.severity === "high") blockingBugs += n;
    }
  }

  const latest = recent[0] ?? null;
  const passed = latest?.passed ?? 0;
  const failed = latest?.failed ?? 0;
  const blocked = latest?.blocked ?? 0;
  const executed = passed + failed;
  const notRun = Math.max(0, totalCases - executed - blocked);

  const reasons = [];
  if (!latest) reasons.push("No completed test run yet");
  if (failed) reasons.push(`${failed} failed test ${failed === 1 ? "case" : "cases"}`);
  if (blocked) reasons.push(`${blocked} blocked test ${blocked === 1 ? "case" : "cases"}`);
  if (latest && notRun) reasons.push(`${notRun} test ${notRun === 1 ? "case" : "cases"} not run`);
  if (blockingBugs) reasons.push(`${blockingBugs} unresolved critical or high ${blockingBugs === 1 ? "bug" : "bugs"}`);

  return {
    totalCases,
    passed,
    failed,
    blocked,
    notRun,
    executed,
    passRate: pct(passed, executed),
    coverage: pct(executed, totalCases),
    latestRun: latest ? runSummary(latest) : null,
    history: recent.map(runSummary).reverse(),
    bugsBySeverity,
    bugsByStatus,
    openBugs,
    readiness: { ready: reasons.length === 0, reasons },
  };
}

export async function getAnalytics(ownerId, projectId, range) {
  return computeAnalytics(await getProject(ownerId, projectId), range);
}

export async function dashboard(ownerId) {
  const projects = await listProjects(ownerId);
  const rows = await Promise.all(projects.map(async (p) => ({ project: p, a: await computeAnalytics(p) })));
  const sum = (key) => rows.reduce((total, { a }) => total + a[key], 0);
  const executed = sum("executed");
  return {
    summary: {
      projects: rows.length,
      testCases: sum("totalCases"),
      passed: sum("passed"),
      failed: sum("failed"),
      blocked: sum("blocked"),
      notRun: sum("notRun"),
      passRate: pct(sum("passed"), executed),
      openBugs: sum("openBugs"),
    },
    projects: rows.map(({ project, a }) => ({
      id: project._id.toString(),
      name: project.name,
      testCases: a.totalCases,
      passRate: a.passRate,
      coverage: a.coverage,
      openBugs: a.openBugs,
      ready: a.readiness.ready,
    })),
  };
}

// CSV export

export async function exportRows(ownerId, projectId, type) {
  const project = await getProject(ownerId, projectId);
  const cases = await TestCase.find({ project: project._id }).sort({ createdAt: 1, _id: 1 });
  if (type === "cases") {
    return {
      project,
      header: ["Title", "Priority", "Type", "Steps", "Expected result"],
      rows: cases.map((c) => [c.name, c.priority, c.url ? "automated" : "manual", c.steps, c.expectedResult]),
    };
  }
  if (type === "runs") {
    const runs = await TestRun.find({ project: project._id }).sort({ createdAt: -1, _id: -1 }).limit(EXPORT_LIMIT);
    return {
      project,
      header: ["Run", "Type", "Status", "Passed", "Failed", "Blocked", "Not run", "Pass rate (%)", "Started", "Completed"],
      rows: runs.map((r) => [r._id.toString(), r.type, r.status, r.passed, r.failed, r.blocked, r.notRun, pct(r.passed, r.passed + r.failed), r.createdAt, r.completedAt]),
    };
  }
  const bugs = await Bug.find({ project: project._id }).sort({ createdAt: -1, _id: -1 }).limit(EXPORT_LIMIT);
  const names = new Map(cases.map((c) => [c._id.toString(), c.name]));
  return {
    project,
    header: ["Title", "Severity", "Priority", "Status", "Assignee", "Test case", "Details", "Created", "Resolved"],
    rows: bugs.map((b) => [b.title, b.severity, b.priority, b.status, b.assignee, names.get(String(b.testCase)) ?? "", b.details, b.createdAt, b.resolvedAt]),
  };
}
