import type { Db } from "../db.js";
import { HttpError } from "../errors.js";
import { rowToEvent } from "../db.js";

const CATEGORIES = ["concert", "conference", "sports", "theatre", "other"];

interface EventRow extends Record<string, unknown> {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
}

function parseEventInput(body: Record<string, unknown>, partial = false) {
  const out: Record<string, string | number> = {};
  const has = (key: string) => key in body || !partial;

  const str = (key: string) =>
    typeof body[key] === "string" && (body[key] as string).trim() !== ""
      ? (body[key] as string).trim()
      : undefined;

  if (has("eventCode")) {
    const eventCode = str("eventCode");
    if (!eventCode) throw new HttpError(400, "Event code is required");
    out.event_code = eventCode;
  }
  if (has("name")) {
    const name = str("name");
    if (!name) throw new HttpError(400, "Name is required");
    out.name = name;
  }
  if (has("venue")) {
    const venue = str("venue");
    if (!venue) throw new HttpError(400, "Venue is required");
    out.venue = venue;
  }
  if (has("category")) {
    const category = str("category");
    if (!category) throw new HttpError(400, "Category is required");
    if (!CATEGORIES.includes(category.toLowerCase())) {
      throw new HttpError(400, `Category must be one of: ${CATEGORIES.join(", ")}`);
    }
    out.category = category.toLowerCase();
  }
  if (has("dateTime")) {
    if (typeof body.dateTime !== "string" || Number.isNaN(Date.parse(body.dateTime))) {
      throw new HttpError(400, "A valid event date and time (dateTime) is required");
    }
    out.date_time = new Date(body.dateTime).toISOString();
  }
  if (has("ticketPrice")) {
    const price = Number(body.ticketPrice);
    if (!Number.isFinite(price) || price < 0) {
      throw new HttpError(400, "Ticket price must be a number greater than or equal to 0");
    }
    out.ticket_price = price;
  }
  if (has("seatsAvailable")) {
    const seats = Number(body.seatsAvailable);
    if (!Number.isInteger(seats) || seats < 0) {
      throw new HttpError(400, "Seats available must be a non-negative whole number");
    }
    out.seats_available = seats;
  }
  return out;
}

function assertCodeFree(db: Db, eventCode: string, excludeId?: number) {
  const row = db
    .prepare("SELECT id FROM events WHERE event_code = ? COLLATE NOCASE AND id != ?")
    .get(eventCode, excludeId ?? -1);
  if (row) throw new HttpError(409, "An event with this event code already exists");
}

export function createEvent(db: Db, body: Record<string, unknown>) {
  const data = parseEventInput(body);
  assertCodeFree(db, String(data.event_code));
  const result = db
    .prepare(
      `INSERT INTO events (event_code, name, venue, category, date_time, ticket_price, seats_available)
       VALUES (@event_code, @name, @venue, @category, @date_time, @ticket_price, @seats_available)`,
    )
    .run(data);
  return getEvent(db, Number(result.lastInsertRowid));
}

export function getEvent(db: Db, id: number) {
  const row = db
    .prepare(`${eventSelect()} WHERE e.id = ?`)
    .get(id) as EventRow | undefined;
  if (!row) throw new HttpError(404, "Event not found");
  return rowToEvent(row);
}

/**
 * seats_available is derived: capacity minus confirmed tickets, so concurrent
 * bookings and cancellations are always consistent.
 */
function eventSelect() {
  return `SELECT e.id, e.event_code, e.name, e.venue, e.category, e.date_time, e.ticket_price,
              e.seats_available AS total_seats,
              e.seats_available - (
                SELECT COALESCE(SUM(b.number_of_tickets), 0) FROM bookings b
                WHERE b.event_id = e.id AND b.status = 'confirmed'
              ) AS seats_available
          FROM events e`;
}

export function listEvents(db: Db, includePast = false) {
  const rows = db
    .prepare(
      includePast
        ? `${eventSelect()} ORDER BY e.date_time ASC`
        : `${eventSelect()} WHERE e.date_time >= ? ORDER BY e.date_time ASC`,
    )
    .all(...(includePast ? [] : [new Date().toISOString()])) as unknown as EventRow[];
  return rows.map(rowToEvent);
}

function toIso(value: unknown, label: string): string {
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, `${label} must be a valid date`);
  }
  return parsed.toISOString();
}

function toPrice(value: unknown, label: string): number {
  const num = Number(value);
  if (!Number.isFinite(num)) throw new HttpError(400, `${label} must be a number`);
  return num;
}

export function searchEvents(db: Db, query: Record<string, unknown>) {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (typeof query.name === "string" && query.name.trim()) {
    conditions.push("LOWER(name) LIKE ?");
    params.push(`%${query.name.trim().toLowerCase()}%`);
  }
  if (typeof query.venue === "string" && query.venue.trim()) {
    conditions.push("LOWER(venue) LIKE ?");
    params.push(`%${query.venue.trim().toLowerCase()}%`);
  }
  if (typeof query.category === "string" && query.category.trim()) {
    conditions.push("LOWER(category) = ?");
    params.push(query.category.trim().toLowerCase());
  }
  if (typeof query.from === "string" && query.from.trim()) {
    conditions.push("date_time >= ?");
    params.push(toIso(query.from, "from"));
  }
  if (typeof query.to === "string" && query.to.trim()) {
    conditions.push("date_time <= ?");
    params.push(toIso(query.to, "to"));
  }
  const minPrice = query.minPrice === undefined ? undefined : toPrice(query.minPrice, "minPrice");
  const maxPrice = query.maxPrice === undefined ? undefined : toPrice(query.maxPrice, "maxPrice");
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new HttpError(400, "minPrice must not be greater than maxPrice");
  }
  if (minPrice !== undefined) {
    conditions.push("ticket_price >= ?");
    params.push(minPrice);
  }
  if (maxPrice !== undefined) {
    conditions.push("ticket_price <= ?");
    params.push(maxPrice);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(`${eventSelect()} ${where} ORDER BY e.date_time ASC`)
    .all(...params) as unknown as EventRow[];
  return rows.map(rowToEvent);
}

export function updateEvent(db: Db, id: number, body: Record<string, unknown>) {
  const existing = db.prepare("SELECT * FROM events WHERE id = ?").get(id) as
    | EventRow
    | undefined;
  if (!existing) throw new HttpError(404, "Event not found");

  const data = parseEventInput(body, true);
  if (data.event_code !== undefined) {
    assertCodeFree(db, String(data.event_code), id);
  }
  if (data.seats_available !== undefined) {
    assertSeatsNotBelowBooked(db, id, Number(data.seats_available));
  }
  data.updated_at = new Date().toISOString();
  const keys = Object.keys(data);
  if (keys.length === 1) {
    throw new HttpError(400, "No valid fields provided to update");
  }
  const setClause = keys.map((k) => `${k} = @${k}`).join(", ");
  db.prepare(`UPDATE events SET ${setClause} WHERE id = @id`).run({ ...data, id });
  return getEvent(db, id);
}

export function deleteEvent(db: Db, id: number) {
  const booked = db.prepare("SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?").get(id) as {
    count: number;
  };
  if (booked.count > 0) {
    throw new HttpError(409, "This event has bookings and cannot be deleted");
  }
  const result = db.prepare("DELETE FROM events WHERE id = ?").run(id);
  if (result.changes === 0) throw new HttpError(404, "Event not found");
}

function assertSeatsNotBelowBooked(db: Db, id: number, totalSeats: number) {
  const booked = db
    .prepare(
      "SELECT COALESCE(SUM(number_of_tickets), 0) AS booked FROM bookings WHERE event_id = ? AND status = 'confirmed'",
    )
    .get(id) as { booked: number };

  if (totalSeats < booked.booked) {
    throw new HttpError(
      400,
      `Total seats cannot go below the number of tickets already booked (${booked.booked})`,
    );
  }
}

export function updateSeats(db: Db, id: number, body: Record<string, unknown>) {
  const event = db.prepare("SELECT * FROM events WHERE id = ?").get(id) as EventRow | undefined;
  if (!event) throw new HttpError(404, "Event not found");

  if (new Date(event.date_time).getTime() < Date.now()) {
    throw new HttpError(400, "Seats cannot be changed for an event that has already taken place");
  }

  const totalSeats = Number(body.seatsAvailable);
  if (!Number.isInteger(totalSeats) || totalSeats < 0) {
    throw new HttpError(400, "Seats available must be a non-negative whole number");
  }

  assertSeatsNotBelowBooked(db, id, totalSeats);

  db.prepare("UPDATE events SET seats_available = ?, updated_at = ? WHERE id = ?").run(
    totalSeats,
    new Date().toISOString(),
    id,
  );
  return getEvent(db, id);
}
