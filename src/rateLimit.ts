import { rateLimit } from "express-rate-limit";

// per logged-in user
export const chatLimiter = rateLimit({
  windowMs: 60_000, // 1 minute
  limit: 5,
  keyGenerator: (_req, res) => `user:${res.locals.user.userId}`,
  message: { error: "too many requests, try again in a minute" },
});

// per IP address, since the person isn't logged in yet
export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  message: { error: "too many attempts, try again later" },
});