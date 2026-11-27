import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createTestDb, setup } from './helpers.js';

describe('auth', () => {
  let env;
  before(async () => { env = await setup(); });
  after(() => env.close());

  it('register membuat akun customer dan langsung mengembalikan token', async () => {
    const res = await env.request('POST', '/api/auth/register', { body: { name: 'Yuyu', email: 'Yuyu150576@Gmail.com', password: 'rahasia123' } });
    assert.equal(res.status, 201);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.role, 'customer');
    assert.equal(res.body.data.user.email, 'yuyu150576@gmail.com');
    assert.equal(res.body.data.user.password_hash, undefined);
  });

  it('login berhasil setelah logout (login ulang) dan email tidak peka huruf besar', async () => {
    const res = await env.request('POST', '/api/auth/login', { body: { email: 'YUYU150576@gmail.com', password: 'rahasia123' } });
    assert.equal(res.status, 200);
    const me = await env.request('GET', '/api/auth/me', { token: res.body.data.token });
    assert.equal(me.body.data.name, 'Yuyu');
  });

  it('email duplikat ditolak 409 dengan errors.email', async () => {
    const res = await env.request('POST', '/api/auth/register', { body: { name: 'Lain', email: 'yuyu150576@gmail.com', password: 'rahasia123' } });
    assert.equal(res.status, 409);
    assert.equal(res.body.errors.email, 'Email sudah terdaftar');
  });

  it('password salah atau email tak dikenal = 401 dengan pesan sama', async () => {
    const a = await env.request('POST', '/api/auth/login', { body: { email: 'yuyu150576@gmail.com', password: 'salahsalah' } });
    const b = await env.request('POST', '/api/auth/login', { body: { email: 'tidakada@x.com', password: 'apasaja123' } });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.message, 'Email atau password salah');
    assert.equal(b.body.message, a.body.message);
  });

  it('validasi register: 422 dengan errors per field', async () => {
    const res = await env.request('POST', '/api/auth/register', { body: { name: 'A', email: 'bukan-email', password: 'pendek' } });
    assert.equal(res.status, 422);
    assert.deepEqual(Object.keys(res.body.errors).sort(), ['email', 'name', 'password']);
  });

  it('JSON rusak = 400', async () => {
    const res = await env.request('POST', '/api/auth/login', { raw: '{rusak' });
    assert.equal(res.status, 400);
  });

  it('endpoint terproteksi: tanpa token 401, token palsu 401', async () => {
    assert.equal((await env.request('GET', '/api/auth/me')).status, 401);
    assert.equal((await env.request('GET', '/api/auth/me', { token: 'a.b.c' })).status, 401);
  });

  it('token kedaluwarsa ditolak', async () => {
    const token = await env.login('customer@tobatix.test', 'customer12345');
    env.advance(8 * 24 * 3600 * 1000);
    assert.equal((await env.request('GET', '/api/auth/me', { token })).status, 401);
    env.advance(-8 * 24 * 3600 * 1000);
  });

  it('ubah profil dan ganti password; password lama salah = 422 (bukan 401)', async () => {
    const token = await env.login('yuyu150576@gmail.com', 'rahasia123');
    const prof = await env.request('PUT', '/api/auth/profile', { token, body: { name: 'Yuyu Baru' } });
    assert.equal(prof.body.data.name, 'Yuyu Baru');

    const bad = await env.request('PUT', '/api/auth/password', { token, body: { current_password: 'salah-banget', new_password: 'passwordBaru1' } });
    assert.equal(bad.status, 422);
    assert.ok(bad.body.errors.current_password);

    const ok = await env.request('PUT', '/api/auth/password', { token, body: { current_password: 'rahasia123', new_password: 'passwordBaru1' } });
    assert.equal(ok.status, 200);
    assert.equal((await env.request('POST', '/api/auth/login', { body: { email: 'yuyu150576@gmail.com', password: 'rahasia123' } })).status, 401);
    assert.equal((await env.request('POST', '/api/auth/login', { body: { email: 'yuyu150576@gmail.com', password: 'passwordBaru1' } })).status, 200);
  });

  it('akun TIDAK hilang saat server restart di atas database yang sama (bug aslinya)', async () => {
    const db = createTestDb();
    const first = await setup({ db });
    await first.request('POST', '/api/auth/register', { body: { name: 'Yuyu', email: 'yuyu@x.com', password: 'rahasia123' } });
    await first.close();

    const second = await setup({ db }); // "restart": bootstrap berjalan lagi di DB yang sama
    const res = await second.request('POST', '/api/auth/login', { body: { email: 'yuyu@x.com', password: 'rahasia123' } });
    assert.equal(res.status, 200);
    const users = await db.get('SELECT COUNT(*) AS n FROM users');
    assert.equal(users.n, 3, 'admin + customer demo + yuyu, tidak digandakan/di-reset');
    await second.close();
  });

  it('rate limit /auth menolak 429 setelah melewati batas', async () => {
    const limited = await setup({ env: { RATE_LIMIT_MAX: '3' } });
    const codes = [];
    for (let i = 0; i < 5; i += 1) {
      codes.push((await limited.request('POST', '/api/auth/login', { body: { email: 'a@b.com', password: 'xxxxxxxx' } })).status);
    }
    // setup() sudah memakai 2 login, jadi batas 3 terlewati cepat
    assert.ok(codes.includes(429));
    await limited.close();
  });

  it('CORS: hanya origin yang diizinkan, trailing slash diabaikan', async () => {
    const strict = await setup({ env: { CORS_ORIGIN: 'https://app.vercel.app/' } });
    const ok = await strict.request('GET', '/api/health', { headers: { Origin: 'https://app.vercel.app' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://app.vercel.app');
    const bad = await strict.request('GET', '/api/health', { headers: { Origin: 'https://evil.example' } });
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
    const pre = await strict.request('OPTIONS', '/api/auth/login', { headers: { Origin: 'https://app.vercel.app' } });
    assert.equal(pre.status, 204);
    await strict.close();
  });

  it('health dan 404', async () => {
    assert.equal((await env.request('GET', '/api/health')).body.data.status, 'ok');
    assert.equal((await env.request('GET', '/api/tidak-ada')).status, 404);
    assert.equal((await env.request('GET', '/lain')).status, 404);
  });
});
