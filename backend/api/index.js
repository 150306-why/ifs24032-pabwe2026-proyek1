// Entry serverless untuk Vercel. Wajib memakai Turso: filesystem Vercel bersifat sementara.
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db.js';
import { bootstrap } from '../src/seed.js';

const config = loadConfig();
const db = createDb({ url: config.dbUrl, authToken: config.dbToken });
const ready = bootstrap(db, config).catch((err) => {
  console.error('[bootstrap]', err);
  throw err;
});
const handler = createApp({ db, config });

export default async function vercelHandler(req, res) {
  await ready;
  return handler(req, res);
}
