import { Link as RouterLink } from 'react-router';
import { Trans } from 'react-i18next';
import { Link } from '@mui/material';
import type { Expediente } from '../types';
import { claveBl } from '../utils/blUnico';

/** "Este BL ya está en uso en el expediente X", with X as a way there. */
export default function BlEnUso({ expediente }: { expediente: Expediente }) {
  const bl = expediente.declaracion.docEmbarque;
  // Without a description the expediente is named after its BL, which says nothing here: the client does.
  const nombre = claveBl(expediente.reference) !== claveBl(bl) ? expediente.reference : expediente.importador.nombre;
  return (
    <Trans
      i18nKey="validacion.blEnUsoEn" values={{ bl, expediente: nombre || bl }}
      components={{ enlace: <Link component={RouterLink} to={`/expedientes/${expediente.id}`} color="inherit" underline="always" /> }}
    />
  );
}
