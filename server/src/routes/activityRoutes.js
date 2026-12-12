import { Router } from "express";
import { query } from "express-validator";
import * as activityController from "../controllers/activityController.js";
import requireAuth from "../middleware/auth.js";
import validate from "../middleware/validate.js";

const listRules = [
  query("limit").optional().isInt({ min: 1, max: 200 }).withMessage("limit must be between 1 and 200").toInt(),
  query("before").optional().isISO8601().withMessage("before must be an ISO date").toDate(),
];

const router = Router();

router.get("/", requireAuth, listRules, validate, activityController.list);

export default router;
