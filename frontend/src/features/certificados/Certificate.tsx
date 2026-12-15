import { ArrowLeft } from "lucide-react";
import {
  CertificadoBautismo,
  type CertificadoBautismoData,
} from "./CertificadoBautismo";
import {
  CertificadoConfirmacion,
  type CertificadoConfirmacionData,
} from "./CertificadoConfirmacion";
import {
  CertificadoMatrimonio,
  type CertificadoMatrimonioData,
} from "./CertificadoMatrimonio";
import {
  CertificadoPrimeraComunion,
  type CertificadoPrimeraComunionData,
} from "./CertificadoPrimeraComunion";

export type CertificateKind =
  | "bautismo"
  | "comunion"
  | "confirmacion"
  | "matrimonio";

type CertificateProps = {
  kind: CertificateKind;
  onBack: () => void;
  bautismoData?: CertificadoBautismoData;
  comunionData?: CertificadoPrimeraComunionData;
  confirmacionData?: CertificadoConfirmacionData;
  matrimonioData?: CertificadoMatrimonioData;
};

export default function Certificate({
  kind,
  onBack,
  bautismoData = {},
  comunionData = {},
  confirmacionData = {},
  matrimonioData = {},
}: CertificateProps) {
  const renderCertificate = () => {
    switch (kind) {
      case "bautismo":
        return <CertificadoBautismo data={bautismoData} />;
      case "comunion":
        return <CertificadoPrimeraComunion data={comunionData} />;
      case "confirmacion":
        return <CertificadoConfirmacion data={confirmacionData} />;
      case "matrimonio":
        return <CertificadoMatrimonio data={matrimonioData} />;
      default:
        return <CertificadoBautismo data={bautismoData} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f6fb]">
      <div className="no-print mx-auto flex max-w-[8.5in] items-center justify-between px-4 pt-4">
        <button
          type="button"
          onClick={onBack}
          className="btn-secondary flex items-center gap-2 bg-white"
        >
          <ArrowLeft size={17} /> Volver al perfil
        </button>
      </div>

      {renderCertificate()}
    </div>
  );
}