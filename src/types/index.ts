// --- Observaciones (timeline entries) ---

export interface Observacion {
  id: string;
  fecha: string;   // ISO datetime
  usuario: string;
  texto: string;
  /** Public observations are the only ones the client portal shows. */
  publica: boolean;
}

// --- Declaración (Declaration header) ---

export interface Declaracion {
  /** Obsolete and no longer shown; kept only as the FormNo fallback for files that carried one. */
  idSecuencia: string;
  /** YYYY-MM-DD. While the actual arrival is recorded (Info. Adicional) it is a copy of it. */
  eta: string;
  /** The ETA was marked as pending: `eta` is empty on purpose and the file sorts last. */
  etaPendiente: boolean;
  tipoDespacho: string;
  administracionCodigo: string;
  administracionNombre: string;
  noDeclaracion: string;
  docEmbarque: string;
  depositoDestino: string;
  puertoEntrada: string;
  paisProcedenciaCodigo: string;
  paisProcedenciaNombre: string;
  facturaComercialNo: string;
  /**
   * "Observación SIGA": the text the DUA carries in its Remark. Defaults to the brokerage's
   * standard sentence; it is not the internal observaciones timeline.
   */
  observacionSiga: string;
}

// --- Parties involved ---

/** SIGA "Documento" types. Together with the number they identify a party. */
export type TipoDocumento = 'CED' | 'PAS' | 'RNC' | 'TID';

/** SIGA "Tipo" of a registered supplier (Buscar Información Proveedor). */
export type TipoEntidadSuplidor = 'Persona' | 'Empresa Proveedora Exterior' | 'Empresa Exportadora';

/** SIGA "Tipo" of a registered party. */
export type TipoEntidad =
  | 'Persona'
  | 'Empresa Importadora'
  | 'Empresa de Admisión Temporal'
  | 'Empresa Industrial'
  | 'Empresa Comercial'
  | 'Empresa de Tiendas Z.F.'
  | 'Organización Externa'
  | 'Empresa de Especial a Z.F.'
  | 'ExpressCompany'
  | 'Empresa Compradora'
  | 'Empresa Logística';

/**
 * A party on a declaration. `codigo` is the SIGA "Documento" number; `tipoDocumento` says
 * which kind it is. SIGA composes its party codes as [RNC|PAS|TID][country][number] or
 * [CED][number] — see `sigaPartyCode`. Both extra fields are optional because records
 * created before they existed are treated as Dominican RNCs.
 */
export interface EntidadAduanal {
  codigo: string;
  nombre: string;
  tipoDocumento?: TipoDocumento;
  /** ISO 3166-1 numeric country that issued the document. */
  paisDocumento?: string;
}

/** A supplier as carried on one expediente. `codigo` is the document number. */
export interface Suplidor {
  codigo: string;
  nombre: string;
  nacionalidad: string;
  tipoDocumento?: TipoDocumento;
}

// --- Documents (Listado de Documentos) ---

export interface DocumentoFactura {
  id: string;
  numeroFactura: string;
  fechaFactura: string;
  codigoSuplidor: string;
  valorFactura: number;
}

// --- Containers ---

export type TipoCarga = 'contenedores' | 'carga_suelta';

export interface Contenedor {
  id: string;
  tipo: string;
  numero: string;
  sello1: string;
  sello2: string;
}

// --- Values (CIF/FOB) ---

export interface Valores {
  tasaCambio: number;
  valorFobTotal: number;
  seguro: number;
  flete: number;
  otros: number;
  valorCifTotal: number;
}

// --- Customs Regime ---

export interface RegimenAduanero {
  codigo: string;
  nombre: string;
  acuerdo: string;
}

// --- Weight ---

export interface PesoMercancia {
  codigoMercancia: string;
  pesoBrutoKg: number;
  /** Derived whenever there are renglones: the sum of their weights (`src/utils/pesos.ts`). */
  pesoNetoKg: number;
  /** Net weight typed for the whole shipment, prorated over the lines with no weight; 0 = none. */
  pesoNetoDigitado: number;
}

// --- Preliquidación ---

/** Tax rates for one tariff line. Percentages are whole numbers: 18 means 18%. */
export interface TasasRenglon {
  gravamen: number;
  itbis: number;
  /** ISC ad-valorem rate. 0 when the good is not subject to ISC. */
  isc: number;
  /**
   * 'ninguno'  — ISC ad-valorem applies to (CIF RD$ + gravamen), the ordinary case.
   * 'alcohol'  — ad-valorem on the retail price, plus monto × grado alcohólico × litros.
   * 'unidad'   — ad-valorem on the retail price, plus monto × cantidad (e.g. per cajetilla).
   */
  iscEspecificoTipo: 'ninguno' | 'alcohol' | 'unidad';
  /** RD$ per litre of absolute alcohol, or per unit (pack). Ignored when tipo is 'ninguno'. */
  iscEspecificoMonto: number;
}

/** The rates one renglón was preliquidated with. */
export interface TasasPartida {
  /** HS code the rates were looked up for. Once the line's code changes they no longer apply. */
  codigoPartida: string;
  tasas: TasasRenglon;
  /** A digitador overrode a rate by hand. "Restablecer" still replaces it. */
  manual: boolean;
}

/**
 * Rates are frozen on the expediente when it is preliquidated, so a later change to the
 * arancel or to the ISC amounts in Settings does not silently move a figure already given
 * to the client. Amounts are not stored: they are recomputed from the current values.
 */
export interface PreliquidacionExpediente {
  /** ISO timestamp of the last "Preliquidar". */
  fecha: string;
  /** Keyed by partida id. */
  tasas: Record<string, TasasPartida>;
}

// --- Partidas (Line items / tariff lines) — "Renglones" in the UI ---

/** Vehicle detail, only filled for vehicle tariff lines. Maps to the Vehicle* DUA fields. */
export interface VehiculoPartida {
  /** SIGA vehicle type code (IC58-xxx, `TIPOS_VEHICULO`); SIGA takes the code, not the name. */
  tipo: string;
  chasis: string;
  color: string;
  motor: string;
  cc: number;
}

/**
 * One tariff line. The first block is what the renglones grid shows; `detalle` fields sit
 * behind the per-row detail dialog (the "ojito") because most lines never need them.
 * Field names in comments are the ImportDUA.xsd elements they feed.
 */
export interface Partida {
  id: string;
  codigoPartida: string;        // HSCode
  codigoProducto: string;       // ProductCode
  descripcion: string;          // ProductName
  organico: boolean;            // OrganicYN
  cantidad: number;             // Qty
  unidad: string;               // UnitCode
  paisOrigen: string;           // OriginCountry
  valorFob: number;             // FOBValue
  unitario: number;             // derived: valorFob / cantidad
  facturaDva: string;

  // --- detalle ---
  marca: string;                // BrandName
  modelo: string;               // ModelName
  estadoProducto: string;       // ProductStatusCode (IC04-xxx)
  anio: string;                 // ProductYear
  pesoKg: number;               // Weight
  /** `pesoKg` was worked out, not typed: the quantity of a line in kilograms, or a share of the net weight. */
  pesoCalculado: boolean;
  especificacion: string;       // ProductSpecification
  temporal: boolean;            // TempProductYN
  certificadoOrigen: boolean;   // CertificateOrignYN
  certificadoOrigenNo: string;  // CertificateOriginNo
  gradoAlcohol: number;         // GradeAlcohol
  precioVentaMenor: number;     // CustomerSalesPrice
  serial: string;               // ProductSerialNo
  descripcionAdicional: string; // ProductDescription
  /** Name of the supplier of this product; matters when the expediente has several. */
  suplidor: string;
  vehiculo: VehiculoPartida;
}

/**
 * Fields that complete the hoja de registro and fill the DUA elements the declaration
 * header does not cover (transport, manifest, actual arrival).
 */
export interface InformacionAdicional {
  /** Date the client's documents were received (YYYY-MM-DD). */
  fechaRecepcionDocumentos: string;
  /** Date of the declaration (YYYY-MM-DD); the DUA's DeclarationDate when set. */
  fechaDeclaracion: string;
  transportistaCodigo: string;    // TransportCompanyCode
  transportistaNombre: string;
  transporteNacionalidad: string; // TransportNationality (ISO 3166-1 numeric)
  medioTransporte: string;        // TransportMethod
  noViaje: string;                // VoyageNo / no. de viaje o vuelo
  manifiestoNo: string;           // ManifestNo
  cargoControlNo: string;         // CargoControlNo
  fechaLlegadaReal: string;       // EntryDate (YYYY-MM-DD)
  notasHojaRegistro: string;
}

// --- Main Expediente ---

/**
 * The lifecycle, in the order the dropdowns show it. Each status has a level (`NIVEL_ESTADO`
 * in `src/utils/estados.ts`) and the level, not the position, is the progress and the colour:
 * two statuses may share one. From Presentado on, a file needs its No. Declaración.
 */
export const ExpedienteStatus = {
  Registrado:              'registrado',
  Manifestado:             'manifestado',
  PendienteInfo:           'pendiente_info',
  PreLiquidadoPendInfo:    'pre_liquidado_pend_info',
  PreLiquidado:            'pre_liquidado',
  PreLiquidacionAprobada:  'pre_liquidacion_aprobada',
  PendAprobaciones:        'pend_aprobaciones',
  Presentado:              'presentado',
  EnVerificacion:          'en_verificacion',
  Verificado:              'verificado',
  EnEsperaPagoImpuestos:   'en_espera_pago_impuestos',
  Despacho:                'despacho',
  Completo:                'completo',
} as const;

export type ExpedienteStatus = typeof ExpedienteStatus[keyof typeof ExpedienteStatus];

/**
 * `preliquidacion` is a quote: it works like an importación (same regímenes and taxes) but it is
 * left out of every statistic and cannot be exported to SIGA until it is converted.
 */
export type TipoExpediente = 'importacion' | 'exportacion' | 'preliquidacion';

export interface Expediente {
  id: string;
  reference: string;
  tipoExpediente: TipoExpediente;
  status: ExpedienteStatus;

  // Declaración
  declaracion: Declaracion;

  // Parties
  importador: EntidadAduanal;
  agenteAduanal: EntidadAduanal;
  consignatario: EntidadAduanal;
  compradorExportacion: EntidadAduanal;
  suplidores: Suplidor[];

  // Documents
  documentos: DocumentoFactura[];

  // Containers
  contenedores: Contenedor[];
  tipoCarga: TipoCarga;

  // Values
  valores: Valores;

  // Customs regime
  regimenAduanero: RegimenAduanero;

  // Weight
  pesoMercancia: PesoMercancia;

  // Line items
  partidas: Partida[];

  informacionAdicional: InformacionAdicional;

  /** Null until the expediente is preliquidated. */
  preliquidacion: PreliquidacionExpediente | null;

  // Staff assignment
  digitador: string;
  gestor: string;

  observaciones: Observacion[];
  assignedUserId: string;
  createdAt: string;
  updatedAt: string;
}

/** Everything the user edits in the create/detail form. */
export type ExpedienteFormData = Omit<
  Expediente,
  'id' | 'createdAt' | 'updatedAt' | 'observaciones' | 'assignedUserId'
>;

// --- Relacionados (master data) ---

/**
 * A client / importer, mirroring SIGA's "Buscar Información de Importador" form.
 * The business key is the pair (`tipoDocumento`, `documento`) — see `clienteKey`. It is
 * dynamic: the same company may be identified by RNC, a person by CED, a foreign party by
 * PAS or TID. `id` is an internal row id only; never show it or match on it.
 * Required in SIGA (marked with *): tipo, documento, nombre, país de origen.
 */
export interface Cliente {
  id: string;
  tipo: TipoEntidad;
  tipoDocumento: TipoDocumento;
  documento: string;
  nombre: string;
  email: string;
  calle: string;
  ciudad: string;
  telefono: string;
  zona: string;
  fax: string;
  /** País de Origen — ISO 3166-1 numeric code. */
  pais: string;
}

/**
 * A supplier, mirroring SIGA's "Buscar Información Proveedor" form. Same shape as `Cliente`
 * but with the supplier's own Tipo list; the key is likewise (`tipoDocumento`, `documento`).
 */
export interface SuplidorMaestro {
  id: string;
  tipo: TipoEntidadSuplidor;
  tipoDocumento: TipoDocumento;
  documento: string;
  nombre: string;
  email: string;
  calle: string;
  ciudad: string;
  telefono: string;
  zona: string;
  fax: string;
  /** País de Origen — ISO 3166-1 numeric code. */
  pais: string;
}

/**
 * A bonded warehouse / depósito. Feeds `declaracion.depositoDestino`, which SIGA sends as
 * `DestinationLocationCode`.
 */
export interface Deposito {
  id: string;
  codigo: string;
  nombre: string;
  administracionCodigo: string;
  ciudad: string;
  telefono: string;
}

// --- Users / notifications ---

/** ADMIN = agencia/importador, DIGITADOR = empleado, CLIENTE = acceso por enlace. */
export type UserRole = 'admin' | 'digitador' | 'cliente';

export interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  /** For client users: the `clienteKey` ("RNC:101000011") whose expedientes they may see. */
  clienteKey?: string;
}

export interface Notification {
  id: string;
  type: 'info' | 'warning' | 'error';
  expedienteId: string;
  message: string;
  read: boolean;
  createdAt: string;
}
