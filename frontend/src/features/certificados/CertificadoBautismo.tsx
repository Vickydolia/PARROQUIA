import React from "react";
import "./Certificados.css";

export interface CertificadoBautismoData {
  parroquia?: string;
  libroNumero?: string;
  pagina?: string;
  partidaTexto?: string;
  lugarCelebracion?: string;
  diaCelebracion?: string;
  mesCelebracion?: string;
  anioCelebracion?: string;
  celebranteBautismo?: string;
  generoTexto?: string;
  lugarNacimiento?: string;
  deptoNacimiento?: string;
  diaNacimiento?: string;
  mesNacimiento?: string;
  anioNacimiento?: string;
  nombreBautizado?: string;
  filiacion?: string;
  padre?: string;
  madre?: string;
  padrino?: string;
  madrina?: string;
  celebranteFirma?: string;
  lugarEmision?: string;
  diaEmision?: string;
  mesEmision?: string;
  anioEmision?: string;
  parrocoFirma?: string;
  notasMarginales?: string;
}

interface CertificadoBautismoProps {
  data: CertificadoBautismoData;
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

export const CertificadoBautismo: React.FC<CertificadoBautismoProps> = ({ data }) => {
  return (
    <div className="cert-screen-wrap">
      <div className="cert-actions no-print">
        <button
          type="button"
          className="btn-primary no-print"
          onClick={() => window.print()}
        >
          Imprimir Certificado de Bautismo (Carta)
        </button>
      </div>

      <section className="cert-sheet" aria-label="Certificado de Bautismo">
        <div className="cert-border-blue">
          <EsquinasDoradas />

          <header className="cert-top">
            <div className="cert-obispado">
              OBISPADO DE TRUJILLO
              <span>República de Honduras, C.A.</span>
            </div>

            <div className="cert-center-heading">
              <h1 className="cert-main-title">CERTIFICADO DE BAUTISMO</h1>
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
            <p>
              El Infrascrito, Cura Párroco de:{" "}
              <span className="line-fill line-fill--xl">{data.parroquia || ""}</span>{" "}
              de la Diócesis de Trujillo (Deptos. De Colón y Gracias a Dios) Certifica que en el Libro de Bautismos No.{" "}
              <span className="line-fill line-fill--lg">{data.libroNumero || ""}</span>{" "}
              Pág.{" "}
              <span className="line-fill line-fill--md">{data.pagina || ""}</span>{" "}
              Hay una partida que dice:{" "}
              <span className="line-fill line-fill--xl">{data.partidaTexto || ""}</span>{" "}
              En:{" "}
              <span className="line-fill line-fill--xl">{data.lugarCelebracion || ""}</span>{" "}
              el día:{" "}
              <span className="line-fill line-fill--md">{data.diaCelebracion || ""}</span>{" "}
              de:{" "}
              <span className="line-fill line-fill--lg">{data.mesCelebracion || ""}</span>{" "}
              de 20
              <span className="line-fill line-fill--sm">{data.anioCelebracion || ""}</span>
              , el Rev. P.{" "}
              <span className="line-fill line-fill--lg">{data.celebranteBautismo || ""}</span>{" "}
              bautizó solemnemente a un{" "}
              <span className="line-fill line-fill--sm">{data.generoTexto || ""}</span>{" "}
              que dijeron haber nacido en:{" "}
              <span className="line-fill line-fill--xl">{data.lugarNacimiento || ""}</span>{" "}
              Depto.{" "}
              <span className="line-fill line-fill--xl">{data.deptoNacimiento || ""}</span>{" "}
              el dia{" "}
              <span className="line-fill line-fill--md">{data.diaNacimiento || ""}</span>{" "}
              de:{" "}
              <span className="line-fill line-fill--lg">{data.mesNacimiento || ""}</span>{" "}
              del Dos Mil{" "}
              <span className="line-fill line-fill--lg">{data.anioNacimiento || ""}</span>{" "}
              y a quien se puso por nombre:{" "}
              <span className="line-fill line-fill--xl">{data.nombreBautizado || ""}</span>{" "}
              <span className="line-fill line-fill--md">{data.filiacion || ""}</span>{" "}
              (NAT. O LEG.) de:{" "}
              <span className="line-fill line-fill--xl">{data.padre || ""}</span>{" "}
              y de:{" "}
              <span className="line-fill line-fill--xl">{data.madre || ""}</span>{" "}
              Padrino:{" "}
              <span className="line-fill line-fill--xl">{data.padrino || ""}</span>{" "}
              Madrina:{" "}
              <span className="line-fill line-fill--lg">{data.madrina || ""}</span>{" "}
              Celebrante:{" "}
              <span className="line-fill line-fill--xl">{data.celebranteFirma || ""}</span>{" "}
              Y para que conste, lo firma y sella en:{" "}
              <span className="line-fill line-fill--lg">{data.lugarEmision || ""}</span>{" "}
              a los{" "}
              <span className="line-fill line-fill--md">{data.diaEmision || ""}</span>{" "}
              dias de{" "}
              <span className="line-fill line-fill--xl">{data.mesEmision || ""}</span>{" "}
              de 20
              <span className="line-fill line-fill--lg">{data.anioEmision || ""}</span>
            </p>

            <div className="cert-sign-block">
              Rev. <span className="line-fill line-fill--md">{data.parrocoFirma || ""}</span>
            </div>

            <div className="cert-notas-row">
              NOTAS MARGINALES:{" "}
              <span className="line-fill line-fill--xl">{data.notasMarginales || ""}</span>
            </div>

            <div className="cert-sello-label">(Sello)</div>
          </div>
        </div>
      </section>
    </div>
  );
};