import mongoose from "mongoose";
import HttpError from "../utils/HttpError.js";

/** Registers `:id` handling that turns malformed or undecodable ids into the resource's 404. */
export default function objectIdParam(router, message) {
  router.param("id", (req, res, next, id) => {
    if (!mongoose.isValidObjectId(id)) return next(new HttpError(404, message));
    next();
  });
}

/** Error middleware mapping router URI decode failures (e.g. "%zz") to the resource's 404. */
export const uriErrorAs404 = (message) => (err, req, res, next) => {
  next(err instanceof URIError ? new HttpError(404, message) : err);
};
