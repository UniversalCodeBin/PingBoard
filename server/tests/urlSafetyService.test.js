import dns from "node:dns/promises";
import { jest } from "@jest/globals";
import HttpError from "../src/utils/HttpError.js";
import {
  assertSafeResolvedAddress,
  isPublicAddress,
  safeLookup,
  validateMonitorUrl,
} from "../src/services/urlSafetyService.js";

const PUBLIC_V4 = "93.184.216.34";
const PUBLIC_V6 = "2606:2800:220:1:248:1893:25c8:1946";

let lookup;

/** Makes dns.lookup answer from a hostname -> addresses map; any other name is ENOTFOUND. */
function mockDns(table) {
  lookup.mockImplementation(async (hostname) => {
    if (!(hostname in table)) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: "ENOTFOUND" });
    return table[hostname].map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  });
}

async function rejection(promise) {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error("expected the promise to reject");
}

async function expectBlocked(url) {
  const err = await rejection(validateMonitorUrl(url));
  expect(err).toBeInstanceOf(HttpError);
  expect(err.status).toBe(400);
  expect(err.details[0].field).toBe("url");
  return err;
}

beforeEach(() => {
  lookup = jest.spyOn(dns, "lookup");
  mockDns({});
});
afterEach(() => jest.restoreAllMocks());

describe("validateMonitorUrl: blocked IP literals", () => {
  const blocked = {
    loopback: ["http://127.0.0.1/", "http://127.255.255.254/", "http://[::1]/", "http://[0:0:0:0:0:0:0:1]/"],
    private: [
      "http://10.0.0.1/",
      "http://10.255.255.255/",
      "http://172.16.0.1/",
      "http://172.31.255.255/",
      "http://192.168.1.1/",
      "http://[fc00::1]/",
      "http://[fd12:3456:789a::1]/",
    ],
    "link-local and cloud metadata": [
      "http://169.254.169.254/latest/meta-data/",
      "http://169.254.0.1/",
      "http://[fe80::1]/",
      "http://[febf::1]/",
    ],
    unspecified: ["http://0.0.0.0/", "http://[::]/"],
    "carrier-grade NAT": ["http://100.64.0.1/", "http://100.127.255.255/"],
    multicast: ["http://224.0.0.1/", "http://239.255.255.255/", "http://[ff02::1]/"],
    reserved: ["http://240.0.0.1/", "http://255.255.255.255/", "http://198.18.0.1/", "http://192.0.0.1/"],
    documentation: ["http://192.0.2.1/", "http://198.51.100.1/", "http://203.0.113.1/", "http://[2001:db8::1]/"],
    "IPv4-mapped IPv6": [
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:7f00:1]/",
      "http://[::ffff:10.0.0.1]/",
      "http://[::ffff:169.254.169.254]/",
      "http://[::ffff:192.168.0.1]/",
    ],
    "NAT64 and 6to4 embeds": ["http://[64:ff9b::7f00:1]/", "http://[64:ff9b::a9fe:a9fe]/", "http://[2002:7f00:1::]/"],
  };

  for (const [category, urls] of Object.entries(blocked)) {
    test.each(urls)(`rejects ${category}: %s`, async (url) => {
      await expectBlocked(url);
      expect(lookup).not.toHaveBeenCalled();
    });
  }

  test.each(["http://172.15.255.255/", "http://172.32.0.1/", "http://100.63.255.255/", "http://192.169.0.1/", "http://8.8.8.8/"])(
    "allows public address next to a blocked range: %s",
    async (url) => {
      await expect(validateMonitorUrl(url)).resolves.toBeInstanceOf(URL);
    },
  );
});

describe("validateMonitorUrl: tricky IPv4 encodings", () => {
  test.each([
    ["decimal", "http://2130706433/"],
    ["decimal metadata address", "http://2852039166/"],
    ["hex", "http://0x7f000001/"],
    ["hex per octet", "http://0x7f.0x0.0x0.0x1/"],
    ["mixed hex", "http://0x7f.1/"],
    ["octal dotted", "http://0177.0.0.1/"],
    ["octal whole", "http://017700000001/"],
    ["short form", "http://127.1/"],
    ["short form 10.x", "http://10.1/"],
    ["zero", "http://0/"],
    ["trailing dot", "http://127.0.0.1./"],
  ])("rejects %s", async (_label, url) => {
    await expectBlocked(url);
    expect(lookup).not.toHaveBeenCalled();
  });

  test("checks the canonical form, so an encoded public address is still allowed", async () => {
    const url = await validateMonitorUrl("http://134744072/");
    expect(url.hostname).toBe("8.8.8.8");
  });
});

describe("validateMonitorUrl: internal hostnames", () => {
  test.each([
    "http://localhost/",
    "http://LOCALHOST:8080/",
    "http://localhost./",
    "http://app.localhost/",
    "http://a.b.localhost/",
    "http://db.internal/",
    "http://metadata.google.internal/",
    "http://svc.internal./",
  ])("rejects %s without resolving it", async (url) => {
    await expectBlocked(url);
    expect(lookup).not.toHaveBeenCalled();
  });

  test("does not block a public name that merely contains the word", async () => {
    mockDns({ "localhost.example.com": [PUBLIC_V4], "internal.example.com": [PUBLIC_V4] });
    await expect(validateMonitorUrl("http://localhost.example.com/")).resolves.toBeInstanceOf(URL);
    await expect(validateMonitorUrl("http://internal.example.com/")).resolves.toBeInstanceOf(URL);
  });
});

describe("validateMonitorUrl: scheme, credentials and ports", () => {
  test.each(["ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "gopher://example.com/", "example.com", "", "http://"])(
    "rejects non-http(s) or malformed input: %j",
    async (url) => {
      await expectBlocked(url);
    },
  );

  test.each(["http://user:pass@example.com/", "https://user@example.com/", "http://:secret@example.com/"])(
    "rejects credentials: %s",
    async (url) => {
      const err = await expectBlocked(url);
      expect(JSON.stringify(err.details)).not.toMatch(/pass|secret|user/);
      expect(lookup).not.toHaveBeenCalled();
    },
  );

  test.each(["http://example.com:22/", "http://example.com:25/", "https://example.com:1023/", "http://example.com:0/", "http://example.com:1/"])(
    "rejects privileged non-standard port: %s",
    async (url) => {
      await expectBlocked(url);
    },
  );

  test.each([
    "http://example.com/",
    "http://example.com:80/",
    "https://example.com:443/",
    "http://example.com:443/",
    "https://example.com:80/",
    "http://example.com:1024/",
    "http://example.com:8080/",
    "https://example.com:65535/",
  ])("allows port: %s", async (url) => {
    mockDns({ "example.com": [PUBLIC_V4] });
    await expect(validateMonitorUrl(url)).resolves.toBeInstanceOf(URL);
  });
});

describe("validateMonitorUrl: DNS resolution", () => {
  test("returns the parsed, normalized URL for a public hostname", async () => {
    mockDns({ "example.com": [PUBLIC_V4] });
    const url = await validateMonitorUrl("HTTPS://Example.COM:443/Health?x=1#frag");
    expect(url).toBeInstanceOf(URL);
    expect(url.href).toBe("https://example.com/Health?x=1#frag");
    expect(lookup).toHaveBeenCalledWith("example.com", { all: true });
  });

  test("allows a public IPv6 answer and a public IP literal", async () => {
    mockDns({ "v6.example.com": [PUBLIC_V6] });
    await expect(validateMonitorUrl("https://v6.example.com/")).resolves.toBeInstanceOf(URL);
    await expect(validateMonitorUrl("https://[2606:4700:4700::1111]/")).resolves.toBeInstanceOf(URL);
    await expect(validateMonitorUrl("http://1.1.1.1/")).resolves.toBeInstanceOf(URL);
  });

  test.each([
    ["loopback", "127.0.0.1"],
    ["IPv6 loopback", "::1"],
    ["private", "10.1.2.3"],
    ["metadata", "169.254.169.254"],
    ["unique local", "fd00::1"],
    ["IPv4-mapped loopback", "::ffff:7f00:1"],
  ])("rejects a hostname that resolves to %s", async (_label, address) => {
    mockDns({ "evil.example.com": [address] });
    await expectBlocked("http://evil.example.com/");
  });

  test.each([
    ["public first", [PUBLIC_V4, "10.0.0.5"]],
    ["private first", ["10.0.0.5", PUBLIC_V4]],
    ["public IPv4 with private IPv6", [PUBLIC_V4, "fc00::1"]],
    ["many public with one metadata", [PUBLIC_V4, PUBLIC_V6, "169.254.169.254"]],
  ])("rejects a hostname with a mix of public and private answers (%s)", async (_label, addresses) => {
    mockDns({ "mixed.example.com": addresses });
    await expectBlocked("https://mixed.example.com/");
  });

  test("does not leak the resolved address or hostname in the error", async () => {
    mockDns({ "evil.example.com": ["10.20.30.40"] });
    const err = await expectBlocked("http://evil.example.com/");
    const text = JSON.stringify({ message: err.message, details: err.details });
    expect(text).not.toContain("10.20.30.40");
    expect(text).not.toContain("evil.example.com");
  });

  test.each(["ENOTFOUND", "EAI_AGAIN"])("accepts a name that does not resolve (%s), so its check fails later", async (code) => {
    lookup.mockRejectedValue(Object.assign(new Error("dns"), { code }));
    await expect(validateMonitorUrl("https://not-live-yet.example.com/")).resolves.toBeInstanceOf(URL);
  });

  test("propagates an unexpected DNS failure instead of accepting the URL", async () => {
    lookup.mockRejectedValue(Object.assign(new Error("boom"), { code: "ESERVFAIL" }));
    const err = await rejection(validateMonitorUrl("https://example.com/"));
    expect(err).not.toBeInstanceOf(HttpError);
    expect(err.code).toBe("ESERVFAIL");
  });
});

describe("assertSafeResolvedAddress", () => {
  test("returns the vetted addresses for a public hostname", async () => {
    mockDns({ "example.com": [PUBLIC_V4, PUBLIC_V6] });
    await expect(assertSafeResolvedAddress("example.com")).resolves.toEqual([PUBLIC_V4, PUBLIC_V6]);
    expect(lookup).toHaveBeenCalledWith("example.com", { all: true });
  });

  test("catches DNS rebinding: safe when saved, internal on the later check", async () => {
    lookup
      .mockResolvedValueOnce([{ address: PUBLIC_V4, family: 4 }])
      .mockResolvedValueOnce([{ address: "169.254.169.254", family: 4 }]);

    await expect(validateMonitorUrl("https://rebind.example.com/")).resolves.toBeInstanceOf(URL);
    const err = await rejection(assertSafeResolvedAddress("rebind.example.com"));
    expect(err).toBeInstanceOf(HttpError);
    expect(err.status).toBe(400);
  });

  test("rejects when any of several answers is blocked", async () => {
    mockDns({ "mixed.example.com": [PUBLIC_V4, "192.168.0.10"] });
    const err = await rejection(assertSafeResolvedAddress("mixed.example.com"));
    expect(err.status).toBe(400);
  });

  test("rejects bracketed IPv6 literals and blocked IP literals without DNS", async () => {
    await expect(assertSafeResolvedAddress("[::1]")).rejects.toMatchObject({ status: 400 });
    await expect(assertSafeResolvedAddress("127.0.0.1")).rejects.toMatchObject({ status: 400 });
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe("safeLookup", () => {
  const call = (hostname, options = {}) =>
    new Promise((resolve) => safeLookup(hostname, options, (err, ...rest) => resolve({ err, rest })));

  test("connects to the vetted address for a public hostname", async () => {
    mockDns({ "example.com": [PUBLIC_V4] });
    expect(await call("example.com")).toEqual({ err: null, rest: [PUBLIC_V4, 4] });
    expect(await call("example.com", { all: true })).toEqual({ err: null, rest: [[{ address: PUBLIC_V4, family: 4 }]] });
  });

  test("refuses a blocked answer with EBLOCKED and an unresolved name with ENOTFOUND", async () => {
    mockDns({ "evil.example.com": [PUBLIC_V4, "127.0.0.1"] });
    expect((await call("evil.example.com")).err.code).toBe("EBLOCKED");
    expect((await call("missing.example.com")).err.code).toBe("ENOTFOUND");
  });
});

describe("isPublicAddress", () => {
  test("is false for anything that is not an IP address", () => {
    expect(isPublicAddress("example.com")).toBe(false);
    expect(isPublicAddress("")).toBe(false);
  });
});
