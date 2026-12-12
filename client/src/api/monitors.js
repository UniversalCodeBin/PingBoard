import { download, request } from "./client.js";

export const listMonitors = () => request("/monitors");
export const getMonitor = (id) => request(`/monitors/${id}`);
export const createMonitor = (data) => request("/monitors", { method: "POST", body: data });
export const updateMonitor = (id, data) => request(`/monitors/${id}`, { method: "PATCH", body: data });
export const deleteMonitor = (id) => request(`/monitors/${id}`, { method: "DELETE" });
export const pauseMonitor = (id) => request(`/monitors/${id}/pause`, { method: "POST" });
export const resumeMonitor = (id) => request(`/monitors/${id}/resume`, { method: "POST" });
export const checkNow = (id) => request(`/monitors/${id}/check`, { method: "POST" });
export const getStats = (id, range) => request(`/monitors/${id}/stats?range=${encodeURIComponent(range)}`);
export const listChecks = (id, limit = 50) => request(`/monitors/${id}/checks?limit=${limit}`);
export const downloadChecksCsv = (id) => download(`/monitors/${id}/checks.csv`);
