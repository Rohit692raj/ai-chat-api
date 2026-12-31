import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { db } from "./db.js";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = req.headers.authorization?.split(" ") ?? [];
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "login required" });
  }

  try {
    res.locals.user = jwt.verify(token, process.env.JWT_SECRET!);
    next();
  } catch {
    res.status(401).json({ error: "invalid or expired token" });
  }
}

export function requireRole(role: "user" | "admin") {
  return async (_req: Request, res: Response, next: NextFunction) => {
    const { rows } = await db.query("SELECT role FROM users WHERE id = $1", [
      res.locals.user.userId,
    ]);
    if (rows[0]?.role !== role) {
      return res.status(403).json({ error: "not allowed" });
    }
    next();
  };
}
