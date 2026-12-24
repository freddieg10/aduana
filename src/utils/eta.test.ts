import { describe, it, expect } from 'vitest';
import { compararPorEta } from './eta';
import { etaRowClass } from './eta';
import { ExpedienteStatus } from '../types';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-09-02T12:00:00Z').getTime();
const withEta = (eta: string, status: ExpedienteStatus) =>
  ({ status, declaracion: { eta } } as Parameters<typeof etaRowClass>[0]);

describe('etaRowClass', () => {
  it('is orange when the ETA has passed and the file is not yet filed', () => {
    expect(etaRowClass(withEta('2026-08-01', ExpedienteStatus.Registrado), now)).toBe('row-overdue');
    expect(etaRowClass(withEta('2026-08-01', ExpedienteStatus.PreLiquidado), now)).toBe('row-overdue');
  });

  it('is yellow when the ETA is within 7 days', () => {
    const in3days = new Date(now + 3 * DAY).toISOString().slice(0, 10);
    expect(etaRowClass(withEta(in3days, ExpedienteStatus.Manifestado), now)).toBe('row-warning');
  });

  it('is empty when the ETA is far away', () => {
    const in30days = new Date(now + 30 * DAY).toISOString().slice(0, 10);
    expect(etaRowClass(withEta(in30days, ExpedienteStatus.Registrado), now)).toBe('');
  });

  it('never highlights files at or past Presentado', () => {
    for (const s of [ExpedienteStatus.Presentado, ExpedienteStatus.EnVerificacion, ExpedienteStatus.Verificado, ExpedienteStatus.EnEsperaPagoImpuestos, ExpedienteStatus.Despacho, ExpedienteStatus.Completo]) {
      expect(etaRowClass(withEta('2020-01-01', s), now)).toBe('');
    }
  });

  it('ignores missing or invalid ETAs', () => {
    expect(etaRowClass(withEta('', ExpedienteStatus.Registrado), now)).toBe('');
    expect(etaRowClass(withEta('garbage', ExpedienteStatus.Registrado), now)).toBe('');
  });
});

describe('orden del listado por fecha de llegada', () => {
  const HOY = new Date(2026, 11, 23, 15).getTime();
  const e = (id: string, eta: string, status: ExpedienteStatus = ExpedienteStatus.Registrado) =>
    ({ id, status, declaracion: { eta, etaPendiente: !eta } }) as unknown as Parameters<typeof compararPorEta>[0] & { id: string };
  const lista = [
    e('pendiente-avanzado', '', ExpedienteStatus.PreLiquidado), e('pasado-viejo', '2026-02-25'), e('enero', '2027-01-05'), e('pendiente', ''),
    e('hoy', '2026-12-23'), e('dia30-avanzado', '2026-12-30', ExpedienteStatus.Presentado), e('dia30', '2026-12-30'), e('ayer', '2026-12-22'),
  ];
  const orden = (d: 'asc' | 'desc') => [...lista].sort((a, b) => compararPorEta(a, b, d, HOY)).map((x) => x.id);

  it('ascendente: primero los próximos a llegar, luego los ya llegados, y los pendientes al final', () => {
    expect(orden('asc')).toEqual(['hoy', 'dia30', 'dia30-avanzado', 'enero', 'pasado-viejo', 'ayer', 'pendiente', 'pendiente-avanzado']);
  });

  it('descendente: de la fecha más lejana a la más vieja, y los pendientes también al final', () => {
    expect(orden('desc')).toEqual(['enero', 'dia30', 'dia30-avanzado', 'hoy', 'ayer', 'pasado-viejo', 'pendiente', 'pendiente-avanzado']);
  });
});
