import { HttpError } from '../http.js';
import { randomCode } from '../security.js';
import { BOOKING_SELECT, attachTickets } from '../serializers.js';
import { expireStale } from '../services/expiry.js';
import { wibDate } from '../time.js';
import { rules, validate } from '../validate.js';

/** "Budi Santoso" -> "B*** S******" (tiket publik tidak boleh membuka nama lengkap). */
const maskName = (name) =>
  name.trim().split(/\s+/).map((w) => [...w][0] + '*'.repeat(Math.max(2, [...w].length - 1))).join(' ');

export function bookingRoutes(r, { db, config, now, guards }) {
  const { auth, admin, customer } = guards;

  async function loadByCode(code, options) {
    const row = await db.get(`${BOOKING_SELECT} WHERE bk.code = ?`, [String(code).toUpperCase()]);
    if (!row) return null;
    const [dto] = await attachTickets(db, [row], options);
    return { row, dto };
  }

  /** Booking harus ada dan milik user (admin boleh melihat semua). */
  async function loadForUser(code, user, { ownerOnly = false } = {}) {
    const found = await loadByCode(code, { withCustomer: user.role === 'admin' });
    if (!found) throw new HttpError(404, 'Booking tidak ditemukan');
    const isOwner = found.row.user_id === user.id;
    if (!isOwner && (ownerOnly || user.role !== 'admin')) throw new HttpError(403, 'Anda tidak berhak mengakses booking ini');
    return found;
  }

  // ---------- Booking ----------
  r.post('/bookings', auth, customer, async ({ user, body }) => {
    const input = validate(body, {
      schedule_id: rules.int({ min: 1, label: 'Jadwal' }),
      passengers: rules.passengers({ max: 10 }),
    });
    const nowDate = now();
    const nowIso = nowDate.toISOString();
    await expireStale(db, nowIso);

    const code = await db.tx(async (t) => {
      const schedule = await t.get('SELECT id, route_id, status, departure_at FROM schedules WHERE id = ?', [input.schedule_id]);
      if (!schedule) throw new HttpError(404, 'Jadwal tidak ditemukan');
      if (schedule.status !== 'open' || schedule.departure_at <= nowIso) {
        throw new HttpError(409, 'Jadwal ini tidak tersedia untuk dipesan');
      }
      const fares = Object.fromEntries(
        (await t.all('SELECT category, price FROM fares WHERE route_id = ?', [schedule.route_id])).map((f) => [f.category, f.price]),
      );
      if (input.passengers.some((p) => fares[p.category] === undefined)) throw new HttpError(409, 'Tarif untuk rute ini belum tersedia');

      // Pemesanan kursi atomik: gagal bila kapasitas tidak cukup (mencegah overbooking).
      const n = input.passengers.length;
      const reserved = await t.run(
        `UPDATE schedules SET booked = booked + ? WHERE id = ? AND status = 'open' AND booked + ? <= capacity`,
        [n, schedule.id, n],
      );
      if (reserved.changes === 0) {
        const s = await t.get('SELECT capacity - booked AS left FROM schedules WHERE id = ?', [schedule.id]);
        throw new HttpError(409, `Kursi tidak cukup. Sisa kursi: ${Math.max(0, s.left)}`);
      }

      // Harga final selalu dihitung server dari tabel tarif, bukan dari input klien.
      const total = input.passengers.reduce((sum, p) => sum + fares[p.category], 0);
      let bookingCode;
      do bookingCode = randomCode('TT-', 6);
      while (await t.get('SELECT id FROM bookings WHERE code = ?', [bookingCode]));
      const expiresAt = new Date(nowDate.getTime() + config.bookingTtlMin * 60_000).toISOString();
      const { lastInsertRowid: bookingId } = await t.run(
        `INSERT INTO bookings (code, user_id, schedule_id, total, status, created_at, expires_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
        [bookingCode, user.id, schedule.id, total, nowIso, expiresAt],
      );
      for (const p of input.passengers) {
        let ticketCode;
        do ticketCode = randomCode('TK-', 8);
        while (await t.get('SELECT id FROM tickets WHERE code = ?', [ticketCode]));
        await t.run(
          'INSERT INTO tickets (booking_id, passenger_name, category, price, code) VALUES (?, ?, ?, ?, ?)',
          [bookingId, p.name, p.category, fares[p.category], ticketCode],
        );
      }
      return bookingCode;
    });

    const { dto } = await loadByCode(code);
    return { status: 201, data: dto, message: `Booking dibuat. Selesaikan pembayaran dalam ${config.bookingTtlMin} menit.` };
  });

  r.get('/bookings', auth, customer, async ({ user }) => {
    await expireStale(db, now().toISOString());
    const rows = await db.all(`${BOOKING_SELECT} WHERE bk.user_id = ? ORDER BY bk.created_at DESC, bk.id DESC`, [user.id]);
    return { data: await attachTickets(db, rows) };
  });

  r.get('/bookings/:code', auth, async ({ user, params }) => {
    await expireStale(db, now().toISOString());
    return { data: (await loadForUser(params.code, user)).dto };
  });

  r.post('/bookings/:code/pay', auth, async ({ user, params }) => {
    const nowIso = now().toISOString();
    await expireStale(db, nowIso);
    const { row } = await loadForUser(params.code, user, { ownerOnly: true });
    if (row.status === 'paid') throw new HttpError(409, 'Booking ini sudah dibayar');
    if (row.status === 'cancelled') throw new HttpError(409, 'Booking sudah dibatalkan atau waktu pembayaran habis');
    const res = await db.run(
      `UPDATE bookings SET status = 'paid', paid_at = ?, expires_at = NULL WHERE id = ? AND status = 'pending'`,
      [nowIso, row.id],
    );
    if (res.changes === 0) throw new HttpError(409, 'Booking tidak dapat dibayar');
    return { data: (await loadByCode(row.code)).dto, message: 'Pembayaran berhasil' };
  });

  r.post('/bookings/:code/cancel', auth, async ({ user, params }) => {
    const nowIso = now().toISOString();
    await expireStale(db, nowIso);
    const { row, dto } = await loadForUser(params.code, user);
    if (row.status === 'cancelled') throw new HttpError(409, 'Booking sudah dibatalkan');
    if (dto.tickets.some((t) => t.checked_in_at)) throw new HttpError(409, 'Booking tidak dapat dibatalkan karena tiket sudah digunakan');
    await db.tx(async (t) => {
      const res = await t.run(
        `UPDATE bookings SET status = 'cancelled', cancelled_at = ?, expires_at = NULL WHERE id = ? AND status <> 'cancelled'`,
        [nowIso, row.id],
      );
      if (res.changes === 0) throw new HttpError(409, 'Booking sudah dibatalkan');
      await t.run('UPDATE schedules SET booked = MAX(0, booked - ?) WHERE id = ?', [row.passenger_count, row.schedule_id]);
    });
    return { data: (await loadByCode(row.code, { withCustomer: user.role === 'admin' })).dto, message: 'Booking dibatalkan, kursi dikembalikan' };
  });

  // ---------- Tiket ----------
  const TICKET_SELECT = `
    SELECT tk.id, tk.code, tk.passenger_name, tk.category, tk.checked_in_at,
           bk.status AS booking_status, s.departure_at,
           po.name AS origin, pd.name AS destination, bo.name AS boat_name
    FROM tickets tk
    JOIN bookings bk ON bk.id = tk.booking_id
    JOIN schedules s ON s.id = bk.schedule_id
    JOIN routes r ON r.id = s.route_id
    JOIN ports po ON po.id = r.origin_port_id
    JOIN ports pd ON pd.id = r.destination_port_id
    JOIN boats bo ON bo.id = s.boat_id
    WHERE tk.code = ?`;

  // Publik: verifikasi keaslian tiket, nama disamarkan.
  r.get('/tickets/:code', async ({ params }) => {
    const t = await db.get(TICKET_SELECT, [params.code.toUpperCase()]);
    if (!t) throw new HttpError(404, 'Tiket tidak ditemukan');
    return {
      data: {
        code: t.code,
        valid: t.booking_status === 'paid',
        checked_in: Boolean(t.checked_in_at),
        booking_status: t.booking_status,
        origin: t.origin,
        destination: t.destination,
        departure_at: t.departure_at,
        boat_name: t.boat_name,
        passenger_name: maskName(t.passenger_name),
        category: t.category,
      },
    };
  });

  r.post('/tickets/:code/checkin', auth, admin, async ({ params }) => {
    const now_ = now();
    const t = await db.get(TICKET_SELECT, [params.code.toUpperCase()]);
    if (!t) throw new HttpError(404, 'Tiket tidak ditemukan');
    if (t.booking_status === 'cancelled') throw new HttpError(409, 'Tiket tidak berlaku: booking dibatalkan');
    if (t.booking_status !== 'paid') throw new HttpError(409, 'Tiket belum dibayar');
    if (wibDate(t.departure_at) !== wibDate(now_)) throw new HttpError(409, 'Check-in hanya dapat dilakukan pada hari keberangkatan');
    if (t.checked_in_at) throw new HttpError(409, 'Tiket ini sudah check-in');
    const checkedInAt = now_.toISOString();
    const res = await db.run('UPDATE tickets SET checked_in_at = ? WHERE id = ? AND checked_in_at IS NULL', [checkedInAt, t.id]);
    if (res.changes === 0) throw new HttpError(409, 'Tiket ini sudah check-in');
    return {
      data: {
        code: t.code,
        passenger_name: t.passenger_name,
        category: t.category,
        origin: t.origin,
        destination: t.destination,
        departure_at: t.departure_at,
        boat_name: t.boat_name,
        checked_in_at: checkedInAt,
      },
      message: 'Check-in berhasil',
    };
  });
}
