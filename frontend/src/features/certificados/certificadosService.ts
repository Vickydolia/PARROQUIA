import { API_URL } from "../../lib/api";
import { getStoredSession } from "../../lib/auth";
import type { CertificateKind } from "./Certificate";
import type { CertificadoBautismoData } from "./CertificadoBautismo";
import type { CertificadoConfirmacionData } from "./CertificadoConfirmacion";
import type { CertificadoMatrimonioData } from "./CertificadoMatrimonio";
import type { CertificadoPrimeraComunionData } from "./CertificadoPrimeraComunion";

export interface FeligresCertificadoItem {
  id: string;
  nombreCompleto: string;
  nombres: string;
  apellidos: string;
  dni: string;
  fechaNacimiento: string;
  direccion: string;
  origen: string;
  estado: string;
  raw: Record<string, unknown>;
}

export interface DisponibilidadCertificado {
  kind: CertificateKind;
  titulo: string;
  disponible: boolean;
  fechaRegistro?: string;
  parroquia?: string;
  registroRaw?: Record<string, unknown>;
}

export interface PaqueteCertificadosFeligres {
  disponibilidad: Record<CertificateKind, DisponibilidadCertificado>;
  bautismoData: CertificadoBautismoData;
  comunionData: CertificadoPrimeraComunionData;
  confirmacionData: CertificadoConfirmacionData;
  matrimonioData: CertificadoMatrimonioData;
}

const FELIGRESES_RESPALDO: Record<string, unknown>[] = [
  {
    id: "001",
    names: "María Fernanda",
    lastNames: "Martínez López",
    dni: "0201-1992-00418",
    birth: "1992-08-14",
    status: "Activo",
    address: "Barrio El Centro, Trujillo, Colón",
    origin: "Trujillo, Colón",
  },
  {
    id: "002",
    names: "José Antonio",
    lastNames: "Rivera García",
    dni: "0201-1987-01235",
    birth: "1987-02-22",
    status: "Activo",
    address: "Barrio Cristales, Trujillo, Colón",
    origin: "Trujillo, Colón",
  },
  {
    id: "003",
    names: "Ana Lucía",
    lastNames: "Mejía Flores",
    dni: "0207-2001-00352",
    birth: "2001-11-06",
    status: "Activo",
    address: "Santa Fe, Colón",
    origin: "Santa Fe, Colón",
  },
  {
    id: "004",
    names: "Carlos Enrique",
    lastNames: "Pineda Reyes",
    dni: "0201-1979-00873",
    birth: "1979-05-30",
    status: "Inactivo",
    address: "Barrio San Martín, Trujillo, Colón",
    origin: "Trujillo, Colón",
  },
  {
    id: "005",
    names: "Sofía Isabel",
    lastNames: "Hernández Cruz",
    dni: "0204-1998-00196",
    birth: "1998-09-19",
    status: "Activo",
    address: "Santa Rosa de Aguán, Colón",
    origin: "Santa Rosa de Aguán, Colón",
  },
];

const MESES_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function getAuthHeaders(): HeadersInit {
  const session = getStoredSession();
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  return headers;
}

function splitDateParts(rawDate?: string): {
  dia: string;
  mes: string;
  anio: string;
  anioCorto: string;
} {
  if (!rawDate) return { dia: "", mes: "", anio: "", anioCorto: "" };
  const clean = String(rawDate).trim();
  const isoMatch = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const year = isoMatch[1];
    const monthIndex = Number(isoMatch[2]) - 1;
    const day = String(Number(isoMatch[3]));
    return {
      dia: day,
      mes: MESES_ES[monthIndex] || isoMatch[2],
      anio: year,
      anioCorto: year.slice(-2),
    };
  }
  const dmyMatch = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyMatch) {
    const day = String(Number(dmyMatch[1]));
    const monthIndex = Number(dmyMatch[2]) - 1;
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return {
      dia: day,
      mes: MESES_ES[monthIndex] || dmyMatch[2],
      anio: year,
      anioCorto: year.slice(-2),
    };
  }
  return { dia: clean, mes: "", anio: "", anioCorto: "" };
}

function asString(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function getExtraFields(rec: Record<string, unknown> | null): Record<string, unknown> {
  if (!rec) return {};
  const rawExtra = rec.datos_adicionales;
  if (rawExtra && typeof rawExtra === "object" && !Array.isArray(rawExtra)) {
    return rawExtra as Record<string, unknown>;
  }
  if (typeof rawExtra === "string" && rawExtra.trim()) {
    try {
      const parsed = JSON.parse(rawExtra);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Ignorar JSON mal formado
    }
  }
  return {};
}

function getRecordDate(rec: Record<string, unknown> | null): string {
  if (!rec) return "";
  const extra = getExtraFields(rec);
  return asString(
    rec.fecha_evento ??
      rec.fecha ??
      rec.date ??
      rec.fecha_celebracion ??
      extra.fecha_del_bautismo ??
      extra.fecha_de_la_primera_comunion ??
      extra.fecha_de_confirmacion ??
      extra.fecha_del_matrimonio,
  );
}

function extractArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter(
      (item): item is Record<string, unknown> => Boolean(item && typeof item === "object"),
    );
  }
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    for (const key of [
      "sacramentos",
      "resultados",
      "data",
      "feligreses",
      "results",
      "items",
      "rows",
      "records",
    ]) {
      if (Array.isArray(obj[key])) {
        return (obj[key] as unknown[]).filter(
          (item): item is Record<string, unknown> => Boolean(item && typeof item === "object"),
        );
      }
    }
  }
  return [];
}

async function fetchJsonTryPaths(paths: string[]): Promise<unknown | null> {
  for (const path of paths) {
    try {
      const res = await fetch(`${API_URL}${path}`, { headers: getAuthHeaders() });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Intenta la siguiente ruta candidata
    }
  }
  return null;
}

function normalizeFeligres(
  item: Record<string, unknown>,
  idx: number,
): FeligresCertificadoItem {
  const nombres = asString(
    item.names ?? item.nombres ?? item.nombre ?? item.first_name,
  );
  const apellidos = asString(
    item.lastNames ?? item.apellidos ?? item.apellido ?? item.last_name,
  );
  const nombreCompleto =
    asString(item.nombre_completo ?? item.nombreCompleto) ||
    [nombres, apellidos].filter(Boolean).join(" ") ||
    `Feligrés ${idx + 1}`;

  return {
    id: asString(item.id ?? item.feligres_id ?? item.id_feligres ?? idx + 1),
    nombreCompleto,
    nombres,
    apellidos,
    dni: asString(item.dni ?? item.identidad ?? item.numero_identidad ?? item.cedula),
    fechaNacimiento: asString(
      item.birth ?? item.fecha_nacimiento ?? item.fechaNacimiento,
    ),
    direccion: asString(item.address ?? item.direccion),
    origen: asString(item.origin ?? item.originario ?? item.lugar_nacimiento),
    estado: asString(item.status ?? item.estado) || "Activo",
    raw: item,
  };
}

function getFallbackFeligreses(): FeligresCertificadoItem[] {
  return FELIGRESES_RESPALDO.map((p, idx) => normalizeFeligres(p, idx));
}

export async function buscarFeligreses(
  termino = "",
  filtro: "dni" | "nombre" | "apellido" = "nombre",
): Promise<FeligresCertificadoItem[]> {
  const trimmed = termino.trim();
  const q = encodeURIComponent(trimmed);
  const searchPaths = trimmed
    ? [`/feligreses/buscar?q=${q}`, `/feligreses?search=${q}&filtro=${filtro}`]
    : [`/feligreses`];

  const payload = await fetchJsonTryPaths(searchPaths);
  const apiList = extractArray(payload).map(normalizeFeligres);
  const list = apiList.length > 0 ? apiList : getFallbackFeligreses();

  const needle = trimmed.toLowerCase();
  if (!needle) return list;

  return list.filter((p) => {
    if (filtro === "dni") return p.dni.toLowerCase().includes(needle);
    if (filtro === "apellido") {
      return (
        p.apellidos.toLowerCase().includes(needle) ||
        p.nombreCompleto.toLowerCase().includes(needle)
      );
    }
    return (
      p.nombres.toLowerCase().includes(needle) ||
      p.nombreCompleto.toLowerCase().includes(needle)
    );
  });
}

function findSacramentRecord(
  person: FeligresCertificadoItem,
  extraRecords: Record<string, unknown>[],
  kind: CertificateKind,
): Record<string, unknown> | null {
  const raw = person.raw;
  const sacramentsObj =
    raw.sacraments && typeof raw.sacraments === "object"
      ? (raw.sacraments as Record<string, unknown>)
      : raw.sacramentos && typeof raw.sacramentos === "object"
        ? (raw.sacramentos as Record<string, unknown>)
        : null;

  const aliases: Record<CertificateKind, string[]> = {
    bautismo: ["bautismo", "bautismos", "baptism"],
    comunion: [
      "primeraComunion",
      "primera_comunion",
      "comunion",
      "comuniones",
      "first_communion",
    ],
    confirmacion: ["confirmacion", "confirmaciones", "confirma", "confirmation"],
    matrimonio: ["matrimonio", "matrimonios", "marriage"],
  };

  if (sacramentsObj) {
    for (const key of aliases[kind]) {
      const entry = sacramentsObj[key];
      if (entry && typeof entry === "object") {
        const rec = entry as Record<string, unknown>;
        const registered =
          rec.registered === true ||
          rec.registrado === true ||
          Boolean(
            rec.fecha ||
              rec.date ||
              rec.fecha_evento ||
              rec.libro ||
              rec.libroNumero ||
              rec.numero_libro ||
              rec.id,
          );
        if (registered) return rec;
      }
    }
  }

  for (const key of aliases[kind]) {
    const direct = raw[key];
    if (direct && typeof direct === "object") {
      return direct as Record<string, unknown>;
    }
  }

  const matchedExtra = extraRecords.find((rec) => {
    const tipo = asString(
      rec.tipo_sacramento ?? rec.tipo ?? rec.sacramento ?? rec.kind,
    ).toLowerCase();
    const personId = asString(
      rec.feligres_id ?? rec.id_feligres ?? rec.feligresId ?? rec.persona_id,
    );
    const personDni = asString(rec.dni ?? rec.numero_identidad);
    const matchesPerson =
      !personId ||
      personId === person.id ||
      (person.dni && personDni && personDni === person.dni);
    const matchesKind = aliases[kind].some((a) => tipo.includes(a.toLowerCase()));
    return matchesPerson && matchesKind;
  });

  return matchedExtra ?? null;
}

export async function cargarCertificadosDeFeligres(
  person: FeligresCertificadoItem,
): Promise<PaqueteCertificadosFeligres> {
  const extraPayload = await fetchJsonTryPaths([
    `/feligreses/${encodeURIComponent(person.id)}/sacramentos`,
    `/sacramentos?feligres_id=${encodeURIComponent(person.id)}`,
  ]);
  const extraRecords = extractArray(extraPayload);

  const recBautismo = findSacramentRecord(person, extraRecords, "bautismo");
  const recComunion = findSacramentRecord(person, extraRecords, "comunion");
  const recConfirmacion = findSacramentRecord(person, extraRecords, "confirmacion");
  const recMatrimonio = findSacramentRecord(person, extraRecords, "matrimonio");

  const extraBautismo = getExtraFields(recBautismo);
  const extraComunion = getExtraFields(recComunion);
  const extraConfirmacion = getExtraFields(recConfirmacion);
  const extraMatrimonio = getExtraFields(recMatrimonio);

  const hoy = new Date();
  const emisionDia = String(hoy.getDate());
  const emisionMes = MESES_ES[hoy.getMonth()] || "";
  const emisionAnio = String(hoy.getFullYear());
  const emisionAnioCorto = emisionAnio.slice(-2);

  const nacParts = splitDateParts(person.fechaNacimiento);
  const bautParts = splitDateParts(getRecordDate(recBautismo));
  const comParts = splitDateParts(getRecordDate(recComunion));
  const confParts = splitDateParts(getRecordDate(recConfirmacion));
  const matParts = splitDateParts(getRecordDate(recMatrimonio));

  const parroquiaDefault =
    asString(recBautismo?.lugar_evento ?? recBautismo?.parroquia ?? person.raw.parroquia) ||
    "San Juan Bautista";
  const lugarEmisionDefault = person.direccion || "Trujillo, Colón";

  const bautismoData: CertificadoBautismoData = {
    parroquia: parroquiaDefault,
    libroNumero: asString(
      recBautismo?.numero_libro ?? recBautismo?.libroNumero ?? recBautismo?.libro,
    ),
    pagina: asString(
      recBautismo?.pagina_folio ??
        recBautismo?.pagina ??
        recBautismo?.folio ??
        recBautismo?.numero_partida,
    ),
    partidaTexto: asString(
      recBautismo?.numero_partida ?? recBautismo?.partidaTexto ?? recBautismo?.partida,
    ),
    lugarCelebracion:
      asString(recBautismo?.lugar_evento ?? recBautismo?.lugarCelebracion ?? recBautismo?.lugar) ||
      parroquiaDefault,
    diaCelebracion: bautParts.dia,
    mesCelebracion: bautParts.mes,
    anioCelebracion: bautParts.anioCorto,
    celebranteBautismo: asString(
      recBautismo?.oficiante ??
        recBautismo?.celebranteBautismo ??
        recBautismo?.celebrante ??
        recBautismo?.ministro,
    ),
    generoTexto: asString(
      extraBautismo.sexo ?? recBautismo?.generoTexto ?? person.raw.sex,
    ),
    lugarNacimiento:
      asString(
        extraBautismo.lugar_de_nacimiento ??
          recBautismo?.lugarNacimiento ??
          person.origen,
      ) || person.direccion,
    deptoNacimiento:
      asString(recBautismo?.deptoNacimiento ?? recBautismo?.departamento) || "Colón",
    diaNacimiento: nacParts.dia,
    mesNacimiento: nacParts.mes,
    anioNacimiento: nacParts.anio,
    nombreBautizado:
      asString(extraBautismo.nombre_s_del_nino_a) || person.nombreCompleto,
    padre: asString(
      extraBautismo.nombre_del_padre ?? recBautismo?.padre ?? recBautismo?.nombre_padre,
    ),
    madre: asString(
      extraBautismo.nombre_de_la_madre ?? recBautismo?.madre ?? recBautismo?.nombre_madre,
    ),
    padrino: asString(
      extraBautismo.padrino ?? recBautismo?.padrino ?? recBautismo?.nombre_padrino,
    ),
    madrina: asString(
      extraBautismo.madrina ?? recBautismo?.madrina ?? recBautismo?.nombre_madrina,
    ),
    celebranteFirma: asString(
      recBautismo?.oficiante ?? recBautismo?.celebranteFirma ?? recBautismo?.celebrante,
    ),
    lugarEmision: asString(recBautismo?.lugar_emision) || lugarEmisionDefault,
    diaEmision: emisionDia,
    mesEmision: emisionMes,
    anioEmision: emisionAnioCorto,
    parrocoFirma: asString(recBautismo?.parrocoFirma ?? recBautismo?.parroco),
    notasMarginales: asString(
      recBautismo?.observaciones ?? recBautismo?.notasMarginales,
    ),
  };

  const comunionData: CertificadoPrimeraComunionData = {
    parroquia: asString(recComunion?.lugar_evento ?? recComunion?.parroquia) || parroquiaDefault,
    libroNumero: asString(
      recComunion?.numero_libro ?? recComunion?.libroNumero ?? recComunion?.libro,
    ),
    folio: asString(recComunion?.pagina_folio ?? recComunion?.folio),
    numeroPartida: asString(
      recComunion?.numero_partida ?? recComunion?.numeroPartida ?? recComunion?.partida,
    ),
    pagina: asString(recComunion?.pagina_folio ?? recComunion?.pagina),
    anioLibro: comParts.anio,
    nombreComulgante:
      asString(extraComunion.nombre_completo) || person.nombreCompleto,
    lugarNacimiento:
      asString(extraComunion.lugar_de_nacimiento) || person.origen || person.direccion,
    diaNacimiento: nacParts.dia,
    mesNacimiento: nacParts.mes,
    anioNacimiento: nacParts.anio,
    parroquiaBautismo:
      asString(extraComunion.bautizado_en ?? recComunion?.parroquiaBautismo) ||
      parroquiaDefault,
    diaBautismo: bautParts.dia,
    mesBautismo: bautParts.mes,
    anioBautismo: bautParts.anio,
    padre: asString(
      extraComunion.nombre_del_padre ?? recComunion?.padre ?? recComunion?.nombre_padre,
    ),
    madre: asString(
      extraComunion.nombre_de_la_madre ?? recComunion?.madre ?? recComunion?.nombre_madre,
    ),
    lugarCelebracion:
      asString(
        recComunion?.lugar_evento ?? recComunion?.lugarCelebracion ?? recComunion?.lugar,
      ) || parroquiaDefault,
    diaCelebracion: comParts.dia,
    mesCelebracion: comParts.mes,
    anioCelebracion: comParts.anio,
    celebrante: asString(
      recComunion?.oficiante ?? recComunion?.celebrante ?? recComunion?.ministro,
    ),
    lugarEmision: asString(recComunion?.lugar_emision) || lugarEmisionDefault,
    diaEmision: emisionDia,
    mesEmision: emisionMes,
    anioEmision: emisionAnio,
    parrocoFirma: asString(recComunion?.parrocoFirma ?? recComunion?.parroco),
    notasMarginales: asString(
      recComunion?.observaciones ?? recComunion?.notasMarginales,
    ),
  };

  const confirmacionData: CertificadoConfirmacionData = {
    parroquia:
      asString(recConfirmacion?.lugar_evento ?? recConfirmacion?.parroquia) ||
      parroquiaDefault,
    libroNumero: asString(
      recConfirmacion?.numero_libro ??
        recConfirmacion?.libroNumero ??
        recConfirmacion?.libro,
    ),
    pagina: asString(
      recConfirmacion?.pagina_folio ??
        recConfirmacion?.pagina ??
        recConfirmacion?.folio ??
        recConfirmacion?.numero_partida,
    ),
    anioLibro: confParts.anio,
    nombreConfirmado:
      asString(extraConfirmacion.nombre_del_confirmando) || person.nombreCompleto,
    lugarFechaNacimiento: [
      asString(extraConfirmacion.lugar_de_nacimiento) ||
        person.origen ||
        person.direccion,
      person.fechaNacimiento,
    ]
      .filter(Boolean)
      .join(" — "),
    parroquiaBautismo:
      asString(extraConfirmacion.bautizado_en ?? recConfirmacion?.parroquiaBautismo) ||
      parroquiaDefault,
    diaBautismo: bautParts.dia,
    mesBautismo: bautParts.mes,
    anioBautismo: bautParts.anio,
    padre: asString(
      extraConfirmacion.nombre_del_padre ??
        recConfirmacion?.padre ??
        recConfirmacion?.nombre_padre,
    ),
    madre: asString(
      extraConfirmacion.nombre_de_la_madre ??
        recConfirmacion?.madre ??
        recConfirmacion?.nombre_madre,
    ),
    padrino: asString(
      extraConfirmacion.nombre_del_padrino_o_madrina ??
        recConfirmacion?.padrino ??
        recConfirmacion?.nombre_padrino,
    ),
    madrina: asString(recConfirmacion?.madrina ?? recConfirmacion?.nombre_madrina),
    ministroConfirmacion: asString(
      recConfirmacion?.oficiante ??
        recConfirmacion?.ministroConfirmacion ??
        recConfirmacion?.ministro ??
        recConfirmacion?.celebrante,
    ),
    lugarCelebracion:
      asString(
        recConfirmacion?.lugar_evento ??
          recConfirmacion?.lugarCelebracion ??
          recConfirmacion?.lugar,
      ) || parroquiaDefault,
    diaCelebracion: confParts.dia,
    mesCelebracion: confParts.mes,
    anioCelebracion: confParts.anio,
    lugarEmision: asString(recConfirmacion?.lugar_emision) || lugarEmisionDefault,
    diaEmision: emisionDia,
    mesEmision: emisionMes,
    anioEmision: emisionAnio,
    parrocoFirma: asString(recConfirmacion?.parrocoFirma ?? recConfirmacion?.parroco),
    notasMarginales: asString(
      recConfirmacion?.observaciones ?? recConfirmacion?.notasMarginales,
    ),
  };

  const matrimonioData: CertificadoMatrimonioData = {
    parroquia:
      asString(recMatrimonio?.lugar_evento ?? recMatrimonio?.parroquia) ||
      parroquiaDefault,
    libroNumero: asString(
      recMatrimonio?.numero_libro ??
        recMatrimonio?.libroNumero ??
        recMatrimonio?.libro,
    ),
    folio: asString(recMatrimonio?.pagina_folio ?? recMatrimonio?.folio),
    numeroPartida: asString(
      recMatrimonio?.numero_partida ??
        recMatrimonio?.numeroPartida ??
        recMatrimonio?.partida,
    ),
    nombreEsposo:
      asString(
        extraMatrimonio.nombre_completo_del_esposo ??
          recMatrimonio?.nombreEsposo ??
          recMatrimonio?.esposo,
      ) || person.nombreCompleto,
    padresEsposo: asString(recMatrimonio?.padresEsposo),
    nombreEsposa: asString(
      extraMatrimonio.nombre_completo_de_la_esposa ??
        recMatrimonio?.nombreEsposa ??
        recMatrimonio?.esposa,
    ),
    padresEsposa: asString(recMatrimonio?.padresEsposa),
    testigoUno: asString(
      extraMatrimonio.testigo_1 ?? recMatrimonio?.testigoUno ?? recMatrimonio?.testigo_1,
    ),
    testigoDos: asString(
      extraMatrimonio.testigo_2 ?? recMatrimonio?.testigoDos ?? recMatrimonio?.testigo_2,
    ),
    iglesiaCelebracion:
      asString(recMatrimonio?.lugar_evento ?? recMatrimonio?.iglesiaCelebracion) ||
      parroquiaDefault,
    deptoCelebracion: asString(recMatrimonio?.deptoCelebracion) || "Colón",
    lugarCelebracion:
      asString(
        recMatrimonio?.lugar_evento ??
          recMatrimonio?.lugarCelebracion ??
          recMatrimonio?.lugar,
      ) || lugarEmisionDefault,
    diaCelebracion: matParts.dia,
    mesCelebracion: matParts.mes,
    anioCelebracion: matParts.anio,
    celebrante: asString(
      recMatrimonio?.oficiante ?? recMatrimonio?.celebrante ?? recMatrimonio?.ministro,
    ),
    lugarEmision: asString(recMatrimonio?.lugar_emision) || lugarEmisionDefault,
    diaEmision: emisionDia,
    mesEmision: emisionMes,
    anioEmision: emisionAnio,
    parrocoFirma: asString(recMatrimonio?.parrocoFirma ?? recMatrimonio?.parroco),
    notasMarginales: asString(
      recMatrimonio?.observaciones ?? recMatrimonio?.notasMarginales,
    ),
  };

  const disponibilidad: Record<CertificateKind, DisponibilidadCertificado> = {
    bautismo: {
      kind: "bautismo",
      titulo: "Certificado de Bautismo",
      disponible: Boolean(recBautismo),
      fechaRegistro: getRecordDate(recBautismo) || undefined,
      parroquia: bautismoData.parroquia,
      registroRaw: recBautismo ?? undefined,
    },
    comunion: {
      kind: "comunion",
      titulo: "Certificado de Primera Comunión",
      disponible: Boolean(recComunion),
      fechaRegistro: getRecordDate(recComunion) || undefined,
      parroquia: comunionData.parroquia,
      registroRaw: recComunion ?? undefined,
    },
    confirmacion: {
      kind: "confirmacion",
      titulo: "Certificado de Confirmación",
      disponible: Boolean(recConfirmacion),
      fechaRegistro: getRecordDate(recConfirmacion) || undefined,
      parroquia: confirmacionData.parroquia,
      registroRaw: recConfirmacion ?? undefined,
    },
    matrimonio: {
      kind: "matrimonio",
      titulo: "Certificado de Matrimonio",
      disponible: Boolean(recMatrimonio),
      fechaRegistro: getRecordDate(recMatrimonio) || undefined,
      parroquia: matrimonioData.parroquia,
      registroRaw: recMatrimonio ?? undefined,
    },
  };

  return {
    disponibilidad,
    bautismoData,
    comunionData,
    confirmacionData,
    matrimonioData,
  };
}