import http from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { bootstrap } from './seed.js';
import { expireStale } from './services/expiry.js';

const config = loadConfig();
if (config.dbUrl.startsWith('file:')) {
  console.warn(
    config.isProd
      ? '[peringatan] Database berupa file lokal. Di hosting dengan disk sementara, akun dan booking akan HILANG saat restart. Gunakan Turso (TURSO_DATABASE_URL) atau disk persisten.'
      : `[db] memakai file lokal: ${config.dbUrl}`,
  );
}

const db = createDb({ url: config.dbUrl, authToken: config.dbToken });
await bootstrap(db, config);

// Server berjalan terus, jadi booking kedaluwarsa dibereskan berkala (selain dicek saat ada request).
setInterval(() => expireStale(db, new Date().toISOString()).catch((e) => console.error('[expire]', e)), 60_000).unref();

const server = http.createServer(createApp({ db, config }));
server.listen(config.port, '0.0.0.0', () => {
  console.log(`Toba Tix API berjalan di http://localhost:${config.port}/api (cek /api/health)`);
});

const shutdown = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
