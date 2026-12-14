# Schema and access diagrams

(GitHub, VS Code with a Mermaid extension and Antigravity all render the diagrams below.)

## 1. Data model
```mermaid
erDiagram
  USER ||--o{ SESSION : "has"
  USER ||--o{ AUTHTOKEN : "verify/reset"
  USER ||--o{ RESERVATION : "makes"
  USER ||--o{ READINGLIST : "owns"
  USER ||--o{ READINGPROGRESS : "has"
  USER ||--o{ CONVERSATION : "owns"
  USER ||--o{ AGENTRUN : "owns"
  USER ||--o{ CLUBMEMBERSHIP : "joins"
  USER ||--o{ AUDIT : "actor"
  USER ||--o{ INVITATION : "invited by admin"
  BOOK ||--o{ RESERVATION : "reserved"
  BOOK ||--o{ READINGPROGRESS : "about"
  BOOK ||--o{ DOCUMENT : "excerpts"
  PICKUPWINDOW ||--o{ RESERVATION : "collect in"
  CLUB ||--o{ CLUBMEMBERSHIP : "has"
  CLUB ||--o{ MEETING : "schedules"
  CLUB ||--o{ DOCUMENT : "club material"
  DOCUMENT ||--|| DOCUMENTTEXT : "extracted text"
  DOCUMENT ||--o{ CHUNK : "split into"
  BOOK { string title  array embedding  number availableNew  number heldNew  string catalogStatus }
  CHUNK { string kind  objectId bookId  objectId clubId  number chapter  bool active  array embedding  string embeddingModel }
  CLUBMEMBERSHIP { string role "member or moderator"  string status "active or removed" }
```
Vector indexes (Atlas): `books_vector_index` on `books.embedding`, `chunks_vector_index` on `chunks.embedding`
(filter fields: active, kind, bookId, clubId, chapter).

## 2. Who may do what
| Action | Public | Reader | Club moderator (own club) | Bookseller | Admin |
|---|---|---|---|---|---|
| Browse books, clubs, pickup windows | yes | yes | yes | yes | yes |
| Semantic search | yes | yes | yes | yes | yes |
| Reserve / cancel own hold, reading lists, progress | - | yes (own only) | yes | yes | yes |
| Join / leave club | - | yes | - | yes | yes |
| Chat / agent | - | yes (own conversations) | yes | yes | yes |
| Club chat, club material | - | only if active member | yes | only if member | only if member |
| Edit club rules, schedule meetings, remove members | - | - | yes | - | members only (audited) |
| Create / edit books, change stock, mark collected, pickup windows | - | - | - | yes | - |
| Upload store policies / excerpts, re-embed | - | - | - | yes | - |
| Upload club material | - | - | yes (own club) | - | - |
| Change catalog status of a book | - | - | - | - | yes (reason + audit) |
| Grant staff roles, invitations, club moderators, audit log | - | - | - | - | yes |
Signup creates only "reader". Staff roles come from an admin (direct grant or an expiring invitation).

## 3. Agent: propose, then confirm
```mermaid
sequenceDiagram
  participant U as User (session)
  participant API as POST /api/reading-agent
  participant A as Agent (qwen3:8b + 3 tools)
  participant DB as MongoDB
  participant C as POST /api/agent-runs/:id/confirm
  U->>API: message (+ clubId)
  API->>API: check club membership from session
  API->>A: run (max 12 steps, timeout)
  A->>DB: searchCatalog / checkStockAndLength / compareClubConstraints
  A-->>API: answer text
  API->>API: build PROPOSAL from tool results (code, not model)
  API->>DB: save AgentRun (tool name, input, status, duration)
  API-->>U: proposal + actions (nothing changed yet)
  U->>C: confirm action + bookId
  C->>DB: re-check owner, proposal membership, permission, stock
  C->>DB: apply once (atomic)
```
