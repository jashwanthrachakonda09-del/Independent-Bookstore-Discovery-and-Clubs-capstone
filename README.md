# Page Turner Books - Independent Bookstore Discovery and Clubs (Project 19)

Full stack AI project: **React** (Vite) + **Express/MongoDB Atlas** + **Ollama** (local AI).

```
bookstore-project/
  bookstore-backend/    the API (Express 5, Mongoose, Atlas Vector Search, LangChain, Ollama)
  bookstore-frontend/   the website (React 19, React Router, plain CSS)
  docs/                 FRONTEND-WALKTHROUGH.md (explains the React code), schema/access diagrams are in bookstore-backend/docs
```

## Run it (Windows PowerShell, two terminals)

**Before you start:** Ollama is running (`ollama list` shows `nomic-embed-text:latest` and `qwen3:8b`) and your IP is allowed in Atlas (Network Access).

**Terminal 1 - backend**
```
cd bookstore-backend
npm install
npm run seed            # demo data (clears the bookstore collections first)
npm run create-indexes  # then wait until both vector indexes are READY in Atlas
npm start               # http://localhost:4000
```
The database address is in `bookstore-backend/.env` (`DB_URL`). Copy `.env.example` if you start from scratch.

**Terminal 2 - frontend**
```
cd bookstore-frontend
npm install
npm run dev             # http://localhost:5173  <- open this in the browser
```
The frontend sends every `/api/...` call to the backend automatically (see `vite.config.js`), so nothing else to configure.

## Demo accounts (password `Demo@12345`)
| Email | What to try |
|---|---|
| reader1@bookstore.test | reserve books, reading lists, progress, club chat, agent (reader) |
| reader2@bookstore.test | second reader (progress at chapter 4) |
| moderator@bookstore.test | moderator of *Tuesday Mystery Club*: tools, meetings, club documents, "make it the club book" |
| bookseller@bookstore.test | books and stock, holds, pickup windows, document upload, re-embed |
| admin@bookstore.test | staff roles, invitations, club moderators, audit log |

Emails (verification, password reset, staff invitation) are saved in the database. Read them at
`http://localhost:4000/api/dev/mails?to=the-email@example.com` and open the link inside.

## Screens
Catalog (keyword + smart AI search) · Book page (reserve with pickup window, reading progress, reading lists, spoiler-safe chat) ·
Clubs and club page (join, members, meetings, club assistant) · Assistant (shop chat with sources, reading agent with proposal + Confirm) ·
My reservations · Reading lists · Dashboard per role · Login, register, verify email, forgot/reset password, change password ·
Bookseller: books and stock, holds, pickup windows, documents (upload status, retry, revoke, delete) ·
Admin: users and roles, invitations, audit log · Moderator tools inside the club page.

## Tests
```
cd bookstore-backend && bash tests/run-local.sh       # 24 tests, needs a LOCAL mongod on port 27018 (never Atlas)
cd bookstore-backend && npm run eval                  # 19 AI evaluation queries against the real stack
cd bookstore-frontend && npm run lint && npm run build
cd bookstore-frontend && npm test                     # 11 screen tests; they need a backend on port 4100 (see below), otherwise they are skipped
```
Frontend tests start from a backend that uses the local test database:
```
# terminal A (bookstore-backend), PowerShell:
$env:DB_URL="mongodb://127.0.0.1:27018/bookstore_ui"; $env:VECTOR_BACKEND="local"; $env:EMBEDDING_PROVIDER="fake"; $env:EMBEDDING_DIMENSIONS="256"; $env:RATE_LIMIT_DISABLED="true"; $env:PORT="4100"
node scripts/seed.js ; node server.js
# terminal B (bookstore-frontend):
npm test
```

## What was verified and what was not
Verified in my test environment: 24 backend tests (local MongoDB, fake embeddings, fake chat models), lint + production build of the
frontend, and 11 screen tests that draw every screen against the real backend and database. Verified by you on Atlas earlier: semantic search.
**Not verified by me:** the real Ollama chat answers (`qwen3:8b`), the real agent run, and Atlas vector pre-filters on chunks (chat/agent).
Use the Assistant page and `npm run eval` for that first real run. The two AI endpoints are shown in the frontend test with realistic fake answers only.

## Brief checklist (PDF) - where it lives
Auth routes + sessions + CSRF + CORS + rate limit: `bookstore-backend/api/auth.router.js`, `middleware/` · Roles, ownership, invitations, audit: `api/*.router.js`, `services/club.service.js` ·
Semantic search: `services/book-search.service.js` · Spoiler-aware RAG: `services/rag.service.js` · Agent + tools + confirm: `services/agent*.js`, `tools/` ·
Documents pipeline: `services/document-ingest.service.js` · Postman: `bookstore-backend/postman/` · Diagrams: `bookstore-backend/docs/SCHEMA-AND-ACCESS.md` ·
Evaluation queries: `bookstore-backend/eval/queries.json` · Still to do by you: demo recording and the hardware/latency table in the backend README.
