import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { useResource } from "./useResource.js";

describe("useResource", () => {
  test("loads data, then reports loading false", async () => {
    const { result } = renderHook(() => useResource(() => Promise.resolve({ n: 1 }), "a"));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual({ n: 1 }));
    expect(result.current.loading).toBe(false);
  });

  test("keeps the error and does not throw", async () => {
    const { result } = renderHook(() => useResource(() => Promise.reject(new Error("down")), "a"));
    await waitFor(() => expect(result.current.error?.message).toBe("down"));
  });

  test("a slow response for an old key never overwrites the new one", async () => {
    let resolveOld;
    const fetchers = {
      old: () => new Promise((resolve) => (resolveOld = resolve)),
      fresh: () => Promise.resolve("fresh"),
    };
    const { result, rerender } = renderHook(({ k }) => useResource(fetchers[k], k), { initialProps: { k: "old" } });
    rerender({ k: "fresh" });
    await waitFor(() => expect(result.current.data).toBe("fresh"));
    await act(async () => resolveOld("old"));
    expect(result.current.data).toBe("fresh");
  });
});
