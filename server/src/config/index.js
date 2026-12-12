import "dotenv/config";
import jwt from "jsonwebtoken";

const PLACEHOLDER_SECRET = "change-me-to-a-long-random-string";
const MIN_SECRET_LENGTH = 32;

function fail(message) {
  throw new Error(`Invalid configuration: ${message}`);
}

const required = ["MONGODB_URI", "JWT_SECRET"];
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) fail(`missing required environment variables: ${missing.join(", ")}`);

const jwtSecret = process.env.JWT_SECRET;
if (jwtSecret === PLACEHOLDER_SECRET || jwtSecret.length < MIN_SECRET_LENGTH) {
  fail(
    `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters and not the .env.example placeholder ` +
      `(generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")`,
  );
}

// jsonwebtoken reads a bare number string as milliseconds; treat all-digit values as seconds instead.
const rawExpiresIn = process.env.JWT_EXPIRES_IN || "7d";
const jwtExpiresIn = /^\d+$/.test(rawExpiresIn) ? Number(rawExpiresIn) : rawExpiresIn;
try {
  jwt.sign({}, "probe", { expiresIn: jwtExpiresIn });
} catch {
  fail(`JWT_EXPIRES_IN "${rawExpiresIn}" must be a number of seconds or a timespan such as 7d or 12h`);
}

const failureThreshold = Number(process.env.CHECK_FAILURE_THRESHOLD || 3);
if (!Number.isInteger(failureThreshold) || failureThreshold < 1 || failureThreshold > 20) {
  fail("CHECK_FAILURE_THRESHOLD must be an integer between 1 and 20");
}

// Number of reverse proxies in front of the API. Express then reads the client IP from X-Forwarded-For,
// which rate limiting depends on. Leave 0 when clients connect directly, or anyone could spoof their IP.
const trustProxy = Number(process.env.TRUST_PROXY || 0);
if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 10) {
  fail("TRUST_PROXY must be the number of proxies in front of the API, an integer between 0 and 10");
}

const config = Object.freeze({
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret,
  jwtExpiresIn,
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  failureThreshold,
  schedulerEnabled: process.env.SCHEDULER_ENABLED !== "false",
  trustProxy,
});

export default config;
