export const API_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "/api" : "https://parroquia-backend-okg5.onrender.com")
).replace(/\/+$/, "");

export type UserRole = "parroco" | "administrador" | "secretaria";

export type AuthUser = {
  id: string;
  parishId: string;
  username: string;
  displayName: string;
  email: string | null;
  role: UserRole;
};

let sessionToken: string | null = null;

export function setApiToken(token: string | null) {
  sessionToken = token;
}

export function apiFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (sessionToken) headers.set("Authorization", `Bearer ${sessionToken}`);
  return fetch(`${API_URL}${path}`, { ...init, headers });
}
