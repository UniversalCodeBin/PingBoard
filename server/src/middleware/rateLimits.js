import { rateLimit } from "express-rate-limit";
import config from "../config/index.js";

const limiter = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => config.env === "test",
    handler: (req, res) => res.status(429).json({ error: { message } }),
  });

export const authLimiter = limiter(15 * 60 * 1000, 20, "Too many attempts, try again in a few minutes");
export const checkNowLimiter = limiter(60 * 1000, 10, "Too many manual checks, slow down");
export const publicLimiter = limiter(60 * 1000, 60, "Too many requests");
export const apiLimiter = limiter(60 * 1000, 300, "Too many requests");
