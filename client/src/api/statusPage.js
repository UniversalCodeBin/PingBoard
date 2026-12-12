import { request } from "./client.js";

export const getStatusPage = () => request("/status-page");
export const enableStatusPage = (rotate = false) => request("/status-page", { method: "PUT", body: { rotate } });
export const disableStatusPage = () => request("/status-page", { method: "DELETE" });
export const getPublicStatus = (slug) => request(`/public/status/${encodeURIComponent(slug)}`, { auth: false });
