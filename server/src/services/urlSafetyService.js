import dns from "node:dns/promises";
import net from "node:net";
import HttpError from "../utils/HttpError.js";

const BLOCKED_V4 = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];
const BLOCKED_V6 = [
  ["::", 96], // unspecified, loopback and deprecated IPv4-compatible (::a.b.c.d)
  ["64:ff9b:1::", 48], // local-use NAT64
  ["2001:db8::", 32], // documentation
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
];

// net.BlockList handles CIDR matching for both families without hand-written parsing.
const blockList = new net.BlockList();
for (const [address, prefix] of BLOCKED_V4) blockList.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of BLOCKED_V6) blockList.addSubnet(address, prefix, "ipv6");

const DNS_TIMEOUT_MS = 4000;
const PRIVILEGED_PORT_LIMIT = 1024;
const ALLOWED_LOW_PORTS = new Set([80, 443]);

// DNS failures that mean "this name has no address" (EINVAL: name or label too long); anything else is unexpected.
const NO_ADDRESS_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "EINVAL"]);

const urlError = (message) => new HttpError(400, "Validation failed", [{ field: "url", message }]);
const privateAddressError = () => urlError("url must not point to a private or internal address");

const stripBrackets = (host) => host.replace(/^\[|\]$/g, "");

// Expands an IPv6 address into its eight 16-bit groups (URL parsing canonicalizes dotted tails and compression).
function ipv6Groups(ip) {
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const [head, tail] = canonical.split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const zeros = Array(8 - front.length - back.length).fill("0");
  return [...front, ...zeros, ...back].map((g) => parseInt(g, 16));
}

const toDottedV4 = (high, low) => `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;

// IPv4 address embedded in an IPv6 address by IPv4-mapping (::ffff:0:0/96), SIIT (::ffff:0:0:0/96),
// NAT64 (64:ff9b::/96) or 6to4 (2002::/16), else null.
function embeddedV4(ip) {
  const g = ipv6Groups(ip);
  const zero = (from, to) => g.slice(from, to).every((x) => x === 0);
  if (zero(0, 5) && g[5] === 0xffff) return toDottedV4(g[6], g[7]);
  if (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6)) return toDottedV4(g[6], g[7]);
  if (zero(0, 4) && g[4] === 0xffff && g[5] === 0) return toDottedV4(g[6], g[7]);
  if (g[0] === 0x2002) return toDottedV4(g[1], g[2]);
  return null;
}

export function isPublicAddress(ip) {
  const family = net.isIP(ip);
  if (family === 0) return false;
  const address = ip.split("%")[0];
  if (blockList.check(address, family === 4 ? "ipv4" : "ipv6")) return false;
  const embedded = family === 6 ? embeddedV4(address) : null;
  return embedded === null || !blockList.check(embedded, "ipv4");
}

function lookupWithTimeout(hostname) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("DNS lookup timed out"), { code: "ETIMEOUT" })), DNS_TIMEOUT_MS);
  });
  return Promise.race([dns.lookup(hostname, { all: true }), timeout]).finally(() => clearTimeout(timer));
}

async function resolveAddresses(hostname) {
  if (net.isIP(hostname)) return [hostname];
  try {
    const results = await lookupWithTimeout(hostname);
    return results.map((r) => r.address);
  } catch (err) {
    if (NO_ADDRESS_CODES.has(err.code) || err.code === "ETIMEOUT") return [];
    throw err;
  }
}

/**
 * Re-resolves a hostname and throws a 400 when ANY answer is non-public. Returns the vetted
 * addresses; an empty list means the name did not resolve, which the caller must treat as a
 * failed request at request time.
 *
 * This exists because of DNS rebinding: a name can resolve to a public address when the monitor
 * is saved and to an internal one later (short TTL, attacker-controlled DNS). The save-time check
 * alone is therefore not enough, and the scheduler must re-run this right before each outbound check.
 */
export async function assertSafeResolvedAddress(hostname) {
  const addresses = await resolveAddresses(stripBrackets(hostname));
  if (!addresses.every(isPublicAddress)) throw privateAddressError();
  return addresses;
}

/**
 * A `lookup` for http.request that resolves the host and refuses to connect when any
 * answer is non-public. Validating at connect time closes the gap between a separate
 * pre-check and the actual connection.
 *
 * The HTTP client using this must also keep redirect following disabled (or re-validate every
 * redirect target), otherwise a public URL can bounce the checker to an internal one.
 * checkService.performCheck does not follow redirects.
 */
export function safeLookup(hostname, options, callback) {
  resolveAddresses(stripBrackets(hostname))
    .then((addresses) => {
      if (addresses.length === 0) {
        return callback(Object.assign(new Error(`Could not resolve ${hostname}`), { code: "ENOTFOUND" }));
      }
      if (!addresses.every(isPublicAddress)) {
        return callback(Object.assign(new Error("Blocked non-public address"), { code: "EBLOCKED" }));
      }
      const address = addresses[0];
      const family = net.isIP(address);
      if (options && options.all) return callback(null, [{ address, family }]);
      callback(null, address, family);
    })
    .catch(callback);
}

function isInternalHostname(host) {
  return host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal");
}

/**
 * Validates a user-supplied monitor URL and returns the parsed URL. Throws a 400 HttpError when it
 * is not plain http(s), carries credentials, uses a privileged non-standard port, or its host is,
 * or resolves to, a non-public address. The WHATWG parser canonicalizes decimal, hex, octal, short
 * and IPv6 host forms, so every check runs on the form the HTTP client will actually connect to.
 */
export async function validateMonitorUrl(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    throw urlError("url must be a valid http or https URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw urlError("url must be a valid http or https URL");
  }
  if (url.username || url.password) throw urlError("url must not contain credentials");
  const port = url.port === "" ? null : Number(url.port);
  if (port !== null && port < PRIVILEGED_PORT_LIMIT && !ALLOWED_LOW_PORTS.has(port)) {
    throw urlError("url port is not allowed");
  }

  const hostname = stripBrackets(url.hostname).replace(/\.$/, "");
  if (isInternalHostname(hostname)) throw privateAddressError();
  await assertSafeResolvedAddress(hostname);
  return url;
}
