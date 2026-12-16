import { useState, type ReactNode } from "react";
import {
  Award,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  Church,
  FileBarChart,
  History,
  Home,
  KeyRound,
  LogOut,
  Menu,
  Settings,
  Users,
  UserPlus,
  X,
} from "lucide-react";
import type { AuthUser } from "../../lib/auth";

type AppShellProps = {
  children: ReactNode;
  activeView: string;
  user?: AuthUser | null;
  onNavigate: (view: string) => void;
  onChangePassword: () => void;
  onLogout: () => void;
};

const navigation = [
  { id: "dashboard", label: "Inicio", icon: Home },
  { id: "feligreses-list", label: "Feligreses", icon: Users },
  { id: "parroquias", label: "Parroquias", icon: Church },
  { id: "solicitudes", label: "Solicitudes", icon: CalendarDays },
  { id: "certificados", label: "Certificados", icon: Award },
  { id: "agenda", label: "Agenda", icon: CalendarRange },
  { id: "reportes", label: "Registro por mes", icon: FileBarChart },
  { id: "logs", label: "Eventos", icon: History },
  { id: "administracion", label: "Administración", icon: UserPlus },
  { id: "configuracion", label: "Configuración", icon: Settings },
];

const sacraments = [
  ["sacramento-bautismo", "Bautismo"],
  ["sacramento-comunion", "Primera Comunión"],
  ["sacramento-confirmacion", "Confirmación"],
  ["sacramento-matrimonio", "Matrimonio"],
];

export default function AppShell({
  children,
  activeView,
  user,
  onNavigate,
  onChangePassword,
  onLogout,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sacramentsOpen, setSacramentsOpen] = useState(activeView.startsWith("sacramento"));
  const [accountOpen, setAccountOpen] = useState(false);

  const navigate = (view: string) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  const isNavActive = (id: string) => {
    if (id === "feligreses-list") return activeView.startsWith("feligreses");
    return activeView === id;
  };

  const displayName = user?.displayName || user?.username || "Administrador";
  const roleLabel = user?.role;
  const roleName =
    roleLabel === "parroco"
      ? "Párroco"
      : roleLabel === "administrador"
        ? "Administrador"
        : roleLabel === "secretaria"
          ? "Secretaría"
          : null;
  const visibleNavigation =
    roleLabel === "secretaria"
      ? navigation.filter(({ id }) => id === "certificados")
      : navigation.filter(({ id }) => {
          if (roleLabel === "administrador") {
            return id !== "administracion" && id !== "parroquias" && id !== "configuracion";
          }
          return true;
        });

  return (
    <div className="min-h-screen bg-[#f3f6fb] text-[#002B5C]">
      <button
        className="fixed left-4 top-4 z-50 rounded-lg bg-[#002B5C] p-2 text-white shadow-lg lg:hidden"
        onClick={() => setMobileOpen(true)}
        aria-label="Abrir menú"
      >
        <Menu size={22} />
      </button>

      {mobileOpen && (
        <button
          className="fixed inset-0 z-30 bg-black/45 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Cerrar menú"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[230px] flex-col overflow-y-auto bg-[#002B5C] px-4 pb-5 text-white transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <button
          className="absolute right-3 top-3 text-white/80 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Cerrar menú"
        >
          <X size={22} />
        </button>

        <img
          src={`${import.meta.env.BASE_URL}assets/parish-logo.png`}
          alt="Parroquia San Juan Bautista"
          className="mx-auto mt-7 h-36 w-auto object-contain"
        />

        <nav className="mt-5 space-y-1.5" aria-label="Navegación principal">
          {visibleNavigation
            .filter(({ id }) => id === "dashboard" || id === "feligreses-list")
            .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => navigate(id)}
                className={`sidebar-link ${isNavActive(id) ? "sidebar-link-active" : ""}`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            ))}

          {roleLabel !== "secretaria" && (
            <button
              onClick={() => setSacramentsOpen((open) => !open)}
              className={`sidebar-link ${
                activeView.startsWith("sacramento") ? "sidebar-link-active" : ""
              }`}
            >
              <BookOpen size={18} />
              <span className="flex-1 text-left">Sacramentos</span>
              <ChevronDown size={15} className={sacramentsOpen ? "rotate-180" : ""} />
            </button>
          )}

          {sacramentsOpen && roleLabel !== "secretaria" && (
            <div className="ml-7 space-y-1 border-l border-white/20 pl-3">
              {sacraments.map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => navigate(id)}
                  className={`block w-full rounded-md px-2 py-1.5 text-left text-xs transition ${
                    activeView === id
                      ? "bg-white/15 text-[#FEEB75]"
                      : "text-white/75 hover:bg-white/10"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {visibleNavigation
            .filter(({ id }) => id !== "dashboard" && id !== "feligreses-list")
            .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => navigate(id)}
                className={`sidebar-link ${isNavActive(id) ? "sidebar-link-active" : ""}`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            ))}
        </nav>

        <div className="mt-auto pt-8 text-center text-[10px] leading-relaxed text-white/50">
          Sistema de Gestión Parroquial
          <br />
          Trujillo, Colón
        </div>
      </aside>

      <div className="lg:pl-[230px]">
        <header className="sticky top-0 z-20 px-4 pt-4 sm:px-6 lg:px-9">
          <div className="gold-top flex h-[62px] items-center justify-between rounded-2xl bg-white px-5 shadow-sm sm:px-7">
            <h1 className="ml-10 text-sm font-bold text-[#002B5C] sm:ml-0 sm:text-base">
              Parroquia San Juan Bautista
            </h1>

            <div className="relative">
              <button
                onClick={() => setAccountOpen((open) => !open)}
                className="flex items-center gap-2 rounded-full px-2 py-1.5 text-xs font-semibold hover:bg-slate-50"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#002B5C] text-white">
                  <Users size={15} />
                </span>
                <span className="hidden sm:inline">{displayName}</span>
                <ChevronDown size={14} />
                <span className="h-2 w-2 rounded-sm bg-green-600" />
              </button>

              {accountOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                  {user && (
                    <div className="mb-1 border-b border-slate-100 px-3 py-1.5">
                      <p className="truncate text-xs font-bold text-[#002B5C]">
                        {displayName}
                      </p>
                      {roleName && (
                        <p className="text-[11px] text-slate-500">
                          Rol: {roleName}
                        </p>
                      )}
                    </div>
                  )}
                  <button
                    onClick={() => {
                      setAccountOpen(false);
                      onChangePassword();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold hover:bg-slate-100"
                  >
                    <KeyRound size={16} />
                    Cambiar contraseña
                  </button>
                  <button
                    onClick={() => {
                      setAccountOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold hover:bg-slate-100"
                  >
                    <LogOut size={16} />
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1380px] p-4 sm:p-6 lg:p-9">{children}</main>
      </div>
    </div>
  );
}