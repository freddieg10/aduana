import { ExpedienteStatus } from '../types';
import type { Expediente, ExpedienteFormData, TipoExpediente } from '../types';
import { AGENTE_ADUANAL_DEFAULT, REMARK_ESTANDAR, TASA_CAMBIO_DEFAULT, TIPO_DESPACHO_DEFAULT } from '../data/catalogos';
import { emptyInformacionAdicional } from '../store/expedientesStore';

/**
 * A blank form for a new expediente of the given type. The exchange rate and the SIGA remark
 * come from Settings (the caller passes them); each expediente can then change its own.
 */
export const emptyFormData = (
  tipoExpediente: TipoExpediente,
  tasaCambio = TASA_CAMBIO_DEFAULT,
  observacionSiga = REMARK_ESTANDAR,
): ExpedienteFormData => ({
  reference: '',
  tipoExpediente,
  status: ExpedienteStatus.Registrado,
  declaracion: {
    idSecuencia: '', eta: '', etaPendiente: false, tipoDespacho: TIPO_DESPACHO_DEFAULT, administracionCodigo: '', administracionNombre: '',
    noDeclaracion: '', docEmbarque: '', depositoDestino: '', puertoEntrada: '',
    paisProcedenciaCodigo: '', paisProcedenciaNombre: '', facturaComercialNo: '',
    observacionSiga,
  },
  importador: { codigo: '', nombre: '' },
  agenteAduanal: { ...AGENTE_ADUANAL_DEFAULT },
  consignatario: { codigo: '', nombre: '' },
  compradorExportacion: { codigo: '0', nombre: '' },
  suplidores: [],
  documentos: [],
  contenedores: [],
  tipoCarga: 'contenedores',
  valores: { tasaCambio, valorFobTotal: 0, seguro: 0, flete: 0, otros: 0, valorCifTotal: 0 },
  regimenAduanero: { codigo: '1', nombre: 'DESPACHO A CONSUMO', acuerdo: '' },
  pesoMercancia: { codigoMercancia: '', pesoBrutoKg: 0, pesoNetoKg: 0, pesoNetoDigitado: 0 },
  partidas: [],
  informacionAdicional: emptyInformacionAdicional(),
  preliquidacion: null,
  digitador: '',
  gestor: '',
});

/** The editable subset of a stored expediente, for seeding the detail form. */
export const toFormData = (e: Expediente): ExpedienteFormData => ({
  reference: e.reference,
  tipoExpediente: e.tipoExpediente,
  status: e.status,
  declaracion: e.declaracion,
  importador: e.importador,
  agenteAduanal: e.agenteAduanal,
  consignatario: e.consignatario,
  compradorExportacion: e.compradorExportacion,
  suplidores: e.suplidores,
  documentos: e.documentos,
  contenedores: e.contenedores,
  tipoCarga: e.tipoCarga,
  valores: e.valores,
  regimenAduanero: e.regimenAduanero,
  pesoMercancia: e.pesoMercancia,
  partidas: e.partidas,
  informacionAdicional: e.informacionAdicional,
  preliquidacion: e.preliquidacion,
  digitador: e.digitador,
  gestor: e.gestor,
});
