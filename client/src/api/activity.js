import { request } from "./client.js";

export const listActivity = (limit = 100) => request(`/activity?limit=${limit}`);
