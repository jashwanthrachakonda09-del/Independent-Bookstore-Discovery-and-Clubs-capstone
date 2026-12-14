# Independent Bookstore Discovery and Clubs (Project 19) - Backend

AI powered bookstore: semantic book discovery, real local stock + reservations, reading clubs,
spoiler-aware RAG chat and a bounded reading agent.
Stack: Node.js + Express 5, Mongoose 9, MongoDB Atlas (+ Vector Search), Ollama, LangChain JS, Zod.

> Status: backend complete. The React frontend is in `../bookstore-frontend` (see the README in the parent folder).

## 1. Setup (first time)

```bash
npm install
cp .env.example .env        # then fill DB_URL (Atlas). Never commit .env
```
Ollama must be running with these models (only these are used):

| Purpose | Model | Notes |
|---|---|---|
| embeddings | `nomic-embed-text:latest` | 768 dimensions (default in `.env`) |
| chat + agent | `qwen3:8b` | thinking is switched off in code |
| (optional) embeddings | `qwen3-embedding:4b` | set `EMBEDDING_MODEL` + `EMBEDDING_DIMENSIONS=2560`, recreate indexes, reseed |

```bash
npm run seed            # demo users, 13 books, documents + embeddings, 2 clubs
npm run create-indexes  # creates the 2 Atlas vector indexes (wait ~1 min until READY in Atlas)
npm run dev             # http://localhost:4000/api/health
```
In Atlas: Network Access must allow your IP. (If `create-indexes` fails, create the indexes in the Atlas UI:
Search Indexes -> Create -> Vector Search, JSON editor, using the fields in `scripts/create-vector-indexes.js`.)

**First administrator in a real deployment:** `npm run create-admin` (signup can never create staff).

### Demo accounts (password `Demo@12345`)
| Email | Role |
|---|---|
| admin@bookstore.test | admin |
| bookseller@bookstore.test | bookseller |
| moderator@bookstore.test | reader + moderator of *Tuesday Mystery Club* |
| reader1@bookstore.test | reader (club member, reading chapter 2 of the Lantern book) |
| reader2@bookstore.test | reader (chapter 4, holds one reservation) |

Verification / reset emails are saved in MongoDB: `GET /api/dev/mails?to=email` (disabled in production).

## 2. Folder map (same style as the reference repo)
```
server.js            connects to MongoDB, starts the app   |  app.js  middleware + routers
config.js            every setting from .env
models/              Mongoose schemas (strict:"throw", timestamps, versionKey:false)
api/                 *.router.js  - one router per feature
middleware/          auth (session, roles), csrf, rate-limit, upload, validate, errors
services/            business logic: embeddings, vector search, reservations, RAG, agent
tools/               the 3 agent tools (zod schemas)
scripts/             seed, create-admin, create-vector-indexes, make-postman
eval/                19 AI evaluation queries + runner
tests/               24 automated tests
postman/             Postman collection
```

## 3. API summary
Public: `GET /api/pickup-windows`, `GET /api/books`, `/api/books/themes`, `/api/books/:id`, `POST /api/books/search` (semantic), `GET /api/clubs`, `/api/clubs/:id`.
Auth: `POST /api/auth/register | verify-email | login | forgot-password | reset-password | logout | change-password`, `GET /api/auth/me`.
Reader: `POST /api/books/:id/reservations`, `GET /api/reservations/mine`, `POST /api/reservations/:id/cancellation`, `/api/reading-lists`, `PATCH /api/reading-progress`, `POST /api/clubs/:id/join`.
Bookseller: `POST/PATCH /api/books`, `PATCH /api/books/:id/stock`, `POST /api/reservations/:id/collection`, `/api/documents` (upload, status, retry, approval, delete, `POST /api/documents/reembed` after changing the embedding model), `/api/pickup-windows` (create, change capacity, delete).
Club moderator: `PATCH /api/clubs/:id`, `POST /api/clubs/:id/meetings`, `DELETE /api/clubs/:id/members/:userId`.
Admin: `PATCH /api/users/:id/staff-role`, `POST/GET/DELETE /api/invitations` (expiring staff invitations; the invited user calls `POST /api/invitations/accept`), `POST /api/clubs/:id/moderators`, `GET /api/audit-events`.
AI (logged in): `POST /api/book-chat`, `POST /api/reading-agent`, `POST /api/agent-runs/:id/confirm`, `GET /api/agent-runs/:id`.

## 4. How the AI parts work
* **Semantic discovery** - the question is embedded, Atlas `$vectorSearch` ranks books by meaning, then *exact* filters
  (max pages, genre) are applied. Availability always comes from stock numbers, never from the model.
* **Spoiler-aware RAG** - every excerpt chunk stores its chapter. The reader's boundary (declared chapter, else saved
  progress) becomes a **pre-filter** `chapter <= boundary` *inside* the vector search. Unknown progress = chapter 0 only
  (spoiler-free catalog description) plus a note asking for progress. Sources are shown next to every answer;
  missing evidence returns a fixed "not enough information" message.
* **Reading agent** - tools: `searchCatalog` -> `checkStockAndLength` -> `compareClubConstraints`. The user and club come from the
  login session, never from model arguments. Max 12 steps, 240 s timeout. Every tool call is saved (name, validated input,
  status, duration, error). The **proposal is built by code** from tool results; the model only writes the explanation.
  A failed tool makes the run `incomplete`, never a success. The agent cannot reserve or pick a club book:
  `POST /api/agent-runs/:id/confirm` re-checks permission, proposal membership and stock, once per run.

## 5. Security checklist (from the brief)
verified email | bcrypt hashing | expiring single-use tokens (hashed in DB) | opaque server sessions, HttpOnly cookie, Secure in production,
rotated at login, revoked on logout/reset/change | CSRF header + Origin check | CORS allow-list | login/email/AI rate limits |
roles + ownership checked on every route and inside tools | least-privilege signup | admin role changes need a reason + audit entry |
private data (reading lists, progress, conversations, agent runs) filtered by `userId` | upload type/size/magic-byte checks.

## 6. Tests and evaluation
```bash
# automated tests (use a LOCAL mongod, never Atlas; fake embeddings; fake chat models)
mongod --dbpath ./tmp-data --port 27018 &
bash tests/run-local.sh
# AI evaluation against the REAL stack (server running, Ollama on, Atlas indexes READY)
npm run eval
```
Tests cover: signup/verify/login, CSRF, password reset, forbidden roles, **simultaneous reservation of the last copy**,
duplicate hold, expiring holds, cross-user access, PDF upload + bad files + failed state + retry without duplicate chunks,
spoiler boundaries, "not enough information", club membership, agent proposal + confirmation, **tool failure**, no-tool agent.

### Fill in after you run `npm run eval` on your machine
| Item | Value |
|---|---|
| Chat model | qwen3:8b |
| Embedding model | nomic-embed-text:latest (768) |
| Hardware | _(your CPU / GPU / RAM)_ |
| Observed latency (search / chat / agent) | _(from eval output)_ |
| Eval pass rate | _(x / 19)_ |

## 7. Known limitations
* `MIN_RAG_SCORE=0.75` is a starting guess; tune it with `npm run eval`.
* PDF support is text-based only (no OCR).
* Matches are explained with genres/themes, never invented plot.
* The agent depends on the local model calling tools correctly; qwen3:8b usually does, but check `agent-runs` when it does not.

## 8. Not done yet
Demo recording and the hardware / latency table (fill in after `npm run eval` on your machine).
