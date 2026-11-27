import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { setup } from './helpers.js';

describe('admin', () => {
  let env;
  before(async () => {
    env = await setup();
    const first = (await env.request('GET', '/api/schedules?limit=1&date=2030-01-01')).body.data.items[0];
    const mk = async (passengers, pay) => {
      const b = (await env.request('POST', '/api/bookings', { token: env.customerToken, body: { schedule_id: first.id, passengers } })).body.data;
      if (pay) await env.request('POST', `/api/bookings/${b.code}/pay`, { token: env.customerToken });
      return b;
    };
    env.paid = await mk([{ name: 'Budi Santoso', category: 'dewasa' }, { name: 'Ani', category: 'anak' }], true);
    env.pending = await mk([{ name: 'Citra', category: 'dewasa' }], false);
    env.cancelled = await mk([{ name: 'Dodi', category: 'dewasa' }], false);
    await env.request('POST', `/api/bookings/${env.cancelled.code}/cancel`, { token: env.customerToken });
    await env.request('POST', `/api/tickets/${env.paid.tickets[0].code}/checkin`, { token: env.adminToken });
    env.first = first;
  });
  after(() => env.close());

  it('semua endpoint admin menolak customer (403) dan tamu (401)', async () => {
    for (const path of ['/api/admin/stats', '/api/admin/bookings', '/api/admin/users']) {
      assert.equal((await env.request('GET', path, { token: env.customerToken })).status, 403, path);
      assert.equal((await env.request('GET', path)).status, 401, path);
    }
  });

  it('stats: angka konsisten dengan data', async () => {
    const { data } = (await env.request('GET', '/api/admin/stats', { token: env.adminToken })).body;
    const expectedRevenue = env.first.fares.dewasa + env.first.fares.anak;
    assert.equal(data.totals.revenue, expectedRevenue);
    assert.equal(data.totals.bookings, 3);
    assert.equal(data.totals.tickets_sold, 2);
    assert.equal(data.totals.customers, 1);
    assert.equal(data.totals.checked_in_today, 1);
    assert.ok(data.totals.upcoming_schedules > 0 && data.totals.routes === 8 && data.totals.boats === 4);
    assert.deepEqual(data.bookings_by_status, { paid: 1, pending: 1, cancelled: 1 });

    assert.equal(data.revenue_by_day.length, 7);
    assert.equal(data.revenue_by_day[6].date, '2030-01-01');
    assert.equal(data.revenue_by_day[6].total, expectedRevenue);
    assert.equal(data.revenue_by_day[0].date, '2029-12-26');
    assert.equal(data.revenue_by_day[0].total, 0);

    assert.ok(data.today_departures.length >= 1);
    const d = data.today_departures.find((x) => x.id === env.first.id);
    assert.deepEqual(Object.keys(d).sort(), ['boat', 'booked', 'capacity', 'departure_at', 'destination', 'id', 'origin']);
    assert.equal(data.top_routes.length, 1);
    assert.equal(data.top_routes[0].tickets, 2);
    assert.equal(data.top_routes[0].revenue, expectedRevenue);
  });

  it('daftar booking admin: filter status, pencarian (kode/nama penumpang/email), paginasi, tanpa tiket', async () => {
    const all = await env.request('GET', '/api/admin/bookings?limit=2', { token: env.adminToken });
    assert.equal(all.body.data.pagination.total, 3);
    assert.equal(all.body.data.items.length, 2);
    assert.equal(all.body.data.items[0].tickets, undefined);
    assert.equal(all.body.data.items[0].customer.email, 'customer@tobatix.test');
    assert.ok(all.body.data.items[0].schedule.origin);

    const paid = await env.request('GET', '/api/admin/bookings?status=paid', { token: env.adminToken });
    assert.deepEqual(paid.body.data.items.map((b) => b.code), [env.paid.code]);

    const byCode = await env.request('GET', `/api/admin/bookings?q=${env.pending.code.slice(3, 7)}`, { token: env.adminToken });
    assert.deepEqual(byCode.body.data.items.map((b) => b.code), [env.pending.code]);
    const byPassenger = await env.request('GET', '/api/admin/bookings?q=budi', { token: env.adminToken });
    assert.deepEqual(byPassenger.body.data.items.map((b) => b.code), [env.paid.code]);
    const byEmail = await env.request('GET', '/api/admin/bookings?q=customer@', { token: env.adminToken });
    assert.equal(byEmail.body.data.pagination.total, 3);
    const wildcard = await env.request('GET', '/api/admin/bookings?q=%25', { token: env.adminToken });
    assert.equal(wildcard.body.data.pagination.total, 0, '% diperlakukan sebagai teks biasa');
    assert.equal((await env.request('GET', '/api/admin/bookings?status=aneh', { token: env.adminToken })).status, 422);
  });

  it('daftar user: jumlah booking dan total belanja (hanya lunas), filter role & cari', async () => {
    const all = await env.request('GET', '/api/admin/users', { token: env.adminToken });
    assert.equal(all.body.data.pagination.total, 2);
    const cust = all.body.data.items.find((u) => u.email === 'customer@tobatix.test');
    assert.equal(cust.bookings, 3);
    assert.equal(cust.spent, env.first.fares.dewasa + env.first.fares.anak);
    assert.equal(cust.password_hash, undefined);
    const admins = await env.request('GET', '/api/admin/users?role=admin', { token: env.adminToken });
    assert.deepEqual(admins.body.data.items.map((u) => u.role), ['admin']);
    const q = await env.request('GET', '/api/admin/users?q=demo', { token: env.adminToken });
    assert.equal(q.body.data.items.length, 1);
  });
});
