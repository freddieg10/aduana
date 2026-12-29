import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { emptyPartida, withDerived } from './partida';
import { construirPlanillaVuce, faltanEnVuce } from './planillaVuce';

const mesa = withDerived({
  ...emptyPartida(), codigoPartida: '9403.40.00', codigoProducto: 'RP0001', paisOrigen: 'ITALIA', unidad: '1', cantidad: 3, valorFob: 150.755, pesoKg: 12.3456, descripcion: 'MESA DE PRUEBA',
});

describe('planilla de VUCE', () => {
  it('lleva las columnas y los tipos de celda de las planillas de ejemplo', () => {
    const libro = construirPlanillaVuce([mesa, { ...mesa, codigoProducto: '000123', especificacion: 'MADERA DE PINO', unidad: 'KILOGRAMOS' }]);
    // As VUCE will read it: written and opened again.
    const leido = XLSX.read(XLSX.write(libro, { type: 'array', bookType: 'xlsx' }), { type: 'array' });
    expect(leido.SheetNames).toEqual(['Productos']);
    const hoja = leido.Sheets.Productos;
    expect(XLSX.utils.sheet_to_json(hoja, { header: 1 })[0]).toEqual([
      'CODIGO ARANCELARIO', 'CODIGO DE PRODUCTO', 'CODIGO PAIS DE ORIGEN', 'CODIGO MARCA', 'CODIGO MODELO', 'CODIGO UNIDAD', 'CANTIDAD', 'VALOR FOB', 'PESO', 'DESCRIPCION',
      'NO. DE REGISTRO', 'NO. DE LOTE', 'ESPECIFICACION',
    ]);
    const fila = (n: number) => Object.fromEntries('ABCDEFGHIJKLM'.split('').flatMap((c) => (hoja[c + n] ? [[c, [hoja[c + n].t, hoja[c + n].v]]] : [])));
    // Marca, modelo, registro y lote no tienen celda.
    expect(fila(2)).toEqual({
      A: ['s', '94034000'], B: ['s', 'RP0001'], C: ['s', '380'], F: ['n', 1], G: ['n', 3], H: ['n', 150.755], I: ['n', 12.3456], J: ['s', 'MESA DE PRUEBA'], M: ['s', 'MESA DE PRUEBA'],
    });
    expect(fila(3)).toMatchObject({ B: ['s', '000123'], F: ['n', 3], M: ['s', 'MADERA DE PINO'] });
  });

  it('dice qué le falta a cada renglón', () => {
    expect(faltanEnVuce(mesa)).toEqual([]);
    expect(faltanEnVuce({ ...mesa, codigoPartida: '9403', codigoProducto: '', paisOrigen: '', pesoKg: 0 })).toEqual(['partida', 'codigoProducto', 'pais', 'peso']);
  });
});
