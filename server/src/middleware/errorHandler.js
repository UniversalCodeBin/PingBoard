import config from "../config/index.js";
import HttpError from "../utils/HttpError.js";

export function notFound(req, res, next) {
  next(new HttpError(404, "Not found"));
}

function toHttpError(err) {
  if (err instanceof HttpError) return err;
  if (err.code === 11000) return new HttpError(409, "Resource already exists");
  // Body-parser errors (malformed JSON, oversized body) carry a safe 4xx status.
  if (err.expose && err.status >= 400 && err.status < 500) {
    const message = err.type === "entity.parse.failed" ? "Malformed JSON body" : err.message;
    return new HttpError(err.status, message);
  }
  return null;
}

// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by arity
export function errorHandler(err, req, res, next) {
  const known = toHttpError(err);
  if (!known) {
    if (config.env !== "test") console.error(err);
    return res.status(500).json({ error: { message: "Internal server error" } });
  }
  const body = { message: known.message };
  if (known.details) body.details = known.details;
  res.status(known.status).json({ error: body });
}
