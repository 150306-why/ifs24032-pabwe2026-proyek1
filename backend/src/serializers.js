/** Query dan bentuk respons yang dipakai bersama oleh beberapa route. */

export const SCHEDULE_SELECT = `
  SELECT s.id, s.departure_at, s.status, s.capacity, s.booked, s.route_id, s.boat_id,
         r.duration_min, r.origin_port_id, r.destination_port_id,
         po.name AS origin_name, pd.name AS destination_name,
         b.name AS boat_name, b.type AS boat_type,
         (SELECT price FROM fares WHERE route_id = r.id AND category = 'dewasa') AS fare_dewasa,
         (SELECT price FROM fares WHERE route_id = r.id AND category = 'anak') AS fare_anak
  FROM schedules s
  JOIN routes r ON r.id = s.route_id
  JOIN ports po ON po.id = r.origin_port_id
  JOIN ports pd ON pd.id = r.destination_port_id
  JOIN boats b ON b.id = s.boat_id`;

export const scheduleDto = (row) => ({
  id: row.id,
  departure_at: row.departure_at,
  status: row.status,
  capacity: row.capacity,
  booked: row.booked,
  seats_left: Math.max(0, row.capacity - row.booked),
  duration_min: row.duration_min,
  boat: { id: row.boat_id, name: row.boat_name, type: row.boat_type },
  route: {
    id: row.route_id,
    origin: { id: row.origin_port_id, name: row.origin_name },
    destination: { id: row.destination_port_id, name: row.destination_name },
  },
  fares: { dewasa: row.fare_dewasa ?? 0, anak: row.fare_anak ?? 0 },
});

export const ROUTE_SELECT = `
  SELECT r.id, r.duration_min, r.origin_port_id, r.destination_port_id,
         po.name AS origin_name, pd.name AS destination_name,
         (SELECT price FROM fares WHERE route_id = r.id AND category = 'dewasa') AS fare_dewasa,
         (SELECT price FROM fares WHERE route_id = r.id AND category = 'anak') AS fare_anak
  FROM routes r
  JOIN ports po ON po.id = r.origin_port_id
  JOIN ports pd ON pd.id = r.destination_port_id`;

export const routeDto = (row) => ({
  id: row.id,
  origin: { id: row.origin_port_id, name: row.origin_name },
  destination: { id: row.destination_port_id, name: row.destination_name },
  duration_min: row.duration_min,
  fares: { dewasa: row.fare_dewasa ?? 0, anak: row.fare_anak ?? 0 },
});

export const BOOKING_SELECT = `
  SELECT bk.id, bk.code, bk.status, bk.total, bk.created_at, bk.expires_at, bk.user_id, bk.schedule_id,
         s.departure_at, po.name AS origin, pd.name AS destination, bo.name AS boat_name,
         u.name AS customer_name, u.email AS customer_email,
         (SELECT COUNT(*) FROM tickets tk WHERE tk.booking_id = bk.id) AS passenger_count
  FROM bookings bk
  JOIN schedules s ON s.id = bk.schedule_id
  JOIN routes r ON r.id = s.route_id
  JOIN ports po ON po.id = r.origin_port_id
  JOIN ports pd ON pd.id = r.destination_port_id
  JOIN boats bo ON bo.id = s.boat_id
  JOIN users u ON u.id = bk.user_id`;

export const ticketDto = (t) => ({
  passenger_name: t.passenger_name,
  category: t.category,
  price: t.price,
  code: t.code,
  checked_in_at: t.checked_in_at,
});

export function bookingDto(row, tickets, { withCustomer = false } = {}) {
  const dto = {
    code: row.code,
    status: row.status,
    total: row.total,
    created_at: row.created_at,
    expires_at: row.status === 'pending' ? row.expires_at : null,
    passenger_count: row.passenger_count,
    schedule: {
      id: row.schedule_id,
      departure_at: row.departure_at,
      origin: row.origin,
      destination: row.destination,
      boat_name: row.boat_name,
    },
  };
  if (tickets) dto.tickets = tickets.map(ticketDto);
  if (withCustomer) dto.customer = { name: row.customer_name, email: row.customer_email };
  return dto;
}

/** Memuat tiket untuk banyak booking sekaligus lalu menyusun DTO. */
export async function attachTickets(db, rows, options) {
  if (rows.length === 0) return [];
  const marks = rows.map(() => '?').join(',');
  const tickets = await db.all(
    `SELECT booking_id, passenger_name, category, price, code, checked_in_at FROM tickets WHERE booking_id IN (${marks}) ORDER BY id`,
    rows.map((r) => r.id),
  );
  return rows.map((row) => bookingDto(row, tickets.filter((t) => t.booking_id === row.id), options));
}
