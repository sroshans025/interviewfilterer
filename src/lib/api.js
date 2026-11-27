// Thin JSON API client with consistent error objects.
export class ApiError extends Error {
  constructor(message, { status = 0, code = "network_error", details = null } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, { method = "GET", body, headers = {}, signal } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      body,
      signal,
      headers: { Accept: "application/json", ...headers },
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Can't reach the server. Check your connection and try again.");
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* non-JSON body */
  }
  if (response.status === 401 && data?.code === "auth_required") {
    window.location.assign(`/login?next=${encodeURIComponent("/app" + window.location.hash)}&error=session`);
  }
  if (!response.ok) {
    throw new ApiError(data?.error || `Request failed (HTTP ${response.status}).`, {
      status: response.status,
      code: data?.code || `http_${response.status}`,
      details: data,
    });
  }
  return data;
}

const jsonBody = (payload) => ({ body: JSON.stringify(payload), headers: { "Content-Type": "application/json" } });
const adminHeaders = (token) => (token ? { "X-Admin-Token": token } : {});

export const api = {
  config: () => request("/api/config"),
  me: () => request("/api/me"),
  logout: () => request("/auth/logout", { method: "POST" }),
  metrics: () => request("/api/metrics"),
  runs: ({ page = 1, perPage = 10, model = "", drift = false } = {}) => {
    const q = new URLSearchParams({ page: String(page), per_page: String(perPage) });
    if (model) q.set("model", model);
    if (drift) q.set("drift", "1");
    return request(`/api/runs?${q}`);
  },
  run: (id) => request(`/api/runs/${encodeURIComponent(id)}`),
  process: (formData, signal) => request("/api/process", { method: "POST", body: formData, signal }),
  recalibrate: (token) => request("/api/retrain", { method: "POST", headers: adminHeaders(token) }),
  clearRuns: (token) => request("/api/runs", { method: "DELETE", headers: adminHeaders(token) }),
  pushToAts: (payload) => request("/api/webhook", { method: "POST", ...jsonBody(payload) }),
};
