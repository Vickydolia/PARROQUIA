import React from "react";
import "./Certificados.css";

export interface CertificadoPrimeraComunionData {
  parroquia?: string;
  libroNumero?: string;
  folio?: string;
  numeroPartida?: string;
  pagina?: string;
  anioLibro?: string;
  inscripcionComuniones?: string;
  nombreComulgante?: string;
  generoTerminacion?: string;
  lugarNacimiento?: string;
  deptoNacimiento?: string;
  diaNacimiento?: string;
  mesNacimiento?: string;
  anioNacimiento?: string;
  filiacionTerminacion?: string;
  edad?: string;
  parroquiaBautismo?: string;
  diaBautismo?: string;
  mesBautismo?: string;
  anioBautismo?: string;
  celebranteBautismo?: string;
  padre?: string;
  madre?: string;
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
  telefonoParroquia?: string;
  correoParroquia?: string;
}

interface CertificadoPrimeraComunionProps {
  data: CertificadoPrimeraComunionData;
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

export const CertificadoPrimeraComunion: React.FC<CertificadoPrimeraComunionProps> = ({
  data,
}) => {
  const paginaTexto = data.pagina || data.folio || data.numeroPartida || "";
  const anioLibroTexto = data.anioLibro || data.anioCelebracion || "";
  const comunionesCelebradasTexto =
    data.inscripcionComuniones ||
    data.lugarCelebracion ||
    "";

  return (
    <div className="cert-screen-wrap">
      <div className="cert-actions no-print">
        <button
          type="button"
          className="btn-primary no-print"
          onClick={() => window.print()}
        >
          Imprimir Certificado de Primera Comunión (Carta)
        </button>
      </div>

      <section className="cert-sheet" aria-label="Certificado de Primera Comunión">
        <div className="cert-border-blue">
          <EsquinasDoradas />

          <header className="cert-top">
            <div className="cert-obispado">
              OBISPADO DE TRUJILLO
              <span>República de Honduras, C.A.</span>
            </div>

            <div className="cert-center-heading">
              <h1 className="cert-main-title">
                CERTIFICADO DE PRIMERA
                <br />
                COMUNION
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
              El infrascrito Parroco De La Iglesia{" "}
              <span className="line-fill line-fill--lg">
                {data.parroquia || "Parroquia San Juan Bautista"}
              </span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.7rem", paddingLeft: "0.55rem" }}>
              de La Diocesis de Trujillo, Departamentos de Colón y Gracias a Dios.
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              Certiifica que en el libro de Primeras Comuniones: N°{" "}
              <span className="line-fill line-fill--md">{data.libroNumero || ""}</span>{" "}
              pag.{" "}
              <span className="line-fill line-fill--md">{paginaTexto}</span>{" "}
              año:{" "}
              <span className="line-fill line-fill--md">{anioLibroTexto}</span>{" "}
              Hay una
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              inscripcion que dice:{" "}
              <span className="line-fill line-fill--xl">{comunionesCelebradasTexto}</span>{" "}
              primeras
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              Comuniones celebradas en:{" "}
              <span className="line-fill line-fill--lg">{data.lugarCelebracion || ""}</span>{" "}
              El dia:{" "}
              <span className="line-fill line-fill--md">{data.diaCelebracion || ""}</span>{" "}
              de:
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--lg">{data.mesCelebracion || ""}</span>{" "}
              del año:{" "}
              <span className="line-fill line-fill--md">{data.anioCelebracion || ""}</span>{" "}
              el Rev. P.{" "}
              <span className="line-fill line-fill--lg">{data.celebrante || ""}</span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--xl" />{" "}
              celebró la primera comunion a un{" "}
              <span className="line-fill line-fill--sm" />{" "}
              niñ
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--sm">{data.generoTerminacion || ""}</span>{" "}
              que dijeron haber nacido en:{" "}
              <span className="line-fill line-fill--lg">{data.lugarNacimiento || ""}</span>{" "}
              Depto.{" "}
              <span className="line-fill line-fill--lg">{data.deptoNacimiento || ""}</span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              el dia{" "}
              <span className="line-fill line-fill--md">{data.diaNacimiento || ""}</span>{" "}
              de:{" "}
              <span className="line-fill line-fill--lg">{data.mesNacimiento || ""}</span>{" "}
              del año:{" "}
              <span className="line-fill line-fill--md">
                {data.anioNacimiento || (data.edad ? `${data.edad} años` : "")}
              </span>{" "}
              Se puso por nombre:
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--lg">{data.nombreComulgante || ""}</span>{" "}
              Hij
              <span className="line-fill line-fill--sm">{data.filiacionTerminacion || ""}</span>{" "}
              (NAT.O.LEG.)de:
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--xl">{data.padre || ""}</span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.5rem" }}>
              <span className="line-fill line-fill--xl">{data.madre || ""}</span>{" "}
              Y de:
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              Bautizado en:{" "}
              <span className="line-fill line-fill--xl">{data.parroquiaBautismo || ""}</span>{" "}
              El dia:
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              <span className="line-fill line-fill--md">{data.diaBautismo || ""}</span>{" "}
              de:{" "}
              <span className="line-fill line-fill--lg">{data.mesBautismo || ""}</span>{" "}
              del año:{" "}
              <span className="line-fill line-fill--lg">{data.anioBautismo || ""}</span>
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.65rem" }}>
              Celebrante Bautismo:{" "}
              <span className="line-fill line-fill--xl">{data.celebranteBautismo || ""}</span>
            </p>

            <p style={{ fontWeight: 700, marginBottom: "0.2rem" }}>
              Y para que conste, lo firma y sella en:{" "}
              <span className="line-fill line-fill--lg">{data.lugarEmision || ""}</span>{" "}
              a los{" "}
              <span className="line-fill line-fill--md">{data.diaEmision || ""}</span>{" "}
              del
            </p>
            <p style={{ fontWeight: 700, marginBottom: "0.55rem" }}>
              mes de{" "}
              <span className="line-fill line-fill--lg">{data.mesEmision || ""}</span>{" "}
              de 20{" "}
              <span className="line-fill line-fill--md">{data.anioEmision || ""}</span>
            </p>

            {data.notasMarginales && (
              <p style={{ fontWeight: 700, marginBottom: "0.55rem" }}>
                NOTAS MARGINALES:{" "}
                <span className="line-fill line-fill--lg">{data.notasMarginales}</span>
              </p>
            )}

            <div
              style={{
                marginTop: "1.6rem",
                textAlign: "center",
                fontSize: "0.82rem",
              }}
            >
              <div
                style={{
                  borderTop: "1px dashed #2b3544",
                  width: "210px",
                  margin: "0 auto 0.35rem",
                }}
              />
              <div style={{ fontWeight: 700 }}>
                {data.parrocoFirma || "Rev. Padre Francisco Ábrego"}
              </div>
              <div style={{ fontWeight: 600 }}>
                Párroco, Parroquia San Juan Bautista
              </div>
              <div style={{ marginTop: "0.65rem", fontSize: "0.62rem", lineHeight: 1.3 }}>
                <div>
                  {data.telefonoParroquia ||
                    "Tel. 9966-6316 Trujillo, Colon Honduras CA"}
                </div>
                <div>
                  {data.correoParroquia ||
                    "Correo electrónico: san.juan20@yahoo.com"}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
