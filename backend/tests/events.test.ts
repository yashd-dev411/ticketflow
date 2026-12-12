import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import type { Express } from "express";
import {
  assertMatches,
  createEvent,
  eventPayload,
  futureDate,
  loginAdmin,
  makeApp,
  pastDate,
  registerUser,
} from "./helpers.js";

let app: Express;
let adminToken: string;

beforeEach(async () => {
  app = makeApp();
  adminToken = await loginAdmin(app);
});

describe("POST /api/events", () => {
  it("creates an event with a unique id and echoes its fields", async () => {
    const payload = eventPayload();
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);

    assert.equal(res.status, 201);
    assertMatches(res.body.event, {
      eventCode: payload.eventCode,
      name: payload.name,
      venue: payload.venue,
      category: payload.category,
      seatsAvailable: payload.seatsAvailable,
      ticketPrice: payload.ticketPrice,
    });
    assert.equal(typeof res.body.event.id, "number");
  });

  it("rejects a duplicate event code with a clear 409", async () => {
    const first = eventPayload();
    await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(first);

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...first, name: "Another name" });

    assert.equal(res.status, 409);
    assert.match(String(res.body.error), /event code/i);
  });

  it("treats event codes case-insensitively for uniqueness", async () => {
    const first = eventPayload({ eventCode: "SUMMER-1" });
    await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(first);

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...eventPayload(), eventCode: "summer-1" });

    assert.equal(res.status, 409);
  });

  const invalidCases: [string, Record<string, unknown>][] = [
    ["missing name", { name: undefined }],
    ["missing venue", { venue: undefined }],
    ["missing category", { category: undefined }],
    ["missing date", { dateTime: undefined }],
    ["invalid date", { dateTime: "not-a-date" }],
    ["negative price", { ticketPrice: -5 }],
    ["non-numeric price", { ticketPrice: "free" }],
    ["negative seats", { seatsAvailable: -1 }],
    ["fractional seats", { seatsAvailable: 1.5 }],
  ];

  for (const [label, overrides] of invalidCases) {
    it(`rejects ${label} with 400`, async () => {
      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(eventPayload(overrides));
      assert.equal(res.status, 400);
      assert.equal(typeof res.body.error, "string");
    });
  }
});

describe("GET /api/events", () => {
  it("lists only upcoming events, soonest first", async () => {
    await createEvent(app, adminToken, { name: "Later", dateTime: futureDate(40) });
    await createEvent(app, adminToken, { name: "Sooner", dateTime: futureDate(5) });
    await createEvent(app, adminToken, { name: "Already happened", dateTime: pastDate(3) });

    const res = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.events.map((e: { name: string }) => e.name),
      ["Sooner", "Later"],
    );
  });
});

describe("GET /api/events/search", () => {
  beforeEach(async () => {
    await createEvent(app, adminToken, {
      name: "Jazz Night",
      venue: "Blue Note",
      category: "concert",
      ticketPrice: 40,
      dateTime: futureDate(10),
    });
    await createEvent(app, adminToken, {
      name: "Tech Summit",
      venue: "Expo Centre",
      category: "conference",
      ticketPrice: 250,
      dateTime: futureDate(30),
    });
    await createEvent(app, adminToken, {
      name: "Finals Game",
      venue: "Blue Note Arena",
      category: "sports",
      ticketPrice: 90,
      dateTime: futureDate(60),
    });
  });

  const search = async (query: string) => {
    const res = await request(app)
      .get(`/api/events/search?${query}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(res.status, 200);
    return res.body.events.map((e: { name: string }) => e.name) as string[];
  };

  it("searches by name, case-insensitively and partially", async () => {
    assert.deepEqual(await search("name=jazz"), ["Jazz Night"]);
  });

  it("searches by venue", async () => {
    assert.deepEqual(await search("venue=Blue%20Note"), ["Jazz Night", "Finals Game"]);
  });

  it("filters by category", async () => {
    assert.deepEqual(await search("category=sports"), ["Finals Game"]);
  });

  it("filters by date range", async () => {
    const from = futureDate(20);
    const to = futureDate(45);
    assert.deepEqual(await search(`from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`), [
      "Tech Summit",
    ]);
  });

  it("filters by price range", async () => {
    assert.deepEqual(await search("minPrice=50&maxPrice=200"), ["Finals Game"]);
  });

  it("combines filters with AND semantics", async () => {
    assert.deepEqual(await search("venue=Blue&category=concert"), ["Jazz Night"]);
    assert.deepEqual(await search("venue=Blue&category=sports&maxPrice=50"), []);
  });

  it("rejects an invalid date filter with 400", async () => {
    const res = await request(app)
      .get("/api/events/search?from=whenever")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(res.status, 400);
  });

  it("rejects minPrice greater than maxPrice with 400", async () => {
    const res = await request(app)
      .get("/api/events/search?minPrice=100&maxPrice=10")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(res.status, 400);
  });
});

describe("PUT /api/events/:id", () => {
  it("updates fields", async () => {
    const event = await createEvent(app, adminToken);
    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Renamed Concert", ticketPrice: 60 });

    assert.equal(res.status, 200);
    assert.equal(res.body.event.name, "Renamed Concert");
    assert.equal(res.body.event.ticketPrice, 60);
  });

  it("rejects changing to an event code that already exists", async () => {
    const a = await createEvent(app, adminToken, { eventCode: "CODE-A" });
    await createEvent(app, adminToken, { eventCode: "CODE-B" });

    const res = await request(app)
      .put(`/api/events/${a.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ eventCode: "CODE-B" });

    assert.equal(res.status, 409);
    assert.match(String(res.body.error), /event code/i);
  });

  it("allows keeping the event's own code unchanged", async () => {
    const a = await createEvent(app, adminToken, { eventCode: "KEEP-1" });
    const res = await request(app)
      .put(`/api/events/${a.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ eventCode: "KEEP-1", name: "Still here" });
    assert.equal(res.status, 200);
  });

  it("refuses a seat total below the tickets already booked", async () => {
    const event = await createEvent(app, adminToken, { seatsAvailable: 10 });
    const { res: user } = await registerUser(app);
    const booked = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${user.body.token}`)
      .send({ eventId: event.id, numberOfTickets: 4 });
    assert.equal(booked.status, 201);

    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seatsAvailable: 2 });

    assert.equal(res.status, 400);
    assert.match(String(res.body.error), /booked/i);

    const unchanged = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(unchanged.body.event.seatsAvailable, 6);
  });

  it("returns 404 for an unknown event", async () => {
    const res = await request(app)
      .put("/api/events/999999")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Nope" });
    assert.equal(res.status, 404);
  });

  it("forbids a normal user", async () => {
    const event = await createEvent(app, adminToken);
    const { res: user } = await registerUser(app);
    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${user.body.token}`)
      .send({ name: "Hacked" });
    assert.equal(res.status, 403);
  });
});

describe("DELETE /api/events/:id", () => {
  it("removes the event from the list", async () => {
    const event = await createEvent(app, adminToken);
    const del = await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(del.status, 200);

    const list = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.deepEqual(list.body.events, []);
  });

  it("refuses to delete an event that has bookings", async () => {
    const event = await createEvent(app, adminToken);
    const { res: user } = await registerUser(app);
    const booking = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${user.body.token}`)
      .send({ tickets: 1 });
    assert.equal(booking.status, 201);

    const res = await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(res.status, 409);
    assert.match(String(res.body.error), /booking/i);

    const still = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(still.status, 200);
  });

  it("returns 404 when the event does not exist", async () => {
    const res = await request(app)
      .delete("/api/events/424242")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(res.status, 404);
  });

  it("forbids a normal user", async () => {
    const event = await createEvent(app, adminToken);
    const { res: user } = await registerUser(app);
    const res = await request(app)
      .delete(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${user.body.token}`);
    assert.equal(res.status, 403);
  });
});

describe("POST /api/events/:id/add-seats (spec route)", () => {
  it("adds seats on top of the current capacity", async () => {
    const event = await createEvent(app, adminToken, { seatsAvailable: 50 });
    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 25 });

    assert.equal(res.status, 200);
    assert.equal(res.body.event.totalSeats, 75);
    assert.equal(res.body.event.seatsAvailable, 75);
  });

  it("rejects a non-positive seat count", async () => {
    const event = await createEvent(app, adminToken);
    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 0 });
    assert.equal(res.status, 400);
  });

  it("forbids a normal user", async () => {
    const event = await createEvent(app, adminToken);
    const { res: user } = await registerUser(app);
    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${user.body.token}`)
      .send({ seats: 10 });
    assert.equal(res.status, 403);
  });
});
