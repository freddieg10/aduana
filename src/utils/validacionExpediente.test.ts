import { describe, it, expect } from 'vitest';
import { ExpedienteStatus } from '../types';
import { emptyFormData } from './expedienteDefaults';
import { validarExpediente } from './validacionExpediente';

const form = (decl: Partial<ReturnType<typeof emptyFormData>['declaracion']>, status: ExpedienteStatus = ExpedienteStatus.Registrado) => {
  const base = emptyFormData('importacion');
  return { ...base, status, declaracion: { ...base.declaracion, docEmbarque: 'BL-1', ...decl } };
};

describe('validarExpediente', () => {
  it('un expediente nuevo sólo necesita el doc. de embarque: el tipo de despacho viene en GENERAL', () => {
    expect(emptyFormData('importacion').declaracion.tipoDespacho).toBe('GENERAL');
    expect(validarExpediente(form({}))).toEqual([]);
    expect(validarExpediente(form({ docEmbarque: ' ' }))).toEqual(['docEmbarque']);
  });

  it('el tipo de despacho es obligatorio', () => {
    expect(validarExpediente(form({ tipoDespacho: '' }))).toEqual(['tipoDespacho']);
  });

  it('de Presentado en adelante exige el número de declaración', () => {
    expect(validarExpediente(form({}, ExpedienteStatus.PreLiquidado))).toEqual([]);
    expect(validarExpediente(form({}, ExpedienteStatus.Presentado))).toEqual(['noDeclaracion']);
    expect(validarExpediente(form({}, ExpedienteStatus.Despacho))).toEqual(['noDeclaracion']);
    expect(validarExpediente(form({ noDeclaracion: '10030-IC01-2612-0001' }, ExpedienteStatus.Presentado))).toEqual([]);
  });
});
