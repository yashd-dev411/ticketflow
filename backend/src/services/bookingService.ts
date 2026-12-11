import type { Db } from "../db.js";
import { rowToBooking } from "../db.js";
import { HttpError } from "../errors.js";

interface EventRow {
  id: number;
  date_time: string;
  ticket_price: number;
  seats_available: number;
}

interface BookingRow extends Record<string, unknown> {
  id: number;
  user_id: number;
  event_id: number;
  number_of_tickets: number;
  total_price: number;
  date_time: string;
  status: string;
}

/**
 * Seats are counted from confirmed bookings rather than kept as a mutable
 * counter, so a cancel or an edited booking can never drift the total.
 */
function confirmedTickets(db: Db, eventId: number, excludeBookingId?: number): number {
  const row = db
    .prepare(
      "SELECT COALESCE(SUM(number_of_tickets), 0) AS total FROM bookings WHERE event_id = ? AND status = 'confirmed' AND id != ?",
    )
    .get(eventId, excludeBookingId ?? -1) as { total: number };
  return Number(row.total);
}

export function createBooking(db: Db, userId: number, body: Record<string, unknown>) {
  const eventId = Number(body.eventId);
  if (!Number.isInteger(eventId) || eventId <= 0) {
    throw new HttpError(400, "A valid eventId is required");
  }
  const numberOfTickets = Number(body.numberOfTickets);
  if (!Number.isInteger(numberOfTickets) || numberOfTickets <= 0) {
    throw new HttpError(400, "Number of tickets must be a positive whole number");
  }

  // Serialize bookings for this event so two concurrent requests can never
  // both claim the last seat (BEGIN IMMEDIATE takes the write lock up front).
  db.exec("BEGIN IMMEDIATE");
  try {
    const event = db.prepare("SELECT * FROM events WHERE id = ?").get(eventId) as
      | EventRow
      | undefined;
    if (!event) throw new HttpError(404, "Event not found");

    if (new Date(event.date_time).getTime() < Date.now()) {
      throw new HttpError(400, "This event has already taken place; bookings are closed");
    }

    const alreadyBooked = confirmedTickets(db, eventId);
    const remaining = event.seats_available - alreadyBooked;
    if (numberOfTickets > remaining) {
      throw new HttpError(
        400,
        `Not enough seats available: ${remaining} seat(s) left, ${numberOfTickets} requested`,
      );
    }

    // Snapshot the price at booking time; editing the event later must not
    // rewrite what someone already paid.
    const totalPrice = Math.round(event.ticket_price * numberOfTickets * 100) / 100;
    const result = db
      .prepare(
        `INSERT INTO bookings (user_id, event_id, number_of_tickets, total_price, status)
         VALUES (?, ?, ?, ?, 'confirmed')`,
      )
      .run(userId, eventId, numberOfTickets, totalPrice);

    db.exec("COMMIT");
    return getBooking(db, Number(result.lastInsertRowid), userId);
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // transaction may already be closed
    }
    throw err;
  }
}

const BOOKING_WITH_EVENT_QUERY = `
  SELECT b.*, e.name AS event_name, e.venue AS event_venue, e.category AS event_category,
         e.date_time AS event_date_time, e.event_code AS event_code
  FROM bookings b JOIN events e ON e.id = b.event_id`;

// The API always returns bookings with their event summary attached — the SPA
// renders the event straight off the booking, so a bare row would crash it.
function bookingWithEvent(row: BookingRow & {
  event_name: string;
  event_venue: string;
  event_category: string;
  event_date_time: string;
  event_code: string;
}) {
  return {
    ...rowToBooking(row),
    event: {
      id: row.event_id,
      eventCode: row.event_code,
      name: row.event_name,
      venue: row.event_venue,
      category: row.event_category,
      dateTime: row.event_date_time,
    },
  };
}

export function listBookings(db: Db, userId: number) {
  const rows = db
    .prepare(`${BOOKING_WITH_EVENT_QUERY} WHERE b.user_id = ? ORDER BY b.date_time DESC`)
    .all(userId) as unknown as Parameters<typeof bookingWithEvent>[0][];

  return rows.map(bookingWithEvent);
}

export function getBooking(db: Db, bookingId: number, userId: number) {
  const row = db.prepare(`${BOOKING_WITH_EVENT_QUERY} WHERE b.id = ?`).get(bookingId) as
    | Parameters<typeof bookingWithEvent>[0]
    | undefined;
  if (!row) throw new HttpError(404, "Booking not found");
  if (row.user_id !== userId) throw new HttpError(403, "You can only view your own bookings");
  return bookingWithEvent(row);
}

export function cancelBooking(db: Db, userId: number, bookingId: number) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare("SELECT * FROM bookings WHERE id = ?").get(bookingId) as
      | BookingRow
      | undefined;
    if (!row) throw new HttpError(404, "Booking not found");
    if (row.user_id !== userId) {
      throw new HttpError(403, "You can only cancel your own bookings");
    }
    if (row.status === "cancelled") {
      throw new HttpError(400, "This booking has already been cancelled");
    }

    const event = db.prepare("SELECT * FROM events WHERE id = ?").get(row.event_id) as
      | EventRow
      | undefined;
    if (event && new Date(event.date_time).getTime() < Date.now()) {
      throw new HttpError(400, "This event has already taken place; the booking can no longer be cancelled");
    }

    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(bookingId);

    db.exec("COMMIT");
    return getBooking(db, bookingId, userId);
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // transaction may already be closed
    }
    throw err;
  }
}
