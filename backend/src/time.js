const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** Tanggal WIB (YYYY-MM-DD) dari Date atau string ISO. */
export function wibDate(value) {
  return new Date(new Date(value).getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Awal hari WIB (00:00 WIB) untuk tanggal YYYY-MM-DD, sebagai Date. */
export function startOfWibDay(dateStr) {
  return new Date(`${dateStr}T00:00:00+07:00`);
}

/** Memastikan string YYYY-MM-DD adalah tanggal kalender yang valid. */
export function isValidDateStr(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
}
