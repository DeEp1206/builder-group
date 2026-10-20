const BASE = "/api";

function readableError(data, fallback) {
  if (!data) return fallback;
  if (typeof data === "string") return data;
  if (data.detail) return data.detail;
  return Object.entries(data)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(" ") : v}`)
    .join(" | ");
}

export async function api(path, { method = "GET", body } = {}) {
  const token = localStorage.getItem("access");
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && token) {
    localStorage.clear();
    window.location.href = "/login";
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(readableError(data, res.statusText));
  return data;
}

export async function registerAccount(account) {
  return api("/auth/register/", { method: "POST", body: account });
}

export async function login(username, password) {
  const tokens = await api("/auth/token/", { method: "POST", body: { username, password } });
  localStorage.setItem("access", tokens.access);
  return api("/me/");
}
