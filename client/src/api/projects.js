import { request } from "./client.js";

export const listProjects = () => request("/projects");
export const getProject = (id) => request(`/projects/${id}`);
export const createProject = (data) => request("/projects", { method: "POST", body: data });
export const updateProject = (id, data) => request(`/projects/${id}`, { method: "PATCH", body: data });
export const deleteProject = (id) => request(`/projects/${id}`, { method: "DELETE" });

export const listTestCases = (id) => request(`/projects/${id}/test-cases`);
export const createTestCase = (id, data) => request(`/projects/${id}/test-cases`, { method: "POST", body: data });
export const updateTestCase = (id, caseId, data) => request(`/projects/${id}/test-cases/${caseId}`, { method: "PATCH", body: data });
export const deleteTestCase = (id, caseId) => request(`/projects/${id}/test-cases/${caseId}`, { method: "DELETE" });

export const runProject = (id) => request(`/projects/${id}/runs`, { method: "POST" });
export const listRuns = (id) => request(`/projects/${id}/runs`);

export const listBugs = (id, status = "") => request(`/projects/${id}/bugs${status ? `?status=${status}` : ""}`);
export const setBugStatus = (id, bugId, status) => request(`/projects/${id}/bugs/${bugId}`, { method: "PATCH", body: { status } });
