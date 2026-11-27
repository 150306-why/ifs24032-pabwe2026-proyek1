import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { migrate } from './schema.js';
import { hashPassword } from './security.js';
import { DAY_MS, wibDate } from './time.js';

/** Data contoh (bukan data resmi). */
const PORTS = ['Ajibata', 'Tomok', 'Tuktuk', 'Muara', 'Simanindo'];

const BOATS = [
  { name: 'KMP Toba Sejahtera', type: 'ferry', capacity: 120 },
  { name: 'KMP Samosir Jaya', type: 'ferry', capacity: 100 },
  { name: 'KM Danau Express', type: 'speedboat', capacity: 24 },
  { name: 'KM Horas Wisata', type: 'wisata', capacity: 40 },
];

/** Tiap pasangan dibuat dua arah. Jam keberangkatan dalam WIB. */
const PAIRS = [
  { a: 'Ajibata', b: 'Tomok', duration: 60, dewasa: 20000, anak: 12000, boat: 'KMP Toba Sejahtera', timesAB: ['08:00', '11:00', '14:00', '17:00'], timesBA: ['09:30', '12:30', '15:30', '18:00'] },
  { a: 'Ajibata', b: 'Tuktuk', duration: 70, dewasa: 25000, anak: 15000, boat: 'KMP Samosir Jaya', timesAB: ['09:00', '13:00', '16:00'], timesBA: ['10:30', '14:30', '17:30'] },
  { a: 'Muara', b: 'Simanindo', duration: 90, dewasa: 35000, anak: 20000, boat: 'KM Horas Wisata', timesAB: ['08:30', '15:00'], timesBA: ['11:00', '17:00'] },
  { a: 'Tomok', b: 'Tuktuk', duration: 20, dewasa: 15000, anak: 10000, boat: 'KM Danau Express', timesAB: ['08:00', '10:00', '12:00', '14:00', '16:00'], timesBA: ['09:00', '11:00', '13:00', '15:00', '17:00'] },
];

const SCHEDULE_DAYS = 14;

const nowIsoOf = (now) => now().toISOString();

async function ensureUser(db, { name, email, password, role }, now) {
  if (!password) return false;
  if (await db.get('SELECT id FROM users WHERE email = ?', [email])) return false;
  await db.run(
    'INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)',
    [name, email, await hashPassword(password), role, nowIsoOf(now)],
  );
  return true;
}

/** Menambah jadwal 14 hari ke depan bila belum ada (idempotent: tidak menggandakan). */
export async function topUpSchedules(db, now = () => new Date()) {
  const ports = Object.fromEntries((await db.all('SELECT id, name FROM ports')).map((p) => [p.name, p.id]));
  const boats = Object.fromEntries((await db.all('SELECT id, name, capacity FROM boats')).map((b) => [b.name, b]));
  const routes = await db.all('SELECT id, origin_port_id, destination_port_id FROM routes');
  const routeId = (from, to) => routes.find((r) => r.origin_port_id === ports[from] && r.destination_port_id === ports[to])?.id;

  const nowIso = nowIsoOf(now);
  const today = now();
  let added = 0;
  for (const pair of PAIRS) {
    const boat = boats[pair.boat];
    if (!boat) continue;
    for (const [from, to, times] of [[pair.a, pair.b, pair.timesAB], [pair.b, pair.a, pair.timesBA]]) {
      const rid = routeId(from, to);
      if (!rid) continue;
      for (let day = 0; day < SCHEDULE_DAYS; day += 1) {
        const date = wibDate(new Date(today.getTime() + day * DAY_MS));
        for (const time of times) {
          const departureAt = new Date(`${date}T${time}:00+07:00`).toISOString();
          if (departureAt <= nowIso) continue;
          const exists = await db.get('SELECT id FROM schedules WHERE route_id = ? AND boat_id = ? AND departure_at = ?', [rid, boat.id, departureAt]);
          if (exists) continue;
          await db.run(
            `INSERT INTO schedules (route_id, boat_id, departure_at, capacity, booked, status) VALUES (?, ?, ?, ?, 0, 'open')`,
            [rid, boat.id, departureAt, boat.capacity],
          );
          added += 1;
        }
      }
    }
  }
  return added;
}

/** Mengisi data awal. Idempotent: hanya menambah yang belum ada, tidak pernah menimpa/menghapus. */
export async function seedAll(db, config, now = () => new Date()) {
  const created = [];
  if (await ensureUser(db, { name: 'Administrator', email: config.seed.adminEmail, password: config.seed.adminPassword, role: 'admin' }, now)) created.push(config.seed.adminEmail);
  if (await ensureUser(db, { name: 'Pelanggan Demo', email: config.seed.customerEmail, password: config.seed.customerPassword, role: 'customer' }, now)) created.push(config.seed.customerEmail);

  for (const name of PORTS) await db.run('INSERT OR IGNORE INTO ports (name) VALUES (?)', [name]);
  for (const b of BOATS) {
    if (!(await db.get('SELECT id FROM boats WHERE name = ?', [b.name]))) {
      await db.run('INSERT INTO boats (name, type, capacity) VALUES (?, ?, ?)', [b.name, b.type, b.capacity]);
    }
  }
  const ports = Object.fromEntries((await db.all('SELECT id, name FROM ports')).map((p) => [p.name, p.id]));
  for (const pair of PAIRS) {
    for (const [from, to] of [[pair.a, pair.b], [pair.b, pair.a]]) {
      await db.run('INSERT OR IGNORE INTO routes (origin_port_id, destination_port_id, duration_min) VALUES (?, ?, ?)', [ports[from], ports[to], pair.duration]);
      const route = await db.get('SELECT id FROM routes WHERE origin_port_id = ? AND destination_port_id = ?', [ports[from], ports[to]]);
      await db.run('INSERT OR IGNORE INTO fares (route_id, category, price) VALUES (?, ?, ?)', [route.id, 'dewasa', pair.dewasa]);
      await db.run('INSERT OR IGNORE INTO fares (route_id, category, price) VALUES (?, ?, ?)', [route.id, 'anak', pair.anak]);
    }
  }
  const schedules = await topUpSchedules(db, now);
  return { users: created, schedules };
}

/**
 * Dijalankan setiap server menyala. Membuat tabel (aman diulang) lalu:
 * - database kosong (belum ada user): isi data awal;
 * - sudah ada data: tidak mengubah apa pun kecuali jadwal ke depan sudah habis, maka ditambah lagi.
 * Dengan database permanen (Turso) akun dan booking TIDAK pernah direset.
 */
export async function bootstrap(db, config, now = () => new Date(), logger = console) {
  await migrate(db);
  const { n: users } = await db.get('SELECT COUNT(*) AS n FROM users');
  if (users === 0) {
    const result = await seedAll(db, config, now);
    logger.log(`[seed] data awal dibuat: ${result.users.length} akun, ${result.schedules} jadwal`);
    if (result.users.length === 0) {
      logger.warn('[seed] Tidak ada akun admin dibuat. Isi SEED_ADMIN_PASSWORD lalu jalankan: npm run db:seed');
    }
    return;
  }
  const { n: upcoming } = await db.get(`SELECT COUNT(*) AS n FROM schedules WHERE status = 'open' AND departure_at > ?`, [nowIsoOf(now)]);
  const { n: routes } = await db.get('SELECT COUNT(*) AS n FROM routes');
  if (upcoming === 0 && routes > 0) {
    const added = await topUpSchedules(db, now);
    if (added) logger.log(`[seed] jadwal diperbarui: ${added} jadwal baru`);
  }
}

// Dijalankan lewat CLI: npm run db:seed
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { createDb } = await import('./db.js');
  const config = loadConfig();
  const db = createDb({ url: config.dbUrl, authToken: config.dbToken });
  await migrate(db);
  const result = await seedAll(db, config);
  console.log(`Seed selesai. Akun baru: ${result.users.join(', ') || '(tidak ada)'}; jadwal baru: ${result.schedules}`);
  if (!config.seed.adminPassword) console.warn('SEED_ADMIN_PASSWORD kosong, akun admin tidak dibuat.');
  db.close();
}
