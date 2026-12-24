import { Box } from '@mui/material';

/* A stack at the terminal, drawn side on: 40-foot boxes are twice as long as 20-foot ones. */
const ALTO = 118;
const PIES = 13;
const COLOR: Record<string, [panel: string, sombra: string, marco: string]> = {
  petroleo: ['#17686A', '#11585A', '#0C4547'],
  bermellon: ['#D9502F', '#C24224', '#9E3218'],
  mostaza: ['#DDA62B', '#C99219', '#A37411'],
  acero: ['#4B83A6', '#3E7294', '#2D5A78'],
  hueso: ['#D9DDD4', '#C8CDC2', '#A5ACA0'],
  vino: ['#7C3330', '#6B2826', '#511B1A'],
  verde: ['#3F7D54', '#336C47', '#245236'],
};
/** Rows from the top: where each starts and what it holds ([color, feet, marking]). */
const FILAS: { x: number; cajas: [keyof typeof COLOR, 20 | 40, string][] }[] = [
  { x: -120, cajas: [['hueso', 40, 'ARMU 130339 1'], ['petroleo', 20, 'DOCU 214020 6'], ['bermellon', 40, 'HAIU 100300 4']] },
  { x: -300, cajas: [['bermellon', 40, 'CAUU 101500 2'], ['acero', 40, 'SDQU 200500 7'], ['mostaza', 20, 'POPU 100700 3']] },
  { x: -40, cajas: [['mostaza', 20, 'BCCU 100400 5'], ['petroleo', 40, 'ARMU 130340 8'], ['hueso', 40, 'DOCU 214021 1']] },
  { x: -210, cajas: [['verde', 40, 'HAIU 100301 0'], ['bermellon', 20, 'SPMU 100500 9'], ['acero', 40, 'CAUU 101501 8']] },
  { x: -380, cajas: [['acero', 40, 'SDQU 200501 2'], ['hueso', 40, 'ARMU 130341 3'], ['vino', 40, 'POPU 100701 9']] },
  { x: -90, cajas: [['petroleo', 40, 'DOCU 214022 7'], ['mostaza', 40, 'HAIU 100302 5'], ['verde', 20, 'BCCU 100401 0']] },
  { x: -260, cajas: [['bermellon', 40, 'ARMU 130342 9'], ['petroleo', 20, 'CAUU 101502 3'], ['hueso', 40, 'SDQU 200502 8']] },
];

function Contenedor({ x, y, largo, color, texto }: { x: number; y: number; largo: number; color: keyof typeof COLOR; texto: string }) {
  const [panel, sombra, marco] = COLOR[color];
  const claro = color === 'hueso' || color === 'mostaza';
  const ondas = Math.floor((largo - 24) / 15);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={largo - 4} height={ALTO - 4} fill={marco} />
      <rect x={9} y={8} width={largo - 22} height={ALTO - 21} fill={panel} />
      {Array.from({ length: ondas }, (_, i) => <rect key={i} x={13 + i * 15} y={8} width={6} height={ALTO - 21} fill={sombra} />)}
      <rect x={9} y={8} width={largo - 22} height={7} fill="#000" opacity={0.16} />
      {[[0, 0], [largo - 15, 0], [0, ALTO - 13], [largo - 15, ALTO - 13]].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}><rect x={cx} y={cy} width={11} height={9} fill={sombra} /><rect x={cx + 3.5} y={cy + 3} width={4} height={3} fill="#0A1A1A" /></g>
      ))}
      <text x={largo - 24} y={34} textAnchor="end" fontSize={15} fontWeight={650} fill={claro ? '#1E2B29' : '#F2F5F0'} style={{ fontStretch: '78%', letterSpacing: 0.4 }}>{texto}</text>
      <text x={largo - 24} y={50} textAnchor="end" fontSize={12} fontWeight={560} fill={claro ? '#1E2B29' : '#F2F5F0'} style={{ fontStretch: '78%' }}>{largo > 400 ? '45G1' : '22G1'}</text>
    </g>
  );
}

/** The picture of the login screen. */
export default function MuroContenedores() {
  return (
    <Box component="svg" viewBox="0 0 860 826" preserveAspectRatio="xMidYMid slice" aria-hidden sx={{ width: '100%', height: '100%', display: 'block', bgcolor: '#0A2A2B' }}>
      {FILAS.map((fila, i) => {
        let x = fila.x;
        return fila.cajas.map(([color, pies, texto]) => {
          const largo = pies * PIES;
          const caja = <Contenedor key={texto} x={x} y={i * ALTO} largo={largo} color={color} texto={texto} />;
          x += largo;
          return caja;
        });
      })}
    </Box>
  );
}
