# Stella: AI customer support chatbot

*[Version française](README.fr.md)*

> An AI-powered virtual assistant for customer support, with conversation history, an admin dashboard and real-time notifications.

**[Live demo](https://chatbot-api-wine.vercel.app)**

> Demo account (standard user, no admin access): `demo@stella.com` / `Demo1234`
>
> API: https://chatbot-api-server-sooty.vercel.app

---

## Preview

![Home page](./screenshots/home.png)
![Chat interface with history sidebar](./screenshots/chat.png)
![History mode](./screenshots/history.png)
![Admin dashboard](./screenshots/dashboard.png)

---

## Features

- **Real-time AI chat** over WebSockets (Socket.io), with no page reload
- **Hybrid NLP**: rule-based intent detection, sentiment analysis and a Gemini fallback
- **Conversation history**: collapsible sidebar, navigation between past sessions
- **Inactivity timeout**: a new conversation starts after 3 min (dev) or 48 h (prod) of inactivity, with a toast notification. Locally a scanner checks every 30 s; on Vercel the switch happens on the next message
- **JWT auth**: access token (15 min) and refresh token (7 days) in an httpOnly cookie
- **Admin dashboard**: global statistics, user management, top intents
- **Secured setup route**: the first admin is created with an environment secret, and the route is disabled automatically afterwards
- **AI fallback**: automatic cascade between Gemini models if one is unavailable

---

## Tech stack

| Layer | Technology |
|--------|-------------|
| Frontend | React, React Router, Socket.io-client |
| Backend | Node.js, Express.js, Socket.io |
| Database | PostgreSQL (Neon) |
| AI | Google Gemini 3.5 Flash-Lite (with 3.8 Flash as fallback) |
| Auth | JWT (access + refresh), bcrypt |
| Deployment | Vercel (frontend, and backend as a Vercel Function with WebSockets), Neon (DB) |

---

## Architecture

```
├── server/
│   ├── controllers/
│   │   ├── auth.js        # register, login, logout, refresh, admin setup
│   │   ├── chat.js        # handleChat, getHistory, NLP, Gemini
│   │   └── admin.js       # stats, users, top intents
│   ├── middleware/
│   │   ├── auth.js        # JWT check
│   │   └── admin.js       # admin role check
│   ├── routes/
│   │   ├── auth.js
│   │   ├── chat.js
│   │   └── admin.js
│   ├── config/
│   │   ├── db.js          # PostgreSQL pool
│   │   └── migration.js   # table creation (idempotent, with retry)
│   ├── tests/             # Jest + Supertest (Gemini mocked)
│   ├── api/
│   │   └── server.js      # Vercel Function entry point
│   ├── vercel.json        # sends every route to api/server.js
│   └── index.js           # Express + Socket.io + inactivity scanner (local)
│
└── client/
    └── src/
        ├── pages/
        │   ├── Chat.jsx       # chat interface + history sidebar
        │   ├── Dashboard.jsx  # admin dashboard
        │   ├── Login.jsx
        │   ├── Register.jsx
        │   └── Home.jsx
        └── api.js             # apiFetch with automatic token refresh
```

### Database schema

```
users
  id, firstname, lastname, email, password, role

conversations
  id, user_id (foreign key to users), status (active/inactive), last_activity, created_at

messages
  id, conversation_id (foreign key to conversations), sender (user/bot), content, intention, created_at
```

---

## Running locally

### Requirements
- Node.js 18+
- PostgreSQL

### Backend

```bash
cd server
npm install
```

Create a `.env` file:

```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://user:password@localhost:5432/stella
JWT_ACCESS_SECRET=your_access_secret
JWT_REFRESH_SECRET=your_refresh_secret
GEMINI_API_KEY=your_gemini_key
SETUP_SECRET=your_setup_secret
CORS_ORIGIN=http://localhost:5173
```

```bash
npm run migrate
npm run dev
```

Tests (Gemini mocked, a PostgreSQL database is required):

```bash
npm test
```

### Frontend

```bash
cd client
npm install
npm run dev
```

By default the frontend calls the production API. To work locally, create `client/.env.local` with `VITE_API_URL=http://localhost:3000`.

### Create the first admin

```bash
curl -X POST http://localhost:3000/auth/setup \
  -H "Content-Type: application/json" \
  -d '{
    "secret": "your_setup_secret",
    "email": "admin@example.com",
    "password": "password",
    "firstname": "Admin",
    "lastname": "Stella"
  }'
```

On Windows PowerShell (where `curl` is an alias of `Invoke-WebRequest`):

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/auth/setup" -ContentType "application/json" -Body '{"secret":"your_setup_secret","email":"admin@example.com","password":"password","firstname":"Admin","lastname":"Stella"}'
```

Once an admin exists, the route answers `409` and can no longer be used.

### Deploying on Vercel

Two Vercel projects on the same repository:

- **Frontend**: root directory `client`, variable `VITE_API_URL` set to the backend URL.
- **Backend**: root directory `server`. `api/server.js` exports the HTTP server (Express + Socket.io) and `vercel.json` sends every route to it. The migration runs on cold start. Variables: `DATABASE_URL`, `NODE_ENV=production`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GEMINI_API_KEY`, `SETUP_SECRET`, `CORS_ORIGIN`.

On Vercel, a WebSocket connection is closed when the function reaches its maximum duration; the Socket.io client reconnects automatically.

---

## What I would do differently

- **SOLID architecture from the start**: `controllers/chat.js` carries too many responsibilities (NLP, DB access, business logic). Splitting it into service and repository layers would have made the code easier to maintain.
- **Tests from the start**: the tests (Jest + Supertest on auth and chat) were added afterwards. Written during development, they would have prevented several regressions.
- **Multi-tenancy**: the project is designed for a single user at a time. A real SaaS architecture would need an `organizations` table and per-tenant data isolation.
- **Typed environment variables**: variables are not validated at startup. A Zod schema on `.env` would have avoided silent errors in production.

---

## Author

**Précieux Fassinou**, [GitHub](https://github.com/precieuxfassinou)
