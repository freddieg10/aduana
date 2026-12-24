import { describe, it, expect } from 'vitest';
import { TIPOS_CONTENEDOR, piesContenedor, tipoContenedor } from './contenedores';
import { tasaPorContenedor, TASA_CONTENEDOR_20, TASA_CONTENEDOR_40 } from './tasasServicio';

describe('tipos de contenedor', () => {
  it('trae los 24 tipos distintos de la lista, con los más usados primero', () => {
    expect(TIPOS_CONTENEDOR).toHaveLength(24);
    expect(new Set(TIPOS_CONTENEDOR).size).toBe(24);
    expect(TIPOS_CONTENEDOR.slice(0, 4)).toEqual([
      'CONTENEDOR 40 PIES HIGH CUBE', "FURGON CERRADO DE 20'", "FURGON CERRADO DE 40'", 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE',
    ]);
  });

  it.each([
    ['20', "FURGON CERRADO DE 20'"], ['40', "FURGON CERRADO DE 40'"], ['40RF', "FURGON CERRADO DE 40' REFRIGERADO"],
    ['40HC', 'CONTENEDOR 40 PIES HIGH CUBE'], ["40' HIGH CUBE", 'CONTENEDOR 40 PIES HIGH CUBE'], ['45G1', 'CONTENEDOR 40 PIES HIGH CUBE'],
    ['22G1', "FURGON CERRADO DE 20'"], ['42G1', "FURGON CERRADO DE 40'"], ['L5G1', "FURGON CERRADO DE 45'"], ['45R1', 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE'],
    ['40 REEFER HC', 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE'], ["40 DRY 9'6", 'CONTENEDOR 40 PIES HIGH CUBE'], ["40 DRY 8'6", "FURGON CERRADO DE 40'"], ["40 REEF 9'6", 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE'], ['40RH', 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE'], ['45HC', "FURGON CERRADO DE 45'"], ['20FT TANK', 'CONTENEDOR TANQUE DE 20 PIES'],
    ['20OT', 'CONTENEDOR 20 PIES OPEN TOP'], ['40 FLAT RACK', 'CONTENEDOR 40 PIES FLATRACK'],
    ['contenedor 40 pies high cube.', 'CONTENEDOR 40 PIES HIGH CUBE'], ['Camión cerrado', 'CAMION CERRADO'], ['', ''],
  ])('%s -> %s', (entrada, tipo) => expect(tipoContenedor(entrada)).toBe(tipo));

  it('lo que no reconoce queda como vino', () => {
    expect(tipoContenedor('BULK')).toBe('BULK');
    expect(tipoContenedor('30')).toBe('30');
    expect(tipoContenedor("10' OPEN TOP")).toBe("10' OPEN TOP");
  });

  it('cada tipo de la lista se reconoce a sí mismo y conserva su tamaño para la tasa', () => {
    for (const t of TIPOS_CONTENEDOR) expect(tipoContenedor(t)).toBe(t);
    expect(piesContenedor("FURGON CERRADO DE 53'")).toBe(53);
    expect(tasaPorContenedor('CONTENEDOR 40 PIES HIGH CUBE')).toBe(TASA_CONTENEDOR_40);
    expect(tasaPorContenedor("FURGON CERRADO DE 20' REFRIGERADO")).toBe(TASA_CONTENEDOR_20);
  });
});
