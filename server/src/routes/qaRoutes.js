import { Router } from "express";
import { body, query } from "express-validator";
import * as qa from "../controllers/qaController.js";
import requireAuth from "../middleware/auth.js";
import { uriErrorAs404 } from "../middleware/objectIdParam.js";
import { checkNowLimiter } from "../middleware/rateLimits.js";
import validate from "../middleware/validate.js";
import { BUG_STATUSES } from "../models/Bug.js";
import { LIMITS, METHODS, NAME_MAX, URL_MAX } from "../models/Monitor.js";
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX } from "../models/Project.js";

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

const projectRules = (required) => [
  text("name", 1, PROJECT_NAME_MAX, required),
  text("description", 0, PROJECT_DESCRIPTION_MAX, false),
];

const caseRules = (required) => [
  text("name", 1, NAME_MAX, required),
  text("url", 1, URL_MAX, required)
    .bail()
    .isURL({ protocols: ["http", "https"], require_protocol: true, require_tld: true })
    .withMessage("url must be a valid http or https URL"),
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

const bugStatusRule = [body("status").isIn(BUG_STATUSES).withMessage(`status must be one of ${BUG_STATUSES.join(", ")}`)];
const bugFilterRule = [query("status").optional().isString().withMessage("status must be a string").bail().isIn(BUG_STATUSES).withMessage(`status must be one of ${BUG_STATUSES.join(", ")}`)];

const router = Router();

router.use(requireAuth);

router.post("/", projectRules(true), validate, qa.createProject);
router.get("/", qa.listProjects);
router.get("/:id", qa.getProject);
router.patch("/:id", projectRules(false), validate, qa.updateProject);
router.delete("/:id", qa.deleteProject);

router.post("/:id/test-cases", caseRules(true), validate, qa.createTestCase);
router.get("/:id/test-cases", qa.listTestCases);
router.patch("/:id/test-cases/:caseId", caseRules(false), validate, qa.updateTestCase);
router.delete("/:id/test-cases/:caseId", qa.deleteTestCase);

router.post("/:id/runs", checkNowLimiter, qa.runProject);
router.get("/:id/runs", qa.listRuns);
router.get("/:id/runs/:runId", qa.getRun);

router.get("/:id/bugs", bugFilterRule, validate, qa.listBugs);
router.patch("/:id/bugs/:bugId", bugStatusRule, validate, qa.updateBug);

router.use(uriErrorAs404("Project not found"));

export default router;
