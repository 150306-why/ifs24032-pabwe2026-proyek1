import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { setup } from './helpers.js';

describe('katalog & CRUD admin', () => {
  let env;
  before(async () => { env = await setup(); });
  after(() => env.close());
  const admin = () => env.adminToken;

  it('ports & routes publik, boats admin-only', async () => {
    const ports = await env.request('GET', '/api/ports');
    assert.equal(ports.status, 200);
    assert.ok(ports.body.data.length >= 5);
    const routes = await env.request('GET', '/api/routes');
    const r = routes.body.data[0];
    assert.ok(r.origin.name && r.destination.name && r.fares.dewasa > 0 && r.duration_min > 0);
    assert.equal((await env.request('GET', '/api/boats')).status, 401);
    assert.equal((await env.request('GET', '/api/boats', { token: env.customerToken })).status, 403);
    assert.equal((await env.request('GET', '/api/boats', { token: admin() })).status, 200);
  });

  it('jadwal publik: bentuk data, filter asal/tujuan/tanggal (WIB), paginasi', async () => {
    const ports = (await env.request('GET', '/api/ports')).body.data;
    const id = (n) => ports.find((p) => p.name === n).id;
    const list = await env.request('GET', `/api/schedules?origin=${id('Ajibata')}&destination=${id('Tomok')}&limit=3`);
    assert.equal(list.status, 200);
    const { items, pagination } = list.body.data;
    assert.equal(items.length, 3);
    assert.equal(pagination.limit, 3);
    assert.equal(pagination.total, 14 * 4); // 14 hari x 4 keberangkatan
    const s = items[0];
    assert.equal(s.route.origin.name, 'Ajibata');
    assert.equal(s.seats_left, s.capacity);
    assert.deepEqual(Object.keys(s.fares), ['dewasa', 'anak']);
    assert.ok(items[0].departure_at < items[1].departure_at, 'urut keberangkatan terdekat');

    // 2030-01-02 WIB: 4 keberangkatan Ajibata→Tomok
    const day = await env.request('GET', `/api/schedules?origin=${id('Ajibata')}&destination=${id('Tomok')}&date=2030-01-02`);
    assert.equal(day.body.data.items.length, 4);
    assert.ok(day.body.data.items.every((x) => x.departure_at.startsWith('2030-01-02') || x.departure_at.startsWith('2030-01-01T1')));

    const page2 = await env.request('GET', `/api/schedules?page=2&limit=5`);
    assert.equal(page2.body.data.pagination.page, 2);
    assert.equal(page2.body.data.items.length, 5);

    assert.equal((await env.request('GET', '/api/schedules?date=02-01-2030')).status, 422);
  });

  it('jadwal yang sudah lewat tidak muncul di daftar publik', async () => {
    const all = await env.request('GET', '/api/schedules?limit=100&date=2030-01-01');
    // sekarang 07:00 WIB; keberangkatan 08:00 dst masih ada, tidak ada yang < 07:00
    assert.ok(all.body.data.items.every((s) => s.departure_at > '2030-01-01T00:00:00.000Z'));
  });

  it('detail jadwal & 404', async () => {
    const first = (await env.request('GET', '/api/schedules?limit=1')).body.data.items[0];
    const d = await env.request('GET', `/api/schedules/${first.id}`);
    assert.equal(d.body.data.id, first.id);
    assert.equal((await env.request('GET', '/api/schedules/99999')).status, 404);
    assert.equal((await env.request('GET', '/api/schedules/abc')).status, 404);
  });

  it('CRUD pelabuhan + duplikat 409 + tidak bisa hapus yang dipakai rute', async () => {
    const created = await env.request('POST', '/api/ports', { token: admin(), body: { name: 'Balige' } });
    assert.equal(created.status, 201);
    const dup = await env.request('POST', '/api/ports', { token: admin(), body: { name: 'Balige' } });
    assert.equal(dup.status, 409);
    const upd = await env.request('PUT', `/api/ports/${created.body.data.id}`, { token: admin(), body: { name: 'Balige Kota' } });
    assert.equal(upd.body.data.name, 'Balige Kota');
    assert.equal((await env.request('POST', '/api/ports', { body: { name: 'X' } })).status, 401);
    assert.equal((await env.request('POST', '/api/ports', { token: env.customerToken, body: { name: 'X' } })).status, 403);

    const ajibata = (await env.request('GET', '/api/ports')).body.data.find((p) => p.name === 'Ajibata');
    assert.equal((await env.request('DELETE', `/api/ports/${ajibata.id}`, { token: admin() })).status, 409);
    assert.equal((await env.request('DELETE', `/api/ports/${created.body.data.id}`, { token: admin() })).status, 200);
  });

  it('CRUD kapal + validasi', async () => {
    const bad = await env.request('POST', '/api/boats', { token: admin(), body: { name: 'K', type: 'rakit', capacity: 0 } });
    assert.equal(bad.status, 422);
    assert.deepEqual(Object.keys(bad.body.errors).sort(), ['capacity', 'type']);
    const ok = await env.request('POST', '/api/boats', { token: admin(), body: { name: 'KM Baru', type: 'speedboat', capacity: 12 } });
    assert.equal(ok.status, 201);
    const upd = await env.request('PUT', `/api/boats/${ok.body.data.id}`, { token: admin(), body: { name: 'KM Baru 2', type: 'wisata', capacity: 15 } });
    assert.equal(upd.body.data.capacity, 15);
    assert.equal((await env.request('DELETE', `/api/boats/${ok.body.data.id}`, { token: admin() })).status, 200);
  });

  it('CRUD rute + tarif, duplikat 409, asal=tujuan 422', async () => {
    const ports = (await env.request('GET', '/api/ports')).body.data;
    const [a, b] = [ports.find((p) => p.name === 'Muara').id, ports.find((p) => p.name === 'Tomok').id];
    const body = { origin_port_id: a, destination_port_id: b, duration_min: 45, fares: { dewasa: 30000, anak: 18000 } };
    const created = await env.request('POST', '/api/routes', { token: admin(), body });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.fares.anak, 18000);
    assert.equal(created.body.data.origin.name, 'Muara');
    assert.equal((await env.request('POST', '/api/routes', { token: admin(), body })).status, 409);
    assert.equal((await env.request('POST', '/api/routes', { token: admin(), body: { ...body, destination_port_id: a } })).status, 422);
    assert.equal((await env.request('POST', '/api/routes', { token: admin(), body: { ...body, fares: { dewasa: 1 } } })).status, 422);
    const upd = await env.request('PUT', `/api/routes/${created.body.data.id}`, { token: admin(), body: { ...body, fares: { dewasa: 31000, anak: 19000 } } });
    assert.equal(upd.body.data.fares.dewasa, 31000);
    assert.equal((await env.request('DELETE', `/api/routes/${created.body.data.id}`, { token: admin() })).status, 200);
  });

  it('CRUD jadwal: kapasitas default = kapasitas kapal, tidak boleh melebihi, admin list termasuk semua status', async () => {
    const routes = (await env.request('GET', '/api/routes')).body.data;
    const boats = (await env.request('GET', '/api/boats', { token: admin() })).body.data;
    const boat = boats.find((x) => x.name === 'KM Danau Express');
    const body = { route_id: routes[0].id, boat_id: boat.id, departure_at: '2030-02-01T03:00:00.000Z' };
    const created = await env.request('POST', '/api/schedules', { token: admin(), body });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.capacity, boat.capacity);
    assert.equal((await env.request('POST', '/api/schedules', { token: admin(), body: { ...body, capacity: boat.capacity + 1 } })).status, 422);
    assert.equal((await env.request('POST', '/api/schedules', { token: admin(), body: { ...body, route_id: 9999 } })).status, 422);

    const upd = await env.request('PUT', `/api/schedules/${created.body.data.id}`, { token: admin(), body: { boat_id: boat.id, departure_at: '2030-02-01T04:00:00.000Z', capacity: 10, status: 'closed' } });
    assert.equal(upd.body.data.status, 'closed');
    assert.equal(upd.body.data.capacity, 10);

    const adminList = await env.request('GET', '/api/schedules/admin/list?limit=5', { token: admin() });
    assert.equal(adminList.status, 200);
    assert.ok(adminList.body.data.pagination.total > 50);
    assert.ok(adminList.body.data.items[0].departure_at >= adminList.body.data.items[1].departure_at, 'terbaru dulu');
    assert.equal((await env.request('GET', '/api/schedules/admin/list', { token: env.customerToken })).status, 403);

    // jadwal closed tidak tampil di publik
    const pub = await env.request('GET', '/api/schedules?date=2030-02-01');
    assert.equal(pub.body.data.items.length, 0);

    assert.equal((await env.request('DELETE', `/api/schedules/${created.body.data.id}`, { token: admin() })).status, 200);
  });
});
