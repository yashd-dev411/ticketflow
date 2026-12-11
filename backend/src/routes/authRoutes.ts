import { Router } from "express";
import type { Db } from "../db.js";
import { login, register } from "../services/authService.js";
import { requireAuth } from "../middleware/auth.js";

export function authRouter(db: Db) {
  const router = Router();

  router.post("/register", (req, res, next) => {
    try {
      res.status(201).json(register(db, req.body ?? {}));
    } catch (err) {
      next(err);
    }
  });

  router.post("/login", (req, res, next) => {
    try {
      res.status(200).json(login(db, req.body ?? {}));
    } catch (err) {
      next(err);
    }
  });

  router.get("/me", requireAuth, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  return router;
}
