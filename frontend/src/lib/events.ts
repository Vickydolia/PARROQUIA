import { apiFetch } from "./api";

export type EventCategory = "activity" | "field" | "record";

export type AppEvent = {
  id: string;
  occurredAt: string;
  category: EventCategory;
  module: string;
  action: string;
  field?: string;
  actor?: string;
};

const storageKey = "parroquia:eventos:v1";
const eventsUpdatedEvent = "parroquia:eventos-actualizados";
const storageErrorEvent = "parroquia:eventos-error";
const maxEvents = 1000;
const syncBatchSize = 100;
const loggedFields = new WeakMap<HTMLFormElement, Set<string>>();
let memoryEvents: AppEvent[] = [];
let initialSync: Promise<void> | null = null;

function notifyStorageError(error: unknown) {
  console.error("No se pudieron guardar o leer los eventos locales:", error);
  window.dispatchEvent(
    new CustomEvent(storageErrorEvent, {
      detail:
        "El navegador no permitió guardar los eventos. Estos solo estarán disponibles mientras esta pestaña permanezca abierta.",
    }),
  );
}

function isAppEvent(value: unknown): value is AppEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Partial<AppEvent>;
  return (
    typeof event.id === "string" &&
    typeof event.occurredAt === "string" &&
    (event.category === "activity" || event.category === "field" || event.category === "record") &&
    typeof event.module === "string" &&
    typeof event.action === "string" &&
    (event.field === undefined || typeof event.field === "string") &&
    (event.actor === undefined || typeof event.actor === "string")
  );
}

function notifySyncError(message: string) {
  window.dispatchEvent(
    new CustomEvent(storageErrorEvent, {
      detail: message,
    }),
  );
}

function saveLocalEvents(events: AppEvent[]) {
  memoryEvents = events.slice(-maxEvents);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(memoryEvents));
  } catch (error) {
    notifyStorageError(error);
  }
  window.dispatchEvent(new Event(eventsUpdatedEvent));
}

async function postEvents(events: AppEvent[]) {
  const response = await apiFetch("/eventos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ events }),
  });
  if (!response.ok) {
    throw new Error(`El servidor rechazó los eventos (HTTP ${response.status}).`);
  }
}

export async function refreshAppEvents() {
  const localEvents = getAppEvents();

  try {
    for (let index = 0; index < localEvents.length; index += syncBatchSize) {
      await postEvents(localEvents.slice(index, index + syncBatchSize));
    }

    const response = await apiFetch(`/eventos?limit=${maxEvents}`);
    if (!response.ok) {
      throw new Error(`No se pudieron consultar los eventos (HTTP ${response.status}).`);
    }

    const result: unknown = await response.json();
    if (
      !result ||
      typeof result !== "object" ||
      !("events" in result) ||
      !Array.isArray(result.events) ||
      !result.events.every(isAppEvent)
    ) {
      throw new Error("El servidor devolvió eventos con un formato no válido.");
    }

    const merged = new Map<string, AppEvent>();
    for (const event of [...getAppEvents(), ...result.events]) {
      merged.set(event.id, event);
    }
    saveLocalEvents(
      [...merged.values()].sort((left, right) => left.occurredAt.localeCompare(right.occurredAt)),
    );
    notifySyncError("");
  } catch (error) {
    console.error("No se pudieron sincronizar los eventos con el servidor:", error);
    notifySyncError(
      "No se pudieron sincronizar los eventos con la base de datos. Se conservaron localmente y se reintentará al actualizar.",
    );
  }
}

export function getAppEvents(): AppEvent[] {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === null) return memoryEvents;

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed) || !parsed.every(isAppEvent)) {
      throw new Error("El formato de los eventos guardados no es válido.");
    }

    memoryEvents = parsed;
    return memoryEvents;
  } catch (error) {
    notifyStorageError(error);
    return memoryEvents;
  }
}

export function recordEvent(
  category: EventCategory,
  module: string,
  action: string,
  field?: string,
) {
  const event: AppEvent = {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    occurredAt: new Date().toISOString(),
    category,
    module,
    action,
    ...(field ? { field } : {}),
  };

  memoryEvents = [...getAppEvents(), event].slice(-maxEvents);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(memoryEvents));
  } catch (error) {
    notifyStorageError(error);
  }
  window.dispatchEvent(new Event(eventsUpdatedEvent));

  postEvents([event]).catch((error: unknown) => {
    console.error("No se pudo guardar el evento en la base de datos:", error);
    notifySyncError(
      "No se pudo guardar un evento en la base de datos. Se conserva localmente y se reintentará al actualizar.",
    );
  });
}

export function recordFieldChange(
  form: HTMLFormElement,
  module: string,
  target: EventTarget | null,
) {
  if (
    !(
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement
    )
  ) {
    return;
  }

  const fieldKey = target.name || target.id;
  if (!fieldKey) return;

  let fields = loggedFields.get(form);
  if (!fields) {
    fields = new Set<string>();
    loggedFields.set(form, fields);
  }
  if (fields.has(fieldKey)) return;
  fields.add(fieldKey);

  const label = target.labels?.[0]?.textContent?.replace(/\s+/g, " ").trim();
  recordEvent("field", module, "Campo editado", label || fieldKey);
}

export function subscribeToAppEvents(
  onUpdate: () => void,
  onStorageError: (message: string) => void,
) {
  const update = () => onUpdate();
  const reportError = (event: Event) => {
    const message = (event as CustomEvent<string>).detail;
    onStorageError(message);
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey) onUpdate();
  };

  window.addEventListener(eventsUpdatedEvent, update);
  window.addEventListener(storageErrorEvent, reportError);
  window.addEventListener("storage", onStorage);
  if (!initialSync) {
    initialSync = refreshAppEvents().finally(() => {
      initialSync = null;
    });
  }
  return () => {
    window.removeEventListener(eventsUpdatedEvent, update);
    window.removeEventListener(storageErrorEvent, reportError);
    window.removeEventListener("storage", onStorage);
  };
}
