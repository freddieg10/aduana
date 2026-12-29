import { describe, it, expect, vi } from 'vitest';
import { guardarArchivo, guardarArchivos } from './guardarArchivo';

const pdf = new Blob(['%PDF-']);
const error = (name: string) => Object.assign(new Error(name), { name });

describe('guardarArchivo', () => {
  it('abre el selector con el nombre sugerido y escribe donde se elija', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const showSaveFilePicker = vi.fn().mockResolvedValue({ createWritable: async () => ({ write, close }) });
    const descargar = vi.fn();
    expect(await guardarArchivo(pdf, 'PRELIQUIDACION_BL1.pdf', { showSaveFilePicker }, descargar)).toBe('guardado');
    expect(showSaveFilePicker.mock.calls[0][0].suggestedName).toBe('PRELIQUIDACION_BL1.pdf');
    expect(write).toHaveBeenCalledWith(pdf);
    expect(close).toHaveBeenCalled();
    expect(descargar).not.toHaveBeenCalled();
  });

  it('cancelar no guarda ni descarga nada', async () => {
    const descargar = vi.fn();
    expect(await guardarArchivo(pdf, 'x.pdf', { showSaveFilePicker: vi.fn().mockRejectedValue(error('AbortError')) }, descargar)).toBe('cancelado');
    expect(descargar).not.toHaveBeenCalled();
  });

  it('sin selector (Firefox, Safari) o si no está permitido, descarga como antes', async () => {
    const descargar = vi.fn();
    expect(await guardarArchivo(pdf, 'x.pdf', {}, descargar)).toBe('descargado');
    expect(await guardarArchivo(pdf, 'x.pdf', { showSaveFilePicker: vi.fn().mockRejectedValue(error('SecurityError')) }, descargar)).toBe('descargado');
    expect(descargar).toHaveBeenCalledTimes(2);
  });

  it('si no se puede escribir el archivo elegido, falla en vez de decir que guardó', async () => {
    const showSaveFilePicker = vi.fn().mockResolvedValue({ createWritable: vi.fn().mockRejectedValue(error('NoModificationAllowedError')) });
    await expect(guardarArchivo(pdf, 'x.pdf', { showSaveFilePicker }, vi.fn())).rejects.toThrow();
  });
});

describe('guardarArchivos', () => {
  /** A folder that already holds some files. */
  const carpeta = (hay: string[] = []) => {
    const escritos: string[] = [];
    const archivos = new Set(hay);
    return {
      escritos,
      getFileHandle: vi.fn(async (nombre: string, o?: { create?: boolean }) => {
        if (!o?.create && !archivos.has(nombre)) throw error('NotFoundError');
        archivos.add(nombre);
        return { createWritable: async () => ({ write: async () => { escritos.push(nombre); }, close: async () => {} }) };
      }),
    };
  };
  const dos = [{ blob: pdf, nombre: 'IMPORTDUA_A.xml' }, { blob: pdf, nombre: 'IMPORTDUA_B.xml' }];

  it('uno solo pasa por el selector de archivo, con su tipo', async () => {
    const showSaveFilePicker = vi.fn().mockResolvedValue({ createWritable: async () => ({ write: async () => {}, close: async () => {} }) });
    const showDirectoryPicker = vi.fn();
    expect(await guardarArchivos([dos[0]], { showSaveFilePicker, showDirectoryPicker }, vi.fn())).toBe('guardado');
    expect(showSaveFilePicker.mock.calls[0][0]).toMatchObject({ suggestedName: 'IMPORTDUA_A.xml', types: [{ accept: { 'application/xml': ['.xml'] } }] });
    expect(showDirectoryPicker).not.toHaveBeenCalled();
  });

  it('varios piden una carpeta una vez y no pisan lo que ya hay en ella', async () => {
    const dir = carpeta(['IMPORTDUA_A.xml', 'IMPORTDUA_A (1).xml']);
    const showDirectoryPicker = vi.fn().mockResolvedValue(dir);
    expect(await guardarArchivos(dos, { showDirectoryPicker }, vi.fn())).toBe('guardado');
    expect(showDirectoryPicker).toHaveBeenCalledTimes(1);
    expect(dir.escritos).toEqual(['IMPORTDUA_A (2).xml', 'IMPORTDUA_B.xml']);
  });

  it('cancelar no guarda nada; sin selector se descargan todos', async () => {
    const descargar = vi.fn();
    expect(await guardarArchivos(dos, { showDirectoryPicker: vi.fn().mockRejectedValue(error('AbortError')) }, descargar)).toBe('cancelado');
    expect(descargar).not.toHaveBeenCalled();
    expect(await guardarArchivos(dos, {}, descargar)).toBe('descargado');
    expect(descargar).toHaveBeenCalledTimes(2);
  });
});
