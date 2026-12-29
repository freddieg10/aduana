import { describe, it, expect } from 'vitest';
import type { Expediente } from '../types';
import type { NewExpediente } from '../store/expedientesStore';
import { emptyFormData } from './expedienteDefaults';
import { emptyPartida, withDerived } from './partida';
import { claveBl, expedienteConBl, planImportacion, renglonesRepetidos, sumarAExpediente } from './blUnico';

const renglon = (descripcion: string, valorFob = 100, suplidor = '') => withDerived({ ...emptyPartida(), codigoPartida: '4818.30.00', descripcion, cantidad: 10, valorFob, suplidor });
const nuevo = (bl: string, partidas = [renglon('A')]): NewExpediente => {
  const f = emptyFormData('importacion');
  return { ...f, declaracion: { ...f.declaracion, docEmbarque: bl }, partidas, observaciones: [], assignedUserId: '2' };
};
const guardado = (id: string, bl: string, partidas = [renglon('A')]): Expediente => ({ ...nuevo(bl, partidas), id, createdAt: '', updatedAt: '' });

describe('BL único', () => {
  it('compara sin espacios, guiones ni mayúsculas', () => {
    expect(claveBl(' wh 26070084-a ')).toBe('WH26070084A');
    const lista = [guardado('1', 'WH26070084A'), guardado('2', '')];
    expect(expedienteConBl('wh-26070084a', lista)?.id).toBe('1');
    expect(expedienteConBl('WH26070084A', lista, '1')).toBeUndefined();
    expect(expedienteConBl('', lista)).toBeUndefined();
    expect(expedienteConBl('WH26070084B', lista)).toBeUndefined();
  });

  it('"FALTA BL" no es un número: varios expedientes pueden llevarlo y nada se suma a ellos', () => {
    const lista = [guardado('1', 'FALTA BL'), guardado('2', 'FALTA BL FAC 4600527')];
    expect(expedienteConBl('falta bl', lista)).toBeUndefined();
    expect(expedienteConBl('FALTA BL FAC 4600527', lista)?.id).toBe('2');
    expect(planImportacion([nuevo('FALTA BL')], lista)).toMatchObject({ crear: [{}], sumar: [] });
  });

  it('separa lo que se crea de lo que se suma a un expediente que ya existe', () => {
    const existente = guardado('1', 'BL-1', [renglon('A'), renglon('B')]);
    const plan = planImportacion([nuevo('bl1', [renglon('B'), renglon('C')]), nuevo('BL-2'), nuevo('')], [existente]);
    expect(plan.crear.map((e) => e.declaracion.docEmbarque)).toEqual(['BL-2', '']);
    expect(plan.sumar).toHaveLength(1);
    expect(plan.sumar[0]).toMatchObject({ expediente: { id: '1' }, repetidos: 1 });
  });

  it('suma renglones y suplidores nuevos sin tocar lo demás', () => {
    const existente = { ...guardado('1', 'BL-1'), suplidores: [{ codigo: '', nombre: 'Sup Uno, S.A.', nacionalidad: 'CHINA' }] };
    const cambio = sumarAExpediente(existente, {
      ...nuevo('BL-1', [renglon('B', 50, 'SUP DOS')]),
      suplidores: [{ codigo: '', nombre: 'SUP UNO SA', nacionalidad: '' }, { codigo: 'X1', nombre: 'SUP DOS', nacionalidad: '' }],
    });
    expect(Object.keys(cambio).sort()).toEqual(['contenedores', 'documentos', 'partidas', 'suplidores']);
    expect(cambio.partidas.map((p) => p.descripcion)).toEqual(['A', 'B']);
    expect(cambio.suplidores.map((s) => s.nombre)).toEqual(['Sup Uno, S.A.', 'SUP DOS']);
  });

  it('cuenta cada renglón repetido una sola vez', () => {
    expect(renglonesRepetidos([renglon('A')], [renglon('A'), renglon('A'), renglon('A', 99)])).toBe(1);
  });
});
