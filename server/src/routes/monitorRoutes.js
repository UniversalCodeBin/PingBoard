import { Router } from "express";
import { body, query } from "express-validator";
import * as monitorController from "../controllers/monitorController.js";
import requireAuth from "../middleware/auth.js";
import objectIdParam, { uriErrorAs404 } from "../middleware/objectIdParam.js";
import { checkNowLimiter } from "../middleware/rateLimits.js";
import validate from "../middleware/validate.js";
import { LIMITS, METHODS, NAME_MAX, URL_MAX } from "../models/Monitor.js";
import { RANGES } from "../services/statsService.js";

const NOT_FOUND = "Monitor not found";

const isInteger = (value) => Number.isInteger(value);
// Counts UTF-16 units like the schema's maxlength; validator's isLength counts code points and would let long emoji through.
const lengthBetween = (min, max) => (value) => value.length >= min && value.length <= max;

function intField(name) {
  const [min, max] = LIMITS[name];
  return body(name)
    .custom(isInteger)
    .withMessage(`${name} must be an integer`)
    .bail()
    .isInt({ min, max })
    .withMessage(`${name} must be between ${min} and ${max}`);
}

// Chains are mutable, so each rule set is built fresh by a factory.
function fieldRules({ requireNameAndUrl }) {
  const markOptional = (rule) => rule.optional();
  const nameAndUrl = [
    body("name")
      .isString()
      .withMessage("name is required")
      .bail()
      .trim()
      .custom(lengthBetween(1, NAME_MAX))
      .withMessage(`name must be 1 to ${NAME_MAX} characters`),
    body("url")
      .isString()
      .withMessage("url is required")
      .bail()
      .trim()
      .custom(lengthBetween(1, URL_MAX))
      .withMessage(`url must be at most ${URL_MAX} characters`)
      .bail()
      .isURL({ protocols: ["http", "https"], require_protocol: true, require_tld: true })
      .withMessage("url must be a valid http or https URL"),
  ];
  const rest = [
    body("method")
      .isString()
      .withMessage("method must be a string")
      .bail()
      .toUpperCase()
      .isIn(METHODS)
      .withMessage(`method must be one of ${METHODS.join(", ")}`),
    intField("expectedStatus"),
    intField("intervalSeconds"),
    intField("timeoutMs"),
  ].map(markOptional);
  return [...(requireNameAndUrl ? nameAndUrl : nameAndUrl.map(markOptional)), ...rest];
}

const createRules = fieldRules({ requireNameAndUrl: true });
const updateRules = fieldRules({ requireNameAndUrl: false });

const statsRules = [
  query("range").optional().isString().withMessage("range must be a string").bail().isIn(Object.keys(RANGES)).withMessage(`range must be one of ${Object.keys(RANGES).join(", ")}`),
];
const checksRules = [
  query("limit").optional().isInt({ min: 1, max: 500 }).withMessage("limit must be between 1 and 500").toInt(),
  query("before").optional().isISO8601().withMessage("before must be an ISO 8601 date").toDate(),
];

const router = Router();

router.use(requireAuth);
objectIdParam(router, NOT_FOUND);

router.post("/", createRules, validate, monitorController.create);
router.get("/", monitorController.list);
router.get("/:id", monitorController.get);
router.patch("/:id", updateRules, validate, monitorController.update);
router.delete("/:id", monitorController.remove);
router.post("/:id/pause", monitorController.pause);
router.post("/:id/resume", monitorController.resume);
router.post("/:id/check", checkNowLimiter, monitorController.checkNow);
router.get("/:id/stats", statsRules, validate, monitorController.stats);
router.get("/:id/checks", checksRules, validate, monitorController.checks);
router.get("/:id/checks.csv", monitorController.checksCsv);

// The router rejects undecodable ids (e.g. "%zz") before router.param runs.
router.use(uriErrorAs404(NOT_FOUND));

export default router;
