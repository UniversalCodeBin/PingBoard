import { validationResult } from "express-validator";
import HttpError from "../utils/HttpError.js";

export default function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const details = result.array({ onlyFirstError: true }).map((e) => ({
    field: e.path,
    message: e.msg,
  }));
  next(new HttpError(400, "Validation failed", details));
}
