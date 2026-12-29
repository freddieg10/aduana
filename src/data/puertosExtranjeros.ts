import { claveNombrePais, findCountryByCode, findCountryByName } from './countries';

/**
 * The ports Dominican cargo usually comes from or goes to, by country (ISO 3166-1 numeric), to
 * tell the país de procedencia of a BL that prints only the port of loading. Names as BLs write
 * them, in English or Spanish, without accents.
 *
 * Only names that point to one country are here. A port name two countries share (CARTAGENA,
 * MANZANILLO, FREEPORT, GEORGETOWN) is left out: with no country printed beside it, the BL does
 * not say where the goods came from.
 */
const PUERTOS_POR_PAIS: Record<string, string> = {
  '156': 'SHANGHAI, NINGBO, SHENZHEN, YANTIAN, SHEKOU, CHIWAN, DA CHAN BAY, QINGDAO, TIANJIN, XINGANG, TIANJINXINGANG, XIAMEN, GUANGZHOU, HUANGPU, NANSHA, DALIAN, FUZHOU, LIANYUNGANG, ZHUHAI, SHANTOU, ZHONGSHAN, FOSHAN, SHUNDE, JIANGMEN, NANJING, WUHAN, YANGZHOU, ZHANGJIAGANG, TAICANG, BEILUN, WENZHOU, YIWU, HAIKOU, QINZHOU, BEIJING, RIZHAO',
  '344': 'HONG KONG, HONGKONG, KWAI CHUNG',
  '158': 'KAOHSIUNG, KEELUNG, TAICHUNG, TAIPEI, TAOYUAN',
  '392': 'YOKOHAMA, KOBE, NAGOYA, TOKYO, OSAKA, HAKATA, SHIMIZU',
  '410': 'BUSAN, PUSAN, INCHEON, GWANGYANG, KWANGYANG',
  '704': 'HO CHI MINH, HOCHIMINH, HAIPHONG, HAI PHONG, CAT LAI, CAI MEP, VUNG TAU, DA NANG, DANANG, QUI NHON, QUY NHON, HANOI',
  '764': 'LAEM CHABANG, LAEMCHABANG, BANGKOK, LAT KRABANG',
  '458': 'PORT KLANG, PORT KELANG, PASIR GUDANG, TANJUNG PELEPAS, PENANG, KUALA LUMPUR',
  '702': 'SINGAPORE, SINGAPUR',
  '360': 'JAKARTA, TANJUNG PRIOK, SURABAYA, SEMARANG, BELAWAN',
  '608': 'MANILA, CEBU, BATANGAS',
  '356': 'MUNDRA, NHAVA SHEVA, JAWAHARLAL NEHRU, JNPT, MUMBAI, BOMBAY, CHENNAI, MADRAS, KOLKATA, CALCUTTA, HALDIA, COCHIN, KOCHI, TUTICORIN, PIPAVAV, HAZIRA, VISAKHAPATNAM, KATTUPALLI, ENNORE, KANDLA, NEW DELHI, TUGHLAKABAD, LUDHIANA',
  '586': 'KARACHI, PORT QASIM, PORT MUHAMMAD BIN QASIM',
  '050': 'CHITTAGONG, CHATTOGRAM, DHAKA',
  '144': 'COLOMBO',
  '784': 'JEBEL ALI, DUBAI, ABU DHABI, KHALIFA PORT, SHARJAH',
  '682': 'JEDDAH, DAMMAM',
  '792': 'ISTANBUL, ESTAMBUL, AMBARLI, MERSIN, IZMIR, ALIAGA, GEMLIK, GEBZE, EVYAP, KUMPORT, MARPORT, ISKENDERUN',
  '376': 'HAIFA, ASHDOD',
  '818': 'DAMIETTA, PORT SAID, SOKHNA',
  '504': 'CASABLANCA, TANGER MED, AGADIR',
  '710': 'DURBAN, CAPE TOWN',
  '724': 'VALENCIA, BARCELONA, ALGECIRAS, BILBAO, VIGO, SEVILLA, MALAGA, TARRAGONA, LAS PALMAS, MADRID, CASTELLON, SAGUNTO, MARIN, GIJON, SANTANDER',
  '620': 'LEIXOES, LISBOA, LISBON, SINES, SETUBAL, OPORTO',
  '380': 'GENOVA, GENOA, LIVORNO, LEGHORN, LA SPEZIA, NAPOLI, NAPLES, SALERNO, GIOIA TAURO, VENEZIA, TRIESTE, RAVENNA, ANCONA, CIVITAVECCHIA, VADO LIGURE, MILANO, MALPENSA, POZZALLO',
  '250': 'LE HAVRE, FOS SUR MER, FOS, MARSEILLE, MARSELLA, DUNKERQUE, DUNKIRK, MONTOIR',
  '056': 'ANTWERP, ANTWERPEN, AMBERES, ZEEBRUGGE',
  '528': 'ROTTERDAM, AMSTERDAM, VLISSINGEN, MOERDIJK',
  '276': 'HAMBURG, HAMBURGO, BREMERHAVEN, WILHELMSHAVEN, FRANKFURT',
  '826': 'FELIXSTOWE, SOUTHAMPTON, LONDON GATEWAY, TILBURY, GRANGEMOUTH, HEATHROW',
  '300': 'PIRAEUS, PIREO, THESSALONIKI',
  '616': 'GDANSK, GDYNIA',
  '208': 'AARHUS, COPENHAGEN',
  '752': 'GOTHENBURG, GOTEBORG',
  '246': 'HELSINKI, KOTKA, RAUMA',
  '705': 'KOPER',
  '191': 'RIJEKA',
  '642': 'CONSTANTA',
  '100': 'VARNA',
  '804': 'ODESSA, ODESA, CHORNOMORSK',
  '643': 'NOVOROSSIYSK',
  '268': 'POTI, BATUMI',
  '840': 'MIAMI, PORT EVERGLADES, FORT LAUDERDALE, JACKSONVILLE, TAMPA, PALM BEACH, WEST PALM BEACH, RIVIERA BEACH, HOUSTON, GALVESTON, NEW ORLEANS, GULFPORT, SAVANNAH, BRUNSWICK, CHARLESTON, WILMINGTON, NORFOLK, NEWARK, NEW YORK, PHILADELPHIA, CHESTER, CAMDEN, BALTIMORE, LOS ANGELES, LONG BEACH, OAKLAND, SEATTLE, TACOMA, LAKE CHARLES',
  '124': 'MONTREAL, HALIFAX, VANCOUVER, TORONTO, PRINCE RUPERT',
  '484': 'VERACRUZ, ALTAMIRA, LAZARO CARDENAS, ENSENADA, PROGRESO, TAMPICO, PUERTO MORELOS',
  '320': 'PUERTO QUETZAL, SANTO TOMAS DE CASTILLA, PUERTO BARRIOS',
  '340': 'PUERTO CORTES',
  '222': 'ACAJUTLA',
  '558': 'CORINTO',
  '188': 'PUERTO LIMON, PUERTO MOIN, MOIN, CALDERA',
  '591': 'PANAMA, CRISTOBAL, COLON, BALBOA, RODMAN, COCO SOLO, COLON FREE ZONE',
  '170': 'BUENAVENTURA, BARRANQUILLA, SANTA MARTA, TURBO',
  '862': 'PUERTO CABELLO, LA GUAIRA, MARACAIBO',
  '218': 'GUAYAQUIL, POSORJA, PUERTO BOLIVAR, MANTA',
  '604': 'CALLAO, PAITA, CHANCAY',
  '152': 'SAN ANTONIO, VALPARAISO, SAN VICENTE, CORONEL, LIRQUEN',
  '032': 'BUENOS AIRES, ZARATE, ROSARIO, BAHIA BLANCA',
  '858': 'MONTEVIDEO',
  '076': 'SANTOS, PARANAGUA, ITAJAI, NAVEGANTES, ITAPOA, RIO GRANDE, PECEM, SUAPE, VILA DO CONDE, RIO DE JANEIRO, VITORIA, IMBITUBA',
  '388': 'KINGSTON',
  '780': 'PORT OF SPAIN, POINT LISAS, PUERTO ESPANA',
  '332': 'PORT AU PRINCE, CAP HAITIEN, LAFITEAU',
  '192': 'MARIEL, LA HABANA',
  '036': 'SYDNEY, MELBOURNE, BRISBANE, FREMANTLE',
  '554': 'AUCKLAND, TAURANGA, LYTTELTON',
};

const PUERTO_A_PAIS = new Map(Object.entries(PUERTOS_POR_PAIS).flatMap(([codigo, nombres]) => nombres.split(', ').map((n) => [n, codigo] as const)));
const PALABRAS_MAX = Math.max(...[...PUERTO_A_PAIS.keys()].map((n) => n.split(' ').length));

const ESTADOS_EEUU = new Set((
  'ALABAMA, ALASKA, ARIZONA, ARKANSAS, CALIFORNIA, COLORADO, CONNECTICUT, DELAWARE, FLORIDA, GEORGIA, HAWAII, IDAHO, ILLINOIS, INDIANA, IOWA, KANSAS, KENTUCKY, LOUISIANA, MAINE, '
  + 'MARYLAND, MASSACHUSETTS, MICHIGAN, MINNESOTA, MISSISSIPPI, MISSOURI, MONTANA, NEBRASKA, NEVADA, NEW HAMPSHIRE, NEW JERSEY, NEW MEXICO, NEW YORK, NORTH CAROLINA, NORTH DAKOTA, '
  + 'OHIO, OKLAHOMA, OREGON, PENNSYLVANIA, RHODE ISLAND, SOUTH CAROLINA, SOUTH DAKOTA, TENNESSEE, TEXAS, UTAH, VERMONT, VIRGINIA, WASHINGTON, WEST VIRGINIA, WISCONSIN, WYOMING'
).split(', '));
/** State codes that are not also a country's two letters: "DE" could be Delaware or Germany, "FL" only Florida. */
const SIGLAS_EEUU = new Set('AK, CT, FL, HI, IA, KS, MI, ND, NH, NJ, NM, NV, NY, OH, OK, OR, RI, TX, UT, VT, WA, WI, WV, WY'.split(', '));
/** State codes that are also a country's: neither reading is certain. */
const SIGLAS_AMBIGUAS = new Set('AL, AR, AZ, CA, CO, DE, GA, ID, IL, IN, KY, LA, MA, MD, ME, MN, MO, MS, MT, NC, NE, PA, SC, SD, TN, VA'.split(', '));
const EEUU = '840';
const PUERTO_RICO = '630';
/** The country, or the state after an American port. */
const GEORGIA_PAIS = '268';

/** The country of the known ports named in a text, unless they are of more than one. */
function paisDelPuerto(clave: string): string | undefined {
  const palabras = clave.split(' ');
  const hallados = new Set<string>();
  for (let i = 0; i < palabras.length; i++) {
    for (let n = Math.min(PALABRAS_MAX, palabras.length - i); n > 0; n--) {
      const codigo = PUERTO_A_PAIS.get(palabras.slice(i, i + n).join(' '));
      if (codigo) { hallados.add(codigo); i += n - 1; break; }
    }
  }
  return hallados.size === 1 ? [...hallados][0] : undefined;
}

/** "LEAM CHABANG THAILAND": the country as the last words of a port nobody knows by name. */
function paisAlFinal(clave: string) {
  const palabras = clave.split(' ');
  for (let i = 1; i < palabras.length; i++) {
    const cola = palabras.slice(i).join(' ');
    if (ESTADOS_EEUU.has(cola)) return undefined;
    if (cola.length > 3 && findCountryByName(cola)) return findCountryByName(cola);
  }
  return undefined;
}

/**
 * ISO numeric code of the country a port box is about: the country it prints ("NINGBO, CHINA"),
 * an American state ("MIAMI, FL"), or the country of a port known by name ("GENOVA"). Undefined
 * whenever that is not certain; the país de procedencia is then left for the user (Samuel, 2026-12-29).
 */
export function paisDePuerto(texto: string): string | undefined {
  const trozos = texto.split(/[,;/()]| - /).map((t) => claveNombrePais(t)).filter(Boolean);
  if (!trozos.length) return undefined;
  const puerto = paisDelPuerto(claveNombrePais(texto));

  const ultimo = trozos.length > 1 ? trozos[trozos.length - 1] : '';
  const paises = new Set(trozos.flatMap((t) => {
    // Two letters are a country only at the end, and only if they are no American state's: "SHANGHAI, CN".
    if (t.length === 2 && t !== 'UK' && t !== 'US' && (t !== ultimo || SIGLAS_AMBIGUAS.has(t) || SIGLAS_EEUU.has(t))) return [];
    const pais = /^\d+$/.test(t) ? undefined : findCountryByName(t) ?? (puerto || ESTADOS_EEUU.has(t) ? undefined : paisAlFinal(t));
    if (!pais || (pais.codigo === GEORGIA_PAIS && puerto !== GEORGIA_PAIS)) return [];
    return [pais.codigo];
  }));
  // Puerto Rico, USA is Puerto Rico; SINGAPORE and PANAMA are both port and country.
  if (paises.has(PUERTO_RICO)) paises.delete(EEUU);
  if (paises.size) return paises.size === 1 ? [...paises][0] : undefined;

  const estado = trozos.slice(1).some((t) => SIGLAS_EEUU.has(t) || (ESTADOS_EEUU.has(t) && t !== 'GEORGIA'));
  if (estado) return EEUU;
  return puerto && findCountryByCode(puerto) ? puerto : undefined;
}
