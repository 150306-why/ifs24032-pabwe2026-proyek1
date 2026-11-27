import { createGuards } from './guards.js';
import { createHandler, createRouter, rateLimit } from './http.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { bookingRoutes } from './routes/bookings.js';
import { catalogRoutes } from './routes/catalog.js';

/**
 * Merakit seluruh API menjadi satu handler (req, res).
 * `now` dapat diganti saat test untuk mengendalikan waktu.
 */
export function createApp({ db, config, now = () => new Date(), logger = console }) {
  const router = createRouter();
  const guards = createGuards({ db, config, now });
  const limiter = rateLimit(config.rateLimit);
  const deps = { db, config, now, guards, limiter };

  router.get('/health', async () => {
    await db.get('SELECT 1 AS ok');
    return { data: { status: 'ok', time: now().toISOString() } };
  });

  authRoutes(router, deps);
  catalogRoutes(router, deps);
  bookingRoutes(router, deps);
  adminRoutes(router, deps);

  return createHandler({ router, config, logger });
}
