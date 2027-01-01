import { Router, type Request, type Response } from "express";
import { askModel, streamModel, type Message, type Usage } from "./llm.js";
import { db } from "./db.js";
import { requireAuth } from "./middleware.js";
import { chatLimiter } from "./rateLimit.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);
chatRouter.use(chatLimiter);

// validate, check ownership and load history.
// Returns null if it has already sent an error response.
async function prepareChat(req: Request, res: Response) {
  const { message, conversationId } = req.body ?? {};
  if (typeof message !== "string" || !message.trim()) {
    res.status(400).json({ error: "message is required" });
    return null;
  }
  if (conversationId !== undefined && !Number.isInteger(conversationId)) {
    res.status(400).json({ error: "conversationId must be a number" });
    return null;
  }

  const userId = res.locals.user.userId;
  let id: number = conversationId;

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
      res.status(404).json({ error: "conversation not found" });
      return null;
    }
  }

  const past = await db.query(
    `SELECT role, content FROM (
       SELECT id, role, content FROM messages
       WHERE conversation_id = $1 ORDER BY id DESC LIMIT 20
     ) t ORDER BY id`,
    [id],
  );

  const messages: Message[] = [
    ...past.rows,
    { role: "user", content: message },
  ];
  return { id, message, messages };
}

async function saveMessages(id: number, message: string, reply: string) {
  await db.query(
    `INSERT INTO messages (conversation_id, role, content)
     VALUES ($1, 'user', $2), ($1, 'assistant', $3)`,
    [id, message, reply],
  );
}

async function saveUsage(userId: number, usage?: Usage) {
  await db.query(
    `INSERT INTO usage_logs (user_id, input_tokens, output_tokens, thought_tokens, total_tokens)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      userId,
      usage?.total_input_tokens ?? 0,
      usage?.total_output_tokens ?? 0,
      usage?.total_thought_tokens ?? 0,
      usage?.total_tokens ?? 0,
    ],
  );
}

chatRouter.post("/", async (req, res) => {
  const chat = await prepareChat(req, res);
  if (!chat) return;

  const { reply, usage } = await askModel(chat.messages);
  await saveMessages(chat.id, chat.message, reply);
  await saveUsage(res.locals.user.userId, usage);
  res.json({ conversationId: chat.id, reply });
});

chatRouter.post("/stream", async (req, res) => {
  const chat = await prepareChat(req, res);
  if (!chat) return;

  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
  });
  send({ conversationId: chat.id });

  try {
    let reply = "";
    let usage: Usage | undefined;
    for await (const text of streamModel(chat.messages, (u) => (usage = u))) {
      if (res.destroyed) return;
      reply += text;
      send({ text });
    }
    await saveMessages(chat.id, chat.message, reply);
    await saveUsage(res.locals.user.userId, usage);
    send({ done: true });
  } catch (err) {
    console.error(err);
    send({ error: "stream failed" });
  }
  res.end();
});
