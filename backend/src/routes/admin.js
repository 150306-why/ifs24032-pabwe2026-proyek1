import { BOOKING_SELECT, attachTickets } from '../serializers.js';
import { expireStale } from '../services/expiry.js';
import { DAY_MS, startOfWibDay, wibDate } from '../time.js';
import { likePattern, pagination, parsePaging, rules, validate } from '../validate.js';

export function adminRoutes(r, { db, now, guards }) {
  const { auth, admin } = guards;

  r.get('/admin/stats', auth, admin, async () => {
    const nowDate = now();
    const nowIso = nowDate.toISOString();
    await expireStale(db, nowIso);

    const today = wibDate(nowDate);
    const todayStart = startOfWibDay(today);
    const todayEnd = new Date(todayStart.getTime() + DAY_MS);

    const days = Array.from({ length: 7 }, (_, i) => wibDate(new Date(todayStart.getTime() - (6 - i) * DAY_MS)));
    const weekStart = startOfWibDay(days[0]).toISOString();

    const [counts, byStatus, paidRecent, topRoutes, todayDepartures] = await Promise.all([
      db.get(
        `SELECT
           (SELECT COALESCE(SUM(total), 0) FROM bookings WHERE status = 'paid') AS revenue,
           (SELECT COUNT(*) FROM bookings) AS bookings,
           (SELECT COUNT(*) FROM tickets tk JOIN bookings b ON b.id = tk.booking_id WHERE b.status = 'paid') AS tickets_sold,
           (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers,
           (SELECT COUNT(*) FROM tickets WHERE checked_in_at >= ? AND checked_in_at < ?) AS checked_in_today,
           (SELECT COUNT(*) FROM schedules WHERE status = 'open' AND departure_at > ?) AS upcoming_schedules,
           (SELECT COUNT(*) FROM routes) AS routes,
           (SELECT COUNT(*) FROM boats) AS boats`,
        [todayStart.toISOString(), todayEnd.toISOString(), nowIso],
      ),
      db.all('SELECT status, COUNT(*) AS n FROM bookings GROUP BY status'),
      db.all(`SELECT total, created_at FROM bookings WHERE status = 'paid' AND created_at >= ?`, [weekStart]),
      db.all(
        `SELECT po.name AS origin, pd.name AS destination, COUNT(tk.id) AS tickets, COALESCE(SUM(tk.price), 0) AS revenue
         FROM tickets tk
         JOIN bookings bk ON bk.id = tk.booking_id AND bk.status = 'paid'
         JOIN schedules s ON s.id = bk.schedule_id
         JOIN routes r ON r.id = s.route_id
         JOIN ports po ON po.id = r.origin_port_id
         JOIN ports pd ON pd.id = r.destination_port_id
         GROUP BY r.id ORDER BY tickets DESC, revenue DESC LIMIT 5`,
      ),
      db.all(
        `SELECT s.id, s.departure_at, s.booked, s.capacity, po.name AS origin, pd.name AS destination, bo.name AS boat
         FROM schedules s
         JOIN routes r ON r.id = s.route_id
         JOIN ports po ON po.id = r.origin_port_id
         JOIN ports pd ON pd.id = r.destination_port_id
         JOIN boats bo ON bo.id = s.boat_id
         WHERE s.status <> 'cancelled' AND s.departure_at >= ? AND s.departure_at < ?
         ORDER BY s.departure_at`,
        [todayStart.toISOString(), todayEnd.toISOString()],
      ),
    ]);

    const perDay = Object.fromEntries(days.map((d) => [d, 0]));
    for (const b of paidRecent) {
      const d = wibDate(b.created_at);
      if (d in perDay) perDay[d] += b.total;
    }
    const status = { paid: 0, pending: 0, cancelled: 0 };
    for (const row of byStatus) status[row.status] = row.n;

    const { revenue, bookings, tickets_sold, customers, checked_in_today, upcoming_schedules, routes, boats } = counts;
    return {
      data: {
        totals: { revenue, bookings, tickets_sold, customers, checked_in_today, upcoming_schedules, routes, boats },
        bookings_by_status: status,
        revenue_by_day: days.map((date) => ({ date, total: perDay[date] })),
        today_departures: todayDepartures,
        top_routes: topRoutes,
      },
    };
  });

  r.get('/admin/bookings', auth, admin, async ({ query }) => {
    const filters = validate(query, {
      status: rules.optional(rules.oneOf(['pending', 'paid', 'cancelled'], 'Status')),
      q: rules.optional(rules.string({ max: 100, label: 'Kata kunci' })),
    });
    await expireStale(db, now().toISOString());
    const { page, limit, offset } = parsePaging(query);

    const where = [];
    const args = [];
    if (filters.status) { where.push('bk.status = ?'); args.push(filters.status); }
    if (filters.q) {
      const like = likePattern(filters.q);
      where.push(`(bk.code LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM tickets tk WHERE tk.booking_id = bk.id AND tk.passenger_name LIKE ? ESCAPE '\\'))`);
      args.push(like, like, like, like);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (await db.get(`SELECT COUNT(*) AS n FROM bookings bk JOIN users u ON u.id = bk.user_id ${clause}`, args)).n;
    const rows = await db.all(`${BOOKING_SELECT} ${clause} ORDER BY bk.created_at DESC, bk.id DESC LIMIT ? OFFSET ?`, [...args, limit, offset]);
    const items = (await attachTickets(db, rows, { withCustomer: true })).map(({ tickets: _tickets, ...rest }) => rest);
    return { data: { items, pagination: pagination(page, limit, total) } };
  });

  r.get('/admin/users', auth, admin, async ({ query }) => {
    const filters = validate(query, {
      role: rules.optional(rules.oneOf(['admin', 'customer'], 'Role')),
      q: rules.optional(rules.string({ max: 100, label: 'Kata kunci' })),
    });
    const { page, limit, offset } = parsePaging(query);

    const where = [];
    const args = [];
    if (filters.role) { where.push('u.role = ?'); args.push(filters.role); }
    if (filters.q) {
      const like = likePattern(filters.q);
      where.push(`(u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')`);
      args.push(like, like);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (await db.get(`SELECT COUNT(*) AS n FROM users u ${clause}`, args)).n;
    const items = await db.all(
      `SELECT u.id, u.name, u.email, u.role, u.created_at,
              (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS bookings,
              (SELECT COALESCE(SUM(b.total), 0) FROM bookings b WHERE b.user_id = u.id AND b.status = 'paid') AS spent
       FROM users u ${clause} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`,
      [...args, limit, offset],
    );
    return { data: { items, pagination: pagination(page, limit, total) } };
  });
}
