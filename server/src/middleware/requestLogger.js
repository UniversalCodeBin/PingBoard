import config from "../config/index.js";

// One line per finished request. Logs the matched route pattern, not the URL, so ids, query strings
// and the public status page slug never reach the logs.
export default function requestLogger(req, res, next) {
  if (config.env === "test") return next();
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const route = req.route ? `${req.baseUrl}${req.route.path}` : req.baseUrl || "(unmatched)";
    console.log(`${req.method} ${route} ${res.statusCode} ${ms.toFixed(0)}ms`);
  });
  next();
}
