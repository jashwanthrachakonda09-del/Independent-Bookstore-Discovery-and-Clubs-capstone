// Run with a local MongoDB (see README "Running the tests").
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import mongoose from "mongoose";
import { FakeListChatModel } from "@langchain/core/utils/testing";
import { FakeToolCallingModel } from "langchain";

import { env } from "../config.js";
import { app } from "../app.js";
import { createClient, login } from "./helpers.js";
import { UserModel } from "../models/user.model.js";
import { BookModel } from "../models/book.model.js";
import { ClubModel } from "../models/club.model.js";
import { ChunkModel } from "../models/chunk.model.js";
import { DocumentModel } from "../models/document.model.js";
import { answerQuestion, NOT_ENOUGH_INFO } from "../services/rag.service.js";
import { runReadingAgent } from "../services/agent.service.js";

let server, base;
before(async () => {
  assert.ok(env.dbUrl.includes("127.0.0.1"), "Tests must run on a LOCAL database, never Atlas!");
  execSync("node scripts/seed.js", { stdio: "ignore", env: process.env });
  await mongoose.connect(env.dbUrl);
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await mongoose.disconnect();
});

const as = async (email) => { const c = createClient(base); await login(c, email); return c; };
const bookId = async (title) => String((await BookModel.findOne({ title: new RegExp(title) }))._id);

// ---------------- AUTH ----------------
test("register -> verify email -> login -> me; signup can never create staff", async () => {
  const c = createClient(base);
  const reg = await c.request("POST", "/api/auth/register", { name: "New Person", email: "new@test.dev", password: "Passw0rd!", role: "admin" });
  assert.equal(reg.status, 201);
  // cannot login before verifying
  assert.equal((await c.request("POST", "/api/auth/login", { email: "new@test.dev", password: "Passw0rd!" })).status, 403);

  const mails = await c.request("GET", "/api/dev/mails?to=new@test.dev");
  const token = mails.json.mails[0].text.split("token=")[1];
  assert.equal((await c.request("POST", "/api/auth/verify-email", { token })).status, 200);
  // token is single use
  assert.equal((await c.request("POST", "/api/auth/verify-email", { token })).status, 400);

  const l = await login(c, "new@test.dev", "Passw0rd!");
  assert.equal(l.user.role, "reader"); // the "role: admin" in the body was ignored
  const me = await c.request("GET", "/api/auth/me");
  assert.equal(me.json.user.email, "new@test.dev");
});

test("wrong password and unknown email give the same answer", async () => {
  const c = createClient(base);
  const a = await c.request("POST", "/api/auth/login", { email: "reader1@bookstore.test", password: "wrong-Pass1" });
  const b = await c.request("POST", "/api/auth/login", { email: "nobody@bookstore.test", password: "wrong-Pass1" });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.json.message, b.json.message);
});

test("CSRF: changing request without the token is rejected", async () => {
  const c = await as("reader1@bookstore.test");
  c.clearCsrf();
  const r = await c.request("POST", "/api/reading-lists", { name: "x", bookIds: [] });
  assert.equal(r.status, 403);
});

test("forgot/reset password revokes all sessions", async () => {
  const c = await as("reader2@bookstore.test");
  const other = createClient(base);
  await other.request("POST", "/api/auth/forgot-password", { email: "reader2@bookstore.test" });
  const mails = await other.request("GET", "/api/dev/mails?to=reader2@bookstore.test");
  const token = mails.json.mails[0].text.split("token=")[1];
  assert.equal((await other.request("POST", "/api/auth/reset-password", { token, newPassword: "NewPass123" })).status, 200);
  assert.equal((await c.request("GET", "/api/auth/me")).status, 401); // old session is dead
  await login(other, "reader2@bookstore.test", "NewPass123");
  // put the demo password back for the other tests
  await other.request("POST", "/api/auth/change-password", { currentPassword: "NewPass123", newPassword: "Demo@12345" });
});

// ---------------- ROLES ----------------
test("readers cannot use staff routes; only admin grants roles", async () => {
  const reader = await as("reader1@bookstore.test");
  assert.equal((await reader.request("POST", "/api/books", {})).status, 403);
  assert.equal((await reader.request("PATCH", `/api/books/${await bookId("Lantern")}/stock`, { newDelta: 5, reason: "hack" })).status, 403);
  const target = await UserModel.findOne({ email: "reader2@bookstore.test" });
  assert.equal((await reader.request("PATCH", `/api/users/${target._id}/staff-role`, { role: "admin", reason: "let me in" })).status, 403);

  const admin = await as("admin@bookstore.test");
  const ok = await admin.request("PATCH", `/api/users/${target._id}/staff-role`, { role: "bookseller", reason: "new shop assistant" });
  assert.equal(ok.status, 200);
  const audit = await admin.request("GET", "/api/audit-events");
  assert.ok(audit.json.events.some((e) => e.action === "user.role_change"));
  await admin.request("PATCH", `/api/users/${target._id}/staff-role`, { role: "reader", reason: "test finished" });
});

// ---------------- RESERVATIONS ----------------
test("RACE: two readers reserve the LAST copy at the same moment -> exactly one wins", async () => {
  const id = await bookId("Lantern");
  await BookModel.updateOne({ _id: id }, { availableNew: 1, availableUsed: 0, heldNew: 0 });
  const a = await as("reader1@bookstore.test");
  const b = await as("reader2@bookstore.test");
  const [ra, rb] = await Promise.all([
    a.request("POST", `/api/books/${id}/reservations`, { condition: "new" }),
    b.request("POST", `/api/books/${id}/reservations`, { condition: "new" }),
  ]);
  assert.deepEqual([ra.status, rb.status].sort(), [201, 409]);
  const book = await BookModel.findById(id);
  assert.equal(book.availableNew, 0);
  assert.equal(book.heldNew, 1);
});

test("duplicate hold, unavailable title and cross-user cancel are blocked", async () => {
  const reader2 = await as("reader2@bookstore.test");
  const tide = await bookId("Tidewater");
  assert.equal((await reader2.request("POST", `/api/books/${tide}/reservations`, { condition: "new" })).status, 409); // already held
  assert.equal((await reader2.request("POST", `/api/books/${await bookId("Brass Almanac")}/reservations`, { condition: "new" })).status, 409);

  const mine = await reader2.request("GET", "/api/reservations/mine");
  const reservationId = mine.json.reservations[0]._id;
  const reader1 = await as("reader1@bookstore.test");
  assert.equal((await reader1.request("POST", `/api/reservations/${reservationId}/cancellation`)).status, 404);
  assert.equal((await reader2.request("POST", `/api/reservations/${reservationId}/cancellation`)).status, 200);
  assert.equal((await BookModel.findById(tide)).availableNew, 2); // copy is back on the shelf
});

test("expired holds go back on the shelf; bookseller can mark collection", async () => {
  const { ReservationModel } = await import("../models/reservation.model.js");
  const { expireStaleHolds } = await import("../services/reservation.service.js");
  const id = await bookId("Cardamom");
  const reader = await as("reader1@bookstore.test");
  const r = await reader.request("POST", `/api/books/${id}/reservations`, { condition: "used" });
  assert.equal(r.status, 201);
  await ReservationModel.updateOne({ _id: r.json.reservation._id }, { holdExpiresAt: new Date(Date.now() - 1000) });
  assert.equal(await expireStaleHolds(), 1);
  assert.equal((await BookModel.findById(id)).availableUsed, 1);

  const r2 = await reader.request("POST", `/api/books/${id}/reservations`, { condition: "new" });
  const seller = await as("bookseller@bookstore.test");
  assert.equal((await seller.request("POST", `/api/reservations/${r2.json.reservation._id}/collection`)).status, 200);
  assert.equal((await seller.request("POST", `/api/reservations/${r2.json.reservation._id}/collection`)).status, 409);
});

// ---------------- PRIVATE DATA ----------------
test("conversations, reading lists and agent runs are private to their owner", async () => {
  const reader1 = await as("reader1@bookstore.test");
  const reader2 = await as("reader2@bookstore.test");
  const list = await reader1.request("POST", "/api/reading-lists", { name: "Winter", bookIds: [await bookId("Lantern")] });
  assert.equal(list.status, 201);
  assert.equal((await reader2.request("DELETE", `/api/reading-lists/${list.json.list._id}`)).status, 404);
  assert.equal((await reader2.request("GET", "/api/reading-lists")).json.lists.length, 0);

  const user1 = await UserModel.findOne({ email: "reader1@bookstore.test" });
  const lantern = await bookId("Lantern");
  const chat = await answerQuestion({
    user: user1, question: "When can I pick up my books?", model: new FakeListChatModel({ responses: ["Mon-Sat 10am-7pm [1]"] }),
  });
  assert.equal((await reader2.request("GET", `/api/conversations/${chat.conversationId}`)).status, 404);
  assert.equal((await reader1.request("GET", `/api/conversations/${chat.conversationId}`)).status, 200);
  assert.ok(lantern);
});

// ---------------- DOCUMENTS ----------------
function multipart(fields, fileName, mime, buffer) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append("file", new Blob([buffer], { type: mime }), fileName);
  return form;
}
test("document upload: PDF -> ready with page refs; bad files rejected; failed state is visible", async () => {
  const seller = createClient(base);
  const l = await login(seller, "bookseller@bookstore.test");
  // we need the raw cookie for FormData uploads
  const raw = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "bookseller@bookstore.test", password: "Demo@12345" }) });
  const cookie = raw.headers.getSetCookie()[0].split(";")[0];
  const csrf = (await raw.json()).csrfToken;
  const send = async (fields, name, mime, buf) =>
    fetch(base + "/api/documents", { method: "POST", headers: { cookie, "x-csrf-token": csrf }, body: multipart(fields, name, mime, buf) });
  const status = async (id) => {
    for (let i = 0; i < 50; i++) {
      const r = await (await fetch(base + `/api/documents/${id}`, { headers: { cookie } })).json();
      if (["ready", "failed"].includes(r.document.status)) return r.document;
      await new Promise((x) => setTimeout(x, 100));
    }
  };

  // good PDF
  const pdf = await send({ title: "Shop extras", kind: "store_policy" }, "extras.pdf", "application/pdf", readFileSync("tests/fixtures/sample.pdf"));
  assert.equal(pdf.status, 202);
  const doc = await status((await pdf.json()).document._id);
  assert.equal(doc.status, "ready");
  const chunks = await ChunkModel.find({ documentId: doc._id }).sort({ chunkIndex: 1 });
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].pageStart, 1);
  assert.equal(chunks[1].chapter, 2);

  // wrong type is rejected before any work
  const bad = await send({ title: "Not allowed", kind: "store_policy" }, "evil.exe", "application/octet-stream", Buffer.from("MZ"));
  assert.equal(bad.status, 400);
  // a "pdf" that is not a PDF fails at extraction and the failure is visible
  const fake = await send({ title: "Fake pdf", kind: "store_policy" }, "fake.pdf", "application/pdf", Buffer.from("this is not a pdf at all, just text"));
  const failed = await status((await fake.json()).document._id);
  assert.equal(failed.status, "failed");
  assert.equal(failed.failedStage, "extracting");
  // a reader cannot upload
  const readerRaw = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "reader1@bookstore.test", password: "Demo@12345" }) });
  const rc = readerRaw.headers.getSetCookie()[0].split(";")[0];
  const rcsrf = (await readerRaw.json()).csrfToken;
  const denied = await fetch(base + "/api/documents", { method: "POST", headers: { cookie: rc, "x-csrf-token": rcsrf }, body: multipart({ title: "Nope nope", kind: "store_policy" }, "a.txt", "text/plain", Buffer.from("x".repeat(50))) });
  assert.equal(denied.status, 403);

  // revoke approval hides the chunks; delete removes them
  const patch = await fetch(base + `/api/documents/${doc._id}/approval`, { method: "PATCH", headers: { cookie, "x-csrf-token": csrf, "content-type": "application/json" }, body: JSON.stringify({ approved: false }) });
  assert.equal(patch.status, 200);
  assert.equal(await ChunkModel.countDocuments({ documentId: doc._id, active: true }), 0);
  const del = await fetch(base + `/api/documents/${doc._id}`, { method: "DELETE", headers: { cookie, "x-csrf-token": csrf } });
  assert.equal(del.status, 200);
  assert.equal(await ChunkModel.countDocuments({ documentId: doc._id }), 0);
  assert.ok(l && seller);
});

test("retry after an embedding failure creates no duplicate chunks", async () => {
  const { createAndIngestText, embedDocument } = await import("../services/document-ingest.service.js");
  const seller = await UserModel.findOne({ role: "bookseller" });
  const doc = await createAndIngestText({
    fields: { title: "Retry test", kind: "store_policy", uploadedBy: seller._id, approved: true },
    pages: [{ page: null, text: "Gift cards never expire and can be used on any book in the shop." }],
  });
  assert.equal(doc.status, "ready");
  const before = await ChunkModel.countDocuments({ documentId: doc._id });
  await embedDocument(doc._id);
  await embedDocument(doc._id);
  assert.equal(await ChunkModel.countDocuments({ documentId: doc._id }), before);
  await DocumentModel.deleteOne({ _id: doc._id });
  await ChunkModel.deleteMany({ documentId: doc._id });
});

// ---------------- GROUNDED CHAT + SPOILERS ----------------
test("spoiler boundary: chapter-2 reader never gets chapter-3/4 text", async () => {
  const reader1 = await UserModel.findOne({ email: "reader1@bookstore.test" }); // saved progress: chapter 2
  const lantern = await bookId("Lantern");
  const model = new FakeListChatModel({ responses: ["Gwen warns her [2]"] });
  const r = await answerQuestion({ user: reader1, question: "What did Gwen Pryce warn Tess about?", bookId: lantern, model });
  assert.equal(r.spoilerBoundary.chapter, 2);
  const chapters = r.sources.filter((s) => s.chapter !== undefined && s.kind === "excerpt").map((s) => s.chapter);
  assert.ok(chapters.length > 0);
  assert.ok(chapters.every((c) => c <= 2), `got chapters ${chapters}`);
  assert.ok(!JSON.stringify(r.sources).includes("sea cave"));
});

test("unknown progress -> only catalog synopsis + a clear note", async () => {
  const { ReadingProgressModel } = await import("../models/readingprogress.model.js");
  const reader1 = await UserModel.findOne({ email: "reader1@bookstore.test" });
  const lantern = await bookId("Lantern");
  await ReadingProgressModel.deleteOne({ userId: reader1._id, bookId: lantern });
  const r = await answerQuestion({ user: reader1, question: "Who locks Tess in the lamp room?", bookId: lantern, model: new FakeListChatModel({ responses: ["Only the synopsis is known [1]"] }) });
  assert.ok(r.spoilerNote);
  assert.equal(r.sources.filter((s) => s.kind === "excerpt").length, 0);
  // a declared chapter works for this request
  const r2 = await answerQuestion({ user: reader1, question: "What did Owen Marsh say about the mayor?", bookId: lantern, declaredChapter: 2, model: new FakeListChatModel({ responses: ["He argued with the mayor [2]"] }) });
  assert.ok(r2.sources.some((s) => s.kind === "excerpt" && s.chapter <= 2));
});

test("model says it does not know -> honest 'not enough information', no sources", async () => {
  const reader1 = await UserModel.findOne({ email: "reader1@bookstore.test" });
  const r = await answerQuestion({ user: reader1, question: "Do you sell vinyl records?", model: new FakeListChatModel({ responses: ["NOT_ENOUGH_INFORMATION"] }) });
  assert.equal(r.answer, NOT_ENOUGH_INFO);
  assert.equal(r.enoughInformation, false);
  assert.equal(r.sources.length, 0);
});

test("club chat needs active membership", async () => {
  const club = await ClubModel.findOne({ name: /Tuesday/ });
  const outsider = await UserModel.findOne({ email: "admin@bookstore.test" });
  await assert.rejects(
    answerQuestion({ user: outsider, question: "What are the rules?", clubId: club._id, model: new FakeListChatModel({ responses: ["x"] }) }),
    /not a member/
  );
});

// ---------------- AGENT ----------------
async function fakeAgentModel(clubQuery = true) {
  const ids = [await bookId("Ledger"), await bookId("Lantern"), await bookId("Midnight")];
  const calls = [
    [{ name: "searchCatalog", args: { query: "short cosy mystery", maxPages: 250 }, id: "c1" }],
    [{ name: "checkStockAndLength", args: { bookIds: ids, groupSize: 3, maxPages: 250 }, id: "c2" }],
  ];
  if (clubQuery) calls.push([{ name: "compareClubConstraints", args: { bookIds: ids }, id: "c3" }]);
  calls.push([]);
  return new FakeToolCallingModel({ toolCalls: calls });
}

test("AGENT: shortlist uses real stock; proposal comes from code; moderator confirms once", async () => {
  await BookModel.updateOne({ title: /Lantern/ }, { availableNew: 3, availableUsed: 1, heldNew: 0 });
  const club = await ClubModel.findOne({ name: /Tuesday/ });
  const moderator = await UserModel.findOne({ email: "moderator@bookstore.test" });
  const run = await runReadingAgent({ user: moderator, message: "Find a short mystery for our next club meeting", clubId: club._id, groupSize: 3, isModerator: true, model: await fakeAgentModel() });

  assert.deepEqual(run.toolRuns.map((t) => t.tool), ["searchCatalog", "checkStockAndLength", "compareClubConstraints"]);
  assert.ok(run.toolRuns.every((t) => t.status === "ok" && typeof t.durationMs === "number"));
  const midnight = run.proposal.items.find((i) => /Midnight/.test(i.title));
  if (midnight) assert.equal(midnight.suitable, false); // sold out + 340 pages
  const suitable = run.proposal.items.filter((i) => i.suitable);
  assert.ok(suitable.length >= 1);
  assert.ok(run.proposal.actions.some((a) => a.action === "select_club_book"));

  const c = await as("moderator@bookstore.test");
  const pick = suitable[0].bookId;
  const confirm = await c.request("POST", `/api/agent-runs/${run.runId}/confirm`, { action: "select_club_book", bookId: pick });
  assert.equal(confirm.status, 200);
  assert.equal(String((await ClubModel.findById(club._id)).currentBookId), pick);
  // second confirmation of the same run is refused
  assert.equal((await c.request("POST", `/api/agent-runs/${run.runId}/confirm`, { action: "select_club_book", bookId: pick })).status, 409);
  // a book that was not in the proposal is refused
  assert.equal((await c.request("POST", `/api/agent-runs/${run.runId}/confirm`, { action: "select_club_book", bookId: await bookId("Ember") })).status, 400);
  // another user cannot confirm my run
  const other = await as("reader2@bookstore.test");
  assert.equal((await other.request("POST", `/api/agent-runs/${run.runId}/confirm`, { action: "reserve", bookId: pick, condition: "new" })).status, 404);
});

test("AGENT: a plain reader gets no club-book action and cannot select the club book", async () => {
  const reader = await UserModel.findOne({ email: "reader1@bookstore.test" });
  const run = await runReadingAgent({ user: reader, message: "Find a short mystery", isModerator: false, model: await fakeAgentModel(false) });
  assert.ok(run.proposal.actions.every((a) => a.action === "reserve"));
  const c = await as("reader1@bookstore.test");
  const bid = run.proposal.actions[0].bookId;
  assert.equal((await c.request("POST", `/api/agent-runs/${run.runId}/confirm`, { action: "select_club_book", bookId: bid })).status, 400);
  // reserve through the confirmation endpoint (stock rechecked, atomic)
  const ok = await c.request("POST", `/api/agent-runs/${run.runId}/confirm`, { action: "reserve", bookId: bid, condition: "new" });
  assert.ok([200, 409].includes(ok.status)); // 409 only if reader1 already holds this book
});

test("AGENT: a failing tool is reported as incomplete, never as success", async () => {
  const reader = await UserModel.findOne({ email: "reader1@bookstore.test" });
  // compareClubConstraints without a club -> the tool throws inside our wrapper
  const model = new FakeToolCallingModel({
    toolCalls: [
      [{ name: "searchCatalog", args: { query: "cosy mystery" }, id: "a" }],
      [{ name: "compareClubConstraints", args: { bookIds: [await bookId("Ledger")] }, id: "b" }],
      [],
    ],
  });
  const run = await runReadingAgent({ user: reader, message: "Find a cosy mystery for my club", model });
  assert.equal(run.status, "incomplete");
  assert.deepEqual(run.proposal.failedChecks, ["compareClubConstraints"]);
  assert.match(run.answer, /incomplete/);
  assert.equal(run.proposal.actions.length, 0); // stock was never checked -> nothing is "suitable"
});

test("AGENT: model that never calls a tool cannot create a proposal", async () => {
  const reader = await UserModel.findOne({ email: "reader1@bookstore.test" });
  const run = await runReadingAgent({ user: reader, message: "Just tell me a book you like", model: new FakeToolCallingModel({ toolCalls: [[]] }) });
  assert.equal(run.status, "incomplete");
  assert.equal(run.proposal.actions.length, 0);
});

// ---------------- SEMANTIC SEARCH ----------------
test("semantic search respects hard page limit and labels unavailable titles", async () => {
  const c = createClient(base);
  const r = await c.request("POST", "/api/books/search", { query: "cosy mystery small town secrets lighthouse", maxPages: 250 });
  assert.equal(r.status, 200);
  assert.ok(r.json.books.length > 0);
  assert.ok(r.json.books.every((b) => b.pageCount <= 250));
  assert.equal(r.json.books[0].title, "The Lantern Keeper's Secret");
  const almanac = (await c.request("GET", "/api/books?q=Brass")).json.books[0];
  assert.equal(almanac.availability.status, "unavailable");
});

// ---------------- INVITATIONS ----------------
test("staff invitation: expiring, single use, only for the invited email, audited", async () => {
  const admin = await as("admin@bookstore.test");
  const inv = await admin.request("POST", "/api/invitations", { email: "reader2@bookstore.test", role: "bookseller", reason: "weekend shop assistant" });
  assert.equal(inv.status, 201);
  const mail = (await admin.request("GET", "/api/dev/mails?to=reader2@bookstore.test")).json.mails.find((m) => /invited/.test(m.subject));
  const token = mail.text.split("token=")[1].split(" ")[0];

  // a reader cannot invite; the wrong person cannot accept
  const reader1 = await as("reader1@bookstore.test");
  assert.equal((await reader1.request("POST", "/api/invitations", { email: "x@y.dev", role: "admin", reason: "let me in" })).status, 403);
  assert.equal((await reader1.request("POST", "/api/invitations/accept", { token })).status, 400);

  const reader2 = await as("reader2@bookstore.test");
  assert.equal((await reader2.request("POST", "/api/invitations/accept", { token })).json.role, "bookseller");
  assert.equal((await reader2.request("POST", "/api/invitations/accept", { token })).status, 400); // single use
  const audit = await admin.request("GET", "/api/audit-events");
  assert.ok(audit.json.events.some((e) => e.action === "invitation.created"));

  // expired + revoked invitations do not work
  const { InvitationModel } = await import("../models/invitation.model.js");
  await UserModel.updateOne({ email: "reader2@bookstore.test" }, { role: "reader" });
  await admin.request("POST", "/api/invitations", { email: "reader2@bookstore.test", role: "bookseller", reason: "second try" });
  const mail2 = (await admin.request("GET", "/api/dev/mails?to=reader2@bookstore.test")).json.mails.find((m) => /invited/.test(m.subject));
  const token2 = mail2.text.split("token=")[1].split(" ")[0];
  await InvitationModel.updateMany({ status: "pending" }, { expiresAt: new Date(Date.now() - 1000) });
  assert.equal((await reader2.request("POST", "/api/invitations/accept", { token: token2 })).status, 400);
  assert.equal((await UserModel.findOne({ email: "reader2@bookstore.test" })).role, "reader");
});

// ---------------- PICKUP WINDOWS ----------------
test("pickup window: capacity is atomic, cancel frees the slot, only bookseller manages", async () => {
  const seller = await as("bookseller@bookstore.test");
  const reader1 = await as("reader1@bookstore.test");
  const reader2 = await as("reader2@bookstore.test");
  const start = new Date(Date.now() + 86400000), end = new Date(Date.now() + 90000000);

  assert.equal((await reader1.request("POST", "/api/pickup-windows", { startsAt: start, endsAt: end, capacity: 1 })).status, 403);
  const created = await seller.request("POST", "/api/pickup-windows", { startsAt: start, endsAt: end, capacity: 1 });
  assert.equal(created.status, 201);
  const windowId = created.json.window.id;

  // two readers, two different books, ONE place in the window
  const [a, b] = await Promise.all([
    reader1.request("POST", `/api/books/${await bookId("Garden Logic")}/reservations`, { condition: "new", pickupWindowId: windowId }),
    reader2.request("POST", `/api/books/${await bookId("Quiet Mind")}/reservations`, { condition: "new", pickupWindowId: windowId }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  // the loser did NOT lose a copy of the book (stock rolled back)
  const loserBook = a.status === 409 ? "Garden Logic" : "Quiet Mind";
  assert.equal((await BookModel.findOne({ title: new RegExp(loserBook) })).heldNew, 0);

  const win = await (await import("../models/pickupwindow.model.js")).PickupWindowModel.findById(windowId);
  assert.equal(win.booked, 1);
  // capacity cannot go below booked; a booked window cannot be deleted
  assert.equal((await seller.request("PATCH", `/api/pickup-windows/${windowId}`, { capacity: 1 })).status, 200);
  assert.equal((await seller.request("DELETE", `/api/pickup-windows/${windowId}`)).status, 409);

  // cancel -> slot is free again
  const winner = a.status === 201 ? reader1 : reader2;
  const winnerRes = a.status === 201 ? a : b;
  await winner.request("POST", `/api/reservations/${winnerRes.json.reservation._id}/cancellation`);
  assert.equal((await (await import("../models/pickupwindow.model.js")).PickupWindowModel.findById(windowId)).booked, 0);
  assert.equal((await seller.request("DELETE", `/api/pickup-windows/${windowId}`)).status, 200);
});

// ---------------- RE-EMBED ----------------
test("re-embed: chunks made with an old embedding model are rebuilt", async () => {
  await ChunkModel.updateMany({}, { embeddingModel: "old-model:v0" });
  const seller = await as("bookseller@bookstore.test");
  const r = await seller.request("POST", "/api/documents/reembed");
  assert.equal(r.status, 200);
  assert.ok(r.json.documentsReembedded >= 3);
  assert.equal(await ChunkModel.countDocuments({ embeddingModel: "old-model:v0" }), 0);
  assert.equal((await (await as("reader1@bookstore.test")).request("POST", "/api/documents/reembed")).status, 403);
});

// ---------------- REGRESSION: editing one field must not reset the others ----------------
test("PATCH /api/books/:id with one field keeps genres and status; staff list shows exact stock", async () => {
  const seller = await as("bookseller@bookstore.test");
  const id = await bookId("Brass Almanac"); // genres ["mystery"], status "unavailable"
  const r = await seller.request("PATCH", `/api/books/${id}`, { priceNew: 123 });
  assert.equal(r.status, 200);
  const book = await BookModel.findById(id);
  assert.equal(book.priceNew, 123);
  assert.deepEqual(book.genres, ["mystery"]);
  assert.equal(book.catalogStatus, "unavailable");
  const list = await seller.request("GET", "/api/books/staff/list?q=Brass");
  assert.equal(list.status, 200);
  assert.equal(typeof list.json.books[0].availableNew, "number");
  assert.equal((await (await as("reader1@bookstore.test")).request("GET", "/api/books/staff/list")).status, 403);
  const mine = await (await as("moderator@bookstore.test")).request("GET", "/api/clubs/mine");
  assert.equal(mine.json.clubs[0].role, "moderator");
});
