import { Router } from "express";
import { body, query } from "express-validator";
import * as qa from "../controllers/qaController.js";
import requireAuth from "../middleware/auth.js";
import { uriErrorAs404 } from "../middleware/objectIdParam.js";
import { checkNowLimiter } from "../middleware/rateLimits.js";
import validate from "../middleware/validate.js";
import { ASSIGNEE_MAX, BUG_LEVELS, BUG_STATUSES } from "../models/Bug.js";
import { LIMITS, METHODS, NAME_MAX, URL_MAX } from "../models/Monitor.js";
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX } from "../models/Project.js";
import { CASE_PRIORITIES, EXPECTED_RESULT_MAX, STEPS_MAX } from "../models/TestCase.js";
import { RESULT_OUTCOMES, RUN_TYPES } from "../models/TestRun.js";

// Counts UTF-16 units like the schema's maxlength.
const lengthBetween = (min, max) => (value) => value.length >= min && value.length <= max;

const text = (field, min, max, required) => {
  const rule = body(field).isString().withMessage(`${field} must be text`).bail().trim().custom(lengthBetween(min, max)).withMessage(
    min ? `${field} must be ${min} to ${max} characters` : `${field} must be at most ${max} characters`,
  );
  return required ? rule : rule.optional();
};

const intField = (name) => {
  const [min, max] = LIMITS[name];
  return body(name)
    .optional()
    .custom(Number.isInteger)
    .withMessage(`${name} must be an integer`)
    .bail()
    .isInt({ min, max })
    .withMessage(`${name} must be between ${min} and ${max}`);
};

const oneOf = (field, values) =>
  body(field).optional().isString().withMessage(`${field} must be text`).bail().isIn(values).withMessage(`${field} must be one of ${values.join(", ")}`);

const projectRules = (required) => [
  text("name", 1, PROJECT_NAME_MAX, required),
  text("description", 0, PROJECT_DESCRIPTION_MAX, false),
];

const caseRules = (required) => [
  text("name", 1, NAME_MAX, required),
  text("url", 1, URL_MAX, false)
    .bail()
    .isURL({ protocols: ["http", "https"], require_protocol: true, require_tld: true })
    .withMessage("url must be a valid http or https URL"),
  text("steps", 0, STEPS_MAX, false),
  text("expectedResult", 0, EXPECTED_RESULT_MAX, false),
  oneOf("priority", CASE_PRIORITIES),
  body("method")
    .optional()
    .isString()
    .withMessage("method must be a string")
    .bail()
    .toUpperCase()
    .isIn(METHODS)
    .withMessage(`method must be one of ${METHODS.join(", ")}`),
  intField("expectedStatus"),
  intField("timeoutMs"),
];

const bugRules = (required) => [
  text("title", 1, 200, required),
  text("details", 0, 500, false),
  oneOf("severity", BUG_LEVELS),
  oneOf("priority", BUG_LEVELS),
  oneOf("status", BUG_STATUSES),
  text("assignee", 0, ASSIGNEE_MAX, false),
  body("testCase").optional().isMongoId().withMessage("testCase must be a valid id"),
];

const runRules = [oneOf("type", RUN_TYPES)];
const resultRules = [
  body("result")
    .isString()
    .withMessage("result must be text")
    .bail()
    .isIn(RESULT_OUTCOMES.filter((o) => o !== "not_run"))
    .withMessage("result must be one of passed, failed, blocked"),
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

// A date-only "to" covers that whole UTC day; bare datetimes are read as UTC.
const dateField = (field, endOfDay) => {
  const chain = query(field)
    .optional()
    .isString()
    .withMessage(`${field} must be a single date`)
    .bail()
    .custom((value) => ISO_DATE.test(value) && !Number.isNaN(Date.parse(value)))
    .withMessage(`${field} must be an ISO date like 2026-03-01`)
    .bail();
  if (endOfDay) {
    chain
      .custom((value, { req }) => typeof req.query.from !== "string" || Date.parse(req.query.from) <= Date.parse(value))
      .withMessage("from must not be after to")
      .bail();
  }
  return chain.customSanitizer((value) => {
      const dateOnly = value.length === 10;
      const hasZone = /(Z|[+-]\d{2}:\d{2})$/.test(value);
      const date = new Date(dateOnly ? `${value}T00:00:00Z` : hasZone ? value : `${value}Z`);
      if (dateOnly && endOfDay) date.setUTCHours(23, 59, 59, 999);
      return date;
    });
};

const analyticsRules = [dateField("from", false), dateField("to", true)];

const exportRules = [
  query("type").isString().withMessage("type must be one of cases, runs, bugs").bail().isIn(["cases", "runs", "bugs"]).withMessage("type must be one of cases, runs, bugs"),
];
const bugFilterRule = [query("status").optional().isString().withMessage("status must be a string").bail().isIn(BUG_STATUSES).withMessage(`status must be one of ${BUG_STATUSES.join(", ")}`)];

const router = Router();

router.use(requireAuth);

router.get("/analytics", qa.dashboard);
router.post("/", projectRules(true), validate, qa.createProject);
router.get("/", qa.listProjects);
router.get("/:id", qa.getProject);
router.patch("/:id", projectRules(false), validate, qa.updateProject);
router.delete("/:id", qa.deleteProject);

router.post("/:id/test-cases", caseRules(true), validate, qa.createTestCase);
router.get("/:id/test-cases", qa.listTestCases);
router.patch("/:id/test-cases/:caseId", caseRules(false), validate, qa.updateTestCase);
router.delete("/:id/test-cases/:caseId", qa.deleteTestCase);

router.post("/:id/runs", checkNowLimiter, runRules, validate, qa.startRun);
router.get("/:id/runs", qa.listRuns);
router.get("/:id/runs/:runId", qa.getRun);
router.patch("/:id/runs/:runId/results/:caseId", resultRules, validate, qa.setResult);
router.post("/:id/runs/:runId/complete", qa.completeRun);

router.get("/:id/bugs", bugFilterRule, validate, qa.listBugs);
router.post("/:id/bugs", bugRules(true), validate, qa.createBug);
router.patch("/:id/bugs/:bugId", bugRules(false), validate, qa.updateBug);
router.delete("/:id/bugs/:bugId", qa.deleteBug);

router.get("/:id/analytics", analyticsRules, validate, qa.projectAnalytics);
router.get("/:id/export", exportRules, validate, qa.exportCsv);

router.use(uriErrorAs404("Project not found"));

export default router;
