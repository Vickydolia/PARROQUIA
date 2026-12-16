import { Activity, CalendarDays, RefreshCw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  getAppEvents,
  refreshAppEvents,
  subscribeToAppEvents,
  type AppEvent,
  type EventCategory,
} from "../../lib/events";

const categoryLabels: Record<EventCategory, string> = {
  activity: "Actividad",
  field: "Campo",
  record: "Registro",
};

const categoryCounts: Record<EventCategory, string> = {
  activity: "Actividades",
  field: "Campos editados",
  record: "Registros",
};

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("es-HN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function Events() {
  const [events, setEvents] = useState<AppEvent[]>(() => getAppEvents());
  const [category, setCategory] = useState("Todas");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [storageError, setStorageError] = useState("");

  useEffect(
    () =>
      subscribeToAppEvents(
        () => setEvents(getAppEvents()),
        (message) => setStorageError(message),
      ),
    [],
  );

  const filteredEvents = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es");
    return [...events]
      .filter((event) => category === "Todas" || event.category === category)
      .filter((event) => {
        const date = new Date(event.occurredAt);
        const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        return (!from || day >= from) && (!to || day <= to);
      })
      .filter(
        (event) =>
          !normalizedQuery ||
          [event.module, event.action, event.field ?? "", event.actor ?? ""]
            .join(" ")
            .toLocaleLowerCase("es")
            .includes(normalizedQuery),
      )
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt));
  }, [category, events, from, query, to]);

  const countByCategory = useMemo(
    () => ({
      activity: events.filter((event) => event.category === "activity").length,
      field: events.filter((event) => event.category === "field").length,
      record: events.filter((event) => event.category === "record").length,
    }),
    [events],
  );

  return (
    <section className="min-h-full bg-white px-5 py-6 text-[#002B5C] sm:px-10 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#0F5CA9]">
              Auditoría
            </p>
            <h1 className="mt-1 text-3xl font-bold">Eventos</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Consulta la actividad, los registros y los campos editados. Los valores personales de
              los campos no se guardan en este historial.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshAppEvents()}
            className="inline-flex items-center gap-2 rounded-full border border-[#0F5CA9] px-4 py-2.5 text-sm font-bold text-[#0F5CA9] hover:bg-blue-50"
          >
            <RefreshCw size={16} /> Actualizar
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {(["record", "field", "activity"] as const).map((kind) => (
            <article key={kind} className="rounded-2xl border border-slate-200 bg-[#f7faff] p-4">
              <p className="text-xs font-semibold text-slate-500">{categoryCounts[kind]}</p>
              <p className="mt-1 text-2xl font-bold">
                {countByCategory[kind].toLocaleString("es-HN")}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-[1fr_1.5fr_1fr_1fr] xl:items-end">
          <label className="text-xs font-bold text-slate-600">
            Tipo de evento
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700"
            >
              <option>Todas</option>
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Buscar por módulo, acción, usuario o campo
            <span className="relative mt-1.5 block">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ej. Bautismo, Campo editado"
                className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm font-normal"
              />
            </span>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Desde
            <span className="relative mt-1.5 block">
              <CalendarDays
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-2 text-sm font-normal"
              />
            </span>
          </label>
          <label className="text-xs font-bold text-slate-600">
            Hasta
            <span className="relative mt-1.5 block">
              <CalendarDays
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-2 text-sm font-normal"
              />
            </span>
          </label>
        </div>

        {storageError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {storageError}
          </p>
        )}

        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-[#0F5CA9]" />
              <h2 className="font-bold">Historial de eventos</h2>
            </div>
            <span className="text-xs text-slate-500">{filteredEvents.length} eventos</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-[#f7faff] text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Fecha y hora</th>
                  <th className="px-5 py-3">Tipo</th>
                  <th className="px-5 py-3">Módulo</th>
                  <th className="px-5 py-3">Acción</th>
                  <th className="px-5 py-3">Realizado por</th>
                  <th className="px-5 py-3">Campo</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.slice(0, 250).map((event) => (
                  <tr key={event.id} className="border-t border-slate-100 hover:bg-[#f7faff]">
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatDateTime(event.occurredAt)}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          event.category === "record"
                            ? "bg-emerald-100 text-emerald-700"
                            : event.category === "field"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {categoryLabels[event.category]}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-semibold">{event.module}</td>
                    <td className="px-5 py-3 text-slate-600">{event.action}</td>
                    <td className="px-5 py-3 text-slate-600">{event.actor || "Sin identificar"}</td>
                    <td className="px-5 py-3 text-slate-600">{event.field || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredEvents.length === 0 && (
              <p className="px-5 py-12 text-center text-sm text-slate-500">
                No hay eventos que coincidan con los filtros.
              </p>
            )}
            {filteredEvents.length > 250 && (
              <p className="border-t border-slate-100 px-5 py-3 text-center text-xs text-slate-500">
                Mostrando los 250 eventos más recientes de {filteredEvents.length}.
              </p>
            )}
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Los eventos se guardan en la base de datos y se conserva una copia local de hasta 1,000
          eventos para consulta y sincronización.
        </p>
      </div>
    </section>
  );
}
