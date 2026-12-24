import { describe, it, expect } from 'vitest';
import { ExpedienteStatus as E } from '../types';
import {
  ESTADOS_POR_NIVEL, ESTADOS_PRESENTADOS, NIVEL_ESTADO, NOMBRES_ESTADO, ORDEN_ESTADOS,
  antesDePresentado, colorEstado, computeProgress, estadoPermitido, requiereNoDeclaracion,
} from './estados';

describe('lista de estados con niveles (2026-12-23)', () => {
  it('es la lista pedida, en su orden y con su nivel', () => {
    expect(ORDEN_ESTADOS.map((s) => `${NOMBRES_ESTADO[s]} ${NIVEL_ESTADO[s]}`)).toEqual([
      'REGISTRADO 0', 'MANIFESTADO 0', 'PENDIENTE INFORMACIÓN 1', 'PRE-LIQUIDADO PEND. INFO. 1', 'PRE-LIQUIDADO 2',
      'PRE-LIQUIDACIÓN APROBADA 3', 'PEND. APROBACIONES VUCE/DGA 3', 'PRESENTADO 4', 'EN VERIFICACION 5', 'VERIFICADO 6',
      'EN ESPERA DE PAGO DE IMPUESTOS 6', 'DESPACHO 7', 'COMPLETO 8',
    ]);
    expect(ESTADOS_POR_NIVEL.map((n) => n.length)).toEqual([2, 2, 1, 2, 1, 1, 2, 1, 1]);
  });

  it('los estados de un mismo nivel comparten porcentaje y color', () => {
    expect(ORDEN_ESTADOS.map(computeProgress)).toEqual([0, 0, 13, 13, 25, 38, 38, 50, 63, 75, 75, 88, 100]);
    expect(colorEstado(E.Registrado)).toEqual(colorEstado(E.Manifestado));
    expect(colorEstado(E.Verificado)).toEqual(colorEstado(E.EnEsperaPagoImpuestos));
    expect(colorEstado(E.PreLiquidado).fondo).toBe('#bfe1f6');
    expect(colorEstado(E.PendAprobaciones).fondo).toBe('#c6dbe1');
    expect(new Set(ORDEN_ESTADOS.map((s) => colorEstado(s).fondo)).size).toBe(9);
  });

  it('un valor que no es estado cuenta como 0% y no está ni antes ni después de Presentado', () => {
    expect(computeProgress('inventado')).toBe(0);
    expect(antesDePresentado('inventado')).toBe(false);
    expect(requiereNoDeclaracion('inventado')).toBe(false);
  });
});

describe('No. Declaración a partir de Presentado', () => {
  it('lo exige del nivel de Presentado en adelante', () => {
    expect([...ESTADOS_PRESENTADOS]).toEqual(ORDEN_ESTADOS.slice(7));
    expect(ORDEN_ESTADOS.filter(antesDePresentado)).toEqual(ORDEN_ESTADOS.slice(0, 7));
    expect(estadoPermitido(E.PendAprobaciones, '')).toBe(true);
    expect(estadoPermitido(E.Presentado, '  ')).toBe(false);
    expect(estadoPermitido(E.Presentado, '10030-IC01-2612-000123')).toBe(true);
  });
});
