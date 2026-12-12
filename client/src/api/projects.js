import { download, request } from "./client.js";

export const listProjects = () => request("/projects");
export const getProject = (id) => request(`/projects/${id}`);
export const createProject = (data) => request("/projects", { method: "POST", body: data });
export const updateProject = (id, data) => request(`/projects/${id}`, { method: "PATCH", body: data });
export const deleteProject = (id) => request(`/projects/${id}`, { method: "DELETE" });

export const listTestCases = (id) => request(`/projects/${id}/test-cases`);
export const createTestCase = (id, data) => request(`/projects/${id}/test-cases`, { method: "POST", body: data });
export const updateTestCase = (id, caseId, data) => request(`/projects/${id}/test-cases/${caseId}`, { method: "PATCH", body: data });
export const deleteTestCase = (id, caseId) => request(`/projects/${id}/test-cases/${caseId}`, { method: "DELETE" });

export const runProject = (id, type = "automated") => request(`/projects/${id}/runs`, { method: "POST", body: { type } });
export const listRuns = (id) => request(`/projects/${id}/runs`);
export const setRunResult = (id, runId, caseId, result) =>
  request(`/projects/${id}/runs/${runId}/results/${caseId}`, { method: "PATCH", body: { result } });
export const completeRun = (id, runId) => request(`/projects/${id}/runs/${runId}/complete`, { method: "POST" });

export const listBugs = (id, status = "") => request(`/projects/${id}/bugs${status ? `?status=${status}` : ""}`);
export const createBug = (id, data) => request(`/projects/${id}/bugs`, { method: "POST", body: data });
export const updateBug = (id, bugId, data) => request(`/projects/${id}/bugs/${bugId}`, { method: "PATCH", body: data });
export const deleteBug = (id, bugId) => request(`/projects/${id}/bugs/${bugId}`, { method: "DELETE" });

export const getAnalytics = (id, { from = "", to = "" } = {}) => {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const qs = params.toString();
  return request(`/projects/${id}/analytics${qs ? `?${qs}` : ""}`);
};
export const getDashboard = () => request("/projects/analytics");
export const exportCsv = (id, type) => download(`/projects/${id}/export?type=${type}`);
