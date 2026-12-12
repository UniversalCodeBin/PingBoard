import { Router } from "express";
import { body } from "express-validator";
import mongoose from "mongoose";
import * as dashboardController from "../controllers/dashboardController.js";
import requireAuth from "../middleware/auth.js";
import { apiLimiter, authLimiter, publicLimiter } from "../middleware/rateLimits.js";
import validate from "../middleware/validate.js";
import HttpError from "../utils/HttpError.js";
import activityRoutes from "./activityRoutes.js";
import authRoutes from "./authRoutes.js";
import incidentRoutes from "./incidentRoutes.js";
import monitorRoutes from "./monitorRoutes.js";
import qaRoutes from "./qaRoutes.js";

const router = Router();

router.get("/health", (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ status: dbUp ? "ok" : "degraded", db: dbUp ? "up" : "down", uptimeSeconds: Math.round(process.uptime()) });
});

const SLUG_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

// A malformed slug is just an unknown page, so it gets the same 404.
const checkSlug = (req, res, next) =>
  next(SLUG_PATTERN.test(req.params.slug) ? undefined : new HttpError(404, "Status page not found"));

router.get("/public/status/:slug", publicLimiter, checkSlug, dashboardController.publicStatus);

router.use("/auth", authLimiter, authRoutes);
router.use(apiLimiter);
router.use("/monitors", monitorRoutes);
router.use("/incidents", incidentRoutes);
router.use("/activity", activityRoutes);
router.use("/projects", qaRoutes);
router.get("/dashboard", requireAuth, dashboardController.summary);
router.get("/status-page", requireAuth, dashboardController.getStatusPage);
router.put(
  "/status-page",
  requireAuth,
  body("rotate").optional().isBoolean({ strict: true }).withMessage("rotate must be a boolean"),
  validate,
  dashboardController.enableStatusPage,
);
router.delete("/status-page", requireAuth, dashboardController.disableStatusPage);

export default router;
