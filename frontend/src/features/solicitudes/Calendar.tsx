import { ChevronLeft, ChevronRight, Pencil, Plus, Printer, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { apiFetch } from "../../lib/api";
import { recordEvent, recordFieldChange } from "../../lib/events";
import "./calendar.css";

type IntentionKind = "novena" | "cumpleanos" | "otra";

type Intention = {
  serie_intencion_id: number;
  intencion_id: number;
  tipo_intencion: IntentionKind;
  motivo: string;
  ofrecida_por: string | null;
  fecha_inicio: string;
  cantidad_repeticiones: number;
  numero_en_serie: number;
  fecha_programada: string;
  hora_misa: string | null;
};

type IntentionFormValues = {
  tipo_intencion: IntentionKind;
  motivo: string;
  ofrecida_por: string;
  fecha_inicio: string;
  hora_misa: string;
};

type PrintTurn = "manana" | "noche";

type EditorState =
  | { kind: "new"; date: string }
  | { kind: "day"; date: string }
  | { kind: "print"; date: string; turn: PrintTurn }
  | { kind: "detail" | "edit" | "delete"; intention: Intention; returnTo?: string }
  | null;

type CalendarProps = {
  onSaved: () => void;
  onDelete: () => void;
};

const dayNames = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readApiResponse(response: Response): Promise<Record<string, unknown>> {
  if (!response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    throw new Error(`La API respondió con contenido inesperado (HTTP ${response.status}).`);
  }

  const data: unknown = await response.json();
  if (!isRecord(data)) {
    throw new Error("La API devolvió una respuesta no válida.");
  }
  return data;
}

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("es-HN", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function intentionKindLabel(kind: IntentionKind) {
  if (kind === "novena") return "Novena";
  if (kind === "cumpleanos") return "Cumpleaños";
  return "Otra intención";
}

function printTurnLabel(turn: PrintTurn) {
  return turn === "manana" ? "Mañana" : "Noche";
}

function isInPrintTurn(intention: Intention, turn: PrintTurn) {
  if (!intention.hora_misa) return false;
  return turn === "manana" ? intention.hora_misa < "12:00" : intention.hora_misa >= "12:00";
}

function getIntentionTitle(intention: Intention) {
  if (intention.tipo_intencion === "novena") {
    return `Novena · ${intention.numero_en_serie}/${intention.cantidad_repeticiones}`;
  }
  return intentionKindLabel(intention.tipo_intencion);
}

function ModalShell({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#00182f]/55 p-4 backdrop-blur-[1px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        className="relative max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-[22px] border-t-[5px] border-[#DCA123] bg-white px-6 py-7 shadow-2xl sm:px-8"
        role="dialog"
        aria-modal="true"
      >
        {children}
      </div>
    </div>
  );
}

function IntentionForm({
  initialDate,
  intention,
  onCancel,
  onSubmit,
}: {
  initialDate: string;
  intention?: Intention;
  onCancel: () => void;
  onSubmit: (values: IntentionFormValues) => Promise<void>;
}) {
  const [kind, setKind] = useState<IntentionKind>(intention?.tipo_intencion ?? "cumpleanos");
  const [date, setDate] = useState(intention?.fecha_inicio ?? initialDate);
  const [time, setTime] = useState(intention?.hora_misa ?? "");
  const [motive, setMotive] = useState(intention?.motivo ?? "");
  const [offeredBy, setOfferedBy] = useState(intention?.ofrecida_por ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);

    try {
      await onSubmit({
        tipo_intencion: kind,
        motivo: motive.trim(),
        ofrecida_por: offeredBy.trim(),
        fecha_inicio: date,
        hora_misa: time,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "No se pudo guardar la intención.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      onChangeCapture={(event) => recordFieldChange(event.currentTarget, "Solicitudes", event.target)}
    >
      <h2 className="font-serif text-2xl font-bold text-[#002B5C]">
        {intention ? "Editar petición" : "Nueva petición"}
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        {intention
          ? "Los cambios se aplicarán a todas las misas de esta serie."
          : "Agrega una intención para una misa o programa una novena."}
      </p>

      <label className="mt-5 block text-sm font-semibold text-[#002B5C]" htmlFor="intention-kind">
        Tipo de intención
      </label>
      <select
        id="intention-kind"
        value={kind}
        onChange={(event) => setKind(event.target.value as IntentionKind)}
        className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
      >
        <option value="cumpleanos">Cumpleaños</option>
        <option value="novena">Novena (9 misas seguidas)</option>
        <option value="otra">Otra intención</option>
      </select>

      <label className="mt-4 block text-sm font-semibold text-[#002B5C]" htmlFor="intention-date">
        {kind === "novena" ? "Fecha de la primera misa" : "Fecha de la misa"}
      </label>
      <input
        id="intention-date"
        type="date"
        required
        value={date}
        onChange={(event) => setDate(event.target.value)}
        className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
      />

      <label className="mt-4 block text-sm font-semibold text-[#002B5C]" htmlFor="intention-time">
        Hora de la misa <span className="font-normal text-slate-500">(opcional)</span>
      </label>
      <input
        id="intention-time"
        type="time"
        value={time}
        onChange={(event) => setTime(event.target.value)}
        className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
      />

      <label className="mt-4 block text-sm font-semibold text-[#002B5C]" htmlFor="intention-motive">
        Motivo de la petición
      </label>
      <textarea
        id="intention-motive"
        required
        maxLength={2000}
        rows={4}
        value={motive}
        onChange={(event) => setMotive(event.target.value)}
        placeholder="Escribe el motivo de la petición."
        className="mt-1 w-full resize-y rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
      />

      <label
        className="mt-4 block text-sm font-semibold text-[#002B5C]"
        htmlFor="intention-offered-by"
      >
        Ofrecida por <span className="font-normal text-slate-500">(opcional)</span>
      </label>
      <input
        id="intention-offered-by"
        type="text"
        maxLength={240}
        value={offeredBy}
        onChange={(event) => setOfferedBy(event.target.value)}
        className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
      />

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-full border border-[#0F5CA9] px-5 py-2.5 text-sm font-semibold text-[#0F5CA9] hover:bg-slate-50 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-[#0F5CA9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#002B5C] disabled:opacity-50"
        >
          {saving ? "Guardando..." : intention ? "Guardar cambios" : "Guardar petición"}
        </button>
      </div>
    </form>
  );
}

export default function Calendar({ onSaved, onDelete }: CalendarProps) {
  const [monthOffset, setMonthOffset] = useState(0);
  const [intentions, setIntentions] = useState<Intention[]>([]);
  const [editor, setEditor] = useState<EditorState>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [savingDelete, setSavingDelete] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const visibleMonth = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("es-HN", {
        month: "long",
        year: "numeric",
      }).format(visibleMonth),
    [visibleMonth],
  );

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    const gridStart = addDays(firstOfMonth, -firstOfMonth.getDay());
    return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
  }, [visibleMonth]);

  const rangeStart = toDateInputValue(calendarDays[0]);
  const rangeEnd = toDateInputValue(calendarDays[calendarDays.length - 1]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadIntentions() {
      setLoading(true);
      setLoadError("");

      try {
        const query = new URLSearchParams({ desde: rangeStart, hasta: rangeEnd });
        const response = await apiFetch(`/intenciones?${query}`, {
          signal: controller.signal,
        });
        const data = await readApiResponse(response);

        if (!response.ok) {
          throw new Error(
            typeof data.error === "string" ? data.error : "No se pudieron cargar las peticiones.",
          );
        }
        if (!Array.isArray(data.intenciones)) {
          throw new Error("El servidor devolvió una lista de peticiones no válida.");
        }

        setIntentions(data.intenciones as Intention[]);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadError(
          error instanceof Error ? error.message : "No se pudo conectar con el servidor.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadIntentions();
    return () => controller.abort();
  }, [rangeEnd, rangeStart, reloadKey]);

  const saveIntention = async (values: IntentionFormValues) => {
    const editing = editor?.kind === "edit" ? editor.intention : null;
    const returnToDate = editor?.kind === "edit" ? editor.returnTo : undefined;
    const response = await apiFetch(
      editing ? `/intenciones/${editing.serie_intencion_id}` : "/intenciones",
      {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          ofrecida_por: values.ofrecida_por || null,
          hora_misa: values.hora_misa || null,
        }),
      },
    );
    const data = await readApiResponse(response);

    if (!response.ok) {
      throw new Error(
        typeof data.error === "string" ? data.error : "No se pudo guardar la petición.",
      );
    }

    recordEvent(
      "record",
      "Solicitudes",
      editing ? "Solicitud actualizada" : "Solicitud creada",
    );
    setEditor(returnToDate ? { kind: "day", date: returnToDate } : null);
    setReloadKey((value) => value + 1);
    onSaved();
  };

  const deleteIntention = async () => {
    if (editor?.kind !== "delete") return;

    const { intention, returnTo } = editor;
    setSavingDelete(true);
    try {
      const response = await apiFetch(`/intenciones/${intention.serie_intencion_id}`, {
        method: "DELETE",
      });
      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "No se pudo eliminar la petición.",
        );
      }

      recordEvent("activity", "Solicitudes", "Solicitud eliminada");
      setEditor(returnTo ? { kind: "day", date: returnTo } : null);
      setReloadKey((value) => value + 1);
      onDelete();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudo eliminar la petición.");
      setEditor(returnTo ? { kind: "day", date: returnTo } : { kind: "detail", intention });
    } finally {
      setSavingDelete(false);
    }
  };

  const getIntentionsForDate = (date: Date) => {
    const day = toDateInputValue(date);
    return intentions.filter((intention) => intention.fecha_programada === day);
  };

  const printIntentions =
    editor?.kind === "print"
      ? intentions
          .filter(
            (intention) =>
              intention.fecha_programada === editor.date && isInPrintTurn(intention, editor.turn),
          )
          .sort((left, right) => (left.hora_misa ?? "").localeCompare(right.hora_misa ?? ""))
      : [];
  const selectedDayIntentions =
    editor?.kind === "day"
      ? intentions
          .filter((intention) => intention.fecha_programada === editor.date)
          .sort((left, right) =>
            (left.hora_misa ?? "99:99").localeCompare(right.hora_misa ?? "99:99"),
          )
      : [];
  const printDayIntentions =
    editor?.kind === "print"
      ? intentions.filter((intention) => intention.fecha_programada === editor.date)
      : [];
  const unclassifiedPrintIntentions = printDayIntentions.filter(
    (intention) => !intention.hora_misa,
  );
  const canPrint =
    !loading && !loadError && (printIntentions.length > 0 || printDayIntentions.length === 0);

  return (
    <section className="min-h-full bg-[#f2f6fc] text-[#002B5C]">
      <div className="calendar-screen">
        <div className="flex min-h-16 items-center justify-between bg-gradient-to-r from-[#0F5CA9] to-[#002B5C] px-6 text-white shadow-sm">
          <h1 className="text-xl font-bold sm:text-2xl">Parroquia San Juan Bautista</h1>
          <span className="text-sm font-semibold">Peticiones de misas</span>
        </div>

        <div className="mx-auto max-w-[1420px] px-4 py-5 sm:px-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Mes anterior"
                onClick={() => setMonthOffset((value) => value - 1)}
                className="grid size-10 place-items-center rounded-full border-2 border-[#002B5C] bg-white hover:bg-slate-100"
              >
                <ChevronLeft size={20} />
              </button>
              <h2 className="min-w-48 text-center text-xl font-bold capitalize">{monthLabel}</h2>
              <button
                type="button"
                aria-label="Mes siguiente"
                onClick={() => setMonthOffset((value) => value + 1)}
                className="grid size-10 place-items-center rounded-full border-2 border-[#002B5C] bg-white hover:bg-slate-100"
              >
                <ChevronRight size={20} />
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditor({
                  kind: "new",
                  date:
                    visibleMonth.getMonth() === new Date().getMonth() &&
                    visibleMonth.getFullYear() === new Date().getFullYear()
                      ? toDateInputValue(new Date())
                      : toDateInputValue(visibleMonth),
                })
              }
              className="inline-flex items-center gap-2 rounded-full bg-[#DCA123] px-5 py-3 text-sm font-bold text-[#002B5C] shadow-sm hover:bg-[#FEEB75]"
            >
              <Plus size={18} /> Nueva petición
            </button>
          </div>

          {loadError && (
            <div
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              role="alert"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => setReloadKey((value) => value + 1)}
                className="font-bold underline"
              >
                Reintentar
              </button>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#aab9c9] bg-white shadow-sm">
            <div className="min-w-[860px]">
              <div className="grid grid-cols-7 bg-[#e8eef6]">
                {dayNames.map((name) => (
                  <div
                    key={name}
                    className="border-r border-[#aab9c9] px-3 py-2 text-center text-sm font-bold text-[#0F5CA9] last:border-0"
                  >
                    {name}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {calendarDays.map((date) => {
                  const currentMonth = date.getMonth() === visibleMonth.getMonth();
                  const dayIntentions = getIntentionsForDate(date);
                  return (
                    <div
                      key={toDateInputValue(date)}
                      className={`min-h-28 border-r border-t border-[#8395a9] p-1.5 last:border-r-0 ${
                        currentMonth ? "bg-white" : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          aria-label={`Ver peticiones del ${formatDate(toDateInputValue(date))}`}
                          onClick={() => setEditor({ kind: "day", date: toDateInputValue(date) })}
                          className={`text-xs font-bold ${
                            currentMonth ? "text-[#002B5C]" : "text-slate-400"
                          } hover:underline`}
                        >
                          {date.getDate()}
                          {dayIntentions.length > 0 && (
                            <span className="ml-1 rounded-full bg-[#0F5CA9] px-1.5 py-0.5 text-[9px] text-white">
                              {dayIntentions.length}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Imprimir intenciones del ${formatDate(toDateInputValue(date))}`}
                          title="Imprimir este día"
                          onClick={() =>
                            setEditor({
                              kind: "print",
                              date: toDateInputValue(date),
                              turn: "manana",
                            })
                          }
                          className="grid size-7 place-items-center rounded text-[#0F5CA9] hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5CA9]"
                        >
                          <Printer size={15} />
                        </button>
                      </div>
                      <div className="mt-1 space-y-1">
                        {dayIntentions.map((intention) => (
                          <button
                            type="button"
                            key={intention.intencion_id}
                            onClick={() => setEditor({ kind: "detail", intention })}
                            title={`${getIntentionTitle(intention)}: ${intention.motivo}`}
                            className={`block w-full truncate rounded px-2 py-1.5 text-left text-xs font-semibold ${
                              intention.tipo_intencion === "novena"
                                ? "bg-[#0F5CA9] text-white hover:bg-[#002B5C]"
                                : "bg-[#FEEB75] text-[#59420c] hover:bg-[#f5d94f]"
                            }`}
                          >
                            {intention.hora_misa ? `${intention.hora_misa} · ` : ""}
                            {getIntentionTitle(intention)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex flex-wrap gap-4">
              <span className="inline-flex items-center gap-2">
                <span className="size-3 rounded-sm bg-[#0F5CA9]" /> Novena
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-3 rounded-sm bg-[#FEEB75]" /> Cumpleaños y otras intenciones
              </span>
            </div>
            {loading && <span role="status">Cargando peticiones...</span>}
          </div>
        </div>

        {editor?.kind === "new" && (
          <ModalShell onClose={() => setEditor(null)}>
            <IntentionForm
              initialDate={editor.date}
              onCancel={() => setEditor(null)}
              onSubmit={saveIntention}
            />
          </ModalShell>
        )}
        {editor?.kind === "edit" && (
          <ModalShell onClose={() => setEditor(null)}>
            <IntentionForm
              intention={editor.intention}
              initialDate={editor.intention.fecha_inicio}
              onCancel={() =>
                setEditor(
                  editor.returnTo
                    ? { kind: "day", date: editor.returnTo }
                    : { kind: "detail", intention: editor.intention },
                )
              }
              onSubmit={saveIntention}
            />
          </ModalShell>
        )}
        {editor?.kind === "day" && (
          <ModalShell onClose={() => setEditor(null)}>
            <button
              type="button"
              onClick={() => setEditor(null)}
              aria-label="Cerrar peticiones del día"
              className="absolute right-5 top-5 grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600"
            >
              <X size={16} />
            </button>
            <h2 className="pr-8 font-serif text-2xl font-bold text-[#002B5C]">
              Peticiones del día
            </h2>
            <p className="mt-2 text-sm text-slate-600">{formatDate(editor.date)}</p>
            {loading && (
              <p className="mt-4 text-sm text-slate-500" role="status">
                Actualizando peticiones...
              </p>
            )}
            {loadError && (
              <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
                <p>{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((value) => value + 1)}
                  className="mt-2 font-bold underline"
                >
                  Reintentar
                </button>
              </div>
            )}
            <div className="mt-5 max-h-[52vh] space-y-3 overflow-y-auto pr-1">
              {selectedDayIntentions.map((intention) => (
                <article
                  key={intention.intencion_id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-bold text-[#002B5C]">
                      {intention.hora_misa ? `${intention.hora_misa} · ` : ""}
                      {getIntentionTitle(intention)}
                    </h3>
                    {intention.cantidad_repeticiones > 1 && (
                      <span className="text-xs text-slate-500">
                        Editar o eliminar afecta toda la novena.
                      </span>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                    {intention.motivo}
                  </p>
                  {intention.ofrecida_por && (
                    <p className="mt-2 text-xs text-slate-500">
                      Ofrecida por: {intention.ofrecida_por}
                    </p>
                  )}
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditor({
                          kind: "delete",
                          intention,
                          returnTo: editor.date,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#9E690B] px-3 py-1.5 text-xs font-semibold text-[#9E690B]"
                    >
                      <Trash2 size={14} /> Eliminar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditor({
                          kind: "edit",
                          intention,
                          returnTo: editor.date,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-[#0F5CA9] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Pencil size={14} /> Editar
                    </button>
                  </div>
                </article>
              ))}
              {!loading && !loadError && selectedDayIntentions.length === 0 && (
                <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                  No hay peticiones programadas para este día.
                </p>
              )}
            </div>
          </ModalShell>
        )}
        {editor?.kind === "detail" && (
          <ModalShell
            onClose={() =>
              setEditor(editor.returnTo ? { kind: "day", date: editor.returnTo } : null)
            }
          >
            <button
              type="button"
              onClick={() => setEditor(null)}
              aria-label="Cerrar detalle"
              className="absolute right-5 top-5 grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600"
            >
              <X size={16} />
            </button>
            <span className="inline-flex rounded-full bg-[#FEEB75] px-3 py-1 text-xs font-bold text-[#72520b]">
              {getIntentionTitle(editor.intention)}
            </span>
            <h2 className="mt-2 font-serif text-3xl font-bold text-[#002B5C]">Petición de misa</h2>
            <div className="mt-4 text-sm">
              <p className="font-bold">Fecha de esta misa</p>
              <p>{formatDate(editor.intention.fecha_programada)}</p>
              {editor.intention.hora_misa && (
                <>
                  <p className="mt-3 font-bold">Hora</p>
                  <p>{editor.intention.hora_misa}</p>
                </>
              )}
              {editor.intention.cantidad_repeticiones > 1 && (
                <>
                  <p className="mt-3 font-bold">Serie</p>
                  <p>
                    Misa {editor.intention.numero_en_serie} de{" "}
                    {editor.intention.cantidad_repeticiones}; editar o eliminar afecta toda la
                    serie.
                  </p>
                </>
              )}
              <p className="mt-4 font-bold">Motivo</p>
              <p className="mt-1 rounded-lg bg-[#f3f6fa] p-4 text-slate-600">
                {editor.intention.motivo}
              </p>
              {editor.intention.ofrecida_por && (
                <>
                  <p className="mt-4 font-bold">Ofrecida por</p>
                  <p className="mt-1 text-slate-600">{editor.intention.ofrecida_por}</p>
                </>
              )}
            </div>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEditor({ kind: "delete", intention: editor.intention })}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#9E690B] py-2.5 text-sm font-semibold text-[#9E690B]"
              >
                <Trash2 size={16} /> Eliminar
              </button>
              <button
                type="button"
                onClick={() => setEditor({ kind: "edit", intention: editor.intention })}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0F5CA9] py-2.5 text-sm font-semibold text-white"
              >
                <Pencil size={16} /> Editar
              </button>
            </div>
          </ModalShell>
        )}
        {editor?.kind === "delete" && (
          <ModalShell onClose={() => setEditor(null)}>
            <div className="text-center">
              <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#FEEB75] text-[#002B5C]">
                <Trash2 size={29} />
              </span>
              <h2 className="mt-5 font-serif text-3xl font-bold text-[#002B5C]">
                ¿Eliminar petición?
              </h2>
              <p className="mx-auto mt-3 max-w-sm text-sm text-slate-600">
                {editor.intention.cantidad_repeticiones > 1
                  ? `Se eliminarán las ${editor.intention.cantidad_repeticiones} misas de esta novena.`
                  : `Se quitará del calendario la petición del ${formatDate(editor.intention.fecha_programada)}.`}
              </p>
              <div className="mt-7 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setEditor(
                      editor.returnTo
                        ? { kind: "day", date: editor.returnTo }
                        : { kind: "detail", intention: editor.intention },
                    )
                  }
                  disabled={savingDelete}
                  className="rounded-full border border-[#0F5CA9] py-2.5 text-sm font-semibold text-[#0F5CA9] disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={deleteIntention}
                  disabled={savingDelete}
                  className="rounded-full bg-[#9E690B] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {savingDelete ? "Eliminando..." : "Eliminar"}
                </button>
              </div>
            </div>
          </ModalShell>
        )}
        {editor?.kind === "print" && (
          <ModalShell onClose={() => setEditor(null)}>
            <button
              type="button"
              onClick={() => setEditor(null)}
              aria-label="Cerrar vista de impresión"
              className="absolute right-5 top-5 grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600"
            >
              <X size={16} />
            </button>
            <h2 className="font-serif text-2xl font-bold text-[#002B5C]">
              Imprimir intenciones del día
            </h2>
            <p className="mt-2 text-sm text-slate-600">{formatDate(editor.date)}</p>
            <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              {(["manana", "noche"] as const).map((turn) => (
                <button
                  type="button"
                  key={turn}
                  aria-pressed={editor.turn === turn}
                  onClick={() => setEditor({ ...editor, turn })}
                  className={`rounded-lg px-4 py-2 text-sm font-bold ${
                    editor.turn === turn
                      ? "bg-[#0F5CA9] text-white shadow-sm"
                      : "text-slate-600 hover:bg-white"
                  }`}
                >
                  Misa de la {printTurnLabel(turn).toLowerCase()}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {editor.turn === "manana"
                ? "Incluye peticiones con hora anterior a las 12:00."
                : "Incluye peticiones con hora desde las 12:00."}
            </p>
            {unclassifiedPrintIntentions.length > 0 && (
              <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
                {unclassifiedPrintIntentions.length} petición(es) no tienen hora y no se incluirán
                en ninguna misa. Añádeles la hora para clasificarlas.
              </p>
            )}
            {loading ? (
              <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600" role="status">
                Cargando intenciones...
              </p>
            ) : loadError ? (
              <p className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">
                No se pudieron cargar las intenciones. Corrige la conexión antes de imprimir.
              </p>
            ) : printIntentions.length > 0 ? (
              <ol className="mt-5 space-y-3">
                {printIntentions.map((intention, index) => (
                  <li
                    key={intention.intencion_id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
                  >
                    <p className="font-bold text-[#002B5C]">
                      {index + 1}. {getIntentionTitle(intention)}
                      {intention.hora_misa ? ` · ${intention.hora_misa}` : ""}
                    </p>
                    <p className="mt-1 text-slate-600">{intention.motivo}</p>
                    {intention.ofrecida_por && (
                      <p className="mt-1 text-xs text-slate-500">
                        Ofrecida por: {intention.ofrecida_por}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                {printDayIntentions.length === 0
                  ? "No hay intenciones programadas para este día."
                  : `No hay intenciones con hora asignadas a la misa de la ${printTurnLabel(editor.turn).toLowerCase()}.`}
              </p>
            )}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="rounded-full border border-[#0F5CA9] px-5 py-2.5 text-sm font-semibold text-[#0F5CA9] hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={!canPrint}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0F5CA9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#002B5C] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Printer size={16} /> Imprimir
              </button>
            </div>
          </ModalShell>
        )}
      </div>
      {editor?.kind === "print" && (
        <article className="calendar-print-page">
          <header className="calendar-print-header">
            <h1>Parroquia San Juan Bautista</h1>
            <p>Trujillo, Colón</p>
          </header>
          <h2>Intenciones para la misa de la {printTurnLabel(editor.turn).toLowerCase()}</h2>
          <p className="calendar-print-date">{formatDate(editor.date)}</p>
          <p className="calendar-print-rule">
            {editor.turn === "manana" ? "Horario: antes de las 12:00" : "Horario: desde las 12:00"}
          </p>
          <hr />
          {loadError ? (
            <p>
              No se pudieron cargar las intenciones. No imprimas esta hoja hasta corregir la
              conexión.
            </p>
          ) : loading ? (
            <p>Cargando intenciones...</p>
          ) : printIntentions.length > 0 ? (
            <ol className="calendar-print-list">
              {printIntentions.map((intention) => (
                <li key={intention.intencion_id}>
                  <p className="calendar-print-kind">
                    {getIntentionTitle(intention)}
                    {intention.hora_misa ? ` · ${intention.hora_misa}` : ""}
                  </p>
                  <p>{intention.motivo}</p>
                  {intention.ofrecida_por && (
                    <p className="calendar-print-offered">Ofrecida por: {intention.ofrecida_por}</p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p>
              {printDayIntentions.length === 0
                ? "No hay intenciones programadas para este día."
                : "No hay intenciones con hora asignadas a este turno."}
            </p>
          )}
          {unclassifiedPrintIntentions.length > 0 && (
            <p className="calendar-print-warning">
              {unclassifiedPrintIntentions.length} petición(es) no tienen hora y no se pudieron
              clasificar.
            </p>
          )}
          <footer className="calendar-print-footer">Intenciones de la comunidad parroquial</footer>
        </article>
      )}
    </section>
  );
}
