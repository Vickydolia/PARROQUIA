import React from "react";
import "./Certificados.css";

export interface CertificadoConfirmacionData {
  parroquia?: string;
  libroNumero?: string;
  pagina?: string;
  folio?: string;
  numeroPartida?: string;
  anioLibro?: string;
  confirmasCelebradasEn?: string;
  nombreConfirmado?: string;
  lugarFechaNacimiento?: string;
  edad?: string;
  parroquiaBautismo?: string;
  diaBautismo?: string;
  mesBautismo?: string;
  anioBautismo?: string;
  padre?: string;
  madre?: string;
  padrino?: string;
  madrina?: string;
  padrinoOMadrina?: string;
  ministroConfirmacion?: string;
  lugarCelebracion?: string;
  diaCelebracion?: string;
  mesCelebracion?: string;
  anioCelebracion?: string;
  lugarEmision?: string;
  diaEmision?: string;
  mesEmision?: string;
  anioEmision?: string;
  parrocoFirma?: string;
  notasMarginales?: string;
}

interface CertificadoConfirmacionProps {
  data: CertificadoConfirmacionData;
}

const EsquinasDoradas: React.FC = () => (
  <>
    <svg className="corner-ornament corner-ornament--tl" viewBox="0 0 100 100" fill="none">
      <path d="M8 92V22C8 14.268 14.268 8 22 8H92" stroke="#e5b338" strokeWidth="3" />
      <path d="M18 76V28C18 22.477 22.477 18 28 18H76" stroke="#e5b338" strokeWidth="1.6" />
      <path d="M8 38C18 38 25 31 25 21C25 14 20 9 14 9" stroke="#e5b338" strokeWidth="2" />
      <path d="M38 8C38 18 31 25 21 25C14 25 9 20 9 14" stroke="#e5b338" strokeWidth="2" />
      <circle cx="28" cy="28" r="3.5" fill="#e5b338" />
    </svg>
    <svg className="corner-ornament corner-ornament--tr" viewBox="0 0 100 100" fill="none">
      <path d="M8 92V22C8 14.268 14.268 8 22 8H92" stroke="#e5b338" strokeWidth="3" />
      <path d="M18 76V28C18 22.477 22.477 18 28 18H76" stroke="#e5b338" strokeWidth="1.6" />
      <path d="M8 38C18 38 25 31 25 21C25 14 20 9 14 9" stroke="#e5b338" strokeWidth="2" />
      <path d="M38 8C38 18 31 25 21 25C14 25 9 20 9 14" stroke="#e5b338" strokeWidth="2" />
      <circle cx="28" cy="28" r="3.5" fill="#e5b338" />
    </svg>
    <svg className="corner-ornament corner-ornament--bl" viewBox="0 0 100 100" fill="none">
      <path d="M8 92V22C8 14.268 14.268 8 22 8H92" stroke="#e5b338" strokeWidth="3" />
      <path d="M18 76V28C18 22.477 22.477 18 28 18H76" stroke="#e5b338" strokeWidth="1.6" />
      <path d="M8 38C18 38 25 31 25 21C25 14 20 9 14 9" stroke="#e5b338" strokeWidth="2" />
      <path d="M38 8C38 18 31 25 21 25C14 25 9 20 9 14" stroke="#e5b338" strokeWidth="2" />
      <circle cx="28" cy="28" r="3.5" fill="#e5b338" />
    </svg>
    <svg className="corner-ornament corner-ornament--br" viewBox="0 0 100 100" fill="none">
      <path d="M8 92V22C8 14.268 14.268 8 22 8H92" stroke="#e5b338" strokeWidth="3" />
      <path d="M18 76V28C18 22.477 22.477 18 28 18H76" stroke="#e5b338" strokeWidth="1.6" />
      <path d="M8 38C18 38 25 31 25 21C25 14 20 9 14 9" stroke="#e5b338" strokeWidth="2" />
      <path d="M38 8C38 18 31 25 21 25C14 25 9 20 9 14" stroke="#e5b338" strokeWidth="2" />
      <circle cx="28" cy="28" r="3.5" fill="#e5b338" />
    </svg>
  </>
);

export const CertificadoConfirmacion: React.FC<CertificadoConfirmacionProps> = ({
  data,
}) => {
  const padrinoTexto =
    data.padrinoOMadrina ||
    [data.padrino, data.madrina].filter(Boolean).join(" / ");

  const fechaCelebracionTexto =
    data.confirmasCelebradasEn ||
    [data.lugarCelebracion, data.diaCelebracion, data.mesCelebracion, data.anioCelebracion]
      .filter(Boolean)
      .join(" ");

  const nacimientoTexto =
    data.lugarFechaNacimiento ||
    (data.edad ? `${data.edad} años` : "");

  return (
    <div className="cert-screen-wrap">
      <div className="cert-actions no-print">
        <button
          type="button"
          className="btn-primary no-print"
          onClick={() => window.print()}
        >
          Imprimir Certificado de Confirmación (Carta)
        </button>
      </div>

      <section className="cert-sheet" aria-label="Certificado de Confirmación">
        <div className="cert-border-blue">
          <EsquinasDoradas />

          <header className="cert-top">
            <div className="cert-obispado">
              OBISPADO DE TRUJILLO
              <span>República de Honduras, C.A.</span>
            </div>

            <div className="cert-center-heading">
              <h1 className="cert-main-title">CERTIFICADO DE CONFIRMA</h1>
              <svg className="cert-flourish-divider" viewBox="0 0 320 16" fill="none">
                <line x1="22" y1="8" x2="298" y2="8" stroke="#195296" strokeWidth="1.6" />
                <path d="M8 8C14 4 20 4 26 8C20 12 14 12 8 8Z" fill="#195296" />
                <path d="M294 8C300 4 306 4 312 8C306 12 300 12 294 8Z" fill="#195296" />
                <circle cx="160" cy="8" r="2.5" fill="#195296" />
              </svg>
            </div>

            <div className="cert-emblem-slot" title="Espacio reservado para escudo parroquial">
              <span>
                Espacio para
                <br />
                imagen/escudo
              </span>
            </div>
          </header>

          <div className="cert-body-text">
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              EL INFRASCRITO PARROCO DE LA IGLESIA{" "}
              <span className="line-fill line-fill--xl">{data.parroquia || ""}</span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.75rem" }}>
              DE LA DIOCESIS DE TRUJILLO (DEPTOS. DE COLON Y GRACIAS A DIOS)
            </p>

            <p style={{ fontWeight: 700, textAlign: "center", marginBottom: "0.75rem" }}>
              CERTIFICA QUE:
            </p>

            <p style={{ fontWeight: 700 }}>
              EN EL LIBRO DE CONFIRMAS No.{" "}
              <span className="line-fill line-fill--md">{data.libroNumero || ""}</span>{" "}
              PAG.{" "}
              <span className="line-fill line-fill--md">
                {data.pagina || data.folio || data.numeroPartida || ""}
              </span>{" "}
              AÑO:{" "}
              <span className="line-fill line-fill--md">
                {data.anioLibro || data.anioCelebracion || ""}
              </span>
            </p>

            <p style={{ fontWeight: 700 }}>
              HAY UNA INSCRIPCIÓN QUE DICE: CONFIRMAS CELEBRADAS EN:{" "}
              <span className="line-fill line-fill--lg">{fechaCelebracionTexto}</span>
            </p>

            <p style={{ fontWeight: 700 }}>
              NOMBRE DEL CONFIRMANDO:{" "}
              <span className="line-fill line-fill--xl">
                {data.nombreConfirmado || ""}
              </span>
            </p>

            <p style={{ fontWeight: 700 }}>
              LUGAR Y FECHA DE NACIMIENTO:{" "}
              <span className="line-fill line-fill--xl">{nacimientoTexto}</span>
            </p>

            <p style={{ fontWeight: 700 }}>
              BAUTIZADO EN:{" "}
              <span className="line-fill line-fill--lg">
                {data.parroquiaBautismo || ""}
              </span>{" "}
              EL DIA{" "}
              <span className="line-fill line-fill--md">{data.diaBautismo || ""}</span>
            </p>

            <p style={{ fontWeight: 700 }}>
              DE{" "}
              <span className="line-fill line-fill--lg">{data.mesBautismo || ""}</span>{" "}
              DEL AÑO{" "}
              <span className="line-fill line-fill--lg">{data.anioBautismo || ""}</span>
            </p>

            <p style={{ fontWeight: 700 }}>
              NOMBRE DEL PADRE:{" "}
              <span className="line-fill line-fill--xl">{data.padre || ""}</span>
            </p>

            <p style={{ fontWeight: 700 }}>
              NOMBRE DE LA MADRE:{" "}
              <span className="line-fill line-fill--xl">{data.madre || ""}</span>
            </p>

            <p style={{ fontWeight: 700 }}>
              NOMBRE DEL PADRINO O MADRINA:{" "}
              <span className="line-fill line-fill--lg">{padrinoTexto}</span>
            </p>

            <p style={{ fontWeight: 700 }}>
              REALIZADA POR MONSEÑOR:{" "}
              <span className="line-fill line-fill--lg">
                {data.ministroConfirmacion || ""}
              </span>
            </p>

            <p style={{ fontWeight: 700 }}>
              Y PARA LOS FINES QUE CONVENGA, SE EXTIENDE EL PRESENTE CERTIFICADO DE CONFIRMA, EN LA
              CIUDAD DE{" "}
              <span className="line-fill line-fill--lg">
                {data.lugarEmision || ""}
              </span>{" "}
              A LOS{" "}
              <span className="line-fill line-fill--md">
                {data.diaEmision || ""}
              </span>
            </p>

            <p style={{ fontWeight: 700 }}>
              DEL MES{" "}
              <span className="line-fill line-fill--lg">
                {data.mesEmision || ""}
              </span>{" "}
              DEL AÑO{" "}
              <span className="line-fill line-fill--lg">
                {data.anioEmision || ""}
              </span>
            </p>

            {data.notasMarginales && (
              <p style={{ fontWeight: 700 }}>
                NOTAS MARGINALES:{" "}
                <span className="line-fill line-fill--lg">
                  {data.notasMarginales}
                </span>
              </p>
            )}

            <div
              style={{
                marginTop: "2.1rem",
                display: "grid",
                gridTemplateColumns: "1fr 1.2fr 1fr",
                alignItems: "end",
                gap: "0.75rem",
              }}
            >
              <div />

              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    borderTop: "1px dashed #2b3544",
                    marginBottom: "0.3rem",
                  }}
                />
                <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>
                  {data.parrocoFirma ? `Rev. ${data.parrocoFirma}` : "PARROCO"}
                </div>
              </div>

              <div
                style={{
                  textAlign: "right",
                  fontSize: "0.62rem",
                  lineHeight: 1.25,
                  fontWeight: 600,
                }}
              >
                <div>Obispado de Trujillo</div>
                <div>Trujillo-Colón</div>
                <div>Barrio del centro</div>
                <div>Apartado 13 Casilla Postal 32101</div>
                <div>HONDURAS (C.A.)</div>
                <div>Cel. 3372-1179</div>
                <div>diocesistrujillo2004@yahoo.com</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};