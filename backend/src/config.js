import fs from 'node:fs';

/** Membaca file .env sederhana (tanpa dependency). Variabel yang sudah ada di environment tidak ditimpa. */
function loadDotEnv(fileUrl) {
  let text;
  try {
    text = fs.readFileSync(fileUrl, 'utf8');
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Memuat konfigurasi dari environment. Melempar error jika konfigurasi production tidak aman. */
export function loadConfig(env = process.env) {
  if (env === process.env) loadDotEnv(new URL('../.env', import.meta.url));

  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  let jwtSecret = env.JWT_SECRET || '';
  if (isProd && jwtSecret.length < 16) {
    throw new Error('JWT_SECRET wajib diisi (minimal 16 karakter) saat NODE_ENV=production');
  }
  if (!jwtSecret) jwtSecret = 'dev-only-secret-ganti-di-production';

  const dbUrl = env.TURSO_DATABASE_URL || env.DATABASE_URL || 'file:./data/tobatix.db';

  return {
    nodeEnv,
    isProd,
    port: toInt(env.PORT, 3000),
    jwtSecret,
    jwtTtlSec: 7 * 24 * 60 * 60,
    // Hilangkan "/" di akhir agar cocok dengan header Origin peramban.
    corsOrigins: (env.CORS_ORIGIN || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    dbUrl,
    dbToken: env.TURSO_AUTH_TOKEN || undefined,
    bookingTtlMin: toInt(env.BOOKING_TTL_MIN, 15),
    rateLimit: { max: toInt(env.RATE_LIMIT_MAX, 60), windowMs: 15 * 60 * 1000 },
    seed: {
      adminEmail: (env.SEED_ADMIN_EMAIL || 'admin@tobatix.test').toLowerCase(),
      adminPassword: env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'admin12345'),
      customerEmail: (env.SEED_CUSTOMER_EMAIL || 'customer@tobatix.test').toLowerCase(),
      customerPassword: env.SEED_CUSTOMER_PASSWORD || (isProd ? '' : 'customer12345'),
    },
  };
}
