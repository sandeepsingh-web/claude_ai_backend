# Claude Backend — NestJS

Secure NestJS backend that proxies the Anthropic API for the Claude.ai clone. Keeps your API key on the server, adds rate limiting, CORS control, request validation, and streaming support.

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
cd claude-backend
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env → paste your Anthropic API key

# 3. Start development server
npm run start:dev
```

Server starts at **http://localhost:3001**

---

## 🔑 Environment Variables

| Variable | Default | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | **Required.** Your Anthropic API key |
| `PORT` | `3001` | Server port |
| `NODE_ENV` | `development` | `development` or `production` |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated CORS origins |
| `THROTTLE_LIMIT` | `60` | Max requests per window per IP |
| `THROTTLE_TTL` | `60000` | Rate limit window in ms |

---

## 📡 API Endpoints

### `POST /api/chat`
Standard (non-streaming) completion.

**Request:**
```json
{
  "messages": [
    { "role": "user", "content": "Hello!" }
  ],
  "model": "claude-sonnet-4-5",
  "max_tokens": 1024
}
```

**Response:**
```json
{
  "id": "msg_01XFDUDYJgAACzvnptvVoYEL",
  "model": "claude-sonnet-4-5",
  "role": "assistant",
  "content": "Hello! How can I help you today?",
  "usage": { "input_tokens": 10, "output_tokens": 12 },
  "stop_reason": "end_turn"
}
```

---

### `POST /api/chat/stream`
Streaming completion via **Server-Sent Events**.

Same request body as `/api/chat`. Response is an SSE stream — events are forwarded directly from the Anthropic API.

**SSE Event format:**
```
data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hello"}}

data: [DONE]
```

---

### `GET /api/models`
Returns available models.

```json
{
  "models": [
    { "id": "claude-opus-4-5",           "name": "Claude Opus",   "description": "Most powerful" },
    { "id": "claude-sonnet-4-5",         "name": "Claude Sonnet", "description": "Balanced" },
    { "id": "claude-haiku-4-5-20251001", "name": "Claude Haiku",  "description": "Fastest" }
  ]
}
```

---

### `GET /api/health`
Health check for Docker / K8s probes.

```json
{
  "status": "ok",
  "timestamp": "2026-03-18T10:00:00.000Z",
  "apiKeyConfigured": true,
  "defaultModel": "claude-sonnet-4-5"
}
```

---

## 📁 Project Structure

```
claude-backend/
├── src/
│   ├── chat/
│   │   ├── dto/
│   │   │   └── chat.dto.ts        ← Request/response DTOs + validation
│   │   ├── chat.controller.ts     ← Route handlers
│   │   ├── chat.service.ts        ← Anthropic API logic + streaming
│   │   └── chat.module.ts
│   ├── config/
│   │   └── configuration.ts       ← Typed config factory
│   ├── app.module.ts              ← Root module (ConfigModule, ThrottlerModule)
│   └── main.ts                    ← Bootstrap (CORS, Helmet, ValidationPipe)
├── FRONTEND_useApi.js             ← Drop this into claude-clone/src/hooks/
├── .env.example
├── nest-cli.json
├── tsconfig.json
└── package.json
```

---

## 🔗 Connecting the React Frontend

1. Copy `FRONTEND_useApi.js` → replace `claude-clone/src/hooks/useApi.js`

2. Add to your React `.env`:
```
REACT_APP_API_URL=http://localhost:3001
```

3. The frontend now calls your backend instead of Anthropic directly. Your API key stays safe on the server.

---

## 🛡️ Security Features

| Feature | Implementation |
|---|---|
| **API key hidden** | Never sent to browser — stays in `.env` |
| **Helmet** | HTTP security headers on every response |
| **CORS** | Whitelist-based origin control |
| **Rate limiting** | `@nestjs/throttler` — 60 req/min per IP by default |
| **Input validation** | `class-validator` DTOs — rejects malformed requests |
| **Model allowlist** | Only whitelisted model IDs accepted |

---

## 🏗️ Build for Production

```bash
npm run build
npm run start:prod
```

### Docker (optional)

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
EXPOSE 3001
CMD ["node", "dist/main"]
```

---

## 🧪 Test endpoints with curl

```bash
# Health check
curl http://localhost:3001/api/health

# Non-streaming chat
curl -X POST http://localhost:3001/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Say hello!"}]}'

# Streaming chat
curl -X POST http://localhost:3001/api/chat/stream \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Count to 5"}]}' \
  --no-buffer
```
