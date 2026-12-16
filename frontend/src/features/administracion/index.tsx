import { Pencil, RefreshCw, Trash2, UserPlus, Users, X } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiFetch, setApiToken, type UserRole } from "../../lib/api";

type ManagedUser = {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
};

function isManagedUser(value: unknown): value is ManagedUser {
  if (!value || typeof value !== "object") return false;
  const user = value as Partial<ManagedUser>;
  return (
    typeof user.id === "string" &&
    typeof user.username === "string" &&
    typeof user.displayName === "string" &&
    (typeof user.email === "string" || user.email === null) &&
    (user.role === "parroco" || user.role === "administrador" || user.role === "secretaria") &&
    typeof user.active === "boolean" &&
    typeof user.createdAt === "string" &&
    (user.updatedAt === undefined || typeof user.updatedAt === "string")
  );
}

const roleLabels: Record<UserRole, string> = {
  parroco: "Párroco",
  administrador: "Administrador",
  secretaria: "Secretaría",
};

function getErrorMessage(result: unknown, fallback: string) {
  return result && typeof result === "object" && "error" in result
    ? String(result.error)
    : fallback;
}

function getResponseError(response: Response, result: unknown, fallback: string) {
  if (response.status === 404) {
    return "La API publicada todavía no tiene esta ruta. Despliega la versión actualizada del backend.";
  }
  return getErrorMessage(result, fallback);
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("es-HN", { dateStyle: "short", timeStyle: "short" });
}

function isParishPriestSession(
  value: unknown,
): value is { token: string; user: { role: "parroco" } } {
  return (
    !!value &&
    typeof value === "object" &&
    "token" in value &&
    typeof value.token === "string" &&
    value.token.length > 0 &&
    "user" in value &&
    !!value.user &&
    typeof value.user === "object" &&
    "role" in value.user &&
    value.user.role === "parroco"
  );
}

export default function Administration() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [removingUserId, setRemovingUserId] = useState("");
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [needsAuthorization, setNeedsAuthorization] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [removalError, setRemovalError] = useState("");
  const [formError, setFormError] = useState("");
  const [authorizationError, setAuthorizationError] = useState("");
  const [success, setSuccess] = useState("");
  const [authorizationUsername, setAuthorizationUsername] = useState("");
  const [authorizationPassword, setAuthorizationPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("secretaria");
  const [active, setActive] = useState(true);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    setLoadError("");
    try {
      const response = await apiFetch("/usuarios");
      const result: unknown = await response.json();
      if (response.status === 401) {
        setNeedsAuthorization(true);
        setUsers([]);
        return;
      }
      if (!response.ok) {
        throw new Error(getResponseError(response, result, "No se pudieron cargar usuarios."));
      }
      if (
        !result ||
        typeof result !== "object" ||
        !("users" in result) ||
        !Array.isArray(result.users) ||
        !result.users.every(isManagedUser)
      ) {
        throw new Error("El servidor devolvió una lista de usuarios no válida.");
      }
      setNeedsAuthorization(false);
      setUsers(result.users);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudieron cargar usuarios.");
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const resetForm = () => {
    setEditingUser(null);
    setUsername("");
    setDisplayName("");
    setEmail("");
    setPassword("");
    setRole("secretaria");
    setActive(true);
    setFormError("");
  };

  const editUser = (user: ManagedUser) => {
    setEditingUser(user);
    setUsername(user.username);
    setDisplayName(user.displayName);
    setEmail(user.email ?? "");
    setPassword("");
    setRole(user.role);
    setActive(user.active);
    setFormError("");
    setSuccess("");
  };

  const authorize = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthorizationError("");
    setAuthorizing(true);

    try {
      const response = await apiFetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: authorizationUsername,
          password: authorizationPassword,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          getResponseError(response, result, "No se pudo autorizar la administración."),
        );
      }
      if (!isParishPriestSession(result)) {
        throw new Error("La cuenta debe tener rol de párroco.");
      }

      setApiToken(result.token);
      setAuthorizationUsername("");
      setAuthorizationPassword("");
      await loadUsers();
    } catch (error) {
      setAuthorizationError(
        error instanceof Error ? error.message : "No se pudo autorizar la administración.",
      );
    } finally {
      setAuthorizing(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setSuccess("");

    setSubmitting(true);
    try {
      const body = editingUser
        ? { username, displayName, email, role, active, ...(password ? { password } : {}) }
        : { username, displayName, email, password, role };
      const response = await apiFetch(
        editingUser ? `/usuarios/${encodeURIComponent(editingUser.id)}` : "/usuarios",
        {
          method: editingUser ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          getResponseError(
            response,
            result,
            editingUser ? "No se pudo actualizar el usuario." : "No se pudo crear el usuario.",
          ),
        );
      }

      const savedUsername = username.trim();
      setSuccess(
        editingUser
          ? `La cuenta "${savedUsername}" se actualizó correctamente.`
          : `La cuenta "${savedUsername}" se creó correctamente.`,
      );
      resetForm();
      await loadUsers();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : editingUser
            ? "No se pudo actualizar el usuario."
            : "No se pudo crear el usuario.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const deactivateUser = async (user: ManagedUser) => {
    const confirmed = window.confirm(
      `¿Desactivar la cuenta "${user.username}"? Ya no podrá iniciar sesión. Su historial se conservará.`,
    );
    if (!confirmed) return;

    setRemovingUserId(user.id);
    setRemovalError("");
    setSuccess("");
    try {
      const response = await apiFetch(`/usuarios/${encodeURIComponent(user.id)}`, {
        method: "DELETE",
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getResponseError(response, result, "No se pudo desactivar el usuario."));
      }

      if (editingUser?.id === user.id) resetForm();
      setSuccess(`La cuenta "${user.username}" fue desactivada.`);
      await loadUsers();
    } catch (error) {
      setRemovalError(error instanceof Error ? error.message : "No se pudo desactivar el usuario.");
    } finally {
      setRemovingUserId("");
    }
  };

  return (
    <section className="min-h-full bg-white px-5 py-6 text-[#002B5C] sm:px-10 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#0F5CA9]">
          Administración
        </p>
        <h1 className="mt-1 text-3xl font-bold">Usuarios</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Crea cuentas, consulta sus datos y actualiza sus permisos o estado. Las cuentas
          desactivadas no pueden iniciar sesión; su historial se conserva para auditoría. Las
          contraseñas se protegen con un hash seguro y nunca se muestran en el listado.
        </p>

        {needsAuthorization && (
          <form
            onSubmit={authorize}
            className="mt-6 max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <h2 className="font-bold">Autorizar administración</h2>
            <p className="mt-2 text-sm text-slate-600">
              Ingresa una cuenta de párroco para consultar y gestionar usuarios.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-600">
                Nombre de usuario
                <input
                  required
                  autoComplete="username"
                  value={authorizationUsername}
                  onChange={(event) => setAuthorizationUsername(event.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                />
              </label>
              <label className="text-xs font-bold text-slate-600">
                Contraseña
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={authorizationPassword}
                  onChange={(event) => setAuthorizationPassword(event.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                />
              </label>
            </div>
            {authorizationError && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {authorizationError}
              </p>
            )}
            <button
              type="submit"
              disabled={authorizing}
              className="mt-5 rounded-lg bg-[#0F5CA9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#002B5C] disabled:cursor-wait disabled:opacity-60"
            >
              {authorizing ? "Verificando..." : "Continuar"}
            </button>
          </form>
        )}

        {!needsAuthorization && (
          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <form
              onSubmit={submit}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="mb-5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {editingUser ? (
                    <Pencil size={19} className="text-[#0F5CA9]" />
                  ) : (
                    <UserPlus size={19} className="text-[#0F5CA9]" />
                  )}
                  <h2 className="font-bold">
                    {editingUser ? "Actualizar usuario" : "Crear usuario"}
                  </h2>
                </div>
                {editingUser && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <X size={15} />
                    Cancelar
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-bold text-slate-600">
                  Nombre de usuario
                  <input
                    required
                    minLength={3}
                    maxLength={80}
                    pattern="[A-Za-z0-9._-]+"
                    autoComplete="off"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                    placeholder="ej. maria.gomez"
                  />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Nombre completo
                  <input
                    required
                    maxLength={180}
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                    autoComplete="name"
                  />
                </label>
                <label className="text-xs font-bold text-slate-600 sm:col-span-2">
                  Correo electrónico <span className="font-normal">(opcional)</span>
                  <input
                    type="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                    autoComplete="email"
                  />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  {editingUser ? "Nueva contraseña (opcional)" : "Contraseña temporal"}
                  <input
                    required={!editingUser}
                    type="password"
                    minLength={password || !editingUser ? 12 : undefined}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                  />
                  <span className="mt-1 block font-normal">
                    {editingUser
                      ? "Déjala vacía para conservar la contraseña actual."
                      : "Mínimo 12 caracteres."}
                  </span>
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Rol
                  <select
                    value={role}
                    onChange={(event) => setRole(event.target.value as UserRole)}
                    className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800"
                  >
                    {Object.entries(roleLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {editingUser && (
                  <label className="text-xs font-bold text-slate-600 sm:col-span-2">
                    Estado de la cuenta
                    <select
                      value={active ? "true" : "false"}
                      onChange={(event) => setActive(event.target.value === "true")}
                      className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800"
                    >
                      <option value="true">Activa</option>
                      <option value="false">Inactiva</option>
                    </select>
                  </label>
                )}
              </div>

              {formError && (
                <p
                  className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
                  role="alert"
                >
                  {formError}
                </p>
              )}
              {success && (
                <p
                  className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                  role="status"
                >
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0F5CA9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#002B5C] disabled:cursor-wait disabled:opacity-60"
              >
                {editingUser ? <Pencil size={16} /> : <UserPlus size={16} />}
                {submitting
                  ? editingUser
                    ? "Actualizando..."
                    : "Creando..."
                  : editingUser
                    ? "Guardar cambios"
                    : "Crear cuenta"}
              </button>
            </form>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-2">
                  <Users size={18} className="text-[#0F5CA9]" />
                  <h2 className="font-bold">Cuentas registradas</h2>
                  <span className="text-xs text-slate-500">{users.length}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadUsers()}
                  disabled={loadingUsers}
                  className="rounded-full p-2 text-[#0F5CA9] hover:bg-blue-50 disabled:opacity-50"
                  aria-label="Actualizar usuarios"
                >
                  <RefreshCw size={16} className={loadingUsers ? "animate-spin" : ""} />
                </button>
              </div>
              {removalError && (
                <p
                  className="mx-5 mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
                  role="alert"
                >
                  {removalError}
                </p>
              )}
              {loadError ? (
                <div className="p-5">
                  <p className="text-sm text-red-700" role="alert">
                    {loadError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadUsers()}
                    className="mt-3 text-sm font-semibold text-[#0F5CA9] underline"
                  >
                    Reintentar
                  </button>
                </div>
              ) : loadingUsers ? (
                <p className="p-5 text-sm text-slate-500" role="status">
                  Cargando usuarios...
                </p>
              ) : users.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No hay usuarios registrados.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[690px] text-left text-sm">
                    <thead className="bg-[#f7faff] text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Nombre</th>
                        <th className="px-4 py-3">Usuario</th>
                        <th className="px-4 py-3">Rol</th>
                        <th className="px-4 py-3">Estado</th>
                        <th className="px-4 py-3">Fechas</th>
                        <th className="px-4 py-3">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.id} className="border-t border-slate-100">
                          <td className="px-4 py-3">
                            <p className="font-semibold">{user.displayName}</p>
                            {user.email && <p className="text-xs text-slate-500">{user.email}</p>}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{user.username}</td>
                          <td className="px-4 py-3 text-slate-600">{roleLabels[user.role]}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                user.active
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {user.active ? "Activa" : "Inactiva"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            <p>Creada: {formatDate(user.createdAt)}</p>
                            <p>Actualizada: {user.updatedAt ? formatDate(user.updatedAt) : "—"}</p>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => editUser(user)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#0F5CA9] hover:bg-blue-50"
                              aria-label={`Editar ${user.username}`}
                            >
                              <Pencil size={14} />
                              Editar
                            </button>
                            {user.active && (
                              <button
                                type="button"
                                onClick={() => void deactivateUser(user)}
                                disabled={removingUserId === user.id}
                                className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-wait disabled:opacity-50"
                                aria-label={`Desactivar ${user.username}`}
                              >
                                <Trash2 size={14} />
                                {removingUserId === user.id ? "Desactivando..." : "Desactivar"}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </section>
  );
}
