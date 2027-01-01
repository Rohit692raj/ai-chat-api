import express from "express";
import { chatRouter } from "./chat.js";
import { authLimiter } from "./rateLimit.js";
import { db } from "./db.js";
import { authRouter } from "./auth.js";
import { requireAuth, requireRole } from "./middleware.js";

const app = express();
app.set("trust proxy", 1);
app.use(express.json());
app.use("/auth", authLimiter, authRouter);
app.use("/chat", chatRouter);

app.get(
  "/admin/users",
  requireAuth,
  requireRole("admin"),
  async (_req, res) => {
    const { rows } = await db.query(
      "SELECT id, email, role FROM users ORDER BY id",
    );
    res.json(rows);
  },
);

app.get("/health/db", async (_req, res) => {
  const result = await db.query("SELECT now()");
  res.json(result.rows[0]);
});

app.get("/admin/usage", requireAuth, requireRole("admin"), async (_req, res) => {
  const { rows } = await db.query(
    `SELECT u.email, COUNT(*)::int AS requests, SUM(l.total_tokens)::int AS tokens
     FROM usage_logs l JOIN users u ON u.id = l.user_id
     GROUP BY u.email ORDER BY tokens DESC`,
  );
  res.json(rows);
});
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(err);
    res.status(500).json({ error: "something went wrong" });
  },
);

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Running on port ${port}`));
