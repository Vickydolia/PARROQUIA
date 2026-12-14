import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  LogOut,
  Plus,
  RefreshCw,
} from "lucide-react";
import { API_URL } from "../../lib/api";

type GoogleCalendar = {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole: string;
};

type GoogleEvent = {
  id: string;
  summary?: string;
  description?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
};

type EventForm = {
  id?: string;
  summary: string;
  description: string;
  start: string;
  end: string;
  allDay: boolean;
};

type AgendaProps = {
  onConnect: () => void;
};

const weekDays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function localDateTimeValue(value: Date) {
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}

function dateValue(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function addDays(value: Date, count: number) {
  const result = new Date(value);
  result.setDate(result.getDate() + count);
  return result;
}

function getEventDate(event: GoogleEvent) {
  return new Date(event.start.dateTime ?? `${event.start.date}T00:00:00`);
}

function eventDateLabel(event: GoogleEvent) {
  if (event.start.date) return "Todo el día";
  return new Intl.DateTimeFormat("es-HN", { hour: "numeric", minute: "2-digit" }).format(
    getEventDate(event),
  );
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || "No se pudo completar la solicitud.");
  }
  return result as T;
}

export default function Agenda({ onConnect }: AgendaProps) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [calendars, setCalendars] = useState<GoogleCalendar[]>([]);
  const [calendarId, setCalendarId] = useState("primary");
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [events, setEvents] = useState<GoogleEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<EventForm | null>(null);
  const [saving, setSaving] = useState(false);

  const loadCalendars = useCallback(async () => {
    const result = await requestJson<{ calendars: GoogleCalendar[] }>("/google-calendar/calendars");
    const writableCalendars = result.calendars.filter(
      (calendar) => calendar.accessRole === "owner" || calendar.accessRole === "writer",
    );
    setCalendars(writableCalendars);
    setCalendarId((current) =>
      writableCalendars.some((calendar) => calendar.id === current)
        ? current
        : (writableCalendars.find((calendar) => calendar.primary)?.id ??
          writableCalendars[0]?.id ??
          "primary"),
    );
  }, []);

  const loadEvents = useCallback(async () => {
    const from = new Date(month.getFullYear(), month.getMonth(), 1).toISOString();
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 1).toISOString();
    const query = new URLSearchParams({ calendarId, timeMin: from, timeMax: to });
    const result = await requestJson<{ events: GoogleEvent[] }>(
      `/google-calendar/events?${query.toString()}`,
    );
    setEvents(result.events);
  }, [calendarId, month]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const callbackStatus = url.searchParams.get("googleCalendar");
    if (callbackStatus) {
      if (callbackStatus === "connected") {
        setNotice("Cuenta de Google conectada.");
      } else {
        setError(
          "No se pudo conectar la cuenta de Google. Revisa la configuración e inténtalo de nuevo.",
        );
      }
      url.searchParams.delete("googleCalendar");
      window.history.replaceState({}, "", url);
    }

    let active = true;
    requestJson<{ connected: boolean; email?: string }>("/google-calendar/session")
      .then(async (result) => {
        if (!active) return;
        setConnected(result.connected);
        setEmail(result.email ?? "");
        if (result.connected) {
          try {
            await loadCalendars();
          } catch (calendarError) {
            if (active) setError((calendarError as Error).message);
          }
        }
      })
      .catch((loadError: Error) => {
        if (active) {
          setConnected(false);
          setError(loadError.message);
        }
      });

    return () => {
      active = false;
    };
  }, [loadCalendars]);

  useEffect(() => {
    if (!connected) return;
    let active = true;
    setLoading(true);
    setError("");
    loadEvents()
      .catch((loadError: Error) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [connected, loadEvents]);

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const startOffset = (first.getDay() + 6) % 7;
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - startOffset);
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      return date;
    });
  }, [month]);

  const eventsForDay = (date: Date) =>
    events
      .filter((event) => {
        const eventDate = getEventDate(event);
        return (
          eventDate.getFullYear() === date.getFullYear() &&
          eventDate.getMonth() === date.getMonth() &&
          eventDate.getDate() === date.getDate()
        );
      })
      .sort((a, b) => getEventDate(a).getTime() - getEventDate(b).getTime());

  const startNewEvent = (date: Date) => {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 10);
    const end = new Date(start);
    end.setHours(end.getHours() + 1);
    setForm({
      summary: "",
      description: "",
      start: localDateTimeValue(start),
      end: localDateTimeValue(end),
      allDay: false,
    });
  };

  const editEvent = (event: GoogleEvent) => {
    const start = getEventDate(event);
    const allDay = Boolean(event.start.date);
    const end = allDay
      ? addDays(new Date(`${event.end.date}T00:00:00`), -1)
      : new Date(event.end.dateTime ?? `${event.end.date}T11:00:00`);
    setForm({
      id: event.id,
      summary: event.summary ?? "",
      description: event.description ?? "",
      start: allDay ? dateValue(start) : localDateTimeValue(start),
      end: allDay ? dateValue(end) : localDateTimeValue(end),
      allDay,
    });
  };

  const saveEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    try {
      const payload = form.allDay
        ? {
            summary: form.summary,
            description: form.description,
            start: { date: form.start },
            end: { date: dateValue(addDays(new Date(`${form.end}T00:00:00`), 1)) },
          }
        : {
            summary: form.summary,
            description: form.description,
            start: { dateTime: new Date(form.start).toISOString() },
            end: { dateTime: new Date(form.end).toISOString() },
          };
      await requestJson(
        form.id
          ? `/google-calendar/events/${encodeURIComponent(form.id)}?calendarId=${encodeURIComponent(calendarId)}`
          : `/google-calendar/events?calendarId=${encodeURIComponent(calendarId)}`,
        {
          method: form.id ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      setForm(null);
      setNotice(form.id ? "Evento actualizado." : "Evento creado.");
      await loadEvents();
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const disconnect = async () => {
    try {
      await requestJson("/google-calendar/disconnect", { method: "POST" });
      setConnected(false);
      setCalendars([]);
      setEvents([]);
      setEmail("");
      setNotice("Se cerró la conexión de Google en este navegador.");
      setError("");
    } catch (disconnectError) {
      setError((disconnectError as Error).message);
    }
  };

  if (connected === null) {
    return (
      <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">
        Comprobando conexión con Google...
      </div>
    );
  }

  if (!connected) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl bg-white p-7 shadow-sm sm:p-10">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#0F5CA9]">
          <CalendarDays size={28} />
        </div>
        <h2 className="mt-5 text-2xl font-bold text-[#002B5C]">Agenda de Google</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Conecta tu cuenta de Google para ver tus calendarios y crear o editar eventos desde aquí.
          La conexión queda guardada en este navegador y la Agenda usa la cuenta Google conectada.
        </p>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{notice}</p>}
        <button
          onClick={onConnect}
          className="mt-6 rounded-xl bg-[#0F5CA9] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#002B5C]"
        >
          Conectar con Google
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-col justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-[#002B5C]">Agenda</h2>
          <p className="mt-1 text-sm text-slate-500">Conectada como {email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Calendario de Google"
            value={calendarId}
            onChange={(event) => setCalendarId(event.target.value)}
            className="max-w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {calendars.map((calendar) => (
              <option key={calendar.id} value={calendar.id}>
                {calendar.summary}
                {calendar.primary ? " (principal)" : ""}
              </option>
            ))}
          </select>
          <button
            onClick={() => startNewEvent(new Date())}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F5CA9] px-3 py-2 text-sm font-semibold text-white hover:bg-[#002B5C]"
          >
            <Plus size={16} /> Crear evento
          </button>
          <button
            onClick={disconnect}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <LogOut size={16} /> Desconectar
          </button>
        </div>
      </header>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-800">
          <Check size={16} /> {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-5">
          <div className="flex items-center gap-3">
            <h3 className="min-w-40 text-lg font-bold capitalize text-[#002B5C]">
              {new Intl.DateTimeFormat("es-HN", { month: "long", year: "numeric" }).format(month)}
            </h3>
            <button
              onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hoy
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Mes anterior"
            >
              <ArrowLeft size={17} />
            </button>
            <button
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Mes siguiente"
            >
              <ArrowRight size={17} />
            </button>
            <button
              onClick={() => void loadEvents()}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Actualizar eventos"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
          {weekDays.map((day) => (
            <div key={day} className="py-2 text-center text-xs font-semibold text-slate-500">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const dayEvents = eventsForDay(day);
            const inMonth = day.getMonth() === month.getMonth();
            const today = day.toDateString() === new Date().toDateString();
            return (
              <div
                key={day.toISOString()}
                className={`min-h-24 border-b border-r border-slate-100 p-1.5 sm:min-h-32 sm:p-2 ${
                  inMonth ? "bg-white" : "bg-slate-50/60"
                }`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                      today
                        ? "bg-[#0F5CA9] font-bold text-white"
                        : inMonth
                          ? "text-slate-700"
                          : "text-slate-400"
                    }`}
                  >
                    {day.getDate()}
                  </span>
                  <button
                    onClick={() => startNewEvent(day)}
                    className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-[#0F5CA9]"
                    aria-label={`Crear evento el ${day.toLocaleDateString("es-HN")}`}
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <div className="space-y-1">
                  {dayEvents.slice(0, 3).map((event) => (
                    <button
                      key={event.id}
                      onClick={() => editEvent(event)}
                      title={`${eventDateLabel(event)} ${event.summary ?? "Evento"}`}
                      className="block w-full truncate rounded bg-blue-50 px-1.5 py-1 text-left text-[10px] font-medium text-[#0F5CA9] hover:bg-blue-100 sm:text-xs"
                    >
                      <span className="hidden sm:inline">{eventDateLabel(event)} </span>
                      {event.summary || "(Sin título)"}
                    </button>
                  ))}
                  {dayEvents.length > 3 && (
                    <p className="px-1 text-[10px] text-slate-500">+{dayEvents.length - 3} más</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {loading && (
          <p className="border-t border-slate-100 p-3 text-center text-xs text-slate-500">
            Cargando eventos...
          </p>
        )}
      </div>

      {form && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4">
          <form
            onSubmit={saveEvent}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#002B5C]">
                {form.id ? "Editar evento" : "Crear evento"}
              </h3>
              <button
                type="button"
                onClick={() => setForm(null)}
                className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
              >
                Cerrar
              </button>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              Título
              <input
                required
                maxLength={255}
                value={form.summary}
                onChange={(event) => setForm({ ...form, summary: event.target.value })}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal outline-none focus:border-[#0F5CA9]"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Descripción
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 font-normal outline-none focus:border-[#0F5CA9]"
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.allDay}
                onChange={(event) => {
                  const allDay = event.target.checked;
                  setForm({
                    ...form,
                    allDay,
                    start: allDay ? form.start.slice(0, 10) : `${form.start.slice(0, 10)}T10:00`,
                    end: allDay ? form.end.slice(0, 10) : `${form.end.slice(0, 10)}T11:00`,
                  });
                }}
              />
              Evento de todo el día
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-700">
                <span className="flex items-center gap-1">
                  <Clock3 size={14} /> Inicio
                </span>
                <input
                  required
                  type={form.allDay ? "date" : "datetime-local"}
                  value={form.start}
                  onChange={(event) => setForm({ ...form, start: event.target.value })}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal outline-none focus:border-[#0F5CA9]"
                />
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                <span className="flex items-center gap-1">
                  <Clock3 size={14} /> Fin
                </span>
                <input
                  required
                  type={form.allDay ? "date" : "datetime-local"}
                  value={form.end}
                  onChange={(event) => setForm({ ...form, end: event.target.value })}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-2 text-sm font-normal outline-none focus:border-[#0F5CA9]"
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#0F5CA9] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? "Guardando..." : form.id ? "Guardar cambios" : "Crear evento"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
