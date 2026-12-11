import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { HttpError } from "../errors.js";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "user" | "admin";
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: AuthUser): string {
  const secret = process.env.JWT_SECRET ?? "dev-only-secret-change-me";
  // Role and name ride along so the API can answer /auth/me without a database read.
  return jwt.sign(
    { sub: String(user.id), email: user.email, name: user.name, role: user.role },
    secret,
    { expiresIn: "12h" },
  );
}

export function verifyToken(token: string): AuthUser {
  try {
    const secret = process.env.JWT_SECRET ?? "dev-only-secret-change-me";
    const payload = jwt.verify(token, secret) as Record<string, unknown>;
    return {
      id: Number(payload.sub),
      email: String(payload.email),
      name: String(payload.name),
      role: payload.role === "admin" ? "admin" : "user",
    };
  } catch {
    throw new HttpError(401, "Invalid or expired token");
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(new HttpError(401, "Authentication required: missing bearer token"));
  }
  req.user = verifyToken(header.slice("Bearer ".length).trim());
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") {
    return next(new HttpError(403, "Admin privileges required"));
  }
  next();
}
