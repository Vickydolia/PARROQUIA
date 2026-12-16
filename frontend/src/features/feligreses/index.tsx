import { FormEvent, useMemo, useState, useEffect } from "react";
import {
  ArrowLeft,
  Baby,
  CalendarDays,
  Check,
  Church,
  CircleUserRound,
  Cross,
  Edit3,
  Eye,
  HeartHandshake,
  IdCard,
  MapPin,
  NotebookPen,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { recordEvent, recordFieldChange } from "../../lib/events";
import { apiFetch } from "../../lib/api";

type Mode = "list" | "profile" | "edit" | "new";
type SacramentRecordKind = "bautismo" | "comunion" | "confirmacion" | "matrimonio";
type SacramentHistoryRecord = {
  id: string;
  tipo_sacramento: SacramentRecordKind;
  fecha_evento: string;
  lugar_evento: string | null;
};

type FeligresesProps = {
  mode: Mode;
  onNavigate: (view: string) => void;
  onSaved: () => void;
  onDelete: () => void;
  onOpenCertificate: (kind: string) => void;
  onEditSacrament: (id: string, kind: SacramentRecordKind, personId: string) => void;
  onSelectPersonId: (personId: string) => void;
  initialPersonId?: string | null;
};

const getCurrentDateTime = () => {
  const now = new Date();

  const date = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

  return `${date} ${time}`;
};
const parishioners = [
  {
    id: "001",
    registrationDate: getCurrentDateTime(),
    names: "lucia Fernanda",
    lastNames: "Martínez López",
    dni: "0201-1992-00418",
    birth: "1992-08-14",
    civilStatus: "",
    sex: "",
    status: "Activo",
    phone: "",
    emergencyPhone: "",
    address: "Barrio El Centro, Trujillo, Colón",
    origin: "",
    observations: "",
    sacraments: {
      bautismo: { registered: false, date: "" },
      primeraComunion: { registered: false, date: "" },
      confirmacion: { registered: false, date: "" },
      matrimonio: { registered: false, date: "" },
    },
  },
  {
    id: "002",
    registrationDate: getCurrentDateTime(),
    names: "Joseph Antonio",
    lastNames: "Rivera García",
    dni: "0201-1987-01235",
    birth: "1987-02-22",
    civilStatus: "",
    sex: "",
    status: "Activo",
    phone: "",
    emergencyPhone: "",
    address: "Barrio Cristales, Trujillo, Colón",
    origin: "",
    observations: "",
    sacraments: {
      bautismo: { registered: false, date: "" },
      primeraComunion: { registered: false, date: "" },
      confirmacion: { registered: false, date: "" },
      matrimonio: { registered: false, date: "" },
    },
  },
  {
    id: "003",
    registrationDate: getCurrentDateTime(),
    names: "lili Lucía",
    lastNames: "Mejía Flores",
    dni: "0207-2001-00352",
    birth: "2001-11-06",
    civilStatus: "",
    sex: "",
    status: "Activo",
    phone: "",
    emergencyPhone: "",
    address: "Santa Fe, Colón",
    origin: "",
    observations: "",
    sacraments: {
      bautismo: { registered: false, date: "" },
      primeraComunion: { registered: false, date: "" },
      confirmacion: { registered: false, date: "" },
      matrimonio: { registered: false, date: "" },
    },
  },
  {
    id: "004",
    registrationDate: getCurrentDateTime(),
    names: "Carlos Enrique",
    lastNames: "Pineda Reyes",
    dni: "0201-1979-00873",
    birth: "1979-05-30",
    civilStatus: "",
    sex: "",
    status: "Inactivo",
    phone: "",
    emergencyPhone: "",
    address: "Barrio San Martín, Trujillo, Colón",
    origin: "",
    observations: "",
    sacraments: {
      bautismo: { registered: false, date: "" },
      primeraComunion: { registered: false, date: "" },
      confirmacion: { registered: false, date: "" },
      matrimonio: { registered: false, date: "" },
    },
  },
  {
    id: "005",
    registrationDate: getCurrentDateTime(),
    names: "Sofía Isabel",
    lastNames: "Hernández Cruz",
    dni: "0204-1998-00196",
    birth: "1998-09-19",
    civilStatus: "",
    sex: "",
    status: "Activo",
    phone: "",
    emergencyPhone: "",
    address: "Santa Rosa de Aguán, Colón",
    origin: "",
    observations: "",
    sacraments: {
      bautismo: { registered: false, date: "" },
      primeraComunion: { registered: false, date: "" },
      confirmacion: { registered: false, date: "" },
      matrimonio: { registered: false, date: "" },
    },
  },
];

const mapParishioner = (person: any) => ({
  id: String(person.id),
  registrationDate: person.creado_en
    ? new Date(person.creado_en).toLocaleString("es-HN")
    : (person.fecha_registro ?? ""),
  names: person.nombres ?? "",
  lastNames: person.apellidos ?? "",
  dni: person.numero_identidad ?? "",
  birth: person.fecha_nacimiento ?? "",
  civilStatus: person.estado_civil ?? "",
  sex: person.sexo === "masculino" ? "Hombre" : person.sexo === "femenino" ? "Mujer" : "",
  status: person.estado === "inactivo" ? "Inactivo" : "Activo",
  phone: person.telefono ?? "",
  emergencyPhone: person.telefono_emergencia ?? "",
  address: person.direccion ?? "",
  origin: person.lugar_origen ?? "",
  observations: person.observaciones ?? "",
  sacraments: {
    bautismo: { registered: false, date: "" },
    primeraComunion: { registered: false, date: "" },
    confirmacion: { registered: false, date: "" },
    matrimonio: { registered: false, date: "" },
  },
});

const fields = [
  { label: "Nombres", name: "names", placeholder: "María Fernanda" },
  { label: "Apellidos", name: "lastNames", placeholder: "Martínez López" },
  { label: "DNI", name: "dni", placeholder: "0201-1992-00418" },
  { label: "Fecha de nacimiento", name: "birth", type: "date" },
  { label: "Estado civil", name: "civilStatus", placeholder: "Soltera" },
  { label: "Sexo", name: "sex", placeholder: "Femenino" },
  { label: "Estado", name: "status", placeholder: "Activo" },
  { label: "Teléfono", name: "phone", placeholder: "9954-1287" },
  { label: "Teléfono de emergencia", name: "emergencyPhone", placeholder: "9721-4068" },
  { label: "Dirección", name: "address", placeholder: "Barrio El Centro, Trujillo" },
  { label: "Originario", name: "origin", placeholder: "Trujillo, Colón" },
];

function ModuleBar({
  title,
  backLabel,
  onBack,
}: {
  title: string;
  backLabel?: string;
  onBack?: () => void;
}) {
  return (
    <div className="mb-5 flex min-h-14 items-center justify-between rounded-[18px] bg-gradient-to-r from-[#002B5C] via-[#0F5CA9] to-[#4FA3E3] px-5 text-white shadow-sm">
      <div className="flex items-center gap-3">
        <Users size={31} fill="currentColor" strokeWidth={1.2} />
        <h1 className="text-[19px] font-bold">{title}</h1>
      </div>
      {backLabel && (
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 rounded-md bg-white px-3 py-1.5 text-[11px] font-bold text-[#002B5C] shadow-sm transition hover:bg-[#FEEB75]"
        >
          <ArrowLeft size={14} /> {backLabel}
        </button>
      )}
    </div>
  );
}

function ParishionerHeader({
  onEdit,
  person,
}: {
  onEdit: () => void;
  person: (typeof parishioners)[number];
}) {
  return (
    <article className="mb-5 rounded-[24px] border border-[#C6D4DF] bg-white/70 px-5 py-5 shadow-sm">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
        <div className="flex min-w-[260px] items-center gap-4">
          <div className="flex size-24 shrink-0 items-center justify-center rounded-full bg-[#EAB025] text-[#FFF5D1]">
            <CircleUserRound size={75} strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#002B5C]">
              {person.names} {person.lastNames}
            </h2>
            <span
              className={`mt-1 inline-block rounded-full px-3 py-1 text-[10px] font-bold ${
                person.status === "Inactivo"
                  ? "bg-red-100 text-red-700"
                  : "bg-[#9AF284] text-[#246A2B]"
              }`}
            >
              Feligrés {person.status === "Inactivo" ? "inactivo" : "activo"}
            </span>
          </div>
        </div>
        <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-3 border-[#91AAB9] sm:border-r">
            <IdCard size={31} className="text-black" strokeWidth={1.5} />
            <div>
              <strong className="block text-[13px] text-[#002B5C]">DNI</strong>
              <span className="text-[12px] text-slate-600">{person.dni}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 border-[#91AAB9] sm:border-r">
            <CalendarDays size={30} className="text-black" strokeWidth={1.5} />
            <div>
              <strong className="block text-[13px] text-[#002B5C]">Fecha de nacimiento</strong>
              <span className="text-[12px] text-slate-600">{person.birth}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <MapPin size={31} className="text-black" strokeWidth={1.5} />
            <div>
              <strong className="block text-[13px] text-[#002B5C]">Dirección</strong>
              <span className="text-[12px] text-slate-600">{person.address}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="self-start rounded-md border border-dashed border-[#002B5C] bg-white px-3 py-2 text-[11px] font-bold text-[#002B5C] hover:bg-slate-50"
        >
          <span className="flex items-center gap-2">
            <Pencil size={14} fill="#FEEB75" /> Editar perfil
          </span>
        </button>
      </div>
    </article>
  );
}

function ListView({
  onNavigate,
  onDelete,
  people,
  onSelectPerson,
}: Pick<FeligresesProps, "onNavigate" | "onDelete"> & {
  people: typeof parishioners;
  onSelectPerson: (person: (typeof parishioners)[number]) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("dni");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10; // Tamaño de página de paginacion
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return people;
    return people.filter((person) => {
      if (filter === "dni") return person.dni.includes(needle);
      if (filter === "nombre") {
        return person.names.toLowerCase().includes(needle);
      }
      return person.lastNames.toLowerCase().includes(needle);
    });
  }, [filter, people, query]);
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));

  const startIndex = (currentPage - 1) * pageSize;

  const paginatedResults = results.slice(startIndex, startIndex + pageSize);

  const displayedStart = results.length === 0 ? 0 : startIndex + 1;
  const displayedEnd = Math.min(startIndex + pageSize, results.length);

  return (
    <>
      <ModuleBar title="Gestión de feligreses" />
      <article className="rounded-[22px] border border-[#C5D6E2] bg-white/75 p-5 shadow-sm">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 text-[#002B5C]">
            <Users size={34} fill="#002B5C" />
            <h2 className="text-[20px] font-bold">Listado de feligreses</h2>
          </div>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-[#4FA3E3] px-4 py-1.5 text-[11px] font-bold text-white">
            <Users size={15} /> {people.length.toLocaleString("es-HN")}
          </span>
        </div>

        <div className="mb-3 flex flex-col gap-3 lg:flex-row">
          <div className="flex flex-1">
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCurrentPage(1);
                }}
                className="h-10 w-full rounded-l-lg border border-[#9DB5C5] bg-white pl-10 pr-3 text-sm outline-none focus:border-[#0F5CA9]"
                aria-label="Buscar feligreses"
              />
            </div>
            <button
              type="button"
              className="flex h-10 w-14 items-center justify-center rounded-r-lg bg-[#002B5C] text-white hover:bg-[#0F5CA9]"
              aria-label="Buscar"
            >
              <Search size={19} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCurrentPage(1);
            }}
            className="rounded-lg border border-dashed border-[#0F5CA9] px-4 py-2 text-[11px] font-bold text-[#0F5CA9]"
          >
            Limpiar filtros
          </button>
          <button
            type="button"
            onClick={() => onNavigate("feligreses-new")}
            className="rounded-lg bg-[#0F5CA9] px-7 py-2 text-[12px] font-bold text-white hover:bg-[#002B5C]"
          >
            Registrar
          </button>
        </div>

        <fieldset className="mb-5 flex flex-wrap items-center gap-5 text-[12px] text-slate-600">
          <legend className="mr-1 inline font-bold text-[#002B5C]">Filtrar por:</legend>
          {[
            ["dni", "DNI"],
            ["nombre", "Nombre"],
            ["apellido", "Apellido"],
          ].map(([value, label]) => (
            <label key={value} className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="filter"
                value={value}
                checked={filter === value}
                onChange={() => setFilter(value)}
                className="accent-[#0F5CA9]"
              />
              {label}
            </label>
          ))}
        </fieldset>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-[12px]">
            <thead className="bg-[#002B5C] text-white">
              <tr>
                {[
                  "Nombre completo",
                  "Número de identidad",
                  "Fecha de nacimiento",
                  "Estado",
                  "Acciones",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="border-r border-white/30 px-4 py-3 text-center font-semibold"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedResults.map((person) => (
                <tr
                  key={person.id}
                  className="border-b border-[#9EC4E2] text-slate-600 hover:bg-[#EEF6FC]"
                >
                  <td className="px-4 py-3 font-semibold text-[#002B5C]">
                    {person.names} {person.lastNames}
                  </td>
                  <td className="px-4 py-3 text-center">{person.dni}</td>
                  <td className="px-4 py-3 text-center">{person.birth}</td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                        person.status === "Activo"
                          ? "bg-green-100 text-green-700"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {person.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        aria-label={`Ver perfil de ${person.names} ${person.lastNames}`}
                        onClick={() => {
                          onSelectPerson(person);
                          onNavigate("feligreses-profile");
                        }}
                        className="flex size-7 items-center justify-center rounded-full bg-[#0F5CA9] text-white"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Editar ${person.names} ${person.lastNames}`}
                        onClick={() => {
                          onSelectPerson(person);
                          onNavigate("feligreses-edit");
                        }}
                        className="flex size-7 items-center justify-center rounded-full bg-[#F4CF2F] text-[#002B5C]"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar ${person.names} ${person.lastNames}`}
                        onClick={() => {
                          recordEvent("activity", "Feligreses", "Solicitud de eliminación");
                          onDelete();
                        }}
                        className="flex size-7 items-center justify-center rounded-full bg-[#CF3D32] text-white"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5 flex flex-col gap-3 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {displayedStart} - {displayedEnd} de {results.length} registros
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage === 1}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Anterior
            </button>

            <span className="px-2 font-semibold text-[#002B5C]">
              Página {currentPage} de {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              disabled={currentPage >= totalPages}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        </div>
      </article>
    </>
  );
}

function HistoryTab({
  loading,
  records,
  onNavigate,
  onOpenCertificate,
  onEditSacrament,
  person,
}: Pick<FeligresesProps, "onNavigate" | "onOpenCertificate" | "onEditSacrament"> & {
  loading: boolean;
  records: SacramentHistoryRecord[];
  person: (typeof parishioners)[number];
}) {
  const sacramentDefinitions = [
    {
      kind: "bautismo",
      key: "bautismo",
      sacramentKind: "bautismo",
      title: "Bautismo",
      icon: Baby,
    },
    {
      kind: "primera-comunion",
      key: "primeraComunion",
      sacramentKind: "comunion",
      title: "Primera comunión",
      icon: Church,
    },
    {
      kind: "confirmacion",
      key: "confirmacion",
      sacramentKind: "confirmacion",
      title: "Confirmación",
      icon: Cross,
    },
    {
      kind: "matrimonio",
      key: "matrimonio",
      sacramentKind: "matrimonio",
      title: "Matrimonio",
      icon: HeartHandshake,
    },
  ] as const;

  const sacraments = sacramentDefinitions.map((item) => ({
    ...item,
    record: records.find((record) => record.tipo_sacramento === item.sacramentKind) ?? null,
  }));
  return (
    <div>
      <h3 className="mb-5 text-[18px] font-bold text-[#002B5C]">Historial de sacramentos</h3>
      {loading && (
        <p role="status" className="mb-4 text-sm text-slate-500">
          Consultando historial sacramental…
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {sacraments.map((item, index) => {
          const Icon = item.icon;
          const blue = index % 2 === 0;
          const record = item.record;
          const registered = record !== null;
          return (
            <article
              key={item.kind}
              className={`rounded-[20px] border-2 bg-white p-4 text-center ${
                blue ? "border-[#0F5CA9]" : "border-[#DCA123]"
              }`}
            >
              <div
                className={`mx-auto flex size-12 items-center justify-center rounded-full ${
                  blue ? "bg-[#E4F2FC] text-[#0F5CA9]" : "bg-[#FFF4CE] text-[#DCA123]"
                }`}
              >
                <Icon size={27} />
              </div>
              <h4 className="mt-2 font-bold text-[#002B5C]">{item.title}</h4>
              <span
                className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold ${
                  registered ? "bg-green-100 text-green-700" : "bg-slate-200 text-slate-500"
                }`}
              >
                {registered && <Check size={10} />} {registered ? "Registrado" : "No registrado"}
              </span>
              {record ? (
                <>
                  <dl className="my-3 text-left text-[10px] text-slate-500">
                    <div className="flex justify-between gap-2 border-b py-1">
                      <dt>Fecha</dt>
                      <dd className="font-semibold text-[#002B5C]">{record.fecha_evento}</dd>
                    </div>
                    <div className="flex justify-between gap-2 py-1">
                      <dt>Parroquia</dt>
                      <dd className="text-right font-semibold text-[#002B5C]">
                        {record.lugar_evento || "Sin registrar"}
                      </dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    onClick={() => onOpenCertificate(item.sacramentKind)}
                    className="text-[11px] font-bold text-[#0F5CA9] underline"
                  >
                    <FileText size={12} />
                    Ver certificado
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditSacrament(record.id, item.sacramentKind, person.id)}
                    className="flex items-center gap-1 rounded-lg border border-[#0F5CA9] px-3 py-2 text-[10px] font-bold text-[#002B5C]"
                  >
                    <Pencil size={12} />
                    Editar acta
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate(item.kind)}
                  className="mx-auto mt-3 block rounded-lg bg-[#0F5CA9] px-4 py-2 text-[10px] font-bold text-white"
                >
                  Agregar {item.title.toLowerCase()}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function ProfileView({
  onEditSacrament,
  onNavigate,
  onOpenCertificate,
  person,
}: Pick<FeligresesProps, "onNavigate" | "onOpenCertificate" | "onEditSacrament"> & {
  person: (typeof parishioners)[number];
}) {
  const [tab, setTab] = useState<"history" | "personal" | "notes">("history");
  const [records, setRecords] = useState<SacramentHistoryRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadSacraments() {
      setLoadingRecords(true);
      setHistoryError("");
      try {
        const response = await apiFetch(`/feligreses/${encodeURIComponent(person.id)}/sacramentos`);
        const result: unknown = await response.json();
        if (!response.ok) {
          throw new Error(
            result &&
              typeof result === "object" &&
              "error" in result &&
              typeof result.error === "string"
              ? result.error
              : "No se pudo consultar el historial.",
          );
        }
        if (
          !result ||
          typeof result !== "object" ||
          !("sacramentos" in result) ||
          !Array.isArray(result.sacramentos)
        ) {
          throw new Error("La API devolvió un historial sacramental no válido.");
        }
        const validRecords = result.sacramentos.filter((record): record is SacramentHistoryRecord =>
          Boolean(
            record &&
            typeof record === "object" &&
            "id" in record &&
            typeof record.id === "string" &&
            "tipo_sacramento" in record &&
            ["bautismo", "comunion", "confirmacion", "matrimonio"].includes(
              String(record.tipo_sacramento),
            ) &&
            "fecha_evento" in record &&
            typeof record.fecha_evento === "string" &&
            "lugar_evento" in record &&
            (typeof record.lugar_evento === "string" || record.lugar_evento === null),
          ),
        );
        if (!cancelled) setRecords(validRecords);
      } catch (error) {
        if (!cancelled) {
          setHistoryError(
            error instanceof Error ? error.message : "No se pudo consultar el historial.",
          );
          setRecords([]);
        }
      } finally {
        if (!cancelled) setLoadingRecords(false);
      }
    }

    void loadSacraments();
    return () => {
      cancelled = true;
    };
  }, [person.id]);

  const tabs = [
    { key: "history", label: "Historial de sacramentos", icon: Church },
    { key: "personal", label: "Datos personales", icon: UserRound },
    { key: "notes", label: "Observaciones", icon: NotebookPen },
  ] as const;
  return (
    <>
      <ModuleBar
        title="Feligreses"
        backLabel="Volver al listado"
        onBack={() => onNavigate("feligreses-list")}
      />
      <ParishionerHeader onEdit={() => onNavigate("feligreses-edit")} person={person} />
      <div className="flex overflow-x-auto">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`flex min-w-[210px] flex-1 items-center justify-center gap-2 rounded-t-[14px] border border-b-0 px-4 py-3 text-[12px] font-bold ${
                tab === item.key
                  ? "bg-white text-[#002B5C]"
                  : "border-[#C6D4DF] bg-slate-50 text-slate-500"
              }`}
            >
              <Icon size={17} className={tab === item.key ? "text-[#0F5CA9]" : ""} />
              {item.label}
            </button>
          );
        })}
      </div>
      <article className="min-h-[315px] rounded-b-[24px] rounded-tr-[24px] border border-[#C6D4DF] bg-white/75 p-6 shadow-sm">
        {tab === "history" && (
          <>
            {historyError && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                No se pudo cargar el historial sacramental: {historyError}
              </p>
            )}
            <HistoryTab
              loading={loadingRecords}
              records={records}
              onEditSacrament={onEditSacrament}
              onNavigate={onNavigate}
              onOpenCertificate={onOpenCertificate}
              person={person}
            />
          </>
        )}
        {tab === "personal" && (
          <div>
            <h3 className="mb-6 text-[18px] font-bold text-[#002B5C]">Datos personales</h3>
            <dl className="grid max-w-3xl grid-cols-1 gap-x-12 gap-y-5 sm:grid-cols-2">
              {[
                ["Nombres", person.names || "Sin registrar"],
                ["Apellidos", person.lastNames || "Sin registrar"],
                ["DNI", person.dni || "Sin registrar"],
                ["Fecha de nacimiento", person.birth || "Sin registrar"],
                ["Sexo", person.sex || "Sin especificar"],
                ["Estado civil", person.civilStatus || "Sin especificar"],
                ["Teléfono", person.phone || "Sin registrar"],
                ["Teléfono de emergencia", person.emergencyPhone || "Sin registrar"],
                ["Dirección", person.address || "Sin registrar"],
                ["Originario", person.origin || "Sin registrar"],
                ["Fecha de registro", person.registrationDate || "Sin registrar"],
              ].map(([label, value]) => (
                <div key={label} className="border-b border-slate-200 pb-2">
                  <dt className="text-[11px] font-bold text-slate-500">{label}:</dt>
                  <dd className="mt-1 text-[13px] font-semibold text-[#002B5C]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {tab === "notes" && (
          <div>
            <h3 className="mb-5 text-[18px] font-bold text-[#002B5C]">Observaciones</h3>

            <div className="min-h-44 w-full rounded-xl border border-[#9DB5C5] bg-slate-50 p-4 text-sm text-slate-600">
              {person.observations || "No hay observaciones registradas."}
            </div>
          </div>
        )}
      </article>
    </>
  );
}

function FormView({
  mode,
  onNavigate,
  onSaved,
  onSaveObservations,
  onUpdatePerson,
  person,
}: Pick<FeligresesProps, "mode" | "onNavigate" | "onSaved"> & {
  onSaveObservations: (comment: string) => void;
  onUpdatePerson: (updatedPerson: (typeof parishioners)[number]) => void;
  person: (typeof parishioners)[number] | null;
}) {
  const editing = mode === "edit";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const updatedPerson = {
      id: editing && person ? person.id : String(Date.now()),
      registrationDate: editing && person ? person.registrationDate : getCurrentDateTime(),
      names: String(formData.get("names") || ""),
      lastNames: String(formData.get("lastNames") || ""),
      dni: String(formData.get("dni") || ""),
      birth: String(formData.get("birth") || ""),
      civilStatus: String(formData.get("civilStatus") || ""),
      sex: String(formData.get("sex") || ""),
      status: String(formData.get("status") || "Activo"),
      phone: String(formData.get("phone") || ""),
      emergencyPhone: String(formData.get("emergencyPhone") || ""),
      address: String(formData.get("address") || ""),
      origin: String(formData.get("origin") || ""),
      observations: String(formData.get("observations") || ""),
      sacraments:
        editing && person
          ? person.sacraments
          : {
              bautismo: { registered: false, date: "" },
              primeraComunion: { registered: false, date: "" },
              confirmacion: { registered: false, date: "" },
              matrimonio: { registered: false, date: "" },
            },
    };

    if (!editing) {
      const missingFields = [];
      if (!updatedPerson.dni.trim()) missingFields.push("DNI");
      if (!updatedPerson.origin.trim()) missingFields.push("Lugar de origen");
      if (!updatedPerson.sex || updatedPerson.sex === "--- Sin especificar ---") {
        missingFields.push("Sexo");
      }
      if (!updatedPerson.civilStatus || updatedPerson.civilStatus === "--- Sin especificar ---") {
        missingFields.push("Estado civil");
      }

      if (missingFields.length > 0) {
        alert(`Completa los siguientes campos obligatorios: ${missingFields.join(", ")}`);
        return;
      }
    }

    const sexo =
      updatedPerson.sex === "Hombre"
        ? "masculino"
        : updatedPerson.sex === "Mujer"
          ? "femenino"
          : null;
    const estadoCivil = updatedPerson.civilStatus
      .toLowerCase()
      .replace("sin especificar", "")
      .trim();
    const estadoCivilBD = estadoCivil
      ? sexo === "femenino"
        ? `${estadoCivil}a`
        : estadoCivil
      : null;

    try {
      const respuesta = await apiFetch(
        editing ? `/feligreses/${encodeURIComponent(updatedPerson.id)}` : "/feligreses",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nombres: updatedPerson.names,
            apellidos: updatedPerson.lastNames,
            numero_identidad: updatedPerson.dni || null,
            fecha_nacimiento: updatedPerson.birth || null,
            sexo,
            estado_civil: estadoCivilBD,
            telefono: updatedPerson.phone || null,
            telefono_emergencia: updatedPerson.emergencyPhone || null,
            direccion: updatedPerson.address || null,
            lugar_origen: updatedPerson.origin || null,
            estado: updatedPerson.status === "Inactivo" ? "inactivo" : "activo",
            observaciones: updatedPerson.observations || null,
          }),
        },
      );
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        throw new Error(
          datos.error ||
            (editing ? "No se pudieron guardar los cambios." : "No se pudo registrar el feligrés."),
        );
      }

      const savedPerson = mapParishioner(datos.feligres);
      recordEvent(
        "record",
        "Feligreses",
        editing ? "Registro de feligrés actualizado" : "Registro de feligrés creado",
      );
      onUpdatePerson(savedPerson);
      onSaveObservations(savedPerson.observations);
      onSaved();
      if (!editing) onNavigate("feligreses-profile");
    } catch (error) {
      console.error(
        editing ? "Error al modificar feligrés:" : "Error al registrar feligrés:",
        error,
      );
      alert(
        error instanceof Error
          ? error.message
          : editing
            ? "Ocurrió un error al guardar los cambios."
            : "Ocurrió un error al registrar el feligrés.",
      );
    }
  }
  return (
    <div className="mx-auto max-w-[680px]">
      <div className="mb-5 flex flex-col gap-4 rounded-[22px] border border-[#C6D4DF] bg-white/80 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-full bg-[#FEEB75] text-[#0F5CA9]">
            {editing ? <Edit3 size={23} /> : <Plus size={25} />}
          </div>
          <div>
            <h1 className="text-[19px] font-bold text-[#002B5C]">
              {editing ? "Editar perfil" : "Agregar nuevo feligrés"}
            </h1>
            <p className="text-[9px] text-slate-500">
              {editing
                ? "Modifique los datos personales del feligrés"
                : "Ingrese los datos para registrar un nuevo feligrés"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(editing ? "feligreses-profile" : "feligreses-list")}
          className="flex items-center justify-center gap-2 rounded-md border border-dashed border-[#0F5CA9] px-3 py-2 text-[10px] font-bold text-[#002B5C]"
        >
          <ArrowLeft size={13} />
          {editing ? "Volver al perfil" : "Volver al listado"}
        </button>
      </div>

      <form
        onSubmit={submit}
        onChangeCapture={(event) =>
          recordFieldChange(event.currentTarget, "Feligreses", event.target)
        }
        className="rounded-[22px] border border-[#C6D4DF] bg-white/80 p-6 shadow-sm"
      >
        <h2 className="mb-6 text-[16px] font-bold text-[#0F5CA9]">Datos personales</h2>
        <div className="grid grid-cols-1 gap-x-7 gap-y-5 sm:grid-cols-2">
          {fields.map((field) => (
            <label key={field.name} className="text-[11px] font-bold text-[#002B5C]">
              {field.label}

              {field.name === "civilStatus" || field.name === "sex" || field.name === "status" ? (
                <select
                  name={field.name}
                  defaultValue={
                    editing && person
                      ? (person[field.name as keyof typeof person] as string) ||
                        (field.name === "status" ? "Activo" : "--- Sin especificar ---")
                      : field.name === "status"
                        ? "Activo"
                        : "--- Sin especificar ---"
                  }
                  className="mt-2 h-9 w-full rounded-md border border-[#8DABB9] bg-white px-3 text-[12px] font-normal text-slate-700 outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
                >
                  {(field.name === "civilStatus"
                    ? ["--- Sin especificar ---", "Soltero", "Casado", "Viudo", "Divorciado"]
                    : field.name === "sex"
                      ? ["--- Sin especificar ---", "Hombre", "Mujer"]
                      : ["Activo", "Inactivo"]
                  ).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type ?? "text"}
                  name={field.name}
                  inputMode={
                    ["dni", "phone", "emergencyPhone"].includes(field.name) ? "numeric" : "text"
                  }
                  onInput={(event) => {
                    if (field.name === "dni") {
                      const numbers = event.currentTarget.value.replace(/\D/g, "").slice(0, 13);

                      event.currentTarget.value =
                        numbers.length > 4
                          ? numbers.slice(0, 4) +
                            "-" +
                            numbers.slice(4, 8) +
                            (numbers.length > 8 ? "-" + numbers.slice(8) : "")
                          : numbers;
                    }

                    if (["phone", "emergencyPhone"].includes(field.name)) {
                      event.currentTarget.value = event.currentTarget.value.replace(/\D/g, "");
                    }

                    if (["names", "lastNames", "origin"].includes(field.name)) {
                      event.currentTarget.value = event.currentTarget.value.replace(
                        /[^a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]/g,
                        "",
                      );
                    }
                  }}
                  defaultValue={
                    editing && person
                      ? ((person[field.name as keyof typeof person] as string) ?? "")
                      : undefined
                  }
                  className="mt-2 h-9 w-full rounded-md border border-[#8DABB9] bg-white px-3 text-[12px] font-normal text-slate-700 outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
                />
              )}
            </label>
          ))}
        </div>
        <br></br>
        <label className="block text-[11px] font-bold text-[#002B5C]">
          Observaciones
          <textarea
            name="observations"
            rows={3}
            defaultValue={editing && person ? person.observations : ""}
            onInput={(event) => {
              event.currentTarget.value = event.currentTarget.value.replace(
                /[^a-zA-ZáéíóúÁÉÍÓÚüÜñÑ0-9\s.,;:¿?¡!()'-]/g,
                "",
              );
            }}
            placeholder="Escriba alguna observación sobre el feligrés..."
            className="mt-2 w-full rounded-md border border-[#8DABB9] bg-white px-3 py-2 text-[12px] font-normal text-slate-700 outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
          />
        </label>
        <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => onNavigate(editing ? "feligreses-profile" : "feligreses-list")}
            className="min-w-36 rounded-lg border border-[#0F5CA9] bg-white px-5 py-2.5 text-[12px] font-bold text-[#0F5CA9]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="min-w-48 rounded-lg bg-[#0F5CA9] px-5 py-2.5 text-[12px] font-bold text-white hover:bg-[#002B5C]"
          >
            {editing ? "Guardar cambios" : "Guardar feligrés"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Feligreses({
  mode,
  onNavigate,
  onSaved,
  onDelete,
  onOpenCertificate,
  onEditSacrament,
  onSelectPersonId,
  initialPersonId,
}: FeligresesProps) {
  const [parishionerData, setParishionerData] = useState<(typeof parishioners)[number][]>([]);
  const [observations, setObservations] = useState("");
  const [selectedPerson, setSelectedPerson] = useState<(typeof parishioners)[number] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cargarFeligreses = async () => {
      try {
        const respuesta = await apiFetch("/feligreses");

        if (!respuesta.ok) {
          throw new Error("No se pudieron cargar los feligreses.");
        }

        const datos: unknown = await respuesta.json();
        if (
          !datos ||
          typeof datos !== "object" ||
          !("feligreses" in datos) ||
          !Array.isArray(datos.feligreses)
        ) {
          throw new Error("El servidor devolvió una lista de feligreses no válida.");
        }

        const feligreses = datos.feligreses.map(mapParishioner);

        if (!cancelled) setParishionerData(feligreses);
      } catch (error) {
        console.error("Error al cargar feligreses:", error);
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "No se pudieron cargar los feligreses desde el servidor.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void cargarFeligreses();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!initialPersonId) return;
    const person = parishionerData.find((candidate) => candidate.id === initialPersonId);
    if (person) setSelectedPerson(person);
  }, [initialPersonId, parishionerData]);

  const handleSavePerson = (updatedPerson: (typeof parishioners)[number]) => {
    if (mode === "edit") {
      setParishionerData((current) =>
        current.map((person) => (person.id === updatedPerson.id ? updatedPerson : person)),
      );
    } else {
      setParishionerData((current) => [...current, updatedPerson]);
    }

    setSelectedPerson(updatedPerson);
  };
  return (
    <section className="mx-auto w-full max-w-[1180px] px-4 py-7 sm:px-7">
      {mode === "list" && (
        <>
          {loading && (
            <p role="status" className="mb-4 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
              Cargando feligreses desde la base de datos…
            </p>
          )}
          {loadError && (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              No se pudo cargar el listado de feligreses: {loadError}
            </p>
          )}
          <ListView
            onNavigate={onNavigate}
            onDelete={onDelete}
            people={parishionerData}
            onSelectPerson={(person) => {
              setSelectedPerson(person);
              onSelectPersonId(person.id);
            }}
          />
        </>
      )}
      {mode === "profile" &&
        (selectedPerson || parishionerData[0] ? (
          <ProfileView
            onNavigate={onNavigate}
            onOpenCertificate={onOpenCertificate}
            onEditSacrament={onEditSacrament}
            person={selectedPerson ?? parishionerData[0]}
          />
        ) : (
          <p
            role={loading ? "status" : "alert"}
            className="rounded-xl bg-blue-50 px-4 py-3 text-sm"
          >
            {loading
              ? "Cargando perfil del feligrés…"
              : loadError || "No se encontró el feligrés seleccionado."}
          </p>
        ))}
      {(mode === "edit" || mode === "new") && (
        <FormView
          mode={mode}
          onNavigate={onNavigate}
          onSaved={onSaved}
          onSaveObservations={setObservations}
          onUpdatePerson={handleSavePerson}
          person={mode === "edit" ? selectedPerson : null}
        />
      )}
    </section>
  );
}

export default Feligreses;
