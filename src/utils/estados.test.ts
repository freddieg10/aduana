import { describe, it, expect } from 'vitest';
import { ExpedienteStatus } from '../types';
import { ORDEN_ESTADOS, computeProgress, requiereNoDeclaracion, antesDePresentado, estadoPermitido, ESTADOS_PRESENTADOS } from './estados';

describe('lista de estados', () => {
  it('sigue el orden pedido el 2026-12-17', () => {
    expect(ORDEN_ESTADOS).toEqual([
      'registrado', 'manifestado', 'pendiente_info', 'en_espera_aprobaciones', 'pre_liquidado',
      'presentado', 'en_verificacion', 'verificado', 'en_espera_pago_impuestos', 'despacho', 'completo',
    ]);
  });
});

describe('computeProgress', () => {
  it('va de 0% en Registrado a 100% en Completo, en pasos de 10%', () => {
    expect(ORDEN_ESTADOS.map(computeProgress)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  });

  it('un valor que no es estado cuenta como 0%', () => {
    expect(computeProgress('inventado')).toBe(0);
  });
});

describe('No. Declaración a partir de Presentado', () => {
  it('lo exige de Presentado en adelante y no antes', () => {
    expect(requiereNoDeclaracion(ExpedienteStatus.PreLiquidado)).toBe(false);
    expect(requiereNoDeclaracion(ExpedienteStatus.Presentado)).toBe(true);
    expect(requiereNoDeclaracion(ExpedienteStatus.Completo)).toBe(true);
    expect([...ESTADOS_PRESENTADOS]).toEqual(ORDEN_ESTADOS.slice(5));
  });

  it('un expediente sin número sólo puede estar antes de Presentado', () => {
    expect(estadoPermitido(ExpedienteStatus.EnEsperaAprobaciones, '')).toBe(true);
    expect(estadoPermitido(ExpedienteStatus.Presentado, '  ')).toBe(false);
    expect(estadoPermitido(ExpedienteStatus.Presentado, '10030-IC01-2612-000123')).toBe(true);
  });

  it('antesDePresentado es el complemento, y no acepta valores desconocidos', () => {
    expect(ORDEN_ESTADOS.filter(antesDePresentado)).toEqual(ORDEN_ESTADOS.slice(0, 5));
    expect(antesDePresentado('inventado')).toBe(false);
  });
});
