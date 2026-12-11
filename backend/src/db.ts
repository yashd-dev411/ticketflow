import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

export function migrate(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL,
      name TEXT NOT NULL,
      venue TEXT NOT NULL,
      category TEXT NOT NULL,
      date_time TEXT NOT NULL,
      ticket_price REAL NOT NULL,
      seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_events_event_code
      ON events (event_code COLLATE NOCASE);

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      event_id INTEGER NOT NULL REFERENCES events(id),
      number_of_tickets INTEGER NOT NULL CHECK (number_of_tickets > 0),
      total_price REAL NOT NULL,
      date_time TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled'))
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id);
    -- Upcoming listings and date-range searches read events by date.
    CREATE INDEX IF NOT EXISTS idx_events_date_time ON events (date_time);
    -- Seat counts sum confirmed tickets per event, so status travels in the index.
    DROP INDEX IF EXISTS idx_bookings_event;
    CREATE INDEX IF NOT EXISTS idx_bookings_event_status ON bookings (event_id, status);
  `);
}

export function rowToEvent(row: Record<string, unknown>) {
  if (!row) return undefined;
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.date_time,
    ticketPrice: row.ticket_price,
    seatsAvailable: row.seats_available,
    totalSeats: row.total_seats ?? row.seats_available,
  };
}

export function rowToBooking(row: Record<string, unknown>) {
  if (!row) return undefined;
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    numberOfTickets: row.number_of_tickets,
    totalPrice: row.total_price,
    dateTime: row.date_time,
    status: row.status,
  };
}
