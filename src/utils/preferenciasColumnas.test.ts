import { describe, it, expect } from 'vitest';
import { moverAntesDe, moverUnPaso, ordenarColumnas } from './preferenciasColumnas';

const col = (...fields: string[]) => fields.map((field) => ({ field }));
const campos = (cs: { field: string }[]) => cs.map((c) => c.field);

describe('ordenarColumnas', () => {
  it('applies the saved order and keeps fixed columns in place', () => {
    const r = ordenarColumnas(col('acciones', 'partida', 'producto', 'descripcion'), ['descripcion', 'partida', 'producto'], ['acciones']);
    expect(campos(r)).toEqual(['acciones', 'descripcion', 'partida', 'producto']);
  });

  it('without a saved order the definitions stand', () => {
    expect(campos(ordenarColumnas(col('a', 'b', 'c'), []))).toEqual(['a', 'b', 'c']);
  });

  it('a column added later lands next to its default neighbour; a removed one is forgotten', () => {
    // saved before "nueva" existed, and with a column that no longer exists
    const r = ordenarColumnas(col('a', 'b', 'nueva', 'c'), ['c', 'a', 'b', 'vieja']);
    expect(campos(r)).toEqual(['c', 'a', 'b', 'nueva']);
  });
});

describe('moving columns', () => {
  const orden = ['a', 'b', 'c', 'd'];

  it('drag right drops after the target, drag left before it', () => {
    expect(moverAntesDe(orden, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(moverAntesDe(orden, 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(moverAntesDe(orden, 'b', 'b')).toEqual(orden);
    expect(moverAntesDe(orden, 'x', 'b')).toEqual(orden);
  });

  it('one step left or right, stopping at the edges', () => {
    expect(moverUnPaso(orden, 'b', -1)).toEqual(['b', 'a', 'c', 'd']);
    expect(moverUnPaso(orden, 'b', 1)).toEqual(['a', 'c', 'b', 'd']);
    expect(moverUnPaso(orden, 'a', -1)).toEqual(orden);
    expect(moverUnPaso(orden, 'd', 1)).toEqual(orden);
  });
});
