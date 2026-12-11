import { Router } from "express";
import authRoutes from "./authRoutes.js";
import monitorRoutes from "./monitorRoutes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/monitors", monitorRoutes);

export default router;
