
import { BookOpen, Church, Eraser, Search, UsersRound } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiFetch } from "../../lib/api";
import { recordEvent, recordFieldChange } from "../../lib/events";

type SacramentKind = "bautismo" | "comunion" | "confirmacion" | "matrimonio";

const sacramentLabels: Record<SacramentKind, string> = {
  bautismo: "Bautismo",
  comunion: "Primera Comunión",
  confirmacion: "Confirmación",
  matrimonio: "Matrimonio",
};

type SacramentFormProps = {
  kind: SacramentKind;
  onCancel: () => void;
  onSaved: () => void;
  recordId?: string;
};

type Parish = {
  id: number;
  nombre: string;
};

type Field = {
  label: string;
  type?: "text" | "date" | "select" | "textarea" | "parroquia";
  options?: string[];
  span?: 1 | 2 | 3;
  required?: boolean;
};

type Section = {
  title: string;
  fields: Field[];
};

type Parishioner = {
  id: string;
  name: string;
  dni: string;
  birth: string;
  status: string;
  address: string;
};

type SacramentRecord = {
  id: string;
  tipo_sacramento: SacramentKind;
  feligres_id: string | null;
  lugar_evento_id: string | null;
  fecha_evento: string;
  oficiante: string;
  numero_libro: string | null;
  pagina_folio: string | null;
  numero_partida: string | null;
  lugar_emision: string | null;
  fecha_emision: string | null;
  observaciones: string | null;
  datos_adicionales: Record<string, string>;
  participantes: {
    feligres_id: string | null;
    rol_participacion: string;
    nombre_completo: string;
  }[];
};

const sacramentFields: Record<
  SacramentKind,
  { fecha: string; lugar: string; oficiante: string; lugarEmision: string; fechaEmision: string }
> = {
  bautismo: {
    fecha: "fecha_del_bautismo",
    lugar: "lugar_del_bautismo",
    oficiante: "sacerdote_oficiante_rev_p",
    lugarEmision: "lugar_de_emision",
    fechaEmision: "fecha_de_emision",
  },
  comunion: {
    fecha: "fecha_de_la_primera_comunion",
    lugar: "lugar_de_la_celebracion",
    oficiante: "sacerdote_celebrante_rev_p",
    lugarEmision: "lugar_de_emision",
    fechaEmision: "fecha_de_emision",
  },
  confirmacion: {
    fecha: "fecha_de_confirmacion",
    lugar: "parroquia_iglesia_de_celebracion",
    oficiante: "realizada_por_monsenor",
    lugarEmision: "ciudad_de_emision",
    fechaEmision: "fecha_de_emision",
  },
  matrimonio: {
    fecha: "fecha_del_matrimonio",
    lugar: "iglesia_o_templo_de_celebracion",
    oficiante: "sacerdote_u_oficiante_en_presencia_del_r_p",
    lugarEmision: "lugar_de_expedicion_de_la_constancia",
    fechaEmision: "fecha_de_expedicion",
  },
};

const sharedBookFields: Field[] = [
  { label: "Libro No.", type: "text" },
  { label: "Pág. / Folio", type: "text" },
  { label: "Partida No.", type: "text" },
];

const formContent: Record<
  SacramentKind,
  { title: string; barTitle: string; sections: Section[] }
> = {
  bautismo: {
    title: "Formulario Registro de Bautismos",
    barTitle: "Registro de Sacramentos - Bautismo",
    sections: [
      { title: "Referencia del Libro Físico", fields: sharedBookFields },
      {
        title: "Datos de la Celebración",
        fields: [
          { label: "Lugar del Bautismo", type: "parroquia", span: 2, required: true },
          { label: "Fecha del Bautismo", type: "date", required: true },
          { label: "Sacerdote Oficiante (Rev. P.)", span: 3, required: true },
        ],
      },
      {
        title: "Datos del Bautizado y Nacimiento",
        fields: [
          { label: "Nombre(s) del niño(a)", span: 2, required: true },
          { label: "Fecha de nacimiento", type: "date" },
          { label: "Lugar de nacimiento", span: 2 },
          { label: "Sexo", type: "select", options: ["Femenino", "Masculino"] },
        ],
      },
      {
        title: "Datos de los Padres y Filiación",
        fields: [
          { label: "Nombre del padre", span: 3 },
          { label: "Nombre de la madre", span: 3 },
        ],
      },
      {
        title: "Testigos y Autoridades",
        fields: [
          { label: "Padrino" },
          { label: "Madrina" },
          { label: "Celebrante" },
        ],
      },
      {
        title: "Cierre y Notas Oficiales",
        fields: [
          { label: "Lugar de emisión", span: 2 },
          { label: "Fecha de emisión", type: "date" },
          { label: "Observaciones", type: "textarea", span: 3 },
        ],
      },
    ],
  },

  comunion: {
    title: "Formulario Registro de Primera Comunión",
    barTitle: "Registro de Sacramentos - Primera Comunión",
    sections: [
      { title: "Referencia del Libro Físico", fields: sharedBookFields },
      {
        title: "Datos del Comulgante y Nacimiento",
        fields: [
          { label: "Nombre completo", span: 2, required: true },
          { label: "Sexo", type: "select", options: ["Femenino", "Masculino"] },
          { label: "Lugar de nacimiento", span: 2 },
          { label: "Fecha de nacimiento", type: "date" },
        ],
      },
      {
        title: "Datos de los Padres y Filiación",
        fields: [
          { label: "Nombre del padre", span: 3 },
          { label: "Nombre de la madre", span: 3 },
          { label: "Bautizado en", span: 2 },
          { label: "Fecha de bautismo", type: "date" },
          { label: "Celebrante del bautismo", span: 3 },
        ],
      },
      {
        title: "Datos de la Celebración",
        fields: [
          { label: "Lugar de la celebración", type: "parroquia", span: 2, required: true },
          { label: "Fecha de la Primera Comunión", type: "date", required: true },
          { label: "Sacerdote Celebrante (Rev. P.)", span: 3, required: true },
        ],
      },
      {
        title: "Cierre y Emisión",
        fields: [
          { label: "Lugar de emisión", span: 2 },
          { label: "Fecha de emisión", type: "date" },
        ],
      },
    ],
  },

  confirmacion: {
    title: "Formulario Registro de Confirmación",
    barTitle: "Registro de Sacramentos - Confirmación",
    sections: [
      { title: "Referencia del Libro Físico", fields: sharedBookFields },
      {
        title: "Datos de la Celebración",
        fields: [
          { label: "Parroquia / Iglesia de celebración", type: "parroquia", span: 2, required: true },
          { label: "Fecha de confirmación", type: "date", required: true },
          { label: "Realizada por Monseñor", span: 3, required: true },
        ],
      },
      {
        title: "Datos del Confirmado y Antecedentes",
        fields: [
          { label: "Nombre del confirmando", span: 2, required: true },
          { label: "Fecha de nacimiento", type: "date" },
          { label: "Lugar de nacimiento", span: 2 },
          { label: "Fecha de bautismo", type: "date" },
          { label: "Bautizado en", span: 3 },
        ],
      },
      {
        title: "Datos de los Padres y Filiación",
        fields: [
          { label: "Nombre del padre", span: 3 },
          { label: "Nombre de la madre", span: 3 },
          { label: "Nombre del padrino o madrina", span: 3 },
        ],
      },
      {
        title: "Cierre y Emisión",
        fields: [
          { label: "Ciudad de emisión", span: 2 },
          { label: "Fecha de emisión", type: "date" },
        ],
      },
    ],
  },

  matrimonio: {
    title: "Formulario Registro de Celebración Matrimonial",
    barTitle: "Registro de Sacramentos - Matrimonio",
    sections: [
      { title: "Referencia del Libro Físico", fields: sharedBookFields },
      {
        title: "Datos de la Celebración Matrimonial",
        fields: [
          { label: "Iglesia o templo de celebración", type: "parroquia", span: 2, required: true },
          { label: "Fecha del matrimonio", type: "date", required: true },
          { label: "Sacerdote u Oficiante (En presencia del R.P.)", span: 3, required: true },
        ],
      },
      {
        title: "Datos de los Contrayentes",
        fields: [
          { label: "Nombre completo del esposo", span: 3, required: true },
          { label: "Nombre completo de la esposa", span: 3, required: true },
        ],
      },
      {
        title: "Testigos del Matrimonio",
        fields: [
          { label: "Testigo 1", span: 3 },
          { label: "Testigo 2", span: 3 },
        ],
      },
      {
        title: "Cierre y Emisión",
        fields: [
          { label: "Lugar de expedición de la constancia", span: 2 },
          { label: "Fecha de expedición", type: "date" },
        ],
      },
    ],
  },
};

function fieldSpan(span: Field["span"]) {
  if (span === 3) return "md:col-span-3";
  if (span === 2) return "md:col-span-2";
  return "";
}

const patronNombre =
  "^[\\p{L}]+(?:(?:[ .']|\\u002D)[\\p{L}]+)*$";

const patronLugar =
  "^[\\p{L}\\p{N}]+(?:(?:[ .,'#]|\\u002D)[\\p{L}\\p{N}]+)*$";

const regexNombre = /^[\p{L}]+(?:[ .'-][\p{L}]+)*$/u;

const regexLugar =
  /^[\p{L}\p{N}]+(?:[ .,'#-][\p{L}\p{N}]+)*$/u;

function InputField({
  field,
  index,
  parishes,
  initialValues,
}: {
  field: Field;
  index: number;
  parishes: Parish[];
  initialValues?: Record<string, string>;
}) {
  const id = `sacrament-field-${index}-${field.label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;

  const name = field.label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  const classes =
    "h-8 w-full rounded-[5px] border border-[#86a0ad] bg-white px-2 text-[11px] text-[#163a58] outline-none transition focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20";

  const esCampoNombre =
    /nombre|padre|madre|padrino|madrina|esposo|esposa|testigo|sacerdote|oficiante|monsenor|celebrante/.test(name);

  const esCampoLugar =
    /lugar|parroquia|iglesia|templo|ciudad|bautizado_en/.test(name);

  return (
    <label className={`block min-w-0 ${fieldSpan(field.span)}`} htmlFor={id}>
      <span className="mb-1 block text-[10px] font-bold text-[#163a58]">
        {field.label}
      </span>

      {field.type === "parroquia" ? (
        <select
          className={classes}
          defaultValue={initialValues?.[name] ?? ""}
          id={id}
          name={name}
          required={field.required}
        >
          <option disabled value="">Seleccionar parroquia</option>
          {parishes.map((parish) => (
            <option key={parish.id} value={parish.id}>
              {parish.nombre}
            </option>
          ))}
        </select>
      ) : field.type === "select" ? (
        <select
          className={classes}
          defaultValue={initialValues?.[name] ?? ""}
          id={id}
          name={name}
          required={field.required}
        >
          <option disabled value="">Seleccionar</option>
          {field.options?.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      ) : field.type === "textarea" ? (
        <textarea
          className={`${classes} min-h-16 resize-y py-2`}
          id={id}
          name={name}
          defaultValue={initialValues?.[name] ?? ""}
          placeholder="Escriba aquí..."
          required={field.required}
        />
      ) : (
        <input
          className={classes}
          id={id}
          name={name}
          defaultValue={initialValues?.[name] ?? ""}
          type={field.type ?? "text"}
          required={field.required}
          pattern={
            field.type === "date"
              ? undefined
              : esCampoNombre
                ? patronNombre
                : esCampoLugar
                  ? patronLugar
                  : undefined
          }
          title={
            esCampoNombre
              ? "Ingrese solamente letras, espacios, puntos, apóstrofes o guiones."
              : esCampoLugar
                ? "Ingrese un lugar válido."
                : undefined
          }
          onChange={(event) => {
            event.currentTarget.setCustomValidity("");
          }}
        />
      )}
    </label>
  );
}

export default function SacramentForm({
  kind,
  onCancel,
  onSaved,
  recordId,
}: SacramentFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const content = formContent[kind];
  const moduleName = `Sacramentos · ${sacramentLabels[kind]}`;

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<Parishioner[]>([]);
  const [selectedParishionerId, setSelectedParishionerId] = useState<string | null>(null);
  const [selectedSpouseId, setSelectedSpouseId] = useState<string | null>(null);
  const [selectedWifeId, setSelectedWifeId] = useState<string | null>(null);
  const [marriageTarget, setMarriageTarget] = useState<"esposo" | "esposa">("esposo");
  const [searchMessage, setSearchMessage] = useState("");
  const [parishes, setParishes] = useState<Parish[]>([]);
  const [parishesError, setParishesError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [recordData, setRecordData] = useState<SacramentRecord | null>(null);
  const [initialValues, setInitialValues] = useState<Record<string, string>>();
  const [loadingRecord, setLoadingRecord] = useState(Boolean(recordId));
  const [recordError, setRecordError] = useState("");

  useEffect(() => {
    if (!recordId) {
      setLoadingRecord(false);
      return;
    }

    const currentRecordId = recordId;
    let cancelled = false;
    async function loadRecord() {
      setLoadingRecord(true);
      setRecordError("");
      try {
        const response = await apiFetch(`/sacramentos/${encodeURIComponent(currentRecordId)}`);
        const result: unknown = await response.json();
        if (!response.ok) {
          throw new Error(
            result &&
              typeof result === "object" &&
              "error" in result &&
              typeof result.error === "string"
              ? result.error
              : "No se pudo cargar el sacramento.",
          );
        }
        if (
          !result ||
          typeof result !== "object" ||
          !("sacramento" in result) ||
          !result.sacramento ||
          typeof result.sacramento !== "object"
        ) {
          throw new Error("La API devolvió un sacramento con formato no válido.");
        }

        const raw = result.sacramento as Record<string, unknown>;
        if (
          raw.id !== currentRecordId ||
          typeof raw.id !== "string" ||
          raw.tipo_sacramento !== kind ||
          typeof raw.fecha_evento !== "string" ||
          !Array.isArray(raw.participantes)
        ) {
          throw new Error("El sacramento no coincide con el tipo que se va a editar.");
        }
        const additional =
          raw.datos_adicionales &&
          typeof raw.datos_adicionales === "object" &&
          !Array.isArray(raw.datos_adicionales)
            ? Object.fromEntries(
                Object.entries(raw.datos_adicionales).filter(
                  ([, value]) => typeof value === "string",
                ),
              )
            : {};
        const participants = raw.participantes.map((participant) => {
          if (
            !participant ||
            typeof participant !== "object" ||
            !("rol_participacion" in participant) ||
            typeof participant.rol_participacion !== "string" ||
            !("nombre_completo" in participant) ||
            typeof participant.nombre_completo !== "string"
          ) {
            throw new Error("La lista de participantes del sacramento no es válida.");
          }
          return {
            feligres_id:
              "feligres_id" in participant && typeof participant.feligres_id === "string"
                ? participant.feligres_id
                : null,
            rol_participacion: participant.rol_participacion,
            nombre_completo: participant.nombre_completo,
          };
        });
        const loaded: SacramentRecord = {
          id: raw.id,
          tipo_sacramento: kind,
          feligres_id: typeof raw.feligres_id === "string" ? raw.feligres_id : null,
          lugar_evento_id:
            typeof raw.lugar_evento_id === "string" ? raw.lugar_evento_id : null,
          fecha_evento: raw.fecha_evento,
          oficiante: typeof raw.oficiante === "string" ? raw.oficiante : "",
          numero_libro: typeof raw.numero_libro === "string" ? raw.numero_libro : null,
          pagina_folio: typeof raw.pagina_folio === "string" ? raw.pagina_folio : null,
          numero_partida: typeof raw.numero_partida === "string" ? raw.numero_partida : null,
          lugar_emision: typeof raw.lugar_emision === "string" ? raw.lugar_emision : null,
          fecha_emision: typeof raw.fecha_emision === "string" ? raw.fecha_emision : null,
          observaciones: typeof raw.observaciones === "string" ? raw.observaciones : null,
          datos_adicionales: additional,
          participantes: participants,
        };
        const fieldNames = sacramentFields[kind];
        const values = {
          ...additional,
          libro_no: loaded.numero_libro ?? "",
          pag_folio: loaded.pagina_folio ?? "",
          partida_no: loaded.numero_partida ?? "",
          [fieldNames.fecha]: loaded.fecha_evento,
          [fieldNames.lugar]: loaded.lugar_evento_id ?? additional[fieldNames.lugar] ?? "",
          [fieldNames.oficiante]: loaded.oficiante,
          [fieldNames.lugarEmision]: loaded.lugar_emision ?? "",
          [fieldNames.fechaEmision]: loaded.fecha_emision ?? "",
          observaciones: loaded.observaciones ?? "",
        };
        if (!cancelled) {
          setRecordData(loaded);
          setInitialValues(values);
          setSelectedParishionerId(loaded.feligres_id);
          setSelectedSpouseId(
            participants.find((participant) => participant.rol_participacion === "esposo")
              ?.feligres_id ?? null,
          );
          setSelectedWifeId(
            participants.find((participant) => participant.rol_participacion === "esposa")
              ?.feligres_id ?? null,
          );
          setSearchMessage("Editando un sacramento registrado en esta parroquia.");
        }
      } catch (error) {
        if (!cancelled) {
          setRecordError(
            error instanceof Error ? error.message : "No se pudo cargar el sacramento.",
          );
        }
      } finally {
        if (!cancelled) setLoadingRecord(false);
      }
    }

    void loadRecord();
    return () => {
      cancelled = true;
    };
  }, [kind, recordId]);

  useEffect(() => {
    async function loadParishes() {
      try {
        const response = await apiFetch("/parroquias");

        if (!response.ok) {
          throw new Error("No se pudieron cargar las parroquias.");
        }

        const data = await response.json();
        setParishes(data.parroquias ?? []);

        if (!data.parroquias?.length) {
          setParishesError("No hay parroquias registradas.");
        }
      } catch {
        setParishesError("No se pudieron cargar las parroquias.");
      }
    }

    loadParishes();
  }, []);

  async function searchParishioners() {
    const term = searchTerm.trim();

    if (!term) {
      setSearchResults([]);
      setSearchMessage("Escribe un nombre o número de identidad.");
      return;
    }

    try {
      setSearchMessage("Buscando feligreses...");

      const response = await apiFetch(`/feligreses/buscar?q=${encodeURIComponent(term)}`);

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo realizar la búsqueda.");
      }

      const results: Parishioner[] = (data.resultados ?? []).map(
        (person: {
          id: number;
          nombres: string;
          apellidos: string;
          numero_identidad: string | null;
          fecha_nacimiento: string | null;
          estado: string;
          direccion: string | null;
        }) => {
          const fecha = person.fecha_nacimiento ?? "";
          const [anio, mes, dia] = fecha.split("-");

          return {
            id: String(person.id),
            name: `${person.nombres} ${person.apellidos}`.trim(),
            dni: person.numero_identidad ?? "No registrado",
            birth: dia && mes && anio
              ? `${dia}/${mes}/${anio}`
              : "No registrada",
            status: person.estado ?? "",
            address: person.direccion ?? "No registrada",
          };
        }
      );

      setSearchResults(results);

      setSearchMessage(
        results.length === 0
          ? "No se encontraron feligreses. Puedes escribir los datos manualmente."
          : `${results.length} feligrés(es) encontrado(s). Selecciona uno o escribe los datos manualmente.`
      );
    } catch (error) {
      setSearchResults([]);
      setSearchMessage(
        error instanceof Error
          ? error.message
          : "No se pudo conectar con el servidor."
      );
    }
  }

  function selectParishioner(parishioner: Parishioner) {
    const form = formRef.current;
    if (!form) return;

    if (kind === "matrimonio") {
      if (marriageTarget === "esposo") {
        const nombreEsposo = form.elements.namedItem(
          "nombre_completo_del_esposo"
        ) as HTMLInputElement | null;

        if (!nombreEsposo) return;

        nombreEsposo.value = parishioner.name;
        setSelectedSpouseId(parishioner.id);

        setSearchMessage(
          `Esposo seleccionado: ${parishioner.name}. Puedes seleccionar a la esposa o reemplazar al esposo.`
        );
        return;
      }

      const nombreEsposa = form.elements.namedItem(
        "nombre_completo_de_la_esposa"
      ) as HTMLInputElement | null;

      if (!nombreEsposa) return;

      nombreEsposa.value = parishioner.name;
      setSelectedWifeId(parishioner.id);

      setSearchMessage(
        `Esposa seleccionada: ${parishioner.name}. Puedes seleccionar al esposo o reemplazar a la esposa.`
      );
      return;
    }

    setSelectedParishionerId(parishioner.id);

    const camposPorSacramento: Record<SacramentKind, string> = {
      bautismo: "nombre_s_del_nino_a",
      comunion: "nombre_completo",
      confirmacion: "nombre_del_confirmando",
      matrimonio: "",
    };

    const nombreInput = form.elements.namedItem(
      camposPorSacramento[kind]
    ) as HTMLInputElement | null;

    const fechaInput = form.elements.namedItem(
      "fecha_de_nacimiento"
    ) as HTMLInputElement | null;

    if (nombreInput) {
      nombreInput.value = parishioner.name;
    }

    if (fechaInput) {
      if (parishioner.birth !== "No registrada") {
        const [dia, mes, anio] = parishioner.birth.split("/");
        fechaInput.value = `${anio}-${mes}-${dia}`;
      } else {
        fechaInput.value = "";
      }
    }

    setSearchMessage(
      `Seleccionaste a ${parishioner.name}. Datos cargados en el formulario.`
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) return;

    const formulario = event.currentTarget;

    if (!formulario.checkValidity()) {
      formulario.reportValidity();
      return;
    }

    const formData = new FormData(formulario);

    const datos = Object.fromEntries(
      formData.entries()
    ) as Record<string, string>;

    const participantesPorSacramento: Record<
      SacramentKind,
      { rol: string; campo: string }[]
    > = {
      bautismo: [
        { rol: "bautizado", campo: "nombre_s_del_nino_a" },
        { rol: "padre", campo: "nombre_del_padre" },
        { rol: "madre", campo: "nombre_de_la_madre" },
        { rol: "padrino", campo: "padrino" },
        { rol: "madrina", campo: "madrina" },
      ],
      comunion: [
        { rol: "comulgante", campo: "nombre_completo" },
        { rol: "padre", campo: "nombre_del_padre" },
        { rol: "madre", campo: "nombre_de_la_madre" },
      ],
      confirmacion: [
        { rol: "confirmado", campo: "nombre_del_confirmando" },
        { rol: "padre", campo: "nombre_del_padre" },
        { rol: "madre", campo: "nombre_de_la_madre" },
        { rol: "padrino_o_madrina", campo: "nombre_del_padrino_o_madrina" },
      ],
      matrimonio: [
        { rol: "esposo", campo: "nombre_completo_del_esposo" },
        { rol: "esposa", campo: "nombre_completo_de_la_esposa" },
        { rol: "testigo_1", campo: "testigo_1" },
        { rol: "testigo_2", campo: "testigo_2" },
      ],
    };

    // Validar nombres y lugares.
    for (const [nombreCampo, valor] of Object.entries(datos)) {
      const valorLimpio = valor.trim();

      const esCampoNombre =
        /nombre|padre|madre|padrino|madrina|esposo|esposa|testigo|sacerdote|oficiante|monsenor|celebrante/.test(
          nombreCampo
        );

      const esCampoLugar =
        /lugar|parroquia|iglesia|templo|ciudad|bautizado_en/.test(
          nombreCampo
        );

      if (esCampoNombre && valorLimpio && !regexNombre.test(valorLimpio)) {
        const input = formulario.elements.namedItem(
          nombreCampo
        ) as HTMLInputElement | null;

        input?.setCustomValidity(
          "Ingrese solamente letras, espacios, puntos, apóstrofes o guiones."
        );
        input?.reportValidity();
        return;
      }

      if (
        esCampoLugar &&
        valorLimpio &&
        !/^\d+$/.test(valorLimpio) &&
        !regexLugar.test(valorLimpio)
      ) {
        const input = formulario.elements.namedItem(
          nombreCampo
        ) as HTMLInputElement | null;

        input?.setCustomValidity("Ingrese un lugar válido.");
        input?.reportValidity();
        return;
      }
    }

    // Los nombres de los contrayentes son obligatorios,
    // pero pueden escribirse manualmente sin seleccionar feligreses.
    const nombreEsposo = datos.nombre_completo_del_esposo?.trim() ?? "";
    const nombreEsposa = datos.nombre_completo_de_la_esposa?.trim() ?? "";

    if (kind === "matrimonio" && (!nombreEsposo || !nombreEsposa)) {
      setSearchMessage("Debes ingresar los nombres de ambos contrayentes.");
      return;
    }

    if (
      kind === "matrimonio" &&
      selectedSpouseId &&
      selectedWifeId &&
      selectedSpouseId === selectedWifeId
    ) {
      setSearchMessage(
        "Debes seleccionar dos feligreses diferentes como contrayentes."
      );
      return;
    }

    const campos = sacramentFields[kind];

    const obtenerValor = (nombre: string) =>
      datos[nombre]?.trim() || null;

    const participantes = participantesPorSacramento[kind]
      .map(({ rol, campo }) => ({
        rol_participacion: rol,
        feligres_id:
          rol === "bautizado" || rol === "comulgante" || rol === "confirmado"
            ? selectedParishionerId
            : rol === "esposo"
              ? selectedSpouseId
              : rol === "esposa"
                ? selectedWifeId
                : null,
        nombre_completo: datos[campo]?.trim() ?? "",
      }))
      .filter((participante) => participante.nombre_completo !== "");

    const payload = {
      tipo_sacramento: kind,
      feligres_id: kind === "matrimonio" ? null : selectedParishionerId,
      fecha_evento: obtenerValor(campos.fecha),
      lugar_evento: obtenerValor(campos.lugar),
      oficiante: obtenerValor(campos.oficiante),
      numero_libro: obtenerValor("libro_no"),
      pagina_folio: obtenerValor("pag_folio"),
      numero_partida: obtenerValor("partida_no"),
      lugar_emision: obtenerValor(campos.lugarEmision),
      fecha_emision: obtenerValor(campos.fechaEmision),
      observaciones: obtenerValor("observaciones"),
      datos_adicionales: datos,
      participantes,
    };

    try {
      setIsSaving(true);
      setSearchMessage(recordId ? "Guardando cambios del sacramento..." : "Guardando registro sacramental...");

      const response = await apiFetch(
        recordId ? `/sacramentos/${encodeURIComponent(recordId)}` : "/sacramentos",
        {
        method: recordId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        },
      );

      const resultado = await response.json();

      if (!response.ok) {
        throw new Error(
          resultado.error ||
            (recordId
              ? "No se pudieron guardar los cambios del sacramento."
              : "No se pudo registrar el sacramento.")
        );
      }

      setSearchMessage(
        resultado.mensaje || "Sacramento registrado correctamente."
      );
      recordEvent(
        "record",
        moduleName,
        recordId ? "Registro sacramental actualizado" : "Registro sacramental creado",
      );

      clearForm();
      onSaved();
    } catch (error) {
      setSearchMessage(
        error instanceof Error
          ? error.message
          : "No se pudo conectar con el servidor."
      );
    } finally {
      setIsSaving(false);
    }
  }

  function clearForm() {
    if (recordId) return;
    formRef.current?.reset();
    setSelectedParishionerId(null);
    setSelectedSpouseId(null);
    setSelectedWifeId(null);
    setMarriageTarget("esposo");
    setSearchTerm("");
    setSearchResults([]);
    setSearchMessage("");
  }

  if (recordId && loadingRecord) {
    return <p role="status" className="mx-auto max-w-[1080px] p-8 text-center">Cargando sacramento…</p>;
  }
  if (recordId && (recordError || !recordData || !initialValues)) {
    return (
      <section className="mx-auto max-w-[1080px] p-8">
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {recordError || "No se pudo cargar el sacramento para editarlo."}
        </p>
        <button type="button" onClick={onCancel} className="mt-4 text-sm font-bold text-[#0F5CA9]">
          Volver
        </button>
      </section>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] pb-8 text-[#002B5C]">
      <button
        type="button"
        onClick={onCancel}
        className="mb-3 flex items-center gap-2 rounded-full border border-[#0F5CA9] bg-white px-4 py-2 text-xs font-bold text-[#0F5CA9] transition hover:bg-[#eaf5fd]"
      >
        <span aria-hidden="true">←</span>
        Volver
      </button>

      <div className="mb-4 flex min-h-12 items-center gap-3 rounded-full bg-gradient-to-r from-[#002B5C] via-[#0F5CA9] to-[#4FA3E3] px-5 text-white shadow-sm">
        <Church aria-hidden="true" className="size-5 shrink-0" />
        <h1 className="text-sm font-bold sm:text-base">
          {recordId ? `Editar acta · ${sacramentLabels[kind]}` : content.barTitle}
        </h1>
      </div>

      <form
        className="rounded-[18px] border border-[#cad7df] bg-[#f7fbff] p-4 shadow-[0_8px_24px_rgba(0,43,92,0.06)] sm:p-6"
        onSubmit={submit}
        ref={formRef}
        onFocusCapture={(event) => {
          if (kind !== "matrimonio") return;

          const target = event.target;

          if (!(target instanceof HTMLInputElement)) return;

          if (target.name === "nombre_completo_del_esposo") {
            setMarriageTarget("esposo");
          }

          if (target.name === "nombre_completo_de_la_esposa") {
            setMarriageTarget("esposa");
          }
        }}
        onChangeCapture={(event) =>
          recordFieldChange(event.currentTarget, moduleName, event.target)
        }

        onInput={(event) => {
          const target = event.target;

          if (!(target instanceof HTMLInputElement)) return;

          if (
            kind !== "matrimonio" &&
            ["nombre_s_del_nino_a", "nombre_completo", "nombre_del_confirmando"].includes(target.name)
          ) {
            setSelectedParishionerId(null);

            const fechaInput = formRef.current?.elements.namedItem(
              "fecha_de_nacimiento"
            ) as HTMLInputElement | null;

            if (fechaInput) {
              fechaInput.value = "";
            }
          }

          if (target.name === "nombre_completo_del_esposo") {
            setSelectedSpouseId(null);
          }

          if (target.name === "nombre_completo_de_la_esposa") {
            setSelectedWifeId(null);
          }
        }}

      >
        <div className="mb-5 flex items-center justify-center gap-2">
          <BookOpen aria-hidden="true" className="size-5 text-[#DCA123]" />
          <h2 className="text-center text-base font-bold text-[#002B5C] sm:text-lg">
            {recordId ? `Editar registro de ${sacramentLabels[kind]}` : content.title}
          </h2>
        </div>

        <div className="mb-4">
          <div className="grid gap-2 sm:grid-cols-[auto_minmax(180px,1fr)_38px_auto] sm:items-end">
            <label
              className="text-[10px] font-bold text-[#163a58]"
              htmlFor="find-member"
            >
              Buscar feligrés
            </label>

            <input
              className="h-8 rounded-[5px] border border-[#86a0ad] bg-white px-2 text-xs outline-none focus:border-[#0F5CA9] focus:ring-2 focus:ring-[#4FA3E3]/20"
              id="find-member"
              placeholder="Nombre o número de identidad"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  searchParishioners();
                }
              }}
            />

            <button
              aria-label="Buscar feligrés"
              className="flex h-8 items-center justify-center rounded-[5px] bg-[#0F5CA9] text-white transition hover:bg-[#002B5C]"
              onClick={searchParishioners}
              type="button"
            >
              <Search aria-hidden="true" className="size-4" />
            </button>

            <button
              className="flex h-8 items-center justify-center gap-1 rounded-[5px] border border-dashed border-[#0F5CA9] bg-white px-3 text-[10px] font-semibold text-[#0F5CA9] transition hover:bg-[#eaf5fd]"
              onClick={() => {
                setSearchTerm("");
                setSearchResults([]);
                setSearchMessage("");
              }}
              type="button"
            >
              <Eraser aria-hidden="true" className="size-3.5" />
              Limpiar filtros
            </button>
          </div>

          {searchMessage && (
            <p className="mt-2 text-xs font-semibold text-[#0F5CA9]" role="status">
              {searchMessage}
            </p>
          )}

          {searchResults.length > 0 && (
            <div className="mt-2 overflow-hidden rounded-lg border border-[#cad7df] bg-white">
              {searchResults.map((parishioner) => (
                <button
                  key={parishioner.id}
                  type="button"
                  onClick={() => selectParishioner(parishioner)}
                  className="block w-full border-b border-[#e1e9ee] p-3 text-left text-xs transition hover:bg-[#eaf5fd] last:border-b-0"
                >
                  <p className="font-bold text-[#002B5C]">
                    {parishioner.name}
                  </p>
                  <p className="mt-1 text-[#526b7b]">
                    DNI: {parishioner.dni}
                  </p>
                  <p className="text-[#526b7b]">
                    Fecha de nacimiento: {parishioner.birth}
                  </p>
                  <p className="text-[#526b7b]">
                    Dirección: {parishioner.address}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {parishesError && (
          <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {parishesError}
          </p>
        )}

        <div className="space-y-4">
          {content.sections.map((section, sectionIndex) => (
            <fieldset
              className="rounded-xl border border-[#d5e0e7] bg-white/75 px-3 pb-3 pt-2"
              key={section.title}
            >
              <legend className="flex items-center gap-1.5 px-1 text-[11px] font-bold text-[#002B5C]">
                <UsersRound
                  aria-hidden="true"
                  className="size-3.5 text-[#DCA123]"
                />
                {section.title}
              </legend>

              <div className="mt-1 grid gap-x-3 gap-y-2 md:grid-cols-3">
                {section.fields.map((field, fieldIndex) => (
                  <InputField
                    field={field}
                    index={sectionIndex * 20 + fieldIndex}
                    key={`${section.title}-${field.label}`}
                    parishes={parishes}
                    initialValues={initialValues}
                  />
                ))}
              </div>
            </fieldset>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#d6e1e8] pt-4">
          {!recordId && (
            <button
              className="flex h-9 items-center gap-1.5 rounded-full border border-dashed border-[#0F5CA9] bg-white px-5 text-xs font-bold text-[#0F5CA9] transition hover:bg-[#eaf5fd]"
              onClick={clearForm}
              type="button"
              disabled={isSaving}
            >
              <Eraser aria-hidden="true" className="size-4" />
              Limpiar casillas
            </button>
          )}

          <div className="flex flex-1 justify-end gap-3">
            <button
              className="h-9 min-w-28 rounded-full border border-[#0F5CA9] bg-white px-5 text-xs font-bold text-[#0F5CA9] transition hover:bg-[#eef7fd]"
              onClick={recordId ? onCancel : clearForm}
              type="button"
              disabled={isSaving}
            >
              Cancelar
            </button>

            <button
              className="h-9 min-w-28 rounded-full bg-[#0F5CA9] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[#002B5C] disabled:cursor-not-allowed disabled:opacity-60"
              type="submit"
              disabled={isSaving}
            >
              {isSaving ? "Guardando..." : recordId ? "Guardar cambios" : "Registrar"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
