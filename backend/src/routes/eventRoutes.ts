import { Router } from "express";
import type { Db } from "../db.js";
import { HttpError } from "../errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { createBooking } from "../services/bookingService.js";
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

  // Spec route: POST /api/events/:id/book with { tickets }
  router.post("/:id/book", (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      res.status(201).json({
        booking: createBooking(db, req.user!.id, {
          eventId: Number(req.params.id),
          numberOfTickets: body.tickets ?? body.numberOfTickets,
        }),
      });
    } catch (err) {
      next(err);
    }
  });

  // Spec route: POST /api/events/:id/add-seats with { seats } — adds seats to the event.
  router.post("/:id/add-seats", requireAdmin, (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const id = Number(req.params.id);
      const extra = Number(body.seats ?? body.seatsAvailable);
      if (!Number.isInteger(extra) || extra <= 0) {
        throw new HttpError(400, "Seats to add must be a positive whole number");
      }
      const current = getEvent(db, id);
      if (!current) throw new HttpError(404, "Event not found");
      const totalSeats = Number(current.totalSeats);
      res.json({ event: updateSeats(db, id, { seatsAvailable: totalSeats + extra }) });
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
