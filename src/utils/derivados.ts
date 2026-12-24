import type { Declaracion, InformacionAdicional, Partida, PesoMercancia, Valores } from '../types';
import { conPesoNeto } from './pesos';
import { conValoresCalculados } from './valores';

interface Derivable {
  partidas: Partida[];
  valores: Valores;
  pesoMercancia: PesoMercancia;
  declaracion: Declaracion;
  informacionAdicional: InformacionAdicional;
}

/**
 * Once the actual arrival is recorded (Info. Adicional) it is the ETA too, and the ETA field is
 * locked. Clearing the arrival leaves the date where it was, editable again. A pending ETA has no
 * date.
 */
export function conEta<T extends Pick<Derivable, 'declaracion' | 'informacionAdicional'>>(e: T): T {
  const real = e.informacionAdicional.fechaLlegadaReal;
  const d = e.declaracion;
  const eta = real || (d.etaPendiente ? '' : d.eta);
  const etaPendiente = !real && Boolean(d.etaPendiente);
  return d.eta === eta && d.etaPendiente === etaPendiente ? e : { ...e, declaracion: { ...d, eta, etaPendiente } };
}

/**
 * Everything an expediente derives from its own data: FOB and CIF, the net weight and its
 * prorating, and the ETA. The form and every write to the store go through here, so the screen,
 * the XML and the PDFs cannot disagree.
 */
export const conDerivados = <T extends Derivable>(e: T): T => conEta(conPesoNeto(conValoresCalculados(e)));
