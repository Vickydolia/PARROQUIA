import { API_URL } from "./api";

export type UserRole = "administrador" | "operador" | "consulta";

export type AuthUser = {
  id: number;
  parroquia_id: number;
  parroquia_nombre?: string;
  nombre_usuario: string;
  nombre_visible: string;
  correo?: string | null;
  rol: UserRole;
};

export type AuthSession = {
  token: string;
  usuario: AuthUser;
};

const STORAGE_KEY = "parroquia_auth_session";

export function getStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.usuario?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export async function loginRequest(
  nombre_usuario: string,
  contrasena: string
): Promise<AuthSession> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ nombre_usuario, contrasena }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Usuario o contraseña incorrectos.");
  }

  const session: AuthSession = {
    token: data.token,
    usuario: data.usuario,
  };

  saveSession(session);
  return session;
}

export async function fetchCurrentUser(token: string): Promise<AuthUser | null> {
  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) return null;
    const data = await response.json();
    return (data.usuario as AuthUser) ?? null;
  } catch {
    return null;
  }
}