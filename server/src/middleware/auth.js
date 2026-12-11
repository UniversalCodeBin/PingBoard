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

  if (!mongoose.isValidObjectId(payload.sub) || !(await User.exists({ _id: payload.sub }))) {
    throw new HttpError(401, INVALID_TOKEN);
  }
  req.user = { id: payload.sub };
  next();
}
