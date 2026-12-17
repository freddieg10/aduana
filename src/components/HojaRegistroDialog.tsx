import { useTranslation } from 'react-i18next';
import type { Expediente } from '../types';
import { hojaRegistro } from '../utils/hojaRegistro';
import { generarPdfHojaRegistro } from '../utils/hojaRegistroPdf';
import PdfPreviewDialog from './PdfPreviewDialog';

interface Props {
  expediente: Expediente;
  onClose: () => void;
}

/** The hoja de registro as a PDF: previewed, printed and downloaded from the same file. */
export default function HojaRegistroDialog({ expediente, onClose }: Props) {
  const { t } = useTranslation();
  const hoja = hojaRegistro(expediente);
  return (
    <PdfPreviewDialog
      titulo={t('detail.hojaRegistro')}
      nombreArchivo={hoja.nombreArchivo}
      generar={() => generarPdfHojaRegistro(hoja)}
      onClose={onClose}
    />
  );
}
