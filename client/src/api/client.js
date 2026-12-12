const BASE = import.meta.env.VITE_API_URL || "/api";
const TOKEN_KEY = "pingboard.token";

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let onUnauthorized = () => {};

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => (token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)),
};

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function send(path, { method = "GET", body, auth = true } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = auth ? tokenStore.get() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the PingBoard API. Check that the server is running.");
  }

  if (res.ok) return res;
  const payload = await res.json().catch(() => null);
  if (res.status === 401 && token) onUnauthorized();
  throw new ApiError(res.status, payload?.error?.message || `Request failed (${res.status})`, payload?.error?.details);
}

/** JSON request; resolves with the parsed body, or null for 204. */
export async function request(path, options) {
  const res = await send(path, options);
  return res.status === 204 ? null : res.json();
}

/** Authenticated download that resolves with a Blob. */
export async function download(path) {
  const res = await send(path);
  return res.blob();
}
