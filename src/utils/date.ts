function pad(n: number) {
  return String(n).padStart(2, '0');
}

/**
 * A stored date as a Date. A bare "YYYY-MM-DD" (ETA, fecha de llegada, invoice dates) is a
 * calendar day: it is built in local time. `new Date('2026-02-25')` would read it as UTC
 * midnight, which in Santo Domingo (UTC-4) is the evening of the 24th — every ETA showed and
 * counted one day early. Full ISO timestamps keep their instant.
 */
export function aFecha(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  const d = dia ? new Date(Number(dia[1]), Number(dia[2]) - 1, Number(dia[3])) : new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/** Whole calendar days from `desde` to `hasta` (negative if `hasta` is earlier), in local time. */
export function diasEntre(desde: Date, hasta: Date): number {
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((dia(hasta) - dia(desde)) / 86_400_000);
}

export function fmtDate(value: Date | string | null | undefined): string {
  const d = aFecha(value);
  if (!d) return '—';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function fmtDateTime(value: Date | string | null | undefined): string {
  const d = aFecha(value);
  if (!d) return '—';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
