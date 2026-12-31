import express from "express";
import { askModel } from "./llm.js";
import { db } from "./db.js";
import { authRouter } from "./auth.js";
import { requireAuth, requireRole } from "./middleware.js";

const app = express();
app.use(express.json());
app.use("/auth", authRouter);

app.post("/chat", requireAuth, async (req, res) => {
  const { message, conversationId } = req.body ?? {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "message is required" });
  }
  if (conversationId !== undefined && !Number.isInteger(conversationId)) {
    return res.status(400).json({ error: "conversationId must be a number" });
  }

  try {
    const userId = res.locals.user.userId;
    let id = conversationId;

    // 1. create a new conversation, or check this user owns it
    if (id === undefined) {
      const created = await db.query(
        "INSERT INTO conversations (user_id) VALUES ($1) RETURNING id",
        [userId],
      );
      id = created.rows[0].id;
    } else {
      const owned = await db.query(
        "SELECT 1 FROM conversations WHERE id = $1 AND user_id = $2",
        [id, userId],
      );
      if (owned.rowCount === 0) {
        return res.status(404).json({ error: "conversation not found" });
      }
    }

    // 2. load the last 20 messages, oldest first
    const past = await db.query(
      `SELECT role, content FROM (
         SELECT id, role, content FROM messages
         WHERE conversation_id = $1 ORDER BY id DESC LIMIT 20
       ) t ORDER BY id`,
      [id],
    );

    // 3. ask the model
    const reply = await askModel([...past.rows, { role: "user", content: message }]);

    // 4. save both messages
    await db.query(
      `INSERT INTO messages (conversation_id, role, content)
       VALUES ($1, 'user', $2), ($1, 'assistant', $3)`,
      [id, message, reply],
    );

    // 5. respond
    res.json({ conversationId: id, reply });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "something went wrong" });
  }
});

app.get("/admin/users", requireAuth, requireRole("admin"), async (_req, res) => {
  const { rows } = await db.query("SELECT id, email, role FROM users ORDER BY id");
  res.json(rows);
});

app.get("/health/db", async (_req, res) => {
  const result = await db.query("SELECT now()");
  res.json(result.rows[0]);
});

app.listen(3000, () => console.log("Running on http://localhost:3000"));