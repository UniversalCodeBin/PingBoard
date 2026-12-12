import { Router } from "express";
import { body, query } from "express-validator";
import * as incidentController from "../controllers/incidentController.js";
import requireAuth from "../middleware/auth.js";
import objectIdParam, { uriErrorAs404 } from "../middleware/objectIdParam.js";
import validate from "../middleware/validate.js";
import { INCIDENT_STATUSES, NOTE_MAX } from "../models/Incident.js";

const NOT_FOUND = "Incident not found";

const listRules = [
  query("status").optional().isString().withMessage("status must be a string").bail().isIn(INCIDENT_STATUSES).withMessage(`status must be one of ${INCIDENT_STATUSES.join(", ")}`),
  query("monitor").optional().isString().withMessage("monitor must be a string").bail().isMongoId().withMessage("monitor must be a monitor id"),
  query("limit").optional().isInt({ min: 1, max: 500 }).withMessage("limit must be between 1 and 500").toInt(),
];

const noteRules = [
  body("text")
    .isString()
    .withMessage("text is required")
    .bail()
    .trim()
    .isLength({ min: 1, max: NOTE_MAX })
    .withMessage(`text must be 1 to ${NOTE_MAX} characters`),
];

const router = Router();

router.use(requireAuth);
objectIdParam(router, NOT_FOUND);

router.get("/", listRules, validate, incidentController.list);
router.get("/:id", incidentController.get);
router.post("/:id/notes", noteRules, validate, incidentController.addNote);

router.use(uriErrorAs404(NOT_FOUND));

export default router;
