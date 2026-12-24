import { describe, it, expect, vi } from 'vitest';
import { guardarPdf } from './guardarArchivo';

const pdf = new Blob(['%PDF-']);
const error = (name: string) => Object.assign(new Error(name), { name });

describe('guardarPdf', () => {
  it('abre el selector con el nombre sugerido y escribe donde se elija', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const showSaveFilePicker = vi.fn().mockResolvedValue({ createWritable: async () => ({ write, close }) });
    const descargar = vi.fn();
    expect(await guardarPdf(pdf, 'PRELIQUIDACION_BL1.pdf', { showSaveFilePicker }, descargar)).toBe('guardado');
    expect(showSaveFilePicker.mock.calls[0][0].suggestedName).toBe('PRELIQUIDACION_BL1.pdf');
    expect(write).toHaveBeenCalledWith(pdf);
    expect(close).toHaveBeenCalled();
    expect(descargar).not.toHaveBeenCalled();
  });

  it('cancelar no guarda ni descarga nada', async () => {
    const descargar = vi.fn();
    expect(await guardarPdf(pdf, 'x.pdf', { showSaveFilePicker: vi.fn().mockRejectedValue(error('AbortError')) }, descargar)).toBe('cancelado');
    expect(descargar).not.toHaveBeenCalled();
  });

  it('sin selector (Firefox, Safari) o si no está permitido, descarga como antes', async () => {
    const descargar = vi.fn();
    expect(await guardarPdf(pdf, 'x.pdf', {}, descargar)).toBe('descargado');
    expect(await guardarPdf(pdf, 'x.pdf', { showSaveFilePicker: vi.fn().mockRejectedValue(error('SecurityError')) }, descargar)).toBe('descargado');
    expect(descargar).toHaveBeenCalledTimes(2);
  });

  it('si no se puede escribir el archivo elegido, falla en vez de decir que guardó', async () => {
    const showSaveFilePicker = vi.fn().mockResolvedValue({ createWritable: vi.fn().mockRejectedValue(error('NoModificationAllowedError')) });
    await expect(guardarPdf(pdf, 'x.pdf', { showSaveFilePicker }, vi.fn())).rejects.toThrow();
  });
});
