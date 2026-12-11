import bcrypt from "bcryptjs";
import type { Db } from "../db.js";
import { HttpError } from "../errors.js";
import { signToken, type AuthUser } from "../middleware/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: string;
}

function publicUser(row: UserRow) {
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

function getUserByEmail(db: Db, email: string): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email) as UserRow | undefined;
}

export function register(db: Db, body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!name) throw new HttpError(400, "Name is required");
  if (!email || !EMAIL_RE.test(email)) throw new HttpError(400, "A valid email is required");
  if (!password || password.length < 8) {
    throw new HttpError(400, "Password must be at least 8 characters long");
  }

  if (getUserByEmail(db, email)) {
    throw new HttpError(409, "A user with this email already exists");
  }

  // Cost 10 keeps sign-in around 100ms: slow enough to make guessing expensive,
  // fast enough that the test suite stays usable.
  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
    .run(name, email, passwordHash);

  const user: AuthUser = {
    id: Number(result.lastInsertRowid),
    name,
    email,
    role: "user",
  };
  return { token: signToken(user), user };
}

export function login(db: Db, body: Record<string, unknown>) {
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    throw new HttpError(400, "Email and password are required");
  }

  const row = getUserByEmail(db, email);
  // Same generic message whether the email or the password is wrong.
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new HttpError(401, "Invalid email or password");
  }

  const user: AuthUser = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role === "admin" ? "admin" : "user",
  };
  return { token: signToken(user), user: publicUser(row) };
}

export function seedAdmin(db: Db): void {
  const email = (process.env.ADMIN_EMAIL ?? "admin@ticketflow.dev").toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "Admin@123";
  const existing = getUserByEmail(db, email);
  if (existing) return;
  db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')").run(
    "Administrator",
    email,
    bcrypt.hashSync(password, 10),
  );
}
