import { request } from "./client.js";

export function listIncidents({ status, monitor } = {}) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (monitor) params.set("monitor", monitor);
  const query = params.toString();
  return request(`/incidents${query ? `?${query}` : ""}`);
}

export const addNote = (id, text) => request(`/incidents/${id}/notes`, { method: "POST", body: { text } });
