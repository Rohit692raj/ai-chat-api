# AI Chat API

A REST API for chatting with Google Gemini, with conversation memory, streaming replies, authentication and usage tracking.

## Features

- Conversation history stored in PostgreSQL
- Streaming replies using Server-Sent Events (SSE)
- Signup and login with JWT, with passwords hashed using bcrypt
- Role-based access (`user` and `admin`) and conversation ownership checks
- Rate limiting per user and per IP address
- Token usage tracking with an admin report

## Tech stack

Node.js, TypeScript, Express 5, PostgreSQL, Gemini API

## Project structure

```
src/
├── server.ts      app setup, admin and health routes
├── auth.ts        register and login
├── chat.ts        chat and streaming routes
├── llm.ts         Gemini calls
├── middleware.ts  authentication and role checks
├── rateLimit.ts   rate limiters
└── db.ts          database connection
schema.sql         database tables
```

## Setup

Requires Node.js 20.6+ and PostgreSQL.

1. Run `npm install`.
2. Create a database named `ai_chat` and run `schema.sql` on it.
3. Create a `.env` file in the project root:

   ```
   GEMINI_API_KEY=your_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   DATABASE_URL=postgresql://postgres:your_password@localhost:5432/ai_chat
   JWT_SECRET=a_long_random_string
   ```

4. Run `npm run dev`. The server starts at `http://localhost:3000`.

## API

| Method | Route | Access | Description |
|---|---|---|---|
| POST | `/auth/register` | Public | Create an account (password of 8+ characters) |
| POST | `/auth/login` | Public | Get a JWT, valid for 1 hour |
| POST | `/chat` | Logged in | Send a message and get the full reply |
| POST | `/chat/stream` | Logged in | Send a message and stream the reply |
| GET | `/admin/users` | Admin | List users |
| GET | `/admin/usage` | Admin | Requests and tokens per user |
| GET | `/health/db` | Public | Check the database connection |

Protected routes need the header `Authorization: Bearer <token>`.

### Example

`POST /chat`

```json
{ "message": "My name is Rohit" }
```

Response (the reply text will vary):

```json
{ "conversationId": 1, "reply": "Nice to meet you, Rohit!" }
```

Include `conversationId` in the next request to continue the conversation.

`POST /chat/stream` takes the same body and sends events in this order:

```
data: {"conversationId":1}
data: {"text":"Nice to "}
data: {"text":"meet you!"}
data: {"done":true}
```

### Creating an admin

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

## Design decisions

- Only the last 20 messages are sent to the model, to limit cost and input size.
- Admin routes read the role from the database, so a demotion takes effect immediately.
- Users get a 404 for conversations they don't own, so IDs aren't revealed.
- SQL queries are parameterised to prevent SQL injection.
- Rate limits: 5 chat requests per minute per user, 10 auth requests per 15 minutes per IP.

## Known limitations

- Rate limit counts are held in memory, so they reset on restart. Redis would fix this.
- Token usage isn't recorded if a client disconnects during a stream.

## Roadmap

- Deployment