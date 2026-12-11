import express from "express";
import type { Db } from "./db.js";
import { errorHandler } from "./errors.js";
import { authRouter } from "./routes/authRoutes.js";
import { bookingsRouter } from "./routes/bookingRoutes.js";
import { eventsRouter } from "./routes/eventRoutes.js";

export function createApp(db: Db) {
  const app = express();
  app.locals.db = db;
  app.disable("x-powered-by");
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  app.use("/api/auth", authRouter(db));
  app.use("/api/events", eventsRouter(db));
  app.use("/api/bookings", bookingsRouter(db));

  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";

  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api")) {
      res.redirect(302, webOrigin + req.originalUrl);
      return;
    }
    next();
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use(errorHandler);
  return app;
}
