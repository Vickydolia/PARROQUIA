import { Church, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "../../lib/api";

type Parish = {
  id: string;
  nombre: string;
  diocesis: string | null;
  direccion: string | null;
};

type ParishForm = {
  nombre: string;
  diocesis: string;
  direccion: string;
};

const emptyForm: ParishForm = { nombre: "", diocesis: "", direccion: "" };

function isParish(value: unknown): value is Parish {
  if (!value || typeof value !== "object") return false;
  const parish = value as Partial<Parish>;
  return (
    typeof parish.id === "string" &&
    typeof parish.nombre === "string" &&
    (typeof parish.diocesis === "string" || parish.diocesis === null) &&
    (typeof parish.direccion === "string" || parish.direccion === null)
  );
}

async function readApiResponse(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error(`La API respondió con contenido inesperado (HTTP ${response.status}).`);
  }

  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("La API devolvió una respuesta no válida.");
  }
  return data as Record<string, unknown>;
}

export default function Parishes({ canManage }: { canManage: boolean }) {
  const [parishes, setParishes] = useState<Parish[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<Parish | "new" | null>(null);
  const [form, setForm] = useState<ParishForm>(emptyForm);

  const loadParishes = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await apiFetch("/parroquias");
      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "No se pudieron cargar las parroquias.",
        );
      }
      if (!Array.isArray(data.parroquias) || !data.parroquias.every(isParish)) {
        throw new Error("El servidor devolvió una lista de parroquias no válida.");
      }
      setParishes(data.parroquias);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudieron cargar las parroquias.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadParishes();
  }, [loadParishes]);

  const startNew = () => {
    setForm(emptyForm);
    setFormError("");
    setEditor("new");
  };

  const startEdit = (parish: Parish) => {
    setForm({
      nombre: parish.nombre,
      diocesis: parish.diocesis ?? "",
      direccion: parish.direccion ?? "",
    });
    setFormError("");
    setEditor(parish);
  };

  const saveParish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || !editor) return;

    setSaving(true);
    setFormError("");
    const editing = editor !== "new";
    try {
      const response = await apiFetch(
        editing ? `/parroquias/${encodeURIComponent(editor.id)}` : "/parroquias",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nombre: form.nombre.trim(),
            diocesis: form.diocesis.trim(),
            direccion: form.direccion.trim(),
          }),
        },
      );
      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : editing
              ? "No se pudo actualizar la parroquia."
              : "No se pudo crear la parroquia.",
        );
      }

      setEditor(null);
      await loadParishes();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : editing
            ? "No se pudo actualizar la parroquia."
            : "No se pudo crear la parroquia.",
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteParish = async (parish: Parish) => {
    if (!canManage || !window.confirm(`¿Eliminar la parroquia "${parish.nombre}"?`)) return;

    setLoadError("");
    try {
      const response = await apiFetch(`/parroquias/${encodeURIComponent(parish.id)}`, {
        method: "DELETE",
      });
      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "No se pudo eliminar la parroquia.",
        );
      }
      await loadParishes();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudo eliminar la parroquia.");
    }
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-1 py-2 text-[#002B5C]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Church size={27} />
            <h1 className="text-3xl font-bold">Parroquias</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">Parroquias, diócesis y lugares registrados</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadParishes()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
          >
            <RefreshCw size={16} /> Actualizar
          </button>
          {canManage && (
            <button
              type="button"
              onClick={startNew}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F5CA9] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#002B5C]"
            >
              <Plus size={17} /> Nueva parroquia
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{loadError}</span>
          <button type="button" onClick={() => setLoadError("")} aria-label="Cerrar error">
            <X size={17} />
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="bg-[#002B5C] text-white">
              <tr>
                <th className="px-5 py-4 font-semibold">Nombre de la parroquia</th>
                <th className="px-5 py-4 font-semibold">Diócesis</th>
                <th className="px-5 py-4 font-semibold">Lugar</th>
                {canManage && <th className="px-5 py-4 text-right font-semibold">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={canManage ? 4 : 3} className="px-5 py-12 text-center text-slate-500">
                    Cargando parroquias…
                  </td>
                </tr>
              ) : parishes.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 4 : 3} className="px-5 py-12 text-center text-slate-500">
                    No hay parroquias registradas.
                  </td>
                </tr>
              ) : (
                parishes.map((parish) => (
                  <tr key={parish.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-5 py-4 font-semibold">{parish.nombre}</td>
                    <td className="px-5 py-4 text-slate-600">{parish.diocesis || "—"}</td>
                    <td className="px-5 py-4 text-slate-600">{parish.direccion || "—"}</td>
                    {canManage && (
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(parish)}
                            className="rounded-lg p-2 text-[#0F5CA9] hover:bg-blue-50"
                            aria-label={`Editar ${parish.nombre}`}
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteParish(parish)}
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                            aria-label={`Eliminar ${parish.nombre}`}
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editor && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setEditor(null);
          }}
        >
          <form
            onSubmit={saveParish}
            className="w-full max-w-xl rounded-2xl border-t-4 border-[#DCA123] bg-white p-6 shadow-2xl sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="parish-form-title"
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 id="parish-form-title" className="text-xl font-bold">
                  {editor === "new" ? "Agregar parroquia" : "Editar parroquia"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Completa el nombre, la diócesis y el lugar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                disabled={saving}
                aria-label="Cerrar formulario"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            {formError && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </p>
            )}

            <div className="space-y-4">
              <label className="block text-sm font-semibold">
                Nombre de la parroquia
                <input
                  required
                  maxLength={180}
                  autoFocus
                  value={form.nombre}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-[#0F5CA9]"
                />
              </label>
              <label className="block text-sm font-semibold">
                Diócesis
                <input
                  required
                  maxLength={180}
                  value={form.diocesis}
                  onChange={(event) => setForm({ ...form, diocesis: event.target.value })}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-[#0F5CA9]"
                />
              </label>
              <label className="block text-sm font-semibold">
                Lugar
                <textarea
                  required
                  maxLength={1000}
                  rows={3}
                  value={form.direccion}
                  onChange={(event) => setForm({ ...form, direccion: event.target.value })}
                  className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-[#0F5CA9]"
                />
              </label>
            </div>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditor(null)}
                className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0F5CA9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#002B5C] disabled:opacity-60"
              >
                {saving ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
