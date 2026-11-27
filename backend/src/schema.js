/** Skema database (dialek SQLite/libSQL). Aman dijalankan berulang (IF NOT EXISTS). */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'customer')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS boats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('ferry', 'speedboat', 'wisata')),
  capacity INTEGER NOT NULL CHECK (capacity > 0)
);

CREATE TABLE IF NOT EXISTS routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  origin_port_id INTEGER NOT NULL REFERENCES ports(id),
  destination_port_id INTEGER NOT NULL REFERENCES ports(id),
  duration_min INTEGER NOT NULL CHECK (duration_min > 0),
  UNIQUE (origin_port_id, destination_port_id),
  CHECK (origin_port_id <> destination_port_id)
);

CREATE TABLE IF NOT EXISTS fares (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route_id INTEGER NOT NULL REFERENCES routes(id),
  category TEXT NOT NULL CHECK (category IN ('dewasa', 'anak')),
  price INTEGER NOT NULL CHECK (price >= 0),
  UNIQUE (route_id, category)
);

CREATE TABLE IF NOT EXISTS schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route_id INTEGER NOT NULL REFERENCES routes(id),
  boat_id INTEGER NOT NULL REFERENCES boats(id),
  departure_at TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  booked INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'cancelled')),
  CHECK (booked >= 0 AND booked <= capacity)
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  schedule_id INTEGER NOT NULL REFERENCES schedules(id),
  total INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'cancelled')),
  created_at TEXT NOT NULL,
  expires_at TEXT,
  paid_at TEXT,
  cancelled_at TEXT
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  passenger_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('dewasa', 'anak')),
  price INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  checked_in_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_schedules_departure ON schedules (departure_at);
CREATE INDEX IF NOT EXISTS idx_schedules_route ON schedules (route_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_schedule ON bookings (schedule_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_tickets_booking ON tickets (booking_id);
`;

/** Membuat tabel bila belum ada (aman dijalankan setiap server menyala). */
export async function migrate(db) {
  await db.exec(SCHEMA);
}
