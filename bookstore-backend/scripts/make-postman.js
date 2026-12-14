// Generates postman/bookstore.postman_collection.json   (npm run postman)
import { writeFileSync, mkdirSync } from "node:fs";

const json = (obj) => ({ mode: "raw", raw: JSON.stringify(obj, null, 2), options: { raw: { language: "json" } } });
const req = (name, method, path, body, test) => ({
  name,
  event: test ? [{ listen: "test", script: { type: "text/javascript", exec: test.split("\n") } }] : undefined,
  request: {
    method,
    header: [
      { key: "Content-Type", value: "application/json" },
      { key: "x-csrf-token", value: "{{csrf}}" }, // needed for POST/PATCH/DELETE when logged in
    ],
    url: { raw: `{{baseUrl}}${path}`, host: ["{{baseUrl}}"], path: path.split("?")[0].split("/").filter(Boolean), query: path.includes("?") ? path.split("?")[1].split("&").map((p) => ({ key: p.split("=")[0], value: p.split("=")[1] })) : undefined },
    body: body ? json(body) : undefined,
  },
});
const saveCsrf = 'const j = pm.response.json();\nif (j.csrfToken) pm.collectionVariables.set("csrf", j.csrfToken);';
const login = (label, email) => req(`Login as ${label}`, "POST", "/api/auth/login", { email, password: "Demo@12345" }, saveCsrf);

const folders = [
  { name: "0 Auth", item: [
    req("Register", "POST", "/api/auth/register", { name: "Demo Person", email: "demo.person@test.dev", password: "Passw0rd!" }),
    req("Dev inbox (verification mail)", "GET", "/api/dev/mails?to=demo.person@test.dev"),
    req("Verify email (paste token)", "POST", "/api/auth/verify-email", { token: "PASTE_TOKEN_FROM_MAIL" }),
    login("reader1", "reader1@bookstore.test"),
    req("Me", "GET", "/api/auth/me", null, saveCsrf),
    req("Forgot password", "POST", "/api/auth/forgot-password", { email: "reader1@bookstore.test" }),
    req("Reset password (paste token)", "POST", "/api/auth/reset-password", { token: "PASTE_TOKEN", newPassword: "Demo@12345" }),
    req("Change password", "POST", "/api/auth/change-password", { currentPassword: "Demo@12345", newPassword: "Demo@12345" }, saveCsrf),
    req("Logout", "POST", "/api/auth/logout"),
  ]},
  { name: "1 Seeded role logins", item: [
    login("admin", "admin@bookstore.test"),
    login("bookseller", "bookseller@bookstore.test"),
    login("club moderator (Mira)", "moderator@bookstore.test"),
    login("reader1", "reader1@bookstore.test"),
    login("reader2", "reader2@bookstore.test"),
  ]},
  { name: "2 Catalog (public)", item: [
    req("List books", "GET", "/api/books?genre=mystery"),
    req("Genres and themes", "GET", "/api/books/themes"),
    req("Semantic search", "POST", "/api/books/search", { query: "cosy small-town mystery with a lighthouse", maxPages: 250 }),
    req("Clubs", "GET", "/api/clubs"),
  ]},
  { name: "2b Pickup windows (public list)", item: [
    req("List pickup windows", "GET", "/api/pickup-windows"),
  ]},
  { name: "3 Reader", item: [
    req("My reservations", "GET", "/api/reservations/mine"),
    req("Reserve (optional pickupWindowId)", "POST", "/api/books/BOOK_ID/reservations", { condition: "new", pickupWindowId: "WINDOW_ID" }),
    req("Cancel reservation", "POST", "/api/reservations/RESERVATION_ID/cancellation"),
    req("Create reading list", "POST", "/api/reading-lists", { name: "Winter", bookIds: ["BOOK_ID"] }),
    req("Save reading progress", "PATCH", "/api/reading-progress", { bookId: "BOOK_ID", chapter: 2, visibility: "club" }),
    req("Join club", "POST", "/api/clubs/CLUB_ID/join", { declaredChapter: 1, progressVisibility: "private" }),
  ]},
  { name: "4 AI (login first)", item: [
    req("Chat - store policy", "POST", "/api/book-chat", { message: "When can I collect a reserved book?" }),
    req("Chat - book with spoiler limit", "POST", "/api/book-chat", { message: "What did the baker say about the mayor?", bookId: "BOOK_ID", declaredChapter: 2 }),
    req("Reading agent (proposal only)", "POST", "/api/reading-agent", { message: "Find a short mystery for our next club meeting", clubId: "CLUB_ID", groupSize: 3 }),
    req("Confirm agent action", "POST", "/api/agent-runs/RUN_ID/confirm", { action: "select_club_book", bookId: "BOOK_ID" }),
    req("Agent run details", "GET", "/api/agent-runs/RUN_ID"),
    req("My conversations", "GET", "/api/conversations"),
  ]},
  { name: "5 Bookseller (login as bookseller)", item: [
    req("Create book", "POST", "/api/books", { title: "Postman Test Book", author: "A. Tester", genres: ["mystery"], themes: ["testing"], synopsis: "A short test book created from Postman to try the API.", pageCount: 120, availableNew: 2 }),
    req("Change stock", "PATCH", "/api/books/BOOK_ID/stock", { newDelta: 3, reason: "New delivery" }),
    req("Reindex embeddings", "POST", "/api/books/reindex"),
    req("Holds waiting for collection", "GET", "/api/reservations/staff"),
    req("Mark collected", "POST", "/api/reservations/RESERVATION_ID/collection"),
    req("Create pickup window", "POST", "/api/pickup-windows", { startsAt: "2030-01-10T11:00:00.000Z", endsAt: "2030-01-10T13:00:00.000Z", capacity: 5, note: "Front desk" }),
    req("Re-embed documents after a model change", "POST", "/api/documents/reembed"),
    req("List documents (status view)", "GET", "/api/documents"),
    req("Retry failed document", "POST", "/api/documents/DOC_ID/retry"),
    { name: "Upload document (form-data: file, title, kind)", request: { method: "POST", header: [{ key: "x-csrf-token", value: "{{csrf}}" }], url: { raw: "{{baseUrl}}/api/documents", host: ["{{baseUrl}}"], path: ["api", "documents"] }, body: { mode: "formdata", formdata: [{ key: "file", type: "file" }, { key: "title", value: "Store policies v2", type: "text" }, { key: "kind", value: "store_policy", type: "text" }] } } },
  ]},
  { name: "6 Club moderator (login as moderator)", item: [
    req("Update club rules", "PATCH", "/api/clubs/CLUB_ID", { discussionRules: "No spoilers beyond the agreed chapter.", maxPagesPerDay: 30 }),
    req("Schedule meeting", "POST", "/api/clubs/CLUB_ID/meetings", { meetingDate: "2030-01-15T17:00:00.000Z", location: "Reading corner", readThroughChapter: 3 }),
    req("Remove member", "DELETE", "/api/clubs/CLUB_ID/members/USER_ID", { reason: "Repeated rule breaking" }),
  ]},
  { name: "7 Admin (login as admin)", item: [
    req("Find users", "GET", "/api/users?q=reader"),
    req("Grant staff role", "PATCH", "/api/users/USER_ID/staff-role", { role: "bookseller", reason: "New shop assistant" }),
    req("Add club moderator", "POST", "/api/clubs/CLUB_ID/moderators", { userId: "USER_ID", action: "add", reason: "Volunteer moderator" }),
    req("Invite staff by email (expires in 72h)", "POST", "/api/invitations", { email: "reader2@bookstore.test", role: "bookseller", reason: "Weekend shop assistant" }),
    req("List invitations", "GET", "/api/invitations"),
    req("Accept invitation (login as the invited user)", "POST", "/api/invitations/accept", { token: "PASTE_TOKEN_FROM_DEV_MAIL" }),
    req("Audit events", "GET", "/api/audit-events"),
  ]},
];

mkdirSync("postman", { recursive: true });
writeFileSync(
  "postman/bookstore.postman_collection.json",
  JSON.stringify({
    info: { name: "Independent Bookstore API", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json", description: "Login first (folder 1). Postman keeps the cookie; the login test script saves {{csrf}}. Replace BOOK_ID / CLUB_ID / ... with real ids from the responses." },
    variable: [{ key: "baseUrl", value: "http://localhost:4000" }, { key: "csrf", value: "" }],
    item: folders,
  }, null, 2)
);
console.log("postman/bookstore.postman_collection.json written");
