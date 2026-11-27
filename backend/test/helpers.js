import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { SCHEMA } from '../src/schema.js';
import { bootstrap } from '../src/seed.js';

/** Pengganti adapter libsql untuk test: SQLite bawaan Node, antarmuka sama (all/get/run/tx/exec). */
export function createTestDb() {
  const sqlite = new DatabaseSync(':memory:');
  let chain = Promise.resolve();
  const api = {
    async all(sql, args = []) {
      return sqlite.prepare(sql).all(...args).map((r) => ({ ...r }));
    },
    async get(sql, args = []) {
      const row = sqlite.prepare(sql).get(...args);
      return row ? { ...row } : undefined;
    },
    async run(sql, args = []) {
      const r = sqlite.prepare(sql).run(...args);
      return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
    },
  };
  return {
    ...api,
    async exec(sql) {
      sqlite.exec(sql);
    },
    tx(fn) {
      const run = chain.then(async () => {
        sqlite.exec('BEGIN');
        try {
          const out = await fn(api);
          sqlite.exec('COMMIT');
          return out;
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
      });
      chain = run.catch(() => {});
      return run;
    },
    close() {
      sqlite.close();
    },
    schema: SCHEMA,
  };
}

const silent = { log() {}, warn() {}, error() {} };

export const START = '2030-01-01T00:00:00.000Z'; // = 07:00 WIB, hari Selasa

/** Menyalakan aplikasi lengkap (server HTTP sungguhan, database baru, waktu terkendali). */
export async function setup({ db = createTestDb(), env = {}, startAt = START } = {}) {
  const clock = { t: Date.parse(startAt) };
  const now = () => new Date(clock.t);
  const config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'x'.repeat(32),
    SEED_ADMIN_PASSWORD: 'admin12345',
    SEED_CUSTOMER_PASSWORD: 'customer12345',
    RATE_LIMIT_MAX: '1000',
    ...env,
  });
  await bootstrap(db, config, now, silent);
  const server = http.createServer(createApp({ db, config, now, logger: silent }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, { body, token, headers = {}, raw } = {}) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
  }

  const login = async (email, password) => (await request('POST', '/api/auth/login', { body: { email, password } })).body.data.token;
  const adminToken = await login('admin@tobatix.test', 'admin12345');
  const customerToken = await login('customer@tobatix.test', 'customer12345');

  return {
    db, config, clock, request, login, adminToken, customerToken,
    advance: (ms) => { clock.t += ms; },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
