import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads data with `fetcher` and reloads when `key` changes. With `refreshMs`, polls
 * while the tab is visible. `reload()` refetches without clearing current data.
 */
export function useResource(fetcher, key, { refreshMs } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const reload = useCallback(() => {
    let current = true;
    fetcherRef
      .current()
      .then((data) => current && setState({ data, error: null, loading: false }))
      .catch((error) => current && setState((prev) => ({ ...prev, error, loading: false })));
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    setState((prev) => ({ ...prev, loading: true }));
    const cancel = reload();
    if (!refreshMs) return cancel;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, refreshMs);
    return () => {
      cancel();
      clearInterval(timer);
    };
  }, [key, refreshMs, reload]);

  return { ...state, reload };
}
