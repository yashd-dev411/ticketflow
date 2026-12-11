import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/app.js";
import { migrate } from "../src/db.js";
import { seedAdmin } from "../src/services/authService.js";

/** Builds an isolated app with a fresh in-memory database per test. */
export function makeApp(): Express {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  seedAdmin(db);
  return createApp(db);
}

export const ADMIN_CREDENTIALS = {
  email: "admin@ticketflow.dev",
  password: "Admin@123",
};

/** Recursive partial match, similar to Vitest's toMatchObject. */
export function assertMatches(actual: unknown, expected: unknown, path = "$"): void {
  if (expected === null || typeof expected !== "object") {
    assert.deepEqual(actual, expected, `at ${path}`);
    return;
  }
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), `${path} should be an array`);
    assert.equal(actual.length, expected.length, `${path} length`);
    expected.forEach((item, i) => assertMatches(actual[i], item, `${path}[${i}]`));
    return;
  }
  assert.ok(actual && typeof actual === "object", `${path} should be an object, got ${String(actual)}`);
  for (const [key, value] of Object.entries(expected as Record<string, unknown>)) {
    assertMatches((actual as Record<string, unknown>)[key], value, `${path}.${key}`);
  }
}

// Sequential, not random: the same run always builds the same fixtures, so a
// failure can be reproduced by test name alone.
let fixtureSeq = 0;
function nextFixtureId(): string {
  fixtureSeq += 1;
  return fixtureSeq.toString(36);
}

export async function registerUser(
  app: Express,
  overrides: Partial<{ name: string; email: string; password: string }> = {},
) {
  const payload = {
    name: "Ada Lovelace",
    email: `ada.${nextFixtureId()}@example.com`,
    password: "Secret@123",
    ...overrides,
  };
  const res = await request(app).post("/api/auth/register").send(payload);
  return { res, payload };
}

export async function loginAdmin(app: Express): Promise<string> {
  const res = await request(app).post("/api/auth/login").send(ADMIN_CREDENTIALS);
  assert.equal(res.status, 200, `admin login failed: ${JSON.stringify(res.body)}`);
  return res.body.token as string;
}

export function futureDate(daysAhead = 30): string {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

export function pastDate(daysAgo = 2): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

export function eventPayload(overrides: Record<string, unknown> = {}) {
  return {
    eventCode: `EVT-${nextFixtureId().toUpperCase()}`,
    name: "Midnight Symphony",
    venue: "Royal Albert Hall",
    category: "concert",
    dateTime: futureDate(20),
    ticketPrice: 49.5,
    seatsAvailable: 100,
    ...overrides,
  };
}

export async function createEvent(app: Express, token: string, overrides: Record<string, unknown> = {}) {
  const payload = eventPayload(overrides);
  const res = await request(app)
    .post("/api/events")
    .set("Authorization", `Bearer ${token}`)
    .send(payload);
  assert.equal(res.status, 201, `event creation failed: ${JSON.stringify(res.body)}`);
  return res.body.event as {
    id: number;
    eventCode: string;
    name: string;
    seatsAvailable: number;
    ticketPrice: number;
    dateTime: string;
  };
}

export function getDb(app: Express) {
  return (app.locals as { db: DatabaseSync }).db;
}
