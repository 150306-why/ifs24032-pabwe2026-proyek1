import { HttpError } from '../http.js';
import { ROUTE_SELECT, SCHEDULE_SELECT, routeDto, scheduleDto } from '../serializers.js';
import { expireStale } from '../services/expiry.js';
import { DAY_MS, startOfWibDay } from '../time.js';
import { idParam, pagination, parsePaging, rules, validate } from '../validate.js';

const BOAT_TYPES = ['ferry', 'speedboat', 'wisata'];
const STATUSES = ['open', 'closed', 'cancelled'];
const isUnique = (err) => /UNIQUE/i.test(String(err?.message));

export function catalogRoutes(r, { db, now, guards }) {
  const { auth, admin } = guards;

  // ---------- Pelabuhan ----------
  r.get('/ports', async () => ({ data: await db.all('SELECT id, name FROM ports ORDER BY name') }));

  r.post('/ports', auth, admin, async ({ body }) => {
    const input = validate(body, { name: rules.string({ max: 100, label: 'Nama pelabuhan' }) });
    try {
      const { lastInsertRowid } = await db.run('INSERT INTO ports (name) VALUES (?)', [input.name]);
      return { status: 201, data: { id: lastInsertRowid, name: input.name }, message: 'Pelabuhan ditambahkan' };
    } catch (err) {
      if (isUnique(err)) throw new HttpError(409, 'Nama pelabuhan sudah ada', { name: 'Nama pelabuhan sudah ada' });
      throw err;
    }
  });

  r.put('/ports/:id', auth, admin, async ({ params, body }) => {
    const id = idParam(params.id);
    const input = validate(body, { name: rules.string({ max: 100, label: 'Nama pelabuhan' }) });
    if (!(await db.get('SELECT id FROM ports WHERE id = ?', [id]))) throw new HttpError(404, 'Pelabuhan tidak ditemukan');
    try {
      await db.run('UPDATE ports SET name = ? WHERE id = ?', [input.name, id]);
    } catch (err) {
      if (isUnique(err)) throw new HttpError(409, 'Nama pelabuhan sudah ada', { name: 'Nama pelabuhan sudah ada' });
      throw err;
    }
    return { data: { id, name: input.name }, message: 'Pelabuhan diperbarui' };
  });

  r.delete('/ports/:id', auth, admin, async ({ params }) => {
    const id = idParam(params.id);
    if (!(await db.get('SELECT id FROM ports WHERE id = ?', [id]))) throw new HttpError(404, 'Pelabuhan tidak ditemukan');
    const used = await db.get('SELECT COUNT(*) AS n FROM routes WHERE origin_port_id = ? OR destination_port_id = ?', [id, id]);
    if (used.n > 0) throw new HttpError(409, 'Pelabuhan masih dipakai oleh rute');
    await db.run('DELETE FROM ports WHERE id = ?', [id]);
    return { message: 'Pelabuhan dihapus' };
  });

  // ---------- Kapal (admin) ----------
  const boatSchema = {
    name: rules.string({ max: 100, label: 'Nama kapal' }),
    type: rules.oneOf(BOAT_TYPES, 'Tipe'),
    capacity: rules.int({ min: 1, max: 2000, label: 'Kapasitas' }),
  };

  r.get('/boats', auth, admin, async () => ({ data: await db.all('SELECT id, name, type, capacity FROM boats ORDER BY name') }));

  r.post('/boats', auth, admin, async ({ body }) => {
    const input = validate(body, boatSchema);
    const { lastInsertRowid } = await db.run('INSERT INTO boats (name, type, capacity) VALUES (?, ?, ?)', [input.name, input.type, input.capacity]);
    return { status: 201, data: { id: lastInsertRowid, ...input }, message: 'Kapal ditambahkan' };
  });

  r.put('/boats/:id', auth, admin, async ({ params, body }) => {
    const id = idParam(params.id);
    const input = validate(body, boatSchema);
    if (!(await db.get('SELECT id FROM boats WHERE id = ?', [id]))) throw new HttpError(404, 'Kapal tidak ditemukan');
    await db.run('UPDATE boats SET name = ?, type = ?, capacity = ? WHERE id = ?', [input.name, input.type, input.capacity, id]);
    return { data: { id, ...input }, message: 'Kapal diperbarui' };
  });

  r.delete('/boats/:id', auth, admin, async ({ params }) => {
    const id = idParam(params.id);
    if (!(await db.get('SELECT id FROM boats WHERE id = ?', [id]))) throw new HttpError(404, 'Kapal tidak ditemukan');
    const used = await db.get('SELECT COUNT(*) AS n FROM schedules WHERE boat_id = ?', [id]);
    if (used.n > 0) throw new HttpError(409, 'Kapal masih dipakai oleh jadwal');
    await db.run('DELETE FROM boats WHERE id = ?', [id]);
    return { message: 'Kapal dihapus' };
  });

  // ---------- Rute + tarif ----------
  const routeSchema = {
    origin_port_id: rules.int({ min: 1, label: 'Pelabuhan asal' }),
    destination_port_id: rules.int({ min: 1, label: 'Pelabuhan tujuan' }),
    duration_min: rules.int({ min: 1, max: 24 * 60, label: 'Durasi' }),
  };
  const fareRules = {
    dewasa: rules.int({ min: 0, max: 100_000_000, label: 'Tarif dewasa' }),
    anak: rules.int({ min: 0, max: 100_000_000, label: 'Tarif anak' }),
  };

  function parseRouteBody(body) {
    const input = validate(body, routeSchema);
    const fareErrors = {};
    const fares = {};
    for (const [key, rule] of Object.entries(fareRules)) {
      const res = rule(body?.fares?.[key]);
      if (res.error) fareErrors[`fares.${key}`] = res.error;
      else fares[key] = res.value;
    }
    if (Object.keys(fareErrors).length) throw new HttpError(422, 'Data tidak valid', fareErrors);
    if (input.origin_port_id === input.destination_port_id) {
      throw new HttpError(422, 'Data tidak valid', { destination_port_id: 'Tujuan harus berbeda dari asal' });
    }
    return { ...input, fares };
  }

  async function assertPortsExist(t, input) {
    for (const [field, id] of [['origin_port_id', input.origin_port_id], ['destination_port_id', input.destination_port_id]]) {
      if (!(await t.get('SELECT id FROM ports WHERE id = ?', [id]))) {
        throw new HttpError(422, 'Data tidak valid', { [field]: 'Pelabuhan tidak ditemukan' });
      }
    }
  }

  async function writeFares(t, routeId, fares) {
    for (const [category, price] of Object.entries(fares)) {
      await t.run(
        'INSERT INTO fares (route_id, category, price) VALUES (?, ?, ?) ON CONFLICT (route_id, category) DO UPDATE SET price = excluded.price',
        [routeId, category, price],
      );
    }
  }

  const loadRoute = async (id) => {
    const row = await db.get(`${ROUTE_SELECT} WHERE r.id = ?`, [id]);
    return row ? routeDto(row) : null;
  };
  const duplicateRoute = () => new HttpError(409, 'Rute dengan asal dan tujuan tersebut sudah ada');

  r.get('/routes', async () => {
    const rows = await db.all(`${ROUTE_SELECT} ORDER BY po.name, pd.name`);
    return { data: rows.map(routeDto) };
  });

  r.post('/routes', auth, admin, async ({ body }) => {
    const input = parseRouteBody(body);
    let id;
    try {
      id = await db.tx(async (t) => {
        await assertPortsExist(t, input);
        const res = await t.run('INSERT INTO routes (origin_port_id, destination_port_id, duration_min) VALUES (?, ?, ?)', [input.origin_port_id, input.destination_port_id, input.duration_min]);
        await writeFares(t, res.lastInsertRowid, input.fares);
        return res.lastInsertRowid;
      });
    } catch (err) {
      if (isUnique(err)) throw duplicateRoute();
      throw err;
    }
    return { status: 201, data: await loadRoute(id), message: 'Rute ditambahkan' };
  });

  r.put('/routes/:id', auth, admin, async ({ params, body }) => {
    const id = idParam(params.id);
    const input = parseRouteBody(body);
    try {
      await db.tx(async (t) => {
        if (!(await t.get('SELECT id FROM routes WHERE id = ?', [id]))) throw new HttpError(404, 'Rute tidak ditemukan');
        await assertPortsExist(t, input);
        await t.run('UPDATE routes SET origin_port_id = ?, destination_port_id = ?, duration_min = ? WHERE id = ?', [input.origin_port_id, input.destination_port_id, input.duration_min, id]);
        await writeFares(t, id, input.fares);
      });
    } catch (err) {
      if (isUnique(err)) throw duplicateRoute();
      throw err;
    }
    return { data: await loadRoute(id), message: 'Rute diperbarui' };
  });

  r.delete('/routes/:id', auth, admin, async ({ params }) => {
    const id = idParam(params.id);
    await db.tx(async (t) => {
      if (!(await t.get('SELECT id FROM routes WHERE id = ?', [id]))) throw new HttpError(404, 'Rute tidak ditemukan');
      const used = await t.get('SELECT COUNT(*) AS n FROM schedules WHERE route_id = ?', [id]);
      if (used.n > 0) throw new HttpError(409, 'Rute masih dipakai oleh jadwal');
      await t.run('DELETE FROM fares WHERE route_id = ?', [id]);
      await t.run('DELETE FROM routes WHERE id = ?', [id]);
    });
    return { message: 'Rute dihapus' };
  });

  // ---------- Jadwal ----------
  const loadSchedule = async (id) => {
    const row = await db.get(`${SCHEDULE_SELECT} WHERE s.id = ?`, [id]);
    return row ? scheduleDto(row) : null;
  };

  async function pageOfSchedules({ where = [], args = [], order, query }) {
    const { page, limit, offset } = parsePaging(query);
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (await db.get(`SELECT COUNT(*) AS n FROM schedules s JOIN routes r ON r.id = s.route_id ${clause}`, args)).n;
    const rows = await db.all(`${SCHEDULE_SELECT} ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`, [...args, limit, offset]);
    return { items: rows.map(scheduleDto), pagination: pagination(page, limit, total) };
  }

  // Publik: hanya jadwal open di masa depan. origin/destination = id pelabuhan, date = YYYY-MM-DD (WIB).
  r.get('/schedules', async ({ query }) => {
    const filters = validate(query, {
      origin: rules.optional(rules.int({ min: 1, label: 'Asal' })),
      destination: rules.optional(rules.int({ min: 1, label: 'Tujuan' })),
      date: rules.optional(rules.dateOnly('Tanggal')),
    });
    const nowIso = now().toISOString();
    await expireStale(db, nowIso);
    const where = [`s.status = 'open'`, 's.departure_at > ?'];
    const args = [nowIso];
    if (filters.origin) { where.push('r.origin_port_id = ?'); args.push(filters.origin); }
    if (filters.destination) { where.push('r.destination_port_id = ?'); args.push(filters.destination); }
    if (filters.date) {
      const start = startOfWibDay(filters.date);
      where.push('s.departure_at >= ? AND s.departure_at < ?');
      args.push(start.toISOString(), new Date(start.getTime() + DAY_MS).toISOString());
    }
    return { data: await pageOfSchedules({ where, args, order: 's.departure_at ASC, s.id ASC', query }) };
  });

  // Admin: semua jadwal termasuk lampau. Didaftarkan sebelum /schedules/:id.
  r.get('/schedules/admin/list', auth, admin, async ({ query }) => {
    await expireStale(db, now().toISOString());
    const order = query.order === 'asc' ? 's.departure_at ASC, s.id ASC' : 's.departure_at DESC, s.id DESC';
    return { data: await pageOfSchedules({ order, query }) };
  });

  r.get('/schedules/:id', async ({ params }) => {
    await expireStale(db, now().toISOString());
    const schedule = await loadSchedule(idParam(params.id));
    if (!schedule) throw new HttpError(404, 'Jadwal tidak ditemukan');
    return { data: schedule };
  });

  async function resolveBoatAndCapacity(boatId, capacity) {
    const boat = await db.get('SELECT id, capacity FROM boats WHERE id = ?', [boatId]);
    if (!boat) throw new HttpError(422, 'Data tidak valid', { boat_id: 'Kapal tidak ditemukan' });
    const final = capacity ?? boat.capacity;
    if (final > boat.capacity) {
      throw new HttpError(422, 'Data tidak valid', { capacity: `Kapasitas melebihi kapasitas kapal (${boat.capacity})` });
    }
    return final;
  }

  const scheduleFields = {
    boat_id: rules.int({ min: 1, label: 'Kapal' }),
    departure_at: rules.isoDateTime('Waktu berangkat'),
    capacity: rules.optional(rules.int({ min: 1, max: 2000, label: 'Kapasitas' })),
  };

  r.post('/schedules', auth, admin, async ({ body }) => {
    const input = validate(body, {
      route_id: rules.int({ min: 1, label: 'Rute' }),
      status: rules.optional(rules.oneOf(STATUSES, 'Status')),
      ...scheduleFields,
    });
    if (!(await db.get('SELECT id FROM routes WHERE id = ?', [input.route_id]))) {
      throw new HttpError(422, 'Data tidak valid', { route_id: 'Rute tidak ditemukan' });
    }
    const capacity = await resolveBoatAndCapacity(input.boat_id, input.capacity);
    const { lastInsertRowid } = await db.run(
      'INSERT INTO schedules (route_id, boat_id, departure_at, capacity, booked, status) VALUES (?, ?, ?, ?, 0, ?)',
      [input.route_id, input.boat_id, input.departure_at, capacity, input.status || 'open'],
    );
    return { status: 201, data: await loadSchedule(lastInsertRowid), message: 'Jadwal ditambahkan' };
  });

  r.put('/schedules/:id', auth, admin, async ({ params, body }) => {
    const id = idParam(params.id);
    const input = validate(body, { status: rules.optional(rules.oneOf(STATUSES, 'Status')), ...scheduleFields });
    const current = await db.get('SELECT id, booked, status FROM schedules WHERE id = ?', [id]);
    if (!current) throw new HttpError(404, 'Jadwal tidak ditemukan');
    const capacity = await resolveBoatAndCapacity(input.boat_id, input.capacity);
    if (capacity < current.booked) {
      throw new HttpError(409, `Kapasitas tidak boleh di bawah jumlah kursi terisi (${current.booked})`);
    }
    await db.run(
      'UPDATE schedules SET boat_id = ?, departure_at = ?, capacity = ?, status = ? WHERE id = ?',
      [input.boat_id, input.departure_at, capacity, input.status || current.status, id],
    );
    return { data: await loadSchedule(id), message: 'Jadwal diperbarui' };
  });

  r.delete('/schedules/:id', auth, admin, async ({ params }) => {
    const id = idParam(params.id);
    if (!(await db.get('SELECT id FROM schedules WHERE id = ?', [id]))) throw new HttpError(404, 'Jadwal tidak ditemukan');
    const used = await db.get('SELECT COUNT(*) AS n FROM bookings WHERE schedule_id = ?', [id]);
    if (used.n > 0) throw new HttpError(409, 'Jadwal sudah punya booking. Ubah statusnya menjadi cancelled sebagai gantinya');
    await db.run('DELETE FROM schedules WHERE id = ?', [id]);
    return { message: 'Jadwal dihapus' };
  });
}
