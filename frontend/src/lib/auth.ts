import { API_URL, type AuthUser } from "./api";

export type { AuthUser } from "./api";

export type AuthSession = {
  token: string;
  user: AuthUser;
};

const STORAGE_KEY = "parroquia_auth_session";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAuthUser(value: unknown): value is AuthUser {
  if (!isRecord(value)) return false;
  const user = value;

  return (
    typeof user.id === "string" &&
    typeof user.parishId === "string" &&
    typeof user.username === "string" &&
    typeof user.displayName === "string" &&
    (typeof user.email === "string" || user.email === null) &&
    (user.role === "parroco" ||
      user.role === "administrador" ||
      user.role === "secretaria")
  );
}

export function getStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !isRecord(parsed) ||
      typeof parsed.token !== "string" ||
      !isAuthUser(parsed.user)
    ) {
      return null;
    }
    return { token: parsed.token, user: parsed.user };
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
  username: string,
  password: string,
): Promise<AuthSession> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username, password }),
  });

  const data: unknown = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error =
      isRecord(data) && typeof data.error === "string"
        ? data.error
        : "Usuario o contraseña incorrectos.";
    throw new Error(error);
  }

  if (
    !isRecord(data) ||
    typeof data.token !== "string" ||
    !isAuthUser(data.user)
  ) {
    throw new Error("La respuesta del servidor no contiene una sesión válida.");
  }

  const session: AuthSession = {
    token: data.token,
    user: data.user,
  };

  saveSession(session);
  return session;
}

export async function fetchCurrentUser(token: string): Promise<AuthUser | null> {
  const response = await fetch(`${API_URL}/auth/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401) return null;
  if (!response.ok) {
    throw new Error(`No se pudo validar la sesión (HTTP ${response.status}).`);
  }
  const data: unknown = await response.json();
  if (!isRecord(data) || !isAuthUser(data.user)) {
    throw new Error("La respuesta del servidor no contiene un usuario válido.");
  }
  return data.user;
}