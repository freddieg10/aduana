import { describe, it, expect } from 'vitest';
import { aFecha, fmtDate, fmtDateTime } from './date';
import { etaRowClass } from './eta';
import { evaluarArt52 } from './art52';
import { ExpedienteStatus } from '../types';

// Run as in Santo Domingo (UTC-4), where a UTC reading of a bare date lands on the previous day.
process.env.TZ = 'America/Santo_Domingo';

describe('fmtDate', () => {
  it('formats ISO dates as dd/mm/yyyy', () => {
    expect(fmtDate('2026-04-05T14:30:00Z')).toMatch(/^0[45]\/04\/2026$/); // day depends on local TZ
    expect(fmtDate(new Date(2026, 0, 9))).toBe('09/01/2026');
  });

  it('returns a dash for empty or invalid input', () => {
    expect(fmtDate('')).toBe('—');
    expect(fmtDate(null)).toBe('—');
    expect(fmtDate(undefined)).toBe('—');
    expect(fmtDate('not a date')).toBe('—');
  });
});

describe('fmtDateTime', () => {
  it('includes hours and minutes', () => {
    expect(fmtDateTime(new Date(2026, 2, 3, 7, 5))).toBe('03/03/2026 07:05');
  });
});

describe('fechas sin hora (ETA, llegada)', () => {
  it('una fecha "YYYY-MM-DD" es ese día, no el anterior', () => {
    expect(fmtDate('2026-02-25')).toBe('25/02/2026');
    expect(aFecha('2026-02-25')).toEqual(new Date(2026, 1, 25));
    expect(fmtDate('2026-01-01')).toBe('01/01/2026');
  });

  it('el resaltado por ETA cuenta desde ese día', () => {
    const e = { status: ExpedienteStatus.Registrado, declaracion: { eta: '2026-02-25' } } as Parameters<typeof etaRowClass>[0];
    // On the morning of the 25th the goods arrive today: not overdue yet.
    expect(etaRowClass(e, new Date(2026, 1, 25, 9).getTime())).toBe('row-warning');
    expect(etaRowClass(e, new Date(2026, 1, 26, 9).getTime())).toBe('row-overdue');
  });

  it('los días del art. 52 se cuentan desde el día de llegada', () => {
    const e = { status: ExpedienteStatus.Registrado, declaracion: { eta: '2026-02-25' }, informacionAdicional: { fechaLlegadaReal: '' } } as Parameters<typeof evaluarArt52>[0];
    expect(evaluarArt52(e, 30, new Date(2026, 1, 26, 9).getTime()).diasTranscurridos).toBe(1);
  });
});
