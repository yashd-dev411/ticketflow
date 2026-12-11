import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import type { Express } from "express";
import {
  assertMatches,
  createEvent,
  futureDate,
  getDb,
  loginAdmin,
  makeApp,
  pastDate,
  registerUser,
} from "./helpers.js";

let app: Express;
let adminToken: string;

const setup = async () => {
  app = makeApp();
  adminToken = await loginAdmin(app);
};

const book = async (token: string, eventId: number, numberOfTickets: number) =>
  request(app)
    .post("/api/bookings")
    .set("Authorization", `Bearer ${token}`)
    .send({ eventId, numberOfTickets });

const cancel = async (token: string, bookingId: number) =>
  request(app)
    .post(`/api/bookings/${bookingId}/cancel`)
    .set("Authorization", `Bearer ${token}`);

const addSeats = async (eventId: number, seats: number) =>
  request(app)
    .patch(`/api/events/${eventId}/seats`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ seatsAvailable: seats });

const getUserToken = async () => {
  const { res } = await registerUser(app);
  return res.body.token as string;
};

describe("POST /api/bookings", () => {
  it("books tickets, decrements seats and stores total price at booking time", async () => {
    await setup();
    const event = await createEvent(app, adminToken, {
      ticketPrice: 50,
      seatsAvailable: 100,
    });
    const token = await getUserToken();

    const res = await book(token, event.id, 3);

    assert.equal(res.status, 201);
    assertMatches(res.body.booking, {
      eventId: event.id,
      numberOfTickets: 3,
      totalPrice: 150,
      status: "confirmed",
    });
    assert.equal(typeof res.body.booking.id, "number");
    assert.equal(typeof res.body.booking.dateTime, "string");

    const events = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(events.body.events[0].seatsAvailable, 97);
  });

  it("rounds totals to the cent for fractional prices", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { ticketPrice: 19.99, seatsAvailable: 10 });
    const token = await getUserToken();

    const res = await book(token, event.id, 3);
    assert.equal(res.status, 201);
    assert.equal(res.body.booking.totalPrice, 59.97);
  });

  it("returns 400 when tickets exceed seats available, and does not change seats", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { seatsAvailable: 2 });
    const token = await getUserToken();

    const res = await book(token, event.id, 3);

    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /seats/i);
    const events = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(events.body.events[0].seatsAvailable, 2);
  });

  it("rejects zero or negative tickets with 400", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const token = await getUserToken();

    assert.equal((await book(token, event.id, 0)).status, 400);
    assert.equal((await book(token, event.id, -2)).status, 400);
  });

  it("rejects non-integer tickets with 400", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const token = await getUserToken();
    assert.equal((await book(token, event.id, 1.5)).status, 400);
  });

  it("rejects a booking for an event that already happened with 400", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { dateTime: pastDate(1) });
    const token = await getUserToken();

    const res = await book(token, event.id, 1);
    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /past|already/i);
  });

  it("returns 404 for an unknown event", async () => {
    await setup();
    const token = await getUserToken();
    assert.equal((await book(token, 987654, 1)).status, 404);
  });

  it("requires authentication", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const res = await request(app)
      .post("/api/bookings")
      .send({ eventId: event.id, numberOfTickets: 1 });
    assert.equal(res.status, 401);
  });

  it("handles concurrent bookings so the same seat is never sold twice", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { seatsAvailable: 1 });
    const tokens = await Promise.all([getUserToken(), getUserToken(), getUserToken()]);

    const results = await Promise.all(tokens.map((t) => book(t, event.id, 1)));
    const statuses = results.map((r) => r.status).sort();

    assert.deepEqual(statuses, [201, 400, 400]);
    const events = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(events.body.events[0].seatsAvailable, 0);
  });
});

describe("GET /api/bookings", () => {
  it("lists only the logged-in user's bookings with event details", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { ticketPrice: 25 });
    const mine = await getUserToken();
    const other = await getUserToken();

    await book(mine, event.id, 2);
    await book(other, event.id, 1);

    const res = await request(app).get("/api/bookings").set("Authorization", `Bearer ${mine}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.bookings.length, 1);
    assertMatches(res.body.bookings[0], {
      numberOfTickets: 2,
      totalPrice: 50,
      status: "confirmed",
      event: { id: event.id, name: "Midnight Symphony" },
    });
  });
});

describe("POST /api/bookings/:id/cancel", () => {
  it("cancels the booking, restores seats and marks it cancelled", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { seatsAvailable: 10 });
    const token = await getUserToken();
    const created = await book(token, event.id, 4);

    const res = await cancel(token, created.body.booking.id);

    assert.equal(res.status, 200);
    assert.equal(res.body.booking.status, "cancelled");

    const events = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(events.body.events[0].seatsAvailable, 10);
  });

  it("lets only the booking owner cancel it", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const owner = await getUserToken();
    const stranger = await getUserToken();
    const created = await book(owner, event.id, 1);

    const res = await cancel(stranger, created.body.booking.id);
    assert.equal(res.status, 403);
  });

  it("rejects cancelling twice with 400", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const token = await getUserToken();
    const created = await book(token, event.id, 1);
    await cancel(token, created.body.booking.id);

    const res = await cancel(token, created.body.booking.id);
    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /already/i);
  });

  it("rejects cancelling a booking for a past event with 400", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { dateTime: futureDate(1) });
    const token = await getUserToken();
    const created = await book(token, event.id, 1);

    // Time-travel the event into the past to simulate the clock moving on.
    getDb(app)
      .prepare("UPDATE events SET date_time = ? WHERE id = ?")
      .run(pastDate(1), event.id);

    const res = await cancel(token, created.body.booking.id);
    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /past|already/i);
  });

  it("returns 404 for an unknown booking", async () => {
    await setup();
    const token = await getUserToken();
    assert.equal((await cancel(token, 555555)).status, 404);
  });
});

describe("PATCH /api/events/:id/seats", () => {
  it("adds seats for an upcoming event", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { seatsAvailable: 10 });

    const res = await addSeats(event.id, 25);

    assert.equal(res.status, 200);
    assert.equal(res.body.event.seatsAvailable, 25);
  });

  it("rejects reducing seats below the number booked for an upcoming event", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { seatsAvailable: 10 });
    const token = await getUserToken();
    await book(token, event.id, 7);

    const res = await addSeats(event.id, 5);

    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /booked/i);
  });

  it("allows reducing total seats within the booked count", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { seatsAvailable: 10 });
    const res = await addSeats(event.id, 4);
    assert.equal(res.status, 200);
    assert.equal(res.body.event.seatsAvailable, 4);
  });

  it("rejects seat changes for an event that already happened", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { dateTime: pastDate(1) });
    const res = await addSeats(event.id, 20);
    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /past|taken place/i);
  });

  it("forbids a normal user", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const { res: user } = await registerUser(app);
    const res = await request(app)
      .patch(`/api/events/${event.id}/seats`)
      .set("Authorization", `Bearer ${user.body.token}`)
      .send({ seatsAvailable: 50 });
    assert.equal(res.status, 403);
  });
});

describe("POST /api/events/:id/book (spec route)", () => {
  it("books tickets from { tickets } and prices them at booking time", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { ticketPrice: 25, seatsAvailable: 10 });
    const token = await getUserToken();

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 2 });

    assert.equal(res.status, 201);
    assertMatches(res.body.booking, {
      eventId: event.id,
      numberOfTickets: 2,
      totalPrice: 50,
      status: "confirmed",
    });

    const detail = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(detail.body.event.seatsAvailable, 8);
  });

  it("rejects more tickets than the seats available without touching seats", async () => {
    await setup();
    const event = await createEvent(app, adminToken, { seatsAvailable: 3 });
    const token = await getUserToken();

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 4 });

    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /seats/i);

    const detail = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(detail.body.event.seatsAvailable, 3);
  });

  it("rejects a fractional ticket count", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const token = await getUserToken();
    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 1.5 });
    assert.equal(res.status, 400);
  });

  it("returns 404 for an unknown event", async () => {
    await setup();
    const token = await getUserToken();
    const res = await request(app)
      .post("/api/events/999999/book")
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 1 });
    assert.equal(res.status, 404);
  });
});

describe("GET /api/bookings/me (spec route)", () => {
  it("lists only the caller's bookings", async () => {
    await setup();
    const event = await createEvent(app, adminToken);
    const mine = await getUserToken();
    await book(mine, event.id, 2);
    const other = await getUserToken();
    await book(other, event.id, 1);

    const res = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${mine}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.bookings.length, 1);
    assert.equal(res.body.bookings[0].numberOfTickets, 2);
  });

  it("requires a token", async () => {
    await setup();
    const res = await request(app).get("/api/bookings/me");
    assert.equal(res.status, 401);
  });
});
