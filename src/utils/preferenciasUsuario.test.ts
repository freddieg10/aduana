import { describe, it, expect } from 'vitest';
import { FILAS_POR_PAGINA_DEFAULT, guardarFilasPorPagina, leerFilasPorPagina } from './preferenciasUsuario';

const memoria = () => {
  const datos = new Map<string, string>();
  return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => { datos.set(k, v); } };
};

describe('filas por página del listado de expedientes', () => {
  it('son 25 hasta que el usuario elija otra cantidad', () => {
    expect(FILAS_POR_PAGINA_DEFAULT).toBe(25);
    expect(leerFilasPorPagina('1', memoria())).toBe(25);
    expect(leerFilasPorPagina(undefined, memoria())).toBe(25);
  });

  it('se guardan por usuario', () => {
    const almacen = memoria();
    guardarFilasPorPagina('1', 50, almacen);
    guardarFilasPorPagina('2', 10, almacen);
    expect(leerFilasPorPagina('1', almacen)).toBe(50);
    expect(leerFilasPorPagina('2', almacen)).toBe(10);
    expect(leerFilasPorPagina('3', almacen)).toBe(25);
  });

  it('un valor guardado que no es una opción vuelve al predeterminado', () => {
    const almacen = memoria();
    almacen.setItem('aduana-filas-por-pagina', JSON.stringify({ 1: 7 }));
    expect(leerFilasPorPagina('1', almacen)).toBe(25);
    almacen.setItem('aduana-filas-por-pagina', '{roto');
    expect(leerFilasPorPagina('1', almacen)).toBe(25);
  });
});
