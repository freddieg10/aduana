import type { Partida, Valores } from '../types';
import { redondear } from './preliquidacion';

/**
 * FOB and CIF are not typed in: FOB is the sum of the renglones and CIF is FOB plus seguro,
 * flete and otros, as SIGA's own preliquidación adds them up into "Valor CIF". Everything that
 * stores an expediente goes through here, so the totals in the form, the XML and the
 * preliquidación can never disagree with the lines. Four decimals, as SIGA's money columns.
 */
export function valoresCalculados(partidas: Partida[], valores: Valores): Valores {
  const fob = redondear(partidas.reduce((s, p) => s + (Number(p.valorFob) || 0), 0), 4);
  return {
    ...valores,
    valorFobTotal: fob,
    valorCifTotal: redondear(fob + valores.seguro + valores.flete + valores.otros, 4),
  };
}

export const conValoresCalculados = <T extends { partidas: Partida[]; valores: Valores }>(e: T): T =>
  ({ ...e, valores: valoresCalculados(e.partidas, e.valores) });
