const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";
const API_KEY = import.meta.env.VITE_DASHBOARD_API_KEY;

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": API_KEY,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  listEmails: (pageToken) => request(`/api/emails${pageToken ? `?pageToken=${pageToken}` : ""}`),
  getEmail: (id) => request(`/api/emails/${id}`),
  deleteEmail: (id) => request(`/api/emails/${id}`, { method: "DELETE" }),
  reply: (id, body) => request(`/api/emails/${id}/reply`, { method: "POST", body: JSON.stringify(body) }),
};