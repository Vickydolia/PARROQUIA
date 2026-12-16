import React from "react";
import "./Certificados.css";

export interface CertificadoMatrimonioData {
  parroquia?: string;
  libroNumero?: string;
  folio?: string;
  numeroPartida?: string;
  nombreEsposo?: string;
  padresEsposo?: string;
  nombreEsposa?: string;
  padresEsposa?: string;
  testigoUno?: string;
  testigoDos?: string;
  iglesiaCelebracion?: string;
  deptoCelebracion?: string;
  lugarCelebracion?: string;
  diaCelebracion?: string;
  mesCelebracion?: string;
  anioCelebracion?: string;
  celebrante?: string;
  lugarEmision?: string;
  diaEmision?: string;
  mesEmision?: string;
  anioEmision?: string;
  parrocoFirma?: string;
  notasMarginales?: string;
}

interface CertificadoMatrimonioProps {
  data: CertificadoMatrimonioData;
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

export const CertificadoMatrimonio: React.FC<CertificadoMatrimonioProps> = ({
  data,
}) => {
  const registroTexto = [
    data.libroNumero ? `Libro ${data.libroNumero}` : "",
    data.folio ? `Folio ${data.folio}` : "",
    data.numeroPartida ? `Partida ${data.numeroPartida}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const esposoLinea = [data.nombreEsposo, data.padresEsposo]
    .filter(Boolean)
    .join(" — ");

  const esposaLinea = [data.nombreEsposa, data.padresEsposa]
    .filter(Boolean)
    .join(" — ");

  return (
    <div className="cert-screen-wrap">
      <div className="cert-actions no-print">
        <button
          type="button"
          className="btn-primary no-print"
          onClick={() => window.print()}
        >
          Imprimir Certificado de Matrimonio (Carta)
        </button>
      </div>

      <section className="cert-sheet" aria-label="Certificado de Celebración Matrimonial">
        <div className="cert-border-blue">
          <EsquinasDoradas />

          <header className="cert-top">
            <div className="cert-obispado">
              OBISPADO DE TRUJILLO
              <span>República de Honduras, C.A.</span>
            </div>

            <div className="cert-center-heading">
              <h1 className="cert-main-title">
                CERTIFICADO DE
                <br />
                CELEBRACION MATRIMONIAL
              </h1>
              <svg className="cert-flourish-divider" viewBox="0 0 320 16" fill="none">
                <line x1="22" y1="8" x2="298" y2="8" stroke="#195296" strokeWidth="1.6" />
                <path d="M8 8C14 4 20 4 26 8C20 12 14 12 8 8Z" fill="#195296" />
                <path d="M294 8C300 4 306 4 312 8C306 12 300 12 294 8Z" fill="#195296" />
                <circle cx="160" cy="8" r="2.5" fill="#195296" />
              </svg>
            </div>

            {/* AQUÍ VA LA IMAGEN DEL ESCUDO DE LA PARROQUIA */}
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
              El suscrito, Párroco de la Iglesia{" "}
              <span className="line-fill line-fill--xl">
                {data.parroquia || registroTexto}
              </span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>De</p>
            <p style={{ fontWeight: 700, marginBottom: "0.7rem" }}>
              <span className="line-fill line-fill--xl">
                {data.deptoCelebracion || registroTexto}
              </span>
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.65rem" }}>
              HACE CONSTAR QUE
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--xl">{esposoLinea}</span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.65rem" }}>ESPOSO Y</p>

            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--xl">{esposaLinea}</span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.75rem", paddingLeft: "0.35rem" }}>
              ESPOSA
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
              CELEBRARON MATRIMONIO SACRAMENTAL EN ESTA PARROQUIA
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
              EN LA IGLESIA{" "}
              <span className="line-fill line-fill--lg">
                {data.iglesiaCelebracion || data.parroquia || ""}
              </span>{" "}
              DE{" "}
              <span className="line-fill line-fill--md">
                {data.lugarCelebracion || ""}
              </span>
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
              EL DIA{" "}
              <span className="line-fill line-fill--md">
                {data.diaCelebracion || ""}
              </span>{" "}
              DE{" "}
              <span className="line-fill line-fill--lg">
                {data.mesCelebracion || ""}
              </span>{" "}
              DEL AÑO{" "}
              <span className="line-fill line-fill--md">
                {data.anioCelebracion || ""}
              </span>
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--md">
                {data.celebrante || ""}
              </span>{" "}
              EN PRESENCIA DEL R.P.
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.75rem" }}>
              <span className="line-fill line-fill--xl">{data.celebrante || ""}</span>
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
              Y DE LOS SIGUIENTES TESTIGOS:
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
              1.{" "}
              <span className="line-fill line-fill--xl">
                {data.testigoUno || ""}
              </span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.65rem" }}>
              2.{" "}
              <span className="line-fill line-fill--xl">
                {data.testigoDos || ""}
              </span>
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
              Y, PARA LOS FINES QUE CONVENGA, SE EXTIENDE LA PRESENTE, EN LA
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.25rem" }}>
              CIUDAD DE{" "}
              <span className="line-fill line-fill--lg">
                {data.lugarEmision || ""}
              </span>{" "}
              A LOS{" "}
              <span className="line-fill line-fill--lg">
                {data.diaEmision || ""}
              </span>{" "}
              DIAS
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.55rem" }}>
              DEL MES DE{" "}
              <span className="line-fill line-fill--lg">
                {data.mesEmision || ""}
              </span>{" "}
              DE AÑO{" "}
              <span className="line-fill line-fill--md">
                {data.anioEmision || ""}
              </span>
            </p>

            {data.notasMarginales && (
              <p style={{ fontWeight: 700, marginBottom: "0.5rem" }}>
                NOTAS MARGINALES:{" "}
                <span className="line-fill line-fill--lg">
                  {data.notasMarginales}
                </span>
              </p>
            )}

            <div
              style={{
                marginTop: "2rem",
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