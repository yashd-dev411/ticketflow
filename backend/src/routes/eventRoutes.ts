import { Router } from "express";
import type { Db } from "../db.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import {
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  searchEvents,
  updateEvent,
  updateSeats,
} from "../services/eventService.js";

export function eventsRouter(db: Db) {
  const router = Router();
  router.use(requireAuth);

  router.get("/search", (req, res, next) => {
    try {
      res.json({ events: searchEvents(db, req.query as Record<string, unknown>) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/", (_req, res, next) => {
    try {
      res.json({ events: listEvents(db) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", requireAdmin, (req, res, next) => {
    try {
      res.status(201).json({ event: createEvent(db, req.body ?? {}) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/:id", (req, res, next) => {
    try {
      res.json({ event: getEvent(db, Number(req.params.id)) });
    } catch (err) {
      next(err);
    }
  });

  router.put("/:id", requireAdmin, (req, res, next) => {
    try {
      res.json({ event: updateEvent(db, Number(req.params.id), req.body ?? {}) });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:id/seats", requireAdmin, (req, res, next) => {
    try {
      res.json({ event: updateSeats(db, Number(req.params.id), req.body ?? {}) });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", requireAdmin, (req, res, next) => {
    try {
      deleteEvent(db, Number(req.params.id));
      res.json({ message: "Event deleted" });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
