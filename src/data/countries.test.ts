import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { findCountryByName } from './countries';
import { parsePartidas, parseWorkbook, rowsToExpedientes } from '../utils/excel';

const codigo = (nombre: string) => findCountryByName(nombre)?.codigo;

describe('findCountryByName', () => {
  it('ignores accents, case and spacing', () => {
    for (const n of ['ESPAÑA', 'España', 'españa', 'Espana', 'ESPANA', '  España  ']) expect(codigo(n), n).toBe('724');
    expect(codigo('Republica Dominicana')).toBe('214');
    expect(codigo('PAÍSES BAJOS')).toBe('528');
    expect(codigo('paises bajos')).toBe('528');
  });

  it('matches a name written with combining accents (NFD), as some Mac and CSV sources produce', () => {
    const descompuesto = 'España';
    expect(descompuesto).not.toBe('España');
    expect(codigo(descompuesto)).toBe('724');
    expect(codigo('República Dominicana')).toBe('214');
  });

  it('understands common English names, abbreviations and long forms', () => {
    expect(codigo('Spain')).toBe('724');
    expect(codigo('USA')).toBe('840');
    expect(codigo('EE.UU.')).toBe('840');
    expect(codigo('Estados Unidos de América')).toBe('840');
    expect(codigo('República Popular China')).toBe('156');
    expect(codigo('Holanda')).toBe('528');
  });

  it('accepts numeric and alpha-2 codes', () => {
    expect(codigo('724')).toBe('724');
    expect(codigo('76')).toBe('076');
    expect(codigo('es')).toBe('724');
  });

  it('returns nothing for an unknown name', () => {
    expect(findCountryByName('Atlántida')).toBeUndefined();
    expect(findCountryByName('')).toBeUndefined();
  });
});

describe('importing countries from Excel and CSV', () => {
  const csv = (texto: string, bom = false) =>
    new Uint8Array([...(bom ? [0xef, 0xbb, 0xbf] : []), ...new TextEncoder().encode(texto)]);

  it('a UTF-8 CSV without BOM keeps its accents (SheetJS alone read "ESPAÃ…A")', () => {
    const { rows } = parseWorkbook(csv('Partida,Descripción,País de Origen\n4818.30.00,Café molido,España\n'));
    expect(rows[0].fields.descripcion).toBe('Café molido');
    expect(parsePartidas(csv('Partida,Descripción,País de Origen\n4818.30.00,Café,España\n')).partidas[0].paisOrigen).toBe('ESPAÑA');
  });

  it('a CSV with BOM and a real xlsx read the same', () => {
    expect(parsePartidas(csv('Partida,País de Origen\n4818.30.00,México\n', true)).partidas[0].paisOrigen).toBe('MÉXICO');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Partida', 'País de Origen'], ['4818.30.00', 'Japon']]), 'RENGLONES');
    const xlsx = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    expect(parsePartidas(xlsx).partidas[0].paisOrigen).toBe('JAPÓN');
  });

  it('a Latin-1 CSV still reads (it is not valid UTF-8, so SheetJS decodes it)', () => {
    const latin1 = new Uint8Array([...'Partida,Pais de Origen\n4818.30.00,Espa'].map((c) => c.charCodeAt(0)).concat([0xf1, 0x61, 0x0a]));
    expect(parsePartidas(latin1).partidas[0].paisOrigen).toBe('ESPAÑA');
  });

  it('the declaration country gets its code from the name, accents or not', () => {
    const [e] = rowsToExpedientes(parseWorkbook(csv('Referencia,País de Procedencia,Proveedor,Nacionalidad\nR1,Estados Unidos de América,ACME,china\n')).rows);
    expect(e.declaracion).toMatchObject({ paisProcedenciaCodigo: '840', paisProcedenciaNombre: 'ESTADOS UNIDOS' });
    expect(e.suplidores[0].nacionalidad).toBe('CHINA');
    const [porCodigo] = rowsToExpedientes(parseWorkbook(csv('Referencia,Código País,País de Procedencia\nR2,724,\n')).rows);
    expect(porCodigo.declaracion).toMatchObject({ paisProcedenciaCodigo: '724', paisProcedenciaNombre: 'ESPAÑA' });
  });
});
