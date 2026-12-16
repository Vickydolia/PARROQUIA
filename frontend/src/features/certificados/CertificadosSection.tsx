import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Loader2,
  Printer,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";
import Certificate, { type CertificateKind } from "./Certificate";
import {
  buscarFeligreses,
  cargarCertificadosDeFeligres,
  type FeligresCertificadoItem,
  type PaqueteCertificadosFeligres,
} from "./certificadosService";

type Step = "search" | "availability" | "preview";

const ORDEN_CERTIFICADOS: CertificateKind[] = [
  "bautismo",
  "comunion",
  "confirmacion",
  "matrimonio",
];

export default function CertificadosSection({
  onBack,
  showBack = true,
}: {
  onBack: () => void;
  showBack?: boolean;
}) {
  const [step, setStep] = useState<Step>("search");
  const [query, setQuery] = useState("");
  const [filtro, setFiltro] = useState<"dni" | "nombre" | "apellido">("nombre");
  const [people, setPeople] = useState<FeligresCertificadoItem[]>([]);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedPerson, setSelectedPerson] = useState<FeligresCertificadoItem | null>(null);
  const [paquete, setPaquete] = useState<PaqueteCertificadosFeligres | null>(null);
  const [loadingCerts, setLoadingCerts] = useState(false);
  const [selectedKind, setSelectedKind] = useState<CertificateKind>("bautismo");

  const runSearch = async (term = query, filterMode = filtro) => {
    setLoadingPeople(true);
    setErrorMsg(null);
    try {
      const list = await buscarFeligreses(term, filterMode);
      setPeople(list);
    } catch {
      setErrorMsg("No se pudo obtener el listado de feligreses desde el servidor.");
      setPeople([]);
    } finally {
      setLoadingPeople(false);
    }
  };

  useEffect(() => {
    runSearch("", "nombre");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPerson = async (person: FeligresCertificadoItem) => {
    setSelectedPerson(person);
    setPaquete(null);
    setErrorMsg(null);
    setLoadingCerts(true);
    setStep("availability");
    try {
      const data = await cargarCertificadosDeFeligres(person);
      setPaquete(data);
    } catch {
      setErrorMsg("Error al consultar los sacramentos de la persona seleccionada.");
    } finally {
      setLoadingCerts(false);
    }
  };

  const handleOpenCertPreview = (kind: CertificateKind) => {
    if (!paquete) return;
    if (!paquete.disponibilidad[kind]?.disponible) return;
    setSelectedKind(kind);
    setStep("preview");
  };

  if (step === "preview" && paquete && selectedPerson) {
    return (
      <div className="space-y-3">
        <div className="no-print mx-auto flex max-w-[8.5in] flex-wrap items-center justify-between gap-3 px-4 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStep("availability")}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#002B5C] shadow-sm hover:bg-slate-50"
            >
              <ArrowLeft size={15} /> Volver a certificados de {selectedPerson.nombreCompleto}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPerson(null);
                setPaquete(null);
                setStep("search");
              }}
              className="rounded-lg border border-dashed border-[#0F5CA9] bg-white px-3.5 py-2 text-xs font-bold text-[#0F5CA9] hover:bg-blue-50"
            >
              Cambiar persona
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#002B5C] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0F5CA9]"
          >
            <Printer size={15} /> Imprimir certificado
          </button>
        </div>

        <Certificate
          kind={selectedKind}
          onBack={() => setStep("availability")}
          bautismoData={paquete.bautismoData}
          comunionData={paquete.comunionData}
          confirmacionData={paquete.confirmacionData}
          matrimonioData={paquete.matrimonioData}
        />
      </div>
    );
  }

  return (
    <section className="mx-auto w-full max-w-[1140px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-gradient-to-r from-[#002B5C] via-[#0F5CA9] to-[#4FA3E3] px-6 py-4 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <Award size={28} />
          <div>
            <h1 className="text-lg font-bold">Emisión de Certificados Sacramentales</h1>
            <p className="text-xs text-white/85">
              {step === "search"
                ? "Paso 1: Busca y selecciona al feligrés"
                : `Paso 2: Disponibilidad de certificados para ${selectedPerson?.nombreCompleto ?? ""}`}
            </p>
          </div>
        </div>

        {showBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-[#002B5C] shadow-sm hover:bg-[#FEEB75]"
          >
            <ArrowLeft size={14} /> Inicio
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {errorMsg}
        </div>
      )}

      {step === "search" && (
        <article className="rounded-[22px] border border-[#C5D6E2] bg-white p-6 shadow-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query, filtro);
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar feligrés por nombre, apellido o DNI..."
                className="h-11 w-full rounded-xl border border-[#9DB5C5] pl-10 pr-4 text-sm text-[#002B5C] outline-none focus:border-[#0F5CA9]"
              />
            </div>

            <button
              type="submit"
              disabled={loadingPeople}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#002B5C] px-6 text-xs font-bold text-white hover:bg-[#0F5CA9] disabled:opacity-60"
            >
              {loadingPeople ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Search size={16} />
              )}
              Buscar
            </button>

            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  runSearch("", filtro);
                }}
                className="h-11 rounded-xl border border-dashed border-[#0F5CA9] px-4 text-xs font-bold text-[#0F5CA9] hover:bg-blue-50"
              >
                Limpiar
              </button>
            )}
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-slate-600">
            <span className="font-bold text-[#002B5C]">Filtrar por:</span>
            {(
              [
                ["nombre", "Nombre"],
                ["apellido", "Apellido"],
                ["dni", "DNI"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="cert-filter"
                  checked={filtro === key}
                  onChange={() => {
                    setFiltro(key);
                    runSearch(query, key);
                  }}
                  className="accent-[#0F5CA9]"
                />
                {label}
              </label>
            ))}
          </div>

          <div className="mt-6 overflow-x-auto">
            {loadingPeople ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                <Loader2 size={20} className="animate-spin text-[#0F5CA9]" />
                Cargando feligreses...
              </div>
            ) : people.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No se encontraron feligreses con ese criterio.
              </p>
            ) : (
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead className="bg-[#002B5C] text-white">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Nombre completo</th>
                    <th className="px-4 py-3 text-center">Número de identidad</th>
                    <th className="px-4 py-3 text-center">Fecha de nacimiento</th>
                    <th className="px-4 py-3 text-center">Estado</th>
                    <th className="px-4 py-3 text-center">Seleccionar</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((person, idx) => {
                    const isActivo = person.estado.toLowerCase() !== "inactivo";
                    return (
                      <tr
                        key={person.id}
                        onClick={() => handleSelectPerson(person)}
                        className="cursor-pointer border-b border-slate-200 transition hover:bg-[#EEF6FC]"
                      >
                        <td className="px-4 py-3 font-medium text-slate-600">
                          {String(person.id || idx + 1).padStart(3, "0")}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0F5CA9]">
                          {person.nombreCompleto}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-700">
                          {person.dni || "—"}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-700">
                          {person.fechaNacimiento || "—"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold ${
                              isActivo
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {isActivo ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectPerson(person);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5CA9] px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-[#002B5C]"
                          >
                            <UserCheck size={14} /> Seleccionar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </article>
      )}

      {step === "availability" && selectedPerson && (
        <div className="space-y-5">
          <article className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#C6D4DF] bg-white p-5 shadow-sm">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#0F5CA9]">
                Feligrés seleccionado
              </span>
              <h2 className="text-xl font-bold text-[#002B5C]">
                {selectedPerson.nombreCompleto}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                DNI: <strong>{selectedPerson.dni || "No registrado"}</strong> · Nacimiento:{" "}
                <strong>{selectedPerson.fechaNacimiento || "No registrada"}</strong>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedPerson(null);
                setPaquete(null);
                setStep("search");
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-[#0F5CA9] bg-white px-4 py-2 text-xs font-bold text-[#0F5CA9] hover:bg-blue-50"
            >
              <ArrowLeft size={14} /> Buscar otra persona
            </button>
          </article>

          {loadingCerts || !paquete ? (
            <div className="flex items-center justify-center gap-2 rounded-[20px] border border-[#C6D4DF] bg-white py-14 text-sm text-slate-500">
              <Loader2 size={20} className="animate-spin text-[#0F5CA9]" />
              Verificando registros sacramentales...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {ORDEN_CERTIFICADOS.map((kind) => {
                const info = paquete.disponibilidad[kind];
                return (
                  <article
                    key={kind}
                    className={`flex flex-col justify-between rounded-[20px] border-2 bg-white p-5 shadow-sm ${
                      info.disponible ? "border-[#0F5CA9]" : "border-slate-200 opacity-85"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-base font-bold text-[#002B5C]">{info.titulo}</h3>
                        {info.disponible ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-[11px] font-bold text-green-700">
                            <CheckCircle2 size={13} /> Disponible
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-3 py-1 text-[11px] font-bold text-slate-600">
                            <XCircle size={13} /> No disponible
                          </span>
                        )}
                      </div>

                      {info.disponible ? (
                        <p className="mt-2 text-xs text-slate-600">
                          Registro encontrado en <strong>{info.parroquia || "Parroquia"}</strong>
                          {info.fechaRegistro ? ` (${info.fechaRegistro})` : ""}.
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-slate-500">
                          Esta persona no tiene este sacramento registrado; no es posible generar ni imprimir el certificado.
                        </p>
                      )}
                    </div>

                    <div className="mt-5 flex justify-end">
                      {info.disponible ? (
                        <button
                          type="button"
                          onClick={() => handleOpenCertPreview(kind)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#002B5C] px-4 py-2 text-xs font-bold text-white hover:bg-[#0F5CA9]"
                        >
                          <Printer size={14} /> Vista previa e imprimir
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          aria-disabled="true"
                          className="cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2 text-xs font-bold text-slate-400"
                        >
                          No disponible
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}