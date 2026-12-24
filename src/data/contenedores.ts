/**
 * Container types, as Freddie supplied them on 2026-12-23 (25 numbered rows). Names are verbatim
 * apart from the stray full stops at the end; the ones used most worldwide come first, then the
 * rest by family. Rows 14 and 15 of the list are both "FURGON CERRADO DE 53'", so it is here
 * once. SIGA's own ContainerType codes are not known: the DUA carries the name.
 */
export const TIPOS_CONTENEDOR: string[] = [
  // --- los más utilizados ---
  'CONTENEDOR 40 PIES HIGH CUBE',
  "FURGON CERRADO DE 20'",
  "FURGON CERRADO DE 40'",
  'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE',
  "FURGON CERRADO DE 45'",
  "FURGON CERRADO DE 20' REFRIGERADO",
  "FURGON CERRADO DE 40' REFRIGERADO",
  'CONTENEDOR 20 PIES OPEN TOP',
  'CONTENEDOR 40 PIES OPEN TOP',
  'CONTENEDOR 20 PIES FLATRACK',
  'CONTENEDOR 40 PIES FLATRACK',
  'CONTENEDOR TANQUE DE 20 PIES',
  // --- los demás ---
  'CONTENEDOR TANQUE DE 40 PIES',
  'CONTENEDOR 45 PIES OPEN TOP',
  "FURGON CERRADO DE 45' REFRIGERADO",
  "FURGON CERRADO DE 53'",
  "FURGON CERRADO DE 10'",
  "FURGON CERRADO DE 10' REFRIGERADO",
  'PLATAFORMAS. DE 20 PIES',
  'PLATAFORMAS. DE 40 PIES',
  'PLATAFORMAS. DE 45 PIES',
  'CAMION CERRADO',
  'CAMION ABIERTO',
  'JAULA ENLONADA',
];

const simple = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const POR_NOMBRE = new Map(TIPOS_CONTENEDOR.map((t) => [simple(t), t]));

export const esTipoContenedor = (tipo: string) => TIPOS_CONTENEDOR.includes(tipo);

/** Length in feet of a container type ("CONTENEDOR 40 PIES…", "40HC"); 0 when it states none. */
export const piesContenedor = (tipo: string): number => Number(/\d{2}/.exec(tipo ?? '')?.[0] ?? 0);

/** Families as shipping documents abbreviate them; ISO 6346 size-type codes are read apart. */
const FAMILIAS: { patron: RegExp; tipo: (pies: number) => string }[] = [
  // Reefers first: "40RH" and "40 REEFER HC" are high cubes too.
  { patron: /\b(RF|RH|RE|RQ|HR|REEF|REEFER|REFRIGERAD[OA]|REFRIGERATED)\b/, tipo: (p) => (p === 40 ? '40R' : `FURGON CERRADO DE ${p}' REFRIGERADO`) },
  { patron: /\b(OT|OPEN TOP)\b/, tipo: (p) => `CONTENEDOR ${p} PIES OPEN TOP` },
  { patron: /\b(FR|FL|FLAT ?RACK)\b/, tipo: (p) => `CONTENEDOR ${p} PIES FLATRACK` },
  { patron: /\b(TK|TN|TANK|TANQUE)\b/, tipo: (p) => `CONTENEDOR TANQUE DE ${p} PIES` },
  { patron: /\b(PL|PLATFORM|PLATAFORMAS?)\b/, tipo: (p) => `PLATAFORMAS. DE ${p} PIES` },
  // Maersk writes the height instead: "40 DRY 9'6" is a high cube, "40 DRY 8'6" is not.
  { patron: /\b(HC|HQ|HIGH CUBE|9 6)\b/, tipo: (p) => (p === 40 ? 'CONTENEDOR 40 PIES HIGH CUBE' : `FURGON CERRADO DE ${p}'`) },
  { patron: /\b(DV|DC|GP|ST|SD|DRY|STANDARD|VAN|BOX)\b/, tipo: (p) => `FURGON CERRADO DE ${p}'` },
];

/** ISO 6346 size-type codes ("45G1"): length, height and group. */
function desdeIso(codigo: string): string | undefined {
  const m = /^([24L])([0-9A-Z])([GVRHUPT])\d$/.exec(codigo);
  if (!m) return undefined;
  const pies = { 2: 20, 4: 40, L: 45 }[m[1] as '2' | '4' | 'L'];
  const alto = m[2] === '5' || m[2] === 'E';
  switch (m[3]) {
    case 'R': case 'H': return pies === 40 && alto ? 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE' : `FURGON CERRADO DE ${pies}' REFRIGERADO`;
    case 'U': return `CONTENEDOR ${pies} PIES OPEN TOP`;
    case 'P': return `CONTENEDOR ${pies} PIES FLATRACK`;
    case 'T': return `CONTENEDOR TANQUE DE ${pies} PIES`;
    default: return pies === 40 && alto ? 'CONTENEDOR 40 PIES HIGH CUBE' : `FURGON CERRADO DE ${pies}'`;
  }
}

/**
 * The listed type for whatever a document or an old record says: the name itself, "40HC",
 * "40' HIGH CUBE", "20DV", an ISO code ("45G1") or just the length ("20", the plain dry box).
 * Anything that does not resolve to a listed type comes back unchanged, so it stays visible.
 */
export function tipoContenedor(valor: string): string {
  const original = String(valor ?? '').trim();
  if (!original) return '';
  const texto = simple(original);
  const exacto = POR_NOMBRE.get(texto);
  if (exacto) return exacto;
  const iso = desdeIso(texto.replace(/ /g, ''));
  if (iso && esTipoContenedor(iso)) return iso;

  // "40HC" -> "40 HC"; "20FT" / "20 PIES" -> "20".
  const partes = texto.replace(/(\d)([A-Z])/g, '$1 $2').replace(/\b(FT|FEET|FOOT|PIES?)\b/g, ' ').replace(/ +/g, ' ').trim();
  const pies = Number(/\b(10|20|40|45|53)\b/.exec(partes)?.[1] ?? 0);
  if (!pies) return original;
  const familia = FAMILIAS.find((f) => f.patron.test(partes));
  let tipo = familia ? familia.tipo(pies) : partes === String(pies) ? `FURGON CERRADO DE ${pies}'` : '';
  if (tipo === '40R') tipo = /\b(RH|RQ|HR|HC|HQ|HIGH CUBE|9 6)\b/.test(partes) ? 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE' : "FURGON CERRADO DE 40' REFRIGERADO";
  return esTipoContenedor(tipo) ? tipo : original;
}
