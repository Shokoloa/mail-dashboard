const BASE_URL = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      // Required by the backend on every state-changing request (CSRF guard).
      "X-Requested-With": "mail-dashboard",
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith("/api/auth/")) window.dispatchEvent(new Event("auth:expired"));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  return data;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

export const api = {
  me: () => request("/auth/me"),
  login: (username, password) => request("/auth/login", json("POST", { username, password })),
  logout: () => request("/auth/logout", { method: "POST" }),

  stats: () => request("/stats"),
  listEmails: ({ folder = "inbox", q = "", pageToken } = {}) => {
    const params = new URLSearchParams({ folder });
    if (q) params.set("q", q);
    if (pageToken) params.set("pageToken", pageToken);
    return request(`/emails?${params}`);
  },
  getEmail: (id) => request(`/emails/${id}`),
  getThread: (id) => request(`/emails/${id}/thread`),
  patchEmail: (id, patch) => request(`/emails/${id}`, json("PATCH", patch)),
  deleteEmail: (id) => request(`/emails/${id}`, { method: "DELETE" }),
  send: (body) => request("/emails/send", json("POST", body)),
  reply: (id, body) => request(`/emails/${id}/reply`, json("POST", body)),
  attachmentUrl: (id, partId) => `${BASE_URL}/emails/${id}/attachments/${partId}`,
};