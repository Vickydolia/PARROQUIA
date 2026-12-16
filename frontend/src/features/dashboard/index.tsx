import { Baby, BookOpen, Church, Cross, HeartHandshake, TrendingUp, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getAppEvents, subscribeToAppEvents, type AppEvent } from "../../lib/events";
import { apiFetch } from "../../lib/api";

const chartMonths = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

function getEventYear(value: string) {
  return new Date(value).getFullYear();
}

function formatRecordCount(count: number) {
  return `${count} ${count === 1 ? "registro" : "registros"}`;
}

type DashboardProps = {
  onNavigate: (view: string) => void;
};

const cards = [
  {
    label: "Feligreses registrados",
    value: "1,250",
    icon: Users,
    view: "feligreses",
    tone: "dark",
  },
  {
    label: "Registros sacramentales",
    value: "846",
    icon: BookOpen,
    view: "registros-sacramentales",
    tone: "gold",
  },
  {
    label: "Bautismos",
    value: "328",
    icon: Baby,
    view: "bautismo",
    tone: "mid",
  },
  {
    label: "Primeras comuniones",
    value: "214",
    icon: Church,
    view: "primera-comunion",
    tone: "mid",
  },
  {
    label: "Confirmaciones",
    value: "187",
    icon: Cross,
    view: "confirmacion",
    tone: "gold",
  },
  {
    label: "Matrimonios",
    value: "117",
    icon: HeartHandshake,
    view: "matrimonio",
    tone: "dark",
  },
] as const;

const cardClasses = {
  dark: "bg-[#002B5C] text-white",
  mid: "bg-[#416F98] text-white",
  gold: "bg-[#F2E3BC] text-[#002B5C]",
};

function Dashboard({ onNavigate }: DashboardProps) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [events, setEvents] = useState<AppEvent[]>(() => getAppEvents());
  const [totalFeligreses, setTotalFeligreses] = useState<number | null>(null);
  const [totalesSacramentos, setTotalesSacramentos] = useState<{
    bautismo: number;
    comunion: number;
    confirmacion: number;
    matrimonio: number;
  } | null>(null);
  const [errorFeligreses, setErrorFeligreses] = useState(false);
  const [errorSacramentos, setErrorSacramentos] = useState(false);

  useEffect(
    () =>
      subscribeToAppEvents(
        () => setEvents(getAppEvents()),
        (message) => console.error(message),
      ),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const cargarTotales = async () => {
      try {
        const respuesta = await apiFetch("/feligreses");
        if (!respuesta.ok) throw new Error("No se pudo obtener el total de feligreses.");
        const datos: unknown = await respuesta.json();
        if (
          !datos ||
          typeof datos !== "object" ||
          !("feligreses" in datos) ||
          !Array.isArray(datos.feligreses)
        ) {
          throw new Error("El servidor devolvió una lista de feligreses no válida.");
        }
        if (!cancelled) setTotalFeligreses(datos.feligreses.length);
      } catch (error) {
        console.error("Error al cargar total de feligreses:", error);
        if (!cancelled) setErrorFeligreses(true);
      }

      try {
        const respuesta = await apiFetch("/sacramentos/totales");
        if (!respuesta.ok) throw new Error("No se pudieron obtener los totales de sacramentos.");
        const datos: unknown = await respuesta.json();
        if (
          !datos ||
          typeof datos !== "object" ||
          !("bautismo" in datos) ||
          !("comunion" in datos) ||
          !("confirmacion" in datos) ||
          !("matrimonio" in datos) ||
          typeof datos.bautismo !== "number" ||
          typeof datos.comunion !== "number" ||
          typeof datos.confirmacion !== "number" ||
          typeof datos.matrimonio !== "number"
        ) {
          throw new Error("El servidor devolvió totales de sacramentos no válidos.");
        }
        if (!cancelled) {
          setTotalesSacramentos({
            bautismo: datos.bautismo,
            comunion: datos.comunion,
            confirmacion: datos.confirmacion,
            matrimonio: datos.matrimonio,
          });
        }
      } catch (error) {
        console.error("Error al cargar totales de sacramentos:", error);
        if (!cancelled) setErrorSacramentos(true);
      }
    };

    void cargarTotales();
    return () => {
      cancelled = true;
    };
  }, []);

  const registeredEvents = useMemo(
    () => events.filter((event) => event.category === "record"),
    [events],
  );
  const yearOptions = useMemo(
    () =>
      [
        ...new Set([
          ...Array.from({ length: 5 }, (_, index) => currentYear - 4 + index),
          ...registeredEvents.map((event) => getEventYear(event.occurredAt)),
        ]),
      ].sort((left, right) => left - right),
    [currentYear, registeredEvents],
  );
  const monthlyCounts = useMemo(
    () =>
      chartMonths.map((label, month) => ({
        label,
        count: registeredEvents.filter((event) => {
          const date = new Date(event.occurredAt);
          return date.getFullYear() === year && date.getMonth() === month;
        }).length,
      })),
    [registeredEvents, year],
  );
  const chartMax = Math.max(1, ...monthlyCounts.map(({ count }) => count));
  const chartPoints = monthlyCounts.map(({ label, count }, index) => ({
    label,
    count,
    x: 25 + (830 / (monthlyCounts.length - 1)) * index,
    y: 160 - (count / chartMax) * 125,
  }));
  const linePath = chartPoints.map(({ x, y }, index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
  const areaPath = `${linePath} L855 180 L25 180 Z`;

  return (
    <section className="mx-auto w-full max-w-[1180px] px-4 py-7 sm:px-7">
      <div className="mb-7">
        <h1 className="text-[25px] font-bold leading-tight text-[#002B5C]">
          ¡Bienvenido al sistema!
        </h1>
        <p className="mt-1 text-[13px] text-slate-500">Resumen general de la gestión parroquial</p>
      </div>

      {(errorFeligreses || errorSacramentos) && (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          No se pudieron cargar algunas métricas desde la base de datos. Los indicadores afectados
          aparecen como “—”.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          const value =
            card.label === "Feligreses registrados"
              ? (totalFeligreses?.toLocaleString("es-HN") ?? "—")
              : !totalesSacramentos
                ? "—"
                : card.label === "Registros sacramentales"
                  ? (
                      totalesSacramentos.bautismo +
                      totalesSacramentos.comunion +
                      totalesSacramentos.confirmacion +
                      totalesSacramentos.matrimonio
                    ).toLocaleString("es-HN")
                  : card.label === "Bautismos"
                    ? totalesSacramentos.bautismo.toLocaleString("es-HN")
                    : card.label === "Primeras comuniones"
                      ? totalesSacramentos.comunion.toLocaleString("es-HN")
                      : card.label === "Confirmaciones"
                        ? totalesSacramentos.confirmacion.toLocaleString("es-HN")
                        : totalesSacramentos.matrimonio.toLocaleString("es-HN");
          return (
            <article
              key={card.label}
              className={`overflow-hidden rounded-[22px] shadow-sm ${cardClasses[card.tone]}`}
            >
              <div className="flex min-h-[112px] items-center gap-5 px-6 py-4">
                <div
                  className={`flex size-16 shrink-0 items-center justify-center rounded-full ${
                    card.tone === "gold"
                      ? "bg-white/55 text-[#DCA123]"
                      : "bg-white/12 text-[#FEEB75]"
                  }`}
                >
                  <Icon size={39} strokeWidth={1.45} />
                </div>
                <div>
                  <strong className="block text-[29px] leading-none">{value}</strong>
                  <span className="mt-2 block text-[13px] font-semibold">{card.label}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(card.view)}
                className={`flex w-full items-center justify-center gap-2 border-t px-4 py-2.5 text-[12px] font-semibold transition hover:bg-white/10 ${
                  card.tone === "gold"
                    ? "border-[#D1C195] text-[#002B5C]"
                    : "border-white/30 text-white"
                }`}
              >
                {card.label === "Feligreses registrados"
                  ? "Ver listado"
                  : card.label === "Registros sacramentales"
                    ? "Ver registros"
                    : "Registrar"}
                <span aria-hidden="true">→</span>
              </button>
            </article>
          );
        })}
      </div>

      <article className="mt-8 overflow-hidden rounded-[24px] border border-[#C9D7E3] bg-white shadow-sm">
        <div className="flex flex-col gap-3 bg-gradient-to-r from-[#002B5C] via-[#0F5CA9] to-[#4FA3E3] px-6 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <TrendingUp size={28} strokeWidth={1.6} />
            <h2 className="text-[17px] font-bold">Registros por mes</h2>
          </div>
          <div className="flex gap-1 text-[11px] font-semibold">
            {yearOptions.map((option) => (
              <span key={option}>
                <button
                  type="button"
                  aria-pressed={year === option}
                  onClick={() => setYear(option)}
                  className={`rounded-full px-3 py-1 ${
                    year === option ? "bg-[#FEEB75] text-[#002B5C]" : "bg-white/15"
                  }`}
                >
                  {option}
                </button>
              </span>
            ))}
          </div>
        </div>
        <div className="relative h-[255px] px-5 pb-5 pt-7 sm:px-9">
          <div className="absolute inset-x-9 top-7 bottom-12 flex flex-col justify-between text-[10px] text-slate-400">
            {[100, 75, 50, 25, 0].map((percentage) => (
              <div key={percentage} className="flex items-center gap-3">
                <span className="w-5 text-right">{Math.round((chartMax * percentage) / 100)}</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            ))}
          </div>
          <svg
            viewBox="0 0 900 190"
            className="absolute inset-x-11 bottom-9 h-[185px] w-[calc(100%-5.5rem)] overflow-visible"
            aria-label="Gráfica de registros mensuales"
            role="img"
          >
            <defs>
              <linearGradient id="dashboard-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#4FA3E3" stopOpacity=".28" />
                <stop offset="100%" stopColor="#4FA3E3" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill="url(#dashboard-area)" />
            <path
              d={linePath}
              fill="none"
              stroke="#0F5CA9"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="4"
            />
            {chartPoints.map(({ label, count, x, y }) => (
              <circle key={label} cx={x} cy={y} fill="#0F5CA9" r="4">
                <title>{`${label}: ${formatRecordCount(count)}`}</title>
              </circle>
            ))}
          </svg>
          <div className="absolute inset-x-12 bottom-3 flex justify-between text-[10px] font-semibold text-slate-500">
            {chartMonths
              .filter((_, index) => index % 2 === 0 || index === chartMonths.length - 1)
              .map((month) => (
                <span key={month}>{month}</span>
              ))}
          </div>
        </div>
        <p className="px-6 pb-4 text-center text-[11px] text-slate-500">
          {monthlyCounts.reduce((sum, item) => sum + item.count, 0)} registros capturados en {year}{" "}
          en este navegador
        </p>
      </article>
    </section>
  );
}

export default Dashboard;
