import type { NextFunction, Request, Response } from "express";

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  // Body-parser tags client mistakes (malformed JSON, payload too large) with a
  // 4xx status. Surface those as a 4xx instead of blaming the server.
  const status = (err as { status?: unknown; statusCode?: unknown })?.status ??
    (err as { statusCode?: unknown })?.statusCode;
  if (typeof status === "number" && status >= 400 && status < 500) {
    return res.status(status).json({ error: "Bad request" });
  }
  // Unexpected failure: log it, never leak internals to the client.
  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
}
