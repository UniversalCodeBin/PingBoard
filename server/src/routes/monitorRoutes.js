import { Router } from "express";
import { body } from "express-validator";
import mongoose from "mongoose";
import * as monitorController from "../controllers/monitorController.js";
import requireAuth from "../middleware/auth.js";
import validate from "../middleware/validate.js";
import { METHODS } from "../models/Monitor.js";
import HttpError from "../utils/HttpError.js";

const NAME_MAX = 100;
const URL_MAX = 2048;

const isInteger = (value) => Number.isInteger(value);
// Counts UTF-16 units like the schema's maxlength; validator's isLength counts code points and would let long emoji through.
const lengthBetween = (min, max) => (value) => value.length >= min && value.length <= max;

function intField(name, min, max) {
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
      .isURL({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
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
    intField("expectedStatus", 100, 599),
    intField("intervalSeconds", 30, 86400),
    intField("timeoutMs", 1000, 30000),
  ].map(markOptional);
  return [...(requireNameAndUrl ? nameAndUrl : nameAndUrl.map(markOptional)), ...rest];
}

const createRules = fieldRules({ requireNameAndUrl: true });
const updateRules = fieldRules({ requireNameAndUrl: false });

const router = Router();

router.use(requireAuth);

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) return next(new HttpError(404, "Monitor not found"));
  next();
});

router.post("/", createRules, validate, monitorController.create);
router.get("/", monitorController.list);
router.get("/:id", monitorController.get);
router.patch("/:id", updateRules, validate, monitorController.update);
router.delete("/:id", monitorController.remove);
router.post("/:id/pause", monitorController.pause);
router.post("/:id/resume", monitorController.resume);

// The router rejects undecodable ids (e.g. "%zz") before router.param runs.
router.use((err, req, res, next) => {
  next(err instanceof URIError ? new HttpError(404, "Monitor not found") : err);
});

export default router;
