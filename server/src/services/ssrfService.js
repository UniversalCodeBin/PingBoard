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
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];
const BLOCKED_V6 = [
  ["::", 96], // unspecified, loopback and deprecated IPv4-compatible (::a.b.c.d)
  ["64:ff9b:1::", 48], // local-use NAT64
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
];

const blockList = new net.BlockList();
for (const [address, prefix] of BLOCKED_V4) blockList.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of BLOCKED_V6) blockList.addSubnet(address, prefix, "ipv6");

const DNS_TIMEOUT_MS = 4000;

// DNS failures that mean "this name has no address" (EINVAL: name or label too long); anything else is unexpected.
const NO_ADDRESS_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "EINVAL"]);

const urlError = (message) => new HttpError(400, "Validation failed", [{ field: "url", message }]);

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

// IPv4 address embedded by NAT64 (64:ff9b::/96), SIIT (::ffff:0:0/96) or 6to4 (2002::/16), else null.
function embeddedV4(ip) {
  const g = ipv6Groups(ip);
  const zero = (from, to) => g.slice(from, to).every((x) => x === 0);
  if (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6)) return toDottedV4(g[6], g[7]);
  if (zero(0, 4) && g[4] === 0xffff && g[5] === 0) return toDottedV4(g[6], g[7]);
  if (g[0] === 0x2002) return toDottedV4(g[1], g[2]);
  return null;
}

// BlockList judges IPv4-mapped IPv6 (::ffff:a.b.c.d, any spelling) by its IPv4 rules.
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
  return Promise.race([dns.lookup(hostname, { all: true, verbatim: true }), timeout]).finally(() =>
    clearTimeout(timer),
  );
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
 * A `lookup` for http.request that resolves the host and refuses to connect when any
 * answer is non-public. Validating at connect time closes the DNS-rebinding gap between
 * the write-time check and the actual request.
 */
export function safeLookup(hostname, options, callback) {
  resolveAddresses(hostname.replace(/^\[|\]$/g, ""))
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

/**
 * Throws a 400 HttpError when the URL is not http(s) or its host is, or resolves to,
 * a non-public address. Returns the vetted addresses; an empty list means the name
 * did not resolve, which the caller must treat as a failed request at request time.
 */
export async function assertPublicUrl(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    throw urlError("url must be a valid http or https URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw urlError("url must be a valid http or https URL");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = await resolveAddresses(hostname);
  if (!addresses.every(isPublicAddress)) {
    throw urlError("url must not point to a private, loopback, link-local or metadata address");
  }
  return addresses;
}
