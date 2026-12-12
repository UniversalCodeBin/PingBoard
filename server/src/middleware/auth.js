import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import config from "../config/index.js";
import User from "../models/User.js";
import HttpError from "../utils/HttpError.js";

const INVALID_TOKEN = "Invalid or expired token";

export default async function requireAuth(req, res, next) {
  const header = req.get("Authorization") || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) throw new HttpError(401, "Authentication required");

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    throw new HttpError(401, INVALID_TOKEN);
  }

  const user = mongoose.isValidObjectId(payload.sub) ? await User.findById(payload.sub).select("+tokenVersion") : null;
  if (!user || (payload.tv ?? 0) !== (user.tokenVersion ?? 0)) throw new HttpError(401, INVALID_TOKEN);
  req.user = { id: payload.sub };
  next();
}
