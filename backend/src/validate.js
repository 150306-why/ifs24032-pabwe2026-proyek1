import { HttpError } from './http.js';
import { isValidDateStr } from './time.js';

const ok = (value) => ({ value });
const fail = (error) => ({ error });
const isBlank = (v) => v === undefined || v === null || v === '';

/** Kumpulan aturan validasi kecil. Tiap aturan mengembalikan { value } atau { error }. */
export const rules = {
  string({ min = 1, max = 200, label = 'Field', trim = true } = {}) {
    return (v) => {
      if (typeof v !== 'string') return fail(`${label} wajib diisi`);
      const s = trim ? v.trim() : v;
      if (s.length < min) return fail(min <= 1 ? `${label} wajib diisi` : `${label} minimal ${min} karakter`);
      if (s.length > max) return fail(`${label} maksimal ${max} karakter`);
      return ok(s);
    };
  },
  email({ label = 'Email' } = {}) {
    return (v) => {
      if (typeof v !== 'string' || !v.trim()) return fail(`${label} wajib diisi`);
      const s = v.trim().toLowerCase();
      if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return fail(`${label} tidak valid`);
      return ok(s);
    };
  },
  int({ min = -Infinity, max = Infinity, label = 'Field' } = {}) {
    return (v) => {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      if (typeof n !== 'number' || !Number.isInteger(n)) return fail(`${label} harus berupa bilangan bulat`);
      if (n < min) return fail(`${label} minimal ${min}`);
      if (n > max) return fail(`${label} maksimal ${max}`);
      return ok(n);
    };
  },
  oneOf(list, label = 'Field') {
    return (v) => (list.includes(v) ? ok(v) : fail(`${label} harus salah satu dari: ${list.join(', ')}`));
  },
  isoDateTime(label = 'Waktu') {
    return (v) => {
      if (typeof v !== 'string' || Number.isNaN(new Date(v).getTime())) return fail(`${label} tidak valid`);
      return ok(new Date(v).toISOString());
    };
  },
  dateOnly(label = 'Tanggal') {
    return (v) => (typeof v === 'string' && isValidDateStr(v) ? ok(v) : fail(`${label} harus berformat YYYY-MM-DD`));
  },
  optional(rule) {
    return (v, body) => (isBlank(v) ? ok(undefined) : rule(v, body));
  },
  passengers({ max = 10 } = {}) {
    return (v) => {
      if (!Array.isArray(v) || v.length < 1 || v.length > max) return fail(`Jumlah penumpang harus 1 sampai ${max}`);
      const name = rules.string({ min: 2, max: 100, label: 'Nama penumpang' });
      const category = rules.oneOf(['dewasa', 'anak'], 'Kategori');
      const out = [];
      for (let i = 0; i < v.length; i += 1) {
        const p = v[i] && typeof v[i] === 'object' ? v[i] : {};
        const n = name(p.name);
        if (n.error) return fail(`Penumpang ${i + 1}: ${n.error}`);
        const c = category(p.category);
        if (c.error) return fail(`Penumpang ${i + 1}: ${c.error}`);
        out.push({ name: n.value, category: c.value });
      }
      return ok(out);
    };
  },
};

/** Memvalidasi objek terhadap skema { field: aturan }. Melempar HttpError 422 bila ada yang salah. */
export function validate(input, schema) {
  const body = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const value = {};
  const errors = {};
  for (const [key, rule] of Object.entries(schema)) {
    const r = rule(body[key], body);
    if (r.error) errors[key] = r.error;
    else if (r.value !== undefined) value[key] = r.value;
  }
  if (Object.keys(errors).length > 0) throw new HttpError(422, 'Data tidak valid', errors);
  return value;
}

/** Parameter paginasi dari query string. */
export function parsePaging(query, { defaultLimit = 10, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export const pagination = (page, limit, total) => ({ page, limit, total });

/** Meloloskan karakter khusus LIKE agar input pengguna tidak menjadi pola. */
export const likePattern = (text) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** ID di path URL: harus bilangan bulat positif, selain itu 404. */
export function idParam(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(404, 'Data tidak ditemukan');
  return n;
}
