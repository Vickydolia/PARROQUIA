import { Download, FileSpreadsheet, Filter, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { recordEvent, type AppEvent } from "../../lib/events";
import { apiFetch } from "../../lib/api";

type Granularity = "day" | "month" | "year";
type Bucket = { key: string; label: string; count: number };

const REPORT_YEAR_START = 2026;
const REPORT_YEAR_HORIZON = 50;

const monthNames = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat("es-HN", { month: "short" })
    .format(new Date(2026, index, 1))
    .replace(".", ""),
);

function getLocalDateParts(value: string) {
  const date = new Date(value);
  return {
    year: date.getFullYear(),
    month: date.getMonth(),
    day: date.getDate(),
  };
}

function buildBuckets(
  events: AppEvent[],
  granularity: Granularity,
  year: number,
  month: number,
): Bucket[] {
  if (granularity === "day") {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const count = events.filter((event) => {
        const parts = getLocalDateParts(event.occurredAt);
        return parts.year === year && parts.month === month && parts.day === day;
      }).length;
      return { key, label: String(day), count };
    });
  }

  if (granularity === "month") {
    return monthNames.map((label, monthIndex) => ({
      key: `${year}-${String(monthIndex + 1).padStart(2, "0")}`,
      label,
      count: events.filter((event) => {
        const parts = getLocalDateParts(event.occurredAt);
        return parts.year === year && parts.month === monthIndex;
      }).length,
    }));
  }

  const eventYears = events.map((event) => getLocalDateParts(event.occurredAt).year);
  const firstYear = eventYears.length ? Math.min(year, ...eventYears) : year - 4;
  return Array.from({ length: Math.max(1, year - firstYear + 1) }, (_, index) => {
    const bucketYear = firstYear + index;
    return {
      key: String(bucketYear),
      label: String(bucketYear),
      count: events.filter((event) => getLocalDateParts(event.occurredAt).year === bucketYear)
        .length,
    };
  });
}

function filterEventsForPeriod(
  events: AppEvent[],
  granularity: Granularity,
  year: number,
  month: number,
): AppEvent[] {
  return events.filter((event) => {
    const parts = getLocalDateParts(event.occurredAt);
    if (granularity === "day") return parts.year === year && parts.month === month;
    if (granularity === "month") return parts.year === year;
    return parts.year <= year;
  });
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("es-HN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatRecordDate(value: string) {
  return new Intl.DateTimeFormat("es-HN", { dateStyle: "short" }).format(new Date(value));
}

function periodName(granularity: Granularity) {
  if (granularity === "day") return "Por día";
  if (granularity === "month") return "Por mes";
  return "Por año";
}

function formatRecordCount(count: number) {
  return `${count} ${count === 1 ? "registro" : "registros"}`;
}

function getCategoryLabel(event: AppEvent) {
  if (event.module === "Feligreses") return "Feligrés";
  if (event.module.startsWith("Sacramentos")) return event.module.replace("Sacramentos · ", "");
  if (event.module === "Solicitudes") return "Solicitud";
  return event.module;
}

export default function Reports() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [granularity, setGranularity] = useState<Granularity>("month");
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(now.getMonth());
  const [selectedBucket, setSelectedBucket] = useState("");
  const [moduleFilter, setModuleFilter] = useState("Todos");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadRecords() {
      try {
        const response = await apiFetch("/reportes/registros?limit=20000");
        const result: unknown = await response.json();
        if (!response.ok) {
          throw new Error(
            result &&
              typeof result === "object" &&
              "error" in result &&
              typeof result.error === "string"
              ? result.error
              : "No se pudieron cargar los registros.",
          );
        }
        if (
          !result ||
          typeof result !== "object" ||
          !("events" in result) ||
          !Array.isArray(result.events) ||
          !result.events.every(
            (event) =>
              event &&
              typeof event === "object" &&
              "id" in event &&
              typeof event.id === "string" &&
              "occurredAt" in event &&
              typeof event.occurredAt === "string" &&
              "module" in event &&
              typeof event.module === "string" &&
              "action" in event &&
              typeof event.action === "string" &&
              "actor" in event &&
              typeof event.actor === "string",
          )
        ) {
          throw new Error("La API devolvió registros con un formato no válido.");
        }
        if (!cancelled) setEvents(result.events as AppEvent[]);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : "No se pudieron cargar los registros.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadRecords();
    return () => {
      cancelled = true;
    };
  }, []);

  const registrationEvents = useMemo(
    () => events.filter((event) => event.category === "record"),
    [events],
  );
  const chartEvents = useMemo(
    () =>
      registrationEvents.filter(
        (event) => moduleFilter === "Todos" || event.module === moduleFilter,
      ),
    [moduleFilter, registrationEvents],
  );
  const buckets = useMemo(
    () => buildBuckets(chartEvents, granularity, year, month),
    [chartEvents, granularity, month, year],
  );
  const selectedPeriodEvents = useMemo(
    () => filterEventsForPeriod(chartEvents, granularity, year, month),
    [chartEvents, granularity, month, year],
  );
  const modules = useMemo(
    () => [...new Set(registrationEvents.map((event) => event.module))].sort(),
    [registrationEvents],
  );
  const years = useMemo(() => {
    const lastYear = Math.max(currentYear, REPORT_YEAR_START) + REPORT_YEAR_HORIZON;
    const availableYears = Array.from(
      { length: lastYear - REPORT_YEAR_START + 1 },
      (_, index) => REPORT_YEAR_START + index,
    );
    return [
      ...new Set([
        ...availableYears,
        ...registrationEvents.map((event) => getLocalDateParts(event.occurredAt).year),
      ]),
    ].sort((left, right) => left - right);
  }, [currentYear, registrationEvents]);
  useEffect(() => {
    if (!loading && years.length > 0 && !years.includes(year)) {
      setYear(years[0]);
    }
  }, [loading, year, years]);
  const visibleEvents = useMemo(
    () =>
      selectedPeriodEvents
        .filter((event) => moduleFilter === "Todos" || event.module === moduleFilter)
        .filter((event) => {
          if (!selectedBucket) return true;
          const parts = getLocalDateParts(event.occurredAt);
          if (granularity === "day") {
            return (
              `${parts.year}-${String(parts.month + 1).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}` ===
              selectedBucket
            );
          }
          if (granularity === "month") {
            return `${parts.year}-${String(parts.month + 1).padStart(2, "0")}` === selectedBucket;
          }
          return String(parts.year) === selectedBucket;
        })
        .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt)),
    [granularity, moduleFilter, selectedBucket, selectedPeriodEvents],
  );
  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const peak = buckets.reduce<Bucket | null>(
    (best, bucket) => (bucket.count > 0 && (!best || bucket.count > best.count) ? bucket : best),
    null,
  );
  const maxCount = Math.max(1, ...buckets.map((bucket) => bucket.count));

  async function exportWorkbook() {
    setExporting(true);
    setExportError("");
    try {
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Sistema de Gestión Parroquial";
      workbook.created = new Date();

      const summary = workbook.addWorksheet("Resumen", {
        views: [{ state: "frozen", ySplit: 5 }],
      });
      summary.columns = [
        { header: "Periodo", key: "period", width: 22 },
        { header: "Registros", key: "count", width: 16 },
        { header: "Frecuencia", key: "visual", width: 36 },
      ];
      summary.mergeCells("A1:C1");
      summary.getCell("A1").value = "REGISTRO POR MES · RESUMEN";
      summary.getCell("A1").font = { bold: true, size: 18, color: { argb: "FFFFFFFF" } };
      summary.getCell("A1").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF002B5C" },
      };
      summary.getCell("A1").alignment = { vertical: "middle" };
      summary.getRow(1).height = 34;
      summary.mergeCells("A2:C2");
      summary.getCell("A2").value =
        `Vista: ${periodName(granularity)} · Generado: ${formatDateTime(new Date().toISOString())}`;
      summary.getCell("A2").font = { italic: true, color: { argb: "FF526477" } };
      summary.mergeCells("A3:C3");
      summary.getCell("A3").value =
        `Fuente: base de datos parroquial · Total en el periodo: ${total}`;
      summary.getCell("A3").font = { color: { argb: "FF526477" } };
      summary.addRow([]);
      summary.addRow(["Periodo", "Registros", "Frecuencia"]);
      const header = summary.getRow(5);
      header.font = { bold: true, color: { argb: "FFFFFFFF" } };
      header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F5CA9" } };
      header.alignment = { vertical: "middle" };
      for (const bucket of buckets) {
        const bar = bucket.count ? "■".repeat(Math.min(25, bucket.count)) : "—";
        const row = summary.addRow([bucket.label, bucket.count, bar]);
        row.getCell(2).numFmt = "#,##0";
        row.getCell(3).font = { color: { argb: "FF0F5CA9" } };
        if (row.number % 2 === 0) {
          row.eachCell((cell) => {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F6FB" } };
          });
        }
      }
      summary.autoFilter = { from: "A5", to: `C${summary.rowCount}` };

      const detail = workbook.addWorksheet("Detalle de registros", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      detail.columns = [
        { header: "Fecha y hora", key: "date", width: 23 },
        { header: "Módulo", key: "module", width: 24 },
        { header: "Tipo de registro", key: "category", width: 24 },
        { header: "Acción", key: "action", width: 25 },
        { header: "Registrado por", key: "actor", width: 28 },
      ];
      detail.addRows(
        visibleEvents.map((event) => ({
          date: formatRecordDate(event.occurredAt),
          module: event.module,
          category: getCategoryLabel(event),
          action: event.action,
          actor: event.actor || "Usuario desconocido",
        })),
      );
      detail.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      detail.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F5CA9" } };
      detail.autoFilter = { from: "A1", to: `E${Math.max(1, detail.rowCount)}` };
      detail.eachRow((row, rowNumber) => {
        if (rowNumber > 1 && rowNumber % 2 === 0) {
          row.eachCell((cell) => {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F6FB" } };
          });
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([new Uint8Array(buffer)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `registro-parroquial-${granularity}-${year}${granularity === "day" ? `-${String(month + 1).padStart(2, "0")}` : ""}.xlsx`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      recordEvent("activity", "Reportes", "Reporte Excel descargado");
    } catch (error) {
      console.error("No se pudo generar el reporte Excel:", error);
      setExportError(
        error instanceof Error ? error.message : "No se pudo generar el archivo Excel.",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="min-h-full bg-white px-5 py-6 text-[#002B5C] sm:px-10 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#0F5CA9]">
              Reportes
            </p>
            <h1 className="mt-1 text-3xl font-bold">Registro por mes</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Explora feligreses y sacramentos registrados en la base de datos por días, meses y
              años.
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportWorkbook()}
            className="inline-flex items-center gap-2 rounded-full bg-[#0F5CA9] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#002B5C] disabled:cursor-wait disabled:opacity-60"
          >
            <Download size={17} /> {exporting ? "Preparando Excel..." : "Descargar Excel"}
          </button>
        </div>

        <div className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-[#f7faff] p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
          <label className="text-xs font-bold text-slate-600">
            Agrupar registros
            <select
              value={granularity}
              onChange={(event) => {
                setGranularity(event.target.value as Granularity);
                setSelectedBucket("");
              }}
              className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700"
            >
              <option value="day">Por día</option>
              <option value="month">Por mes</option>
              <option value="year">Por año</option>
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Año
            <select
              value={year}
              onChange={(event) => {
                setYear(Number(event.target.value));
                setSelectedBucket("");
              }}
              className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700"
            >
              {years.map((yearOption) => (
                <option key={yearOption} value={yearOption}>
                  {yearOption}
                </option>
              ))}
            </select>
          </label>
          {granularity === "day" ? (
            <label className="text-xs font-bold text-slate-600">
              Mes
              <select
                value={month}
                onChange={(event) => {
                  setMonth(Number(event.target.value));
                  setSelectedBucket("");
                }}
                className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700"
              >
                {monthNames.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="flex h-10 items-center text-xs text-slate-500">
              {granularity === "month" ? `Los 12 meses de ${year}` : "Histórico disponible"}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setYear(now.getFullYear());
              setMonth(now.getMonth());
              setSelectedBucket("");
            }}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#0F5CA9] px-4 text-xs font-bold text-[#0F5CA9] hover:bg-white"
          >
            <Filter size={15} /> Periodo actual
          </button>
        </div>

        {loadError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {loadError}
          </p>
        )}
        {exportError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {exportError}
          </p>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <article className="rounded-2xl bg-[#002B5C] p-5 text-white shadow-sm">
            <p className="text-xs font-semibold text-white/75">Registros en el periodo</p>
            <p className="mt-2 text-3xl font-bold">{total.toLocaleString("es-HN")}</p>
            <p className="mt-1 text-xs text-white/75">{periodName(granularity)}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Periodo con más registros</p>
            <p className="mt-2 text-2xl font-bold text-[#0F5CA9]">{peak?.label ?? "—"}</p>
            <p className="mt-1 text-xs text-slate-500">{formatRecordCount(peak?.count ?? 0)}</p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Módulos con registros</p>
            <p className="mt-2 text-3xl font-bold text-[#0F5CA9]">{modules.length}</p>
            <p className="mt-1 text-xs text-slate-500">Módulos con registros</p>
          </article>
        </div>

        <article className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#002B5C] via-[#0F5CA9] to-[#4FA3E3] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <TrendingUp size={23} />
              <div>
                <h2 className="font-bold">
                  Registros{" "}
                  {granularity === "day"
                    ? "por día"
                    : granularity === "month"
                      ? "por mes"
                      : "por año"}
                </h2>
                <p className="text-xs text-white/75">
                  Selecciona una barra para consultar su detalle
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{year}</span>
          </header>
          <div className="p-5">
            <div className="relative flex h-64 items-end gap-1 border-b border-l border-slate-200 px-2 pb-7 pt-3 sm:gap-2">
              {[0, 25, 50, 75, 100].map((line) => (
                <span
                  key={line}
                  className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-slate-100"
                  style={{ bottom: `${28 + (line / 100) * 78}%` }}
                />
              ))}
              {buckets.map((bucket, index) => {
                const isLabelled =
                  granularity !== "day" || index % 5 === 0 || index === buckets.length - 1;
                const selected = selectedBucket === bucket.key;
                return (
                  <button
                    key={bucket.key}
                    type="button"
                    title={`${bucket.label}: ${formatRecordCount(bucket.count)}`}
                    aria-label={`${bucket.label}: ${formatRecordCount(bucket.count)}. Mostrar detalle`}
                    aria-pressed={selected}
                    onClick={() => setSelectedBucket(selected ? "" : bucket.key)}
                    className="group relative z-10 flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2 outline-none"
                  >
                    <span
                      className={`w-full max-w-9 rounded-t-md transition-colors ${selected ? "bg-[#DCA123]" : "bg-[#4FA3E3] group-hover:bg-[#0F5CA9]"}`}
                      style={{
                        height: `${bucket.count === 0 ? 2 : Math.max(5, (bucket.count / maxCount) * 75)}%`,
                      }}
                    />
                    {isLabelled && (
                      <span className="absolute -bottom-6 text-[9px] font-semibold text-slate-500">
                        {bucket.label}
                      </span>
                    )}
                  </button>
                );
              })}
              {loading ? (
                <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
                  Cargando registros desde la base de datos…
                </p>
              ) : total === 0 ? (
                <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
                  Aún no hay registros capturados para este periodo.
                </p>
              ) : null}
            </div>
            <div className="mt-3 flex items-center justify-center gap-2 text-xs text-slate-500">
              <FileSpreadsheet size={15} className="text-[#0F5CA9]" />
              Datos basados en los registros de feligreses y sacramentos guardados en PostgreSQL.
            </div>
          </div>
        </article>

        <article className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h2 className="text-lg font-bold">Detalle de registros</h2>
              <p className="mt-1 text-xs text-slate-500">
                {visibleEvents.length} eventos de registro en la selección
              </p>
            </div>
            <label className="text-xs font-semibold text-slate-600">
              Módulo
              <select
                value={moduleFilter}
                onChange={(event) => setModuleFilter(event.target.value)}
                className="ml-2 h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                <option>Todos</option>
                {modules.map((moduleName) => (
                  <option key={moduleName}>{moduleName}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-[#f7faff] text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Módulo</th>
                  <th className="px-5 py-3">Registro</th>
                  <th className="px-5 py-3">Acción</th>
                  <th className="px-5 py-3">Registrado por</th>
                </tr>
              </thead>
              <tbody>
                {visibleEvents.slice(0, 50).map((event) => (
                  <tr key={event.id} className="border-t border-slate-100 hover:bg-[#f7faff]">
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatRecordDate(event.occurredAt)}
                    </td>
                    <td className="px-5 py-3 font-semibold">{event.module}</td>
                    <td className="px-5 py-3 text-slate-600">{getCategoryLabel(event)}</td>
                    <td className="px-5 py-3 text-slate-600">{event.action}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {event.actor || "Usuario desconocido"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleEvents.length === 0 && (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                No hay registros en esta selección.
              </p>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
