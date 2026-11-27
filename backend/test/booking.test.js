import assert from 'node:assert/strict';
import { after, beforeEach, describe, it, afterEach } from 'node:test';
import { setup } from './helpers.js';

const MIN = 60_000;

describe('booking, pembayaran, tiket', () => {
  let env;
  beforeEach(async () => { env = await setup(); });
  afterEach(() => env.close());

  const firstSchedule = async (query = '') => (await env.request('GET', `/api/schedules?limit=1${query}`)).body.data.items[0];
  const book = (scheduleId, passengers, token = env.customerToken) =>
    env.request('POST', '/api/bookings', { token, body: { schedule_id: scheduleId, passengers } });
  const seatsLeft = async (id) => (await env.request('GET', `/api/schedules/${id}`)).body.data.seats_left;

  it('membuat booking: total dihitung server, status pending, kursi berkurang, tiket berkode', async () => {
    const s = await firstSchedule();
    const res = await book(s.id, [{ name: 'Budi Santoso', category: 'dewasa' }, { name: 'Ani', category: 'anak' }]);
    assert.equal(res.status, 201);
    const b = res.body.data;
    assert.match(b.code, /^TT-[A-Z2-9]{6}$/);
    assert.equal(b.status, 'pending');
    assert.equal(b.total, s.fares.dewasa + s.fares.anak);
    assert.equal(b.passenger_count, 2);
    assert.equal(b.tickets.length, 2);
    assert.match(b.tickets[0].code, /^TK-[A-Z2-9]{8}$/);
    assert.equal(b.schedule.origin, s.route.origin.name);
    assert.equal(b.expires_at, new Date(Date.parse('2030-01-01T00:00:00Z') + 15 * MIN).toISOString());
    assert.equal(await seatsLeft(s.id), s.capacity - 2);
  });

  it('validasi penumpang, admin tidak boleh memesan, wajib login', async () => {
    const s = await firstSchedule();
    assert.equal((await book(s.id, [])).status, 422);
    assert.equal((await book(s.id, [{ name: 'A', category: 'dewasa' }])).status, 422);
    assert.equal((await book(s.id, [{ name: 'Budi', category: 'lansia' }])).status, 422);
    assert.equal((await book(s.id, Array.from({ length: 11 }, () => ({ name: 'Budi', category: 'dewasa' })))).status, 422);
    assert.equal((await book(s.id, [{ name: 'Budi', category: 'dewasa' }], env.adminToken)).status, 403);
    assert.equal((await book(s.id, [{ name: 'Budi', category: 'dewasa' }], null)).status, 401);
    assert.equal((await book(99999, [{ name: 'Budi', category: 'dewasa' }])).status, 404);
  });

  it('tidak bisa overbooking: kursi habis = 409', async () => {
    const boats = (await env.request('GET', '/api/boats', { token: env.adminToken })).body.data;
    const small = boats.find((b) => b.capacity === 24);
    const routes = (await env.request('GET', '/api/routes')).body.data;
    const created = await env.request('POST', '/api/schedules', {
      token: env.adminToken,
      body: { route_id: routes[0].id, boat_id: small.id, departure_at: '2030-03-01T03:00:00.000Z', capacity: 3 },
    });
    const id = created.body.data.id;
    const p = (n) => Array.from({ length: n }, (_, i) => ({ name: `Penumpang ${i}`, category: 'dewasa' }));
    assert.equal((await book(id, p(2))).status, 201);
    const over = await book(id, p(2));
    assert.equal(over.status, 409);
    assert.match(over.body.message, /Sisa kursi: 1/);
    assert.equal((await book(id, p(1))).status, 201);
    assert.equal(await seatsLeft(id), 0);
  });

  it('bayar: pending → paid, hanya pemilik, tidak bisa dua kali', async () => {
    const s = await firstSchedule();
    const { code } = (await book(s.id, [{ name: 'Budi', category: 'dewasa' }])).body.data;
    const other = (await env.request('POST', '/api/auth/register', { body: { name: 'Orang Lain', email: 'lain@x.com', password: 'rahasia123' } })).body.data.token;

    assert.equal((await env.request('POST', `/api/bookings/${code}/pay`, { token: other })).status, 403);
    assert.equal((await env.request('POST', `/api/bookings/${code}/pay`, { token: env.adminToken })).status, 403);
    assert.equal((await env.request('GET', `/api/bookings/${code}`, { token: other })).status, 403);

    const paid = await env.request('POST', `/api/bookings/${code}/pay`, { token: env.customerToken });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.data.status, 'paid');
    assert.equal(paid.body.data.expires_at, null);
    assert.equal((await env.request('POST', `/api/bookings/${code}/pay`, { token: env.customerToken })).status, 409);

    // admin boleh melihat detail, dan responsnya memuat customer
    const asAdmin = await env.request('GET', `/api/bookings/${code}`, { token: env.adminToken });
    assert.equal(asAdmin.body.data.customer.email, 'customer@tobatix.test');
  });

  it('daftar booking milik sendiri, terbaru dulu; kode huruf kecil tetap ditemukan', async () => {
    const s = await firstSchedule();
    const a = (await book(s.id, [{ name: 'Budi', category: 'dewasa' }])).body.data;
    env.advance(MIN);
    const b = (await book(s.id, [{ name: 'Ani', category: 'anak' }])).body.data;
    const list = await env.request('GET', '/api/bookings', { token: env.customerToken });
    assert.deepEqual(list.body.data.map((x) => x.code), [b.code, a.code]);
    assert.equal((await env.request('GET', `/api/bookings/${a.code.toLowerCase()}`, { token: env.customerToken })).status, 200);
    assert.equal((await env.request('GET', '/api/bookings/TT-NOPE12', { token: env.customerToken })).status, 404);
    const empty = (await env.request('POST', '/api/auth/register', { body: { name: 'Baru', email: 'baru@x.com', password: 'rahasia123' } })).body.data.token;
    assert.deepEqual((await env.request('GET', '/api/bookings', { token: empty })).body.data, []);
  });

  it('booking pending kedaluwarsa setelah 15 menit: otomatis batal, kursi kembali, tidak bisa dibayar', async () => {
    const s = await firstSchedule();
    const { code } = (await book(s.id, [{ name: 'Budi', category: 'dewasa' }, { name: 'Ani', category: 'dewasa' }])).body.data;
    assert.equal(await seatsLeft(s.id), s.capacity - 2);
    env.advance(14 * MIN);
    assert.equal((await env.request('GET', `/api/bookings/${code}`, { token: env.customerToken })).body.data.status, 'pending');
    env.advance(2 * MIN);
    assert.equal(await seatsLeft(s.id), s.capacity, 'kursi dikembalikan');
    const detail = await env.request('GET', `/api/bookings/${code}`, { token: env.customerToken });
    assert.equal(detail.body.data.status, 'cancelled');
    assert.equal((await env.request('POST', `/api/bookings/${code}/pay`, { token: env.customerToken })).status, 409);
  });

  it('booking yang sudah dibayar tidak ikut kedaluwarsa', async () => {
    const s = await firstSchedule();
    const { code } = (await book(s.id, [{ name: 'Budi', category: 'dewasa' }])).body.data;
    await env.request('POST', `/api/bookings/${code}/pay`, { token: env.customerToken });
    env.advance(60 * MIN);
    assert.equal((await env.request('GET', `/api/bookings/${code}`, { token: env.customerToken })).body.data.status, 'paid');
    assert.equal(await seatsLeft(s.id), s.capacity - 1);
  });

  it('pembatalan mengembalikan kursi; pemilik & admin boleh, orang lain tidak; tidak bisa dua kali', async () => {
    const s = await firstSchedule();
    const { code } = (await book(s.id, [{ name: 'Budi', category: 'dewasa' }, { name: 'Ani', category: 'anak' }])).body.data;
    const other = (await env.request('POST', '/api/auth/register', { body: { name: 'Orang Lain', email: 'lain@x.com', password: 'rahasia123' } })).body.data.token;
    assert.equal((await env.request('POST', `/api/bookings/${code}/cancel`, { token: other })).status, 403);
    const res = await env.request('POST', `/api/bookings/${code}/cancel`, { token: env.adminToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'cancelled');
    assert.equal(await seatsLeft(s.id), s.capacity);
    assert.equal((await env.request('POST', `/api/bookings/${code}/cancel`, { token: env.customerToken })).status, 409);
    assert.equal(await seatsLeft(s.id), s.capacity, 'tidak mengembalikan kursi dua kali');
  });

  it('verifikasi tiket publik: nama disamarkan, valid hanya jika dibayar', async () => {
    const s = await firstSchedule();
    const { code, tickets } = (await book(s.id, [{ name: 'Budi Santoso', category: 'dewasa' }])).body.data;
    const ticketCode = tickets[0].code;

    const before = await env.request('GET', `/api/tickets/${ticketCode}`);
    assert.equal(before.status, 200);
    assert.equal(before.body.data.valid, false);
    assert.equal(before.body.data.booking_status, 'pending');
    assert.equal(before.body.data.passenger_name, 'B*** S******');

    await env.request('POST', `/api/bookings/${code}/pay`, { token: env.customerToken });
    const after = await env.request('GET', `/api/tickets/${ticketCode.toLowerCase()}`);
    assert.equal(after.body.data.valid, true);
    assert.equal(after.body.data.checked_in, false);
    assert.equal((await env.request('GET', '/api/tickets/TK-TIDAKADA')).status, 404);
  });

  it('check-in: hanya admin, hanya booking lunas, hanya hari keberangkatan, hanya sekali', async () => {
    // jadwal hari ini (2030-01-01 WIB): keberangkatan pertama Ajibata→Tomok 08:00 WIB
    const today = await firstSchedule('&date=2030-01-01');
    const { code, tickets } = (await book(today.id, [{ name: 'Budi', category: 'dewasa' }])).body.data;
    const t = tickets[0].code;

    assert.equal((await env.request('POST', `/api/tickets/${t}/checkin`, { token: env.customerToken })).status, 403);
    const unpaid = await env.request('POST', `/api/tickets/${t}/checkin`, { token: env.adminToken });
    assert.equal(unpaid.status, 409);
    assert.match(unpaid.body.message, /belum dibayar/);

    await env.request('POST', `/api/bookings/${code}/pay`, { token: env.customerToken });
    const ok = await env.request('POST', `/api/tickets/${t}/checkin`, { token: env.adminToken });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.passenger_name, 'Budi');
    assert.ok(ok.body.data.origin && ok.body.data.destination && ok.body.data.departure_at);
    const again = await env.request('POST', `/api/tickets/${t}/checkin`, { token: env.adminToken });
    assert.equal(again.status, 409);
    assert.match(again.body.message, /sudah check-in/);
    assert.equal((await env.request('GET', `/api/tickets/${t}`)).body.data.checked_in, true);

    // tiket sudah dipakai: booking tak bisa dibatalkan
    assert.equal((await env.request('POST', `/api/bookings/${code}/cancel`, { token: env.customerToken })).status, 409);

    // hari lain: ditolak
    const later = await firstSchedule('&date=2030-01-05');
    const other = (await book(later.id, [{ name: 'Ani', category: 'anak' }])).body.data;
    await env.request('POST', `/api/bookings/${other.code}/pay`, { token: env.customerToken });
    const wrongDay = await env.request('POST', `/api/tickets/${other.tickets[0].code}/checkin`, { token: env.adminToken });
    assert.equal(wrongDay.status, 409);
    assert.match(wrongDay.body.message, /hari keberangkatan/);

    assert.equal((await env.request('POST', '/api/tickets/TK-TIDAKADA/checkin', { token: env.adminToken })).status, 404);
  });

  it('tidak bisa memesan jadwal closed atau yang sudah berangkat', async () => {
    const s = await firstSchedule();
    const boats = (await env.request('GET', '/api/boats', { token: env.adminToken })).body.data;
    await env.request('PUT', `/api/schedules/${s.id}`, { token: env.adminToken, body: { boat_id: s.boat.id, departure_at: s.departure_at, status: 'closed' } });
    assert.equal((await book(s.id, [{ name: 'Budi', category: 'dewasa' }])).status, 409);

    const routes = (await env.request('GET', '/api/routes')).body.data;
    const past = await env.request('POST', '/api/schedules', { token: env.adminToken, body: { route_id: routes[0].id, boat_id: boats[0].id, departure_at: '2029-12-31T00:00:00.000Z' } });
    assert.equal((await book(past.body.data.id, [{ name: 'Budi', category: 'dewasa' }])).status, 409);
  });

  it('jadwal yang sudah punya booking tidak bisa dihapus; kapasitas tidak bisa di bawah kursi terisi', async () => {
    const s = await firstSchedule();
    await book(s.id, [{ name: 'A1', category: 'dewasa' }, { name: 'A2', category: 'dewasa' }, { name: 'A3', category: 'dewasa' }]);
    assert.equal((await env.request('DELETE', `/api/schedules/${s.id}`, { token: env.adminToken })).status, 409);
    const low = await env.request('PUT', `/api/schedules/${s.id}`, { token: env.adminToken, body: { boat_id: s.boat.id, departure_at: s.departure_at, capacity: 2 } });
    assert.equal(low.status, 409);
  });
});
