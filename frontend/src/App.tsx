import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import AppShell from "./components/layout/AppShell";
import ModalSystem, { type ModalKind } from "./components/modals/ModalSystem";
import Administration from "./features/administracion";
import Certificate from "./features/certificados/Certificate";
import ChangePassword from "./features/cuenta/ChangePassword";
import Dashboard from "./features/dashboard";
import Feligreses from "./features/feligreses";
import Logs from "./features/logs";
import Reports from "./features/reportes";
import SacramentForm from "./features/sacramentos/SacramentForm";
import Calendar from "./features/solicitudes";
import { API_URL, setApiToken, type AuthUser } from "./lib/api";
import { recordEvent } from "./lib/events";

type View =
  | "login"
  | "dashboard"
  | "feligreses-list"
  | "feligreses-profile"
  | "feligreses-edit"
  | "feligreses-new"
  | "sacramento-bautismo"
  | "sacramento-comunion"
  | "sacramento-confirmacion"
  | "sacramento-matrimonio"
  | "solicitudes"
  | "reportes"
  | "logs"
  | "administracion"
  | "cambiar-contrasena"
  | "certificado-bautismo"
  | "certificado-comunion"
  | "certificado-confirmacion"
  | "certificado-matrimonio";

const demoStates: { kind: Exclude<ModalKind, null>; label: string }[] = [
  { kind: "offline", label: "Sin conexión" },
  { kind: "permissions", label: "Sin permisos" },
  { kind: "success", label: "Registro guardado" },
  { kind: "inactivity", label: "Sesión inactiva" },
  { kind: "logout", label: "Cerrar sesión" },
  { kind: "delete", label: "Eliminar registro" },
  { kind: "loading", label: "Pantalla de carga" },
  { kind: "loadError", label: "Error al cargar" },
  { kind: "connectionLost", label: "Pérdida de conexión" },
  { kind: "loginError", label: "Error de inicio" },
  { kind: "recordError", label: "Error de registro" },
];

type AuthSession = {
  token: string;
  user: AuthUser;
};

function isAuthSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== "object" || !("user" in value) || !("token" in value)) {
    return false;
  }
  const { user, token } = value;
  return (
    typeof token === "string" &&
    !!user &&
    typeof user === "object" &&
    "id" in user &&
    "parishId" in user &&
    "username" in user &&
    "displayName" in user &&
    "email" in user &&
    "role" in user &&
    typeof user.id === "string" &&
    typeof user.parishId === "string" &&
    typeof user.username === "string" &&
    typeof user.displayName === "string" &&
    (typeof user.email === "string" || user.email === null) &&
    (user.role === "administrador" || user.role === "operador" || user.role === "consulta")
  );
}

function Login({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const [showPassword, setShowPassword] = useState(false);
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError("");

    if (
      import.meta.env.DEV &&
      user.trim().toUpperCase() === "PARROQUIA" &&
      password === "PARROQUIA"
    ) {
      onLogin({
        token: "",
        user: {
          id: "local-parroquia-admin",
          parishId: "local-parroquia",
          username: "PARROQUIA",
          displayName: "Administrador Parroquial",
          email: null,
          role: "administrador",
        },
      });
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: user, password }),
      });
      if (response.status === 404) {
        throw new Error(
          "El backend de Render aún no tiene el inicio de sesión con usuarios. Despliega la versión actualizada de la API.",
        );
      }
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          result && typeof result === "object" && "error" in result
            ? String(result.error)
            : "No se pudo iniciar sesión.";
        throw new Error(message);
      }
      if (!isAuthSession(result)) {
        throw new Error("El servidor devolvió una respuesta de sesión no válida.");
      }
      onLogin(result);
    } catch (error) {
      setLoginError(
        error instanceof TypeError
          ? `No se pudo conectar con la API (${API_URL}). En desarrollo, inicia el backend con “pnpm backend:dev” y configura backend/.env.`
          : error instanceof Error
            ? error.message
            : "No se pudo conectar con el servidor.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#eef3fb] p-4 sm:p-8">
      <div className="login-card grid w-full max-w-[1040px] overflow-hidden bg-[#f7f9fd] shadow-2xl md:grid-cols-[1.08fr_1fr]">
        <section className="login-brand relative flex min-h-[390px] flex-col items-center justify-center overflow-hidden bg-[#002B5C] px-10 py-12 text-center text-white md:min-h-[630px]">
          <img
            src={`${import.meta.env.BASE_URL}assets/parish-logo.png`}
            alt="Parroquia San Juan Bautista"
            className="relative z-10 h-[300px] w-auto object-contain md:h-[365px]"
          />
          <h1 className="relative z-10 mt-5 text-3xl font-bold leading-tight">
            Sistema de Gestión
            <br />
            Parroquial
          </h1>
        </section>
        <section className="flex items-center px-7 py-12 sm:px-14 md:px-16">
          <form onSubmit={submit} className="w-full">
            <h2 className="text-4xl font-extrabold text-[#002B5C]">Bienvenido</h2>
            <p className="mt-2 text-sm text-slate-600">Ingresa tus credenciales</p>
            <label
              className="mt-10 block text-sm font-semibold text-slate-700"
              htmlFor="login-user"
            >
              Usuario
            </label>
            <input
              id="login-user"
              value={user}
              onChange={(event) => setUser(event.target.value)}
              className="mt-2 h-12 w-full rounded-xl border-0 bg-[#c8d5e3] px-4 text-[#002B5C] outline-none ring-[#0F5CA9] focus:ring-2"
              autoComplete="username"
            />
            <label
              className="mt-6 block text-sm font-semibold text-slate-700"
              htmlFor="login-password"
            >
              Contraseña
            </label>
            <div className="relative mt-2">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-12 w-full rounded-xl border-0 bg-[#c8d5e3] px-4 pr-12 text-[#002B5C] outline-none ring-[#0F5CA9] focus:ring-2"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((show) => !show)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#002B5C]"
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="mt-10 h-12 w-full rounded-xl bg-[#e6ad32] text-sm font-bold text-[#1e293b] shadow-sm transition hover:bg-[#DCA123] disabled:cursor-wait disabled:opacity-70"
            >
              {submitting ? "Verificando..." : "Iniciar Sesión"}
            </button>
            {loginError && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {loginError}
              </p>
            )}
          </form>
        </section>
      </div>
    </main>
  );
}

export default function App() {
  const [view, setView] = useState<View>("login");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [countdown, setCountdown] = useState(39);
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const authenticated = currentUser !== null;

  const resetInactivity = useCallback(() => {
    if (!authenticated) return;
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(() => {
      setCountdown(39);
      setModal("inactivity");
    }, 90_000);
  }, [authenticated]);

  useEffect(() => {
    const toggleDemo = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.key.toLowerCase() === "d") {
        event.preventDefault();
        setDemoOpen((open) => !open);
      } else if (event.key === "Escape") {
        setDemoOpen(false);
        if (modal !== "loading") setModal(null);
      }
    };
    window.addEventListener("keydown", toggleDemo);
    return () => window.removeEventListener("keydown", toggleDemo);
  }, [modal]);

  useEffect(() => {
    if (!authenticated) return;
    const activity = () => {
      if (modal !== "inactivity") resetInactivity();
    };
    const events = ["mousedown", "keydown", "touchstart"];
    events.forEach((event) => window.addEventListener(event, activity));
    resetInactivity();
    return () => {
      events.forEach((event) => window.removeEventListener(event, activity));
      if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    };
  }, [authenticated, modal, resetInactivity]);

  useEffect(() => {
    if (modal !== "inactivity") return;
    const timer = window.setInterval(() => {
      setCountdown((value) => {
        if (value <= 1) {
          window.clearInterval(timer);
          setModal(null);
          setApiToken(null);
          setCurrentUser(null);
          setView("login");
          return 39;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [modal]);

  useEffect(() => {
    const lost = () => {
      if (authenticated) setModal("connectionLost");
    };
    window.addEventListener("offline", lost);
    return () => window.removeEventListener("offline", lost);
  }, [authenticated]);

  useEffect(
    () => () => {
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    },
    [],
  );

  const closeModal = () => {
      setModal(null);
      resetInactivity();

      if (view === "feligreses-edit") {
        setView("feligreses-list");
      }
  };

  const navigate = (requested: string) => {
    if (!navigator.onLine) {
      setModal("offline");
      return;
    }
    if (requested === "configuracion") {
      setModal("permissions");
      return;
    }
    if (requested === "administracion" && currentUser?.role !== "administrador") {
      setModal("permissions");
      return;
    }
    if (requested === "agenda") {
      window.open(
        "https://calendar.google.com/calendar/u/0/r",
        "parroquia-google-calendar",
        "popup=yes,width=1200,height=850,resizable=yes",
      );
      return;
    }
    const normalized: Record<string, View> = {
      feligreses: "feligreses-list",
      bautismo: "sacramento-bautismo",
      "primera-comunion": "sacramento-comunion",
      confirmacion: "sacramento-confirmacion",
      matrimonio: "sacramento-matrimonio",
    };
    const nextView = normalized[requested] ?? (requested as View);
    setView(nextView);
    const viewLabels: Record<string, string> = {
      dashboard: "Inicio",
      "feligreses-list": "Feligreses",
      "feligreses-profile": "Perfil de feligrés",
      "feligreses-edit": "Edición de feligrés",
      "feligreses-new": "Nuevo feligrés",
      bautismo: "Bautismo",
      "primera-comunion": "Primera Comunión",
      confirmacion: "Confirmación",
      matrimonio: "Matrimonio",
      "sacramento-bautismo": "Bautismo",
      "sacramento-comunion": "Primera Comunión",
      "sacramento-confirmacion": "Confirmación",
      "sacramento-matrimonio": "Matrimonio",
      solicitudes: "Solicitudes",
      reportes: "Registro por mes",
      logs: "Eventos",
      administracion: "Administración de usuarios",
    };
    recordEvent("activity", "Navegación", `Acceso al módulo: ${viewLabels[nextView] ?? nextView}`);
  };

  const saveRecord = () => {
    if (!navigator.onLine) {
      setModal("offline");
      return;
    }
    setModal("loading");
    pendingTimer.current = setTimeout(() => setModal("success"), 1150);
  };

  const startLogin = (session: AuthSession) => {
    setApiToken(session.token);
    setModal("loading");
    pendingTimer.current = setTimeout(() => {
      setModal(null);
      setCurrentUser(session.user);
      setView("dashboard");
      recordEvent("activity", "Autenticación", "Inicio de sesión");
    }, 1200);
  };

  const logout = () => {
    if (authenticated) recordEvent("activity", "Autenticación", "Cierre de sesión");
    setApiToken(null);
    setCurrentUser(null);
    setModal(null);
    setDemoOpen(false);
    setView("login");
  };

  const confirmModal = () => {
    if (modal === "logout" || modal === "inactivity") logout();
    else closeModal();
  };

  const renderView = () => {
    if (view === "dashboard") return <Dashboard onNavigate={navigate} />;
    if (view.startsWith("feligreses-")) {
      return (
        <Feligreses
          mode={view.replace("feligreses-", "") as "list" | "profile" | "edit" | "new"}
          onNavigate={navigate}
          onSaved={saveRecord}
          onDelete={() => setModal("delete")}
          onOpenCertificate={(kind) => setView(`certificado-${kind}` as View)}
        />
      );
    }
    if (view.startsWith("sacramento-")) {
      return (
        <SacramentForm
          kind={
            view.replace("sacramento-", "") as
              | "bautismo"
              | "comunion"
              | "confirmacion"
              | "matrimonio"
          }
          onCancel={() => setView("dashboard")}
          onSaved={saveRecord}
        />
      );
    }
    if (view === "solicitudes") {
      return <Calendar onSaved={saveRecord} onDelete={() => undefined} />;
    }
    if (view === "reportes") return <Reports />;
    if (view === "logs") return <Logs />;
    if (view === "administracion") return <Administration />;
    if (view === "cambiar-contrasena") {
      return <ChangePassword onCancel={() => setView("dashboard")} />;
    }
    return <Dashboard onNavigate={navigate} />;
  };

  if (view.startsWith("certificado-")) {
    return (
      <Certificate
        kind={
          view.replace("certificado-", "") as
            | "bautismo"
            | "comunion"
            | "confirmacion"
            | "matrimonio"
        }
        onBack={() => setView("feligreses-profile")}
      />
    );
  }

  return (
    <>
      {!currentUser ? (
        <Login onLogin={startLogin} />
      ) : (
        <AppShell
          activeView={view}
          user={currentUser}
          onNavigate={navigate}
          onChangePassword={() => navigate("cambiar-contrasena")}
          onLogout={() => setModal("logout")}
        >
          {renderView()}
        </AppShell>
      )}

      <ModalSystem
        kind={modal}
        countdown={countdown}
        onClose={closeModal}
        onConfirm={confirmModal}
        onRetry={() => {
          if (navigator.onLine) closeModal();
          else setModal("offline");
        }}
      />

      {demoOpen && (
        <aside className="fixed bottom-5 right-5 z-[120] w-[280px] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#002B5C]">Estados de demo</h2>
              <p className="text-[10px] text-slate-500">Ctrl + Alt + D</p>
            </div>
            <button
              onClick={() => setDemoOpen(false)}
              className="rounded-full bg-slate-100 p-1.5"
              aria-label="Cerrar panel de demo"
            >
              <X size={15} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {demoStates.map((state) => (
              <button
                key={state.kind}
                onClick={() => {
                  setDemoOpen(false);
                  setModal(state.kind);
                }}
                className="rounded-lg border border-slate-200 px-2 py-2 text-left text-[11px] font-semibold text-[#002B5C] hover:border-[#0F5CA9] hover:bg-blue-50"
              >
                {state.label}
              </button>
            ))}
          </div>
        </aside>
      )}
    </>
  );
}
