import { request } from "./client.js";

export const login = (email, password) => request("/auth/login", { method: "POST", body: { email, password }, auth: false });
export const register = (email, password) =>
  request("/auth/register", { method: "POST", body: { email, password }, auth: false });
export const logout = () => request("/auth/logout", { method: "POST" });
export const me = () => request("/auth/me");
