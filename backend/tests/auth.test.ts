import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import {
  ADMIN_CREDENTIALS,
  assertMatches,
  getDb,
  loginAdmin,
  makeApp,
  registerUser,
} from "./helpers.js";

describe("POST /api/auth/register", () => {
  it("creates a user and returns a JWT plus the public user shape", async () => {
    const app = makeApp();
    const { res, payload } = await registerUser(app);

    assert.equal(res.status, 201);
    assert.equal(typeof res.body.token, "string");
    assertMatches(res.body.user, {
      email: payload.email,
      name: payload.name,
      role: "user",
    });
    assert.equal(res.body.user.passwordHash, undefined);
    assert.equal(res.body.user.password, undefined);
  });

  it("rejects a duplicate email with 409", async () => {
    const app = makeApp();
    const email = "dup@example.com";
    await registerUser(app, { email });

    const { res } = await registerUser(app, { email });
    assert.equal(res.status, 409);
    assert.match(String(res.body.error), /already/i);
  });

  it("normalises email case so sign-in is not case sensitive", async () => {
    const app = makeApp();
    await registerUser(app, { email: "Mixed.Case@Example.com" });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "mixed.case@example.com", password: "Secret@123" });
    assert.equal(res.status, 200);
  });

  const invalidCases: [string, Record<string, unknown>, string][] = [
    ["missing name", { email: "a@b.com", password: "Secret@123" }, "name"],
    ["missing email", { name: "A", password: "Secret@123" }, "email"],
    ["missing password", { name: "A", email: "a@b.com" }, "password"],
    ["malformed email", { name: "A", email: "not-an-email", password: "Secret@123" }, "email"],
    ["short password", { name: "A", email: "a@b.com", password: "short" }, "password"],
  ];

  for (const [label, payload, field] of invalidCases) {
    it(`rejects invalid payload (${label}) with 400 naming ${field}`, async () => {
      const app = makeApp();
      const res = await request(app).post("/api/auth/register").send(payload);
      assert.equal(res.status, 400);
      assert.match(String(res.body.error).toLowerCase(), new RegExp(field.toLowerCase()));
    });
  }

  it("never stores the password in plain text", async () => {
    const app = makeApp();
    const { res } = await registerUser(app);
    const row = getDb(app)
      .prepare("SELECT password_hash FROM users WHERE email = ?")
      .get(res.body.user.email) as Record<string, unknown> | undefined;
    assert.equal(typeof row?.password_hash, "string");
    assert.notEqual(row?.password_hash, "Secret@123");
    assert.match(String(row?.password_hash), /^\$2[aby]\$/);
  });
});

describe("POST /api/auth/login", () => {
  it("returns a token for valid credentials", async () => {
    const app = makeApp();
    const { payload } = await registerUser(app);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: payload.email, password: payload.password });

    assert.equal(res.status, 200);
    assert.equal(typeof res.body.token, "string");
    assert.equal(res.body.user.email, payload.email);
  });

  it("rejects a wrong password with 401 and a generic message", async () => {
    const app = makeApp();
    const { payload } = await registerUser(app);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: payload.email, password: "WrongPass@123" });

    assert.equal(res.status, 401);
    assert.match(String(res.body.error), /invalid/i);
  });

  it("rejects an unknown email with 401", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "ghost@example.com", password: "Secret@123" });
    assert.equal(res.status, 401);
  });

  it("allows the seeded admin to sign in", async () => {
    const app = makeApp();
    const res = await request(app).post("/api/auth/login").send(ADMIN_CREDENTIALS);
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, "admin");
  });
});

describe("token protection", () => {
  it("rejects requests without a token", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/events");
    assert.equal(res.status, 401);
  });

  it("rejects a malformed token", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/events").set("Authorization", "Bearer garbage");
    assert.equal(res.status, 401);
  });

  it("accepts a valid token", async () => {
    const app = makeApp();
    const { res } = await registerUser(app);
    const list = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${res.body.token}`);
    assert.equal(list.status, 200);
    assert.equal(Array.isArray(list.body.events), true);
  });
});

describe("GET /api/auth/me", () => {
  it("returns the logged-in user profile", async () => {
    const app = makeApp();
    const { res, payload } = await registerUser(app);
    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${res.body.token}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, payload.email);
  });
});

describe("admin access control", () => {
  it("forbids a normal user from creating events", async () => {
    const app = makeApp();
    const { res } = await registerUser(app);
    const create = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${res.body.token}`)
      .send({});
    assert.equal(create.status, 403);
  });

  it("lets the admin through to validation instead of 403", async () => {
    const app = makeApp();
    const token = await loginAdmin(app);
    const create = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    assert.equal(create.status, 400);
  });
});

describe("error handling", () => {
  it("rejects a malformed JSON body with 400, not 500", async () => {
    const app = makeApp();
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email":');
    assert.equal(res.status, 400);
    assert.equal(res.body.error, "Bad request");
  });

  it("answers an unknown API route with a JSON 404", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/does-not-exist");
    assert.equal(res.status, 404);
    assert.equal(res.body.error, "Not found");
  });
});
