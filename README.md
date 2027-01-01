# AI Chat API

A REST API that chats with Google Gemini and remembers the conversation.

## Tech stack

Node.js, TypeScript, Express, PostgreSQL, Gemini API

## How it works

Client → Express → load the last 20 messages from PostgreSQL → Gemini → save the question and reply → response

## Setup

Requires Node.js 20.6+ and PostgreSQL.

1. Run `npm install`.
2. Create a PostgreSQL database named `ai_chat` and run `schema.sql` on it.
3. Create a `.env` file in the project root:

   ```
   GEMINI_API_KEY=your_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   DATABASE_URL=postgresql://postgres:your_password@localhost:5432/ai_chat
   ```

4. Run `npm run dev`. The server starts at `http://localhost:3000`.

## API

`POST /chat`

```json
{ "message": "My name is Rohit" }
```

Response (the reply text will vary):

```json
{ "conversationId": 1, "reply": "Nice to meet you, Rohit!" }
```

Send the same `conversationId` with your next message to continue the conversation.

`GET /health/db` checks the database connection.

`POST /chat/stream` streams the reply using Server-Sent Events (requires a token)

Rate limits: 5 chat requests per minute per user, 10 auth attempts per 15 minutes per IP.

## Design decisions

- Only the last 20 messages are sent to the model, to limit cost and input size.
- Model calls have a 30 second timeout.
- SQL queries are parameterised to prevent SQL injection.

## Roadmap

- JWT authentication (conversations are not yet private)
- Streaming responses
- Rate limiting and token usage tracking
- Deployment

## Authentication

- `POST /auth/register` and `POST /auth/login` (returns a JWT, valid for 1 hour)
- `POST /chat` requires `Authorization: Bearer <token>`
- Users can access only their own conversations
- `GET /admin/users` is for admins only