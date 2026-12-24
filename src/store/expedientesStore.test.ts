import { describe, it, expect } from 'vitest';
import { migrateExpediente, useExpedientesStore } from './expedientesStore';
import { emptyFormData } from '../utils/expedienteDefaults';
import { emptyPartida, withDerived } from '../utils/partida';

describe('migrateExpediente', () => {
  it('converts a v1 record with a notes string into observaciones and adds staff fields', () => {
    const legacy = {
      id: '1', reference: 'R', status: 'registrado', checklist: [], partidas: [],
      notes: '2026-04-05T14:30:00.000Z|Agente López|Falta BL\n2026-04-06T10:00:00.000Z|Ana|Recibido',
    };
    const out = migrateExpediente(legacy);
    expect('notes' in out).toBe(false);
    expect(out.observaciones).toHaveLength(2);
    expect(out.observaciones[1]).toMatchObject({ usuario: 'Ana', texto: 'Recibido' });
    expect(out.digitador).toBe('');
    expect(out.gestor).toBe('');
  });

  it('corrects a placeholder administración code when the name is in the SIGA area table', () => {
    const stale = {
      id: '3', reference: 'R3', observaciones: [], digitador: '', gestor: '',
      declaracion: { administracionCodigo: '10020', administracionNombre: 'ADMINISTRACION PUERTO PLATA' },
    };
    expect(migrateExpediente(stale).declaracion.administracionCodigo).toBe('10070');
    const caucedo = { ...stale, declaracion: { administracionCodigo: '10040', administracionNombre: 'Administración Puerto Multimodal Caucedo' } };
    expect(migrateExpediente(caucedo).declaracion.administracionCodigo).toBe('10150');
    const unknown = { ...stale, declaracion: { administracionCodigo: '99999', administracionNombre: 'ADUANA INVENTADA' } };
    expect(migrateExpediente(unknown).declaracion.administracionCodigo).toBe('99999');
  });

  it('maps tipo de despacho values SIGA does not offer onto the real ones', () => {
    const base = { id: '4', reference: 'R4', observaciones: [], digitador: '', gestor: '' };
    const decl = (tipoDespacho: string) => ({ ...base, declaracion: { administracionCodigo: '10030', administracionNombre: 'ADMINISTRACION HAINA ORIENTAL', tipoDespacho } });
    expect(migrateExpediente(decl('MANIFIESTO')).declaracion.tipoDespacho).toBe('GENERAL');
    expect(migrateExpediente(decl('ANTICIPADO')).declaracion.tipoDespacho).toBe('NO MANIFIESTO');
    expect(migrateExpediente(decl('NO MANIFIESTO')).declaracion.tipoDespacho).toBe('NO MANIFIESTO');
    expect(migrateExpediente(decl('CENTRO LOGISTICO')).declaracion.tipoDespacho).toBe('CENTRO LOGISTICO');
    // Required since v11: a blank one takes the default.
    expect(migrateExpediente(decl('')).declaracion.tipoDespacho).toBe('GENERAL');
  });

  it('rewrites legacy importer codes to the client RNC', () => {
    const legacy = {
      id: '5', reference: 'R5', observaciones: [], digitador: '', gestor: '',
      declaracion: { administracionCodigo: '10030', administracionNombre: 'ADMINISTRACION HAINA ORIENTAL', tipoDespacho: 'GENERAL' },
      importador: { codigo: '8115', nombre: 'BRAVO S A' },
      consignatario: { codigo: '8115', nombre: 'BRAVO S A' },
      agenteAduanal: { codigo: '1', nombre: 'ARMESSAG, SRL' },
    };
    const out = migrateExpediente(legacy);
    expect(out.importador.codigo).toBe('101-00001-1');
    expect(out.consignatario.codigo).toBe('101-00001-1');
  });

  it('v9: gives the brokerage agent its RNC, which SIGA needs as the declarant code', () => {
    const out = migrateExpediente({
      id: '7', reference: 'R7', observaciones: [], digitador: '', gestor: '',
      agenteAduanal: { codigo: '1', nombre: 'ARMESSAG, SRL' },
    });
    expect(out.agenteAduanal).toEqual({ codigo: '130339198', nombre: 'ARMESSAG, SRL', tipoDocumento: 'RNC', paisDocumento: '214' });
    const otro = migrateExpediente({ id: '8', reference: 'R8', observaciones: [], digitador: '', gestor: '', agenteAduanal: { codigo: '1', nombre: 'OTRA AGENCIA' } });
    expect(otro.agenteAduanal.codigo).toBe('1');   // not ours: left for the user to fix
  });

  it('v9: renglón units become SIGA unit codes', () => {
    const out = migrateExpediente({
      id: '9', reference: 'R9', observaciones: [], digitador: '', gestor: '',
      partidas: [{ id: 'a', unidad: 'KILOGRAMOS' }, { id: 'b', unidad: 'UNIDADES' }, { id: 'c', unidad: 'LITROS' }, { id: 'd', unidad: '10' }, { id: 'e', unidad: 'DOCENAS' }],
    });
    // DOCENAS has no SIGA code: it stays visible rather than being guessed.
    expect(out.partidas.map((p) => p.unidad)).toEqual(['3', '1', '10', '10', 'DOCENAS']);
  });

  it('leaves an unknown importer code alone', () => {
    const out = migrateExpediente({
      id: '6', reference: 'R6', observaciones: [], digitador: '', gestor: '',
      importador: { codigo: '130-99999-9', nombre: 'NUEVO CLIENTE' },
    });
    expect(out.importador.codigo).toBe('130-99999-9');
  });

  it('leaves a current record untouched', () => {
    const current = {
      id: '2', reference: 'R2', observaciones: [{ id: 'o', fecha: '', usuario: 'x', texto: 'y' }], digitador: 'Ana', gestor: 'Pedro',
    };
    const out = migrateExpediente(current);
    expect(out.observaciones).toHaveLength(1);
    expect(out.observaciones[0]).toMatchObject({ id: 'o', texto: 'y', publica: false });   // private by default
    expect(out.informacionAdicional.medioTransporte).toBe('');
    expect(out.digitador).toBe('Ana');
    expect(out.gestor).toBe('Pedro');
  });

  it('v10: FOB and CIF follow the renglones, and the SIGA remark gets its standard text', () => {
    const out = migrateExpediente({
      id: '10', reference: 'R10', observaciones: [], digitador: '', gestor: '',
      declaracion: { administracionCodigo: '10030', administracionNombre: 'ADMINISTRACION HAINA ORIENTAL', tipoDespacho: 'GENERAL' },
      valores: { tasaCambio: 60, valorFobTotal: 999, seguro: 10, flete: 90, otros: 5, valorCifTotal: 1 },
      partidas: [{ id: 'a', valorFob: 100.1, cantidad: 1 }, { id: 'b', valorFob: 200.2, cantidad: 1 }],
    });
    expect(out.valores).toMatchObject({ valorFobTotal: 300.3, valorCifTotal: 405.3 });
    expect(out.declaracion.observacionSiga).toBe('DECLARAMOS EN BASE A LA INFORMACIÓN PROPORCIONADA POR EL CLIENTE');
    const editada = migrateExpediente({ id: '11', reference: 'R11', observaciones: [], digitador: '', gestor: '', declaracion: { observacionSiga: 'TEXTO PROPIO' } });
    expect(editada.declaracion.observacionSiga).toBe('TEXTO PROPIO');
  });
});

describe('migrateExpediente v11', () => {
  const base = { id: '12', reference: 'R12', observaciones: [], digitador: '', gestor: '' };

  it('drops the checklist: progress now follows the status', () => {
    const out = migrateExpediente({ ...base, status: 'verificado', checklist: [{ id: 'c', label: 'x', completed: true, completedAt: null }] });
    expect('checklist' in out).toBe(false);
    expect(out.status).toBe('verificado');
  });

  it('renames the old verification status and keeps the others', () => {
    expect(migrateExpediente({ ...base, status: 'proceso_verificacion' }).status).toBe('en_verificacion');
    expect(migrateExpediente({ ...base, status: 'pre_liquidado' }).status).toBe('pre_liquidado');
  });

  it('adds the document-reception and declaration dates to Info. Adicional', () => {
    const out = migrateExpediente({ ...base, informacionAdicional: { manifiestoNo: 'M-1' } });
    expect(out.informacionAdicional).toMatchObject({ manifiestoNo: 'M-1', fechaRecepcionDocumentos: '', fechaDeclaracion: '' });
  });

  it('turns renglón vehicle types into IC58 codes', () => {
    const out = migrateExpediente({ ...base, partidas: [{ id: 'a', vehiculo: { tipo: 'MOTOCICLETA' } }] });
    expect(out.partidas[0].vehiculo.tipo).toBe('IC58-027');
  });
});

describe('migrateExpediente v12', () => {
  const base = { id: '13', reference: 'R13', observaciones: [], digitador: '', gestor: '' };

  it('moves the old approvals status and names the container types', () => {
    const out = migrateExpediente({ ...base, status: 'en_espera_aprobaciones', contenedores: [{ id: 'c', tipo: '40RF', numero: 'X', sello1: '', sello2: '' }, { id: 'd', tipo: 'RARO', numero: 'Y', sello1: '', sello2: '' }] });
    expect(out.status).toBe('pend_aprobaciones');
    expect(out.contenedores.map((c) => c.tipo)).toEqual(["FURGON CERRADO DE 40' REFRIGERADO", 'RARO']);
  });

  it('treats the stored net weight as typed and prorates it, and copies the actual arrival to the ETA', () => {
    const out = migrateExpediente({
      ...base, status: 'registrado', declaracion: { eta: '2026-12-01', tipoDespacho: 'GENERAL' }, informacionAdicional: { fechaLlegadaReal: '2026-12-03' },
      valores: { tasaCambio: 60, valorFobTotal: 0, seguro: 0, flete: 0, otros: 0, valorCifTotal: 0 },
      pesoMercancia: { codigoMercancia: '', pesoBrutoKg: 0, pesoNetoKg: 90 },
      partidas: [{ id: 'a', unidad: '1', valorFob: 100, cantidad: 1 }, { id: 'b', unidad: '1', valorFob: 200, cantidad: 1 }],
    });
    expect(out.pesoMercancia).toMatchObject({ pesoNetoKg: 90, pesoNetoDigitado: 90 });
    expect(out.partidas.map((p) => [p.pesoKg, p.pesoCalculado, p.suplidor])).toEqual([[30, true, ''], [60, true, '']]);
    expect(out.declaracion).toMatchObject({ eta: '2026-12-03', etaPendiente: false });
  });
});

describe('migrateExpediente v13', () => {
  it('a line in kilograms takes its quantity as weight, and a prorated one stays worked out', () => {
    const out = migrateExpediente({
      id: '14', reference: 'R14', status: 'registrado', observaciones: [], digitador: '', gestor: '', declaracion: { eta: '', tipoDespacho: 'GENERAL' },
      valores: { tasaCambio: 60, valorFobTotal: 0, seguro: 0, flete: 0, otros: 0, valorCifTotal: 0 },
      pesoMercancia: { codigoMercancia: '', pesoBrutoKg: 0, pesoNetoKg: 100, pesoNetoDigitado: 100 },
      partidas: [
        { id: 'a', unidad: '3', cantidad: 60, valorFob: 10, pesoKg: 50, pesoProrrateado: true },
        { id: 'b', unidad: '1', cantidad: 1, valorFob: 10, pesoKg: 50, pesoProrrateado: true },
      ],
    });
    expect(out.partidas.map((p) => [p.pesoKg, p.pesoCalculado])).toEqual([[60, true], [40, true]]);
  });
});

describe('expedientes store: FOB and CIF are never typed in', () => {
  it('recomputes them on create and update', () => {
    const store = useExpedientesStore.getState();
    const base = { ...emptyFormData('importacion', 60.92), declaracion: { ...emptyFormData('importacion').declaracion, docEmbarque: 'BL-X' } };
    const creado = store.create({
      ...base, observaciones: [], assignedUserId: '',
      valores: { ...base.valores, valorFobTotal: 1, seguro: 2, flete: 3, otros: 0, valorCifTotal: 1 },
      partidas: [withDerived({ ...emptyPartida(), valorFob: 1000, cantidad: 10 })],
    });
    expect(creado.valores).toMatchObject({ tasaCambio: 60.92, valorFobTotal: 1000, valorCifTotal: 1005 });
    useExpedientesStore.getState().update(creado.id, { ...base, valores: { ...creado.valores, flete: 95 }, partidas: [...creado.partidas, withDerived({ ...emptyPartida(), valorFob: 500, cantidad: 1 })] });
    const despues = useExpedientesStore.getState().expedientes.find((e) => e.id === creado.id)!;
    expect(despues.valores).toMatchObject({ valorFobTotal: 1500, valorCifTotal: 1597 });
    useExpedientesStore.getState().remove(creado.id);
  });
});
