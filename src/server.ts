import express from "express";
import { askModel } from "./llm.js";
import { db } from "./db.js";
import { authRouter } from "./auth.js";

const app = express();
app.use(express.json());

app.use("/auth", authRouter); // below app.use(express.json())

app.post("/chat", async (req, res) => {
  const { message, conversationId } = req.body ?? {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "message is required" });
  }
  if (conversationId !== undefined && !Number.isInteger(conversationId)) {
    return res.status(400).json({ error: "conversationId must be a number" });
  }

  try {
    let id = conversationId;
    if (id === undefined) {
      const created = await db.query(
        "INSERT INTO conversations DEFAULT VALUES RETURNING id",
      );
      id = created.rows[0].id;
    }

    // last 20 messages, oldest first
    const past = await db.query(
      `SELECT role, content FROM (
         SELECT id, role, content FROM messages
         WHERE conversation_id = $1 ORDER BY id DESC LIMIT 20
       ) t ORDER BY id`,
      [id],
    );

    const reply = await askModel([...past.rows, { role: "user", content: message }]);

    await db.query(
      `INSERT INTO messages (conversation_id, role, content)
       VALUES ($1, 'user', $2), ($1, 'assistant', $3)`,
      [id, message, reply],
    );

    res.json({ conversationId: id, reply });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "something went wrong" });
  }
});

app.get("/health/db", async (_req, res) => {
  const result = await db.query("SELECT now()");
  res.json(result.rows[0]);
});

app.listen(3000, () => console.log("Running on http://localhost:3000"));