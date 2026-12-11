import { Router } from "express";
import type { Db } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { cancelBooking, createBooking, listBookings } from "../services/bookingService.js";

export function bookingsRouter(db: Db) {
  const router = Router();
  router.use(requireAuth);

  router.post("/", (req, res, next) => {
    try {
      res.status(201).json({ booking: createBooking(db, req.user!.id, req.body ?? {}) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/", (req, res, next) => {
    try {
      res.json({ bookings: listBookings(db, req.user!.id) });
    } catch (err) {
      next(err);
    }
  });

  // Spec route: GET /api/bookings/me
  router.get("/me", (req, res, next) => {
    try {
      res.json({ bookings: listBookings(db, req.user!.id) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/cancel", (req, res, next) => {
    try {
      res.json({ booking: cancelBooking(db, req.user!.id, Number(req.params.id)) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
