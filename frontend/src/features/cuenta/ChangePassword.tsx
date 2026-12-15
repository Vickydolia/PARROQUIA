import { ArrowLeft, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiFetch } from "../../lib/api";

type ChangePasswordProps = {
  onCancel: () => void;
};

function getErrorMessage(result: unknown) {
  return result && typeof result === "object" && "error" in result
    ? String(result.error)
    : "No se pudo cambiar la contraseña.";
}

export default function ChangePassword({ onCancel }: ChangePasswordProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (newPassword !== confirmation) {
      setError("La confirmación no coincide con la nueva contraseña.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch("/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(result));
      setSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "No se pudo cambiar la contraseña.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="min-h-full bg-white px-5 py-6 text-[#002B5C] sm:px-10 lg:px-16">
      <div className="mx-auto max-w-xl">
        <button
          type="button"
          onClick={onCancel}
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-[#0F5CA9] hover:underline"
        >
          <ArrowLeft size={16} /> Volver
        </button>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-blue-50 text-[#0F5CA9]">
              <KeyRound size={19} />
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#0F5CA9]">
                Seguridad de la cuenta
              </p>
              <h1 className="text-2xl font-bold">Cambiar contraseña</h1>
            </div>
          </div>

          {success ? (
            <div className="mt-6">
              <p
                className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
                role="status"
              >
                Contraseña actualizada. Ya puedes continuar con tu nueva contraseña.
              </p>
              <button
                type="button"
                onClick={onCancel}
                className="mt-5 rounded-lg bg-[#0F5CA9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#002B5C]"
              >
                Volver al inicio
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-xs font-bold text-slate-600">
                Contraseña actual
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="mt-1.5 block h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                />
              </label>
              <label className="block text-xs font-bold text-slate-600">
                Nueva contraseña
                <input
                  required
                  type="password"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="mt-1.5 block h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                />
                <span className="mt-1 block font-normal">Usa entre 12 y 128 caracteres.</span>
              </label>
              <label className="block text-xs font-bold text-slate-600">
                Confirmar nueva contraseña
                <input
                  required
                  type="password"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  className="mt-1.5 block h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"
                />
              </label>
              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#0F5CA9] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#002B5C] disabled:cursor-wait disabled:opacity-60"
              >
                {submitting ? "Actualizando..." : "Actualizar contraseña"}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
