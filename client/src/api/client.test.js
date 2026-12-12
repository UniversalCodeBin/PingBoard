import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError, request, setUnauthorizedHandler, tokenStore } from "./client.js";

const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });

beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  test("sends the bearer token and parses JSON", async () => {
    tokenStore.set("abc");
    fetch.mockResolvedValue(json(200, { ok: true }));
    await expect(request("/monitors")).resolves.toEqual({ ok: true });
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer abc");
  });

  test("returns null for 204", async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(request("/x", { method: "DELETE" })).resolves.toBeNull();
  });

  test("turns an error payload into an ApiError with details", async () => {
    fetch.mockResolvedValue(json(400, { error: { message: "Validation failed", details: [{ field: "url", message: "bad" }] } }));
    const err = await request("/monitors", { method: "POST", body: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, message: "Validation failed", details: [{ field: "url", message: "bad" }] });
  });

  test("reports an unreachable API as status 0", async () => {
    fetch.mockRejectedValue(new TypeError("network"));
    await expect(request("/x")).rejects.toMatchObject({ status: 0 });
  });

  test("a 401 with a token triggers the sign-out handler", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    tokenStore.set("stale");
    fetch.mockResolvedValue(json(401, { error: { message: "Unauthorized" } }));
    await expect(request("/monitors")).rejects.toMatchObject({ status: 401 });
    expect(handler).toHaveBeenCalledOnce();
  });
});
