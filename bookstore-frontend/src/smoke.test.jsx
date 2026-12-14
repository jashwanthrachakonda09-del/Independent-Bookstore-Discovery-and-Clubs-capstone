// Smoke test: draws every screen with the REAL backend (seeded database) and checks nothing crashes.
// Needs the backend running (see README "Frontend tests"). If it is not running, the tests are skipped.
import { afterEach, describe, expect, test } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "./auth.jsx";
import { AppRoutes } from "./App.jsx";

const BASE = process.env.API_BASE || "http://127.0.0.1:4100";
const realFetch = globalThis.fetch;
let cookie = "";

// the test browser: sends relative URLs to the backend and remembers the login cookie
globalThis.fetch = async (url, opts = {}) => {
  const target = String(url).startsWith("/") ? BASE + url : url;
  const res = await realFetch(target, { ...opts, headers: { ...(opts.headers || {}), ...(cookie ? { cookie } : {}) } });
  for (const c of res.headers.getSetCookie?.() || []) cookie = c.includes("Expires=Thu, 01 Jan 1970") ? "" : c.split(";")[0];
  return res;
};

async function reachable() {
  try {
    return (await realFetch(`${BASE}/api/health`)).ok;
  } catch {
    return false;
  }
}
const up = await reachable();

async function loginAs(email) {
  cookie = "";
  const res = await realFetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "Demo@12345" }) });
  cookie = res.headers.getSetCookie()[0].split(";")[0];
}
const logout = () => { cookie = ""; };

async function screen(path) {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><AppRoutes /></AuthProvider>
    </MemoryRouter>
  );
  // wait until every spinner is gone
  await waitFor(() => expect(view.container.querySelector(".spinner")).toBeNull(), { timeout: 15000 });
  return view;
}
const noErrors = (view) => expect(view.container.querySelector(".notice.error")).toBeNull();
const idOf = async (path, pick) => pick(await (await realFetch(BASE + path)).json());

afterEach(cleanup);

describe.skipIf(!up)("screens against the real backend", () => {
  test("anonymous: catalog, clubs, auth screens, book and club detail", async () => {
    logout();
    let v = await screen("/");
    expect(v.container.textContent).toContain("Lantern Keeper");
    noErrors(v);
    cleanup();

    v = await screen("/clubs");
    expect(v.container.textContent).toContain("Tuesday Mystery Club");
    cleanup();

    for (const p of ["/login", "/register", "/forgot-password"]) { v = await screen(p); expect(v.container.querySelector("form")).not.toBeNull(); cleanup(); }

    const bookId = await idOf("/api/books?q=Lantern", (j) => j.books[0].id);
    v = await screen(`/books/${bookId}`);
    expect(v.container.textContent).toContain("Login");
    noErrors(v);
    cleanup();

    const clubId = await idOf("/api/clubs", (j) => j.clubs[0].id);
    v = await screen(`/clubs/${clubId}`);
    expect(v.container.textContent).toContain("Upcoming meetings");
    cleanup();

    v = await screen("/dashboard"); // protected -> redirected to login
    expect(v.container.textContent).toContain("Login");
  });

  test("login form works and opens the dashboard", async () => {
    logout();
    const v = await screen("/login");
    fireEvent.change(v.container.querySelector("#email"), { target: { value: "reader1@bookstore.test" } });
    fireEvent.change(v.container.querySelector("#password"), { target: { value: "Demo@12345" } });
    fireEvent.submit(v.container.querySelector("form"));
    await waitFor(() => expect(v.container.textContent).toContain("Welcome, Ravi Reader"), { timeout: 15000 });
  });

  test("wrong password shows an error", async () => {
    logout();
    const v = await screen("/login");
    fireEvent.change(v.container.querySelector("#email"), { target: { value: "reader1@bookstore.test" } });
    fireEvent.change(v.container.querySelector("#password"), { target: { value: "wrong-pass-1" } });
    fireEvent.submit(v.container.querySelector("form"));
    await waitFor(() => expect(v.container.querySelector(".notice.error")).not.toBeNull(), { timeout: 15000 });
  });

  test("reader: dashboard, reservations, lists, assistant, account, book page with panels, club page", async () => {
    await loginAs("reader1@bookstore.test");
    for (const [path, text] of [["/dashboard", "Active holds"], ["/reservations", "My reservations"], ["/lists", "reading lists"], ["/assistant", "Ask the shop"], ["/account", "Change password"]]) {
      const v = await screen(path);
      expect(v.container.textContent).toContain(text);
      noErrors(v);
      cleanup();
    }
    const bookId = await idOf("/api/books?q=Lantern", (j) => j.books[0].id);
    let v = await screen(`/books/${bookId}`);
    for (const t of ["Reserve", "My reading progress", "Reading list", "Ask about this book"]) expect(v.container.textContent).toContain(t);
    cleanup();

    const clubId = await idOf("/api/clubs", (j) => j.clubs.find((c) => c.name.includes("Tuesday")).id);
    v = await screen(`/clubs/${clubId}`);
    expect(v.container.textContent).toContain("Members");
    expect(v.container.textContent).toContain("Club assistant");
    expect(v.container.textContent).not.toContain("Moderator tools"); // a plain member must not see these
  });

  test("reader is blocked from staff pages", async () => {
    await loginAs("reader1@bookstore.test");
    for (const p of ["/staff/books", "/admin/users"]) {
      const v = await screen(p);
      expect(v.container.textContent).toContain("not allowed");
      cleanup();
    }
  });

  test("smart search finds the lighthouse mystery first and respects the page limit", async () => {
    logout();
    const v = await screen("/");
    fireEvent.click([...v.container.querySelectorAll(".tabs button")].find((b) => b.textContent.includes("Smart")));
    fireEvent.change(v.container.querySelector("#q"), { target: { value: "cosy small-town mystery with a lighthouse" } });
    fireEvent.change(v.container.querySelector("#mp"), { target: { value: "250" } });
    fireEvent.submit(v.container.querySelector("form.card"));
    await waitFor(() => expect(v.container.querySelector(".grid .card h3")?.textContent).toContain("Lantern Keeper"), { timeout: 15000 });
    expect(v.container.textContent).not.toContain("Midnight at Harlow Station"); // 340 pages
  });

  test("reader reserves a book from its page and sees it in My reservations", async () => {
    await loginAs("reader1@bookstore.test");
    const bookId = await idOf("/api/books?q=Garden", (j) => j.books[0].id);
    const v = await screen(`/books/${bookId}`);
    fireEvent.click([...v.container.querySelectorAll("button")].find((b) => b.textContent === "Reserve"));
    await waitFor(() => expect(v.container.querySelector(".notice.ok")?.textContent).toContain("Reserved"), { timeout: 15000 });
    cleanup();
    const r = await screen("/reservations");
    expect(r.container.textContent).toContain("Garden Logic");
  });

  test("moderator sees moderator tools on their club; documents page opens", async () => {
    await loginAs("moderator@bookstore.test");
    const clubId = await idOf("/api/clubs", (j) => j.clubs.find((c) => c.name.includes("Tuesday")).id);
    let v = await screen(`/clubs/${clubId}`);
    expect(v.container.textContent).toContain("Moderator tools");
    cleanup();
    v = await screen("/staff/documents");
    expect(v.container.textContent).toContain("Club documents");
    noErrors(v);
  });

  test("bookseller: books & stock, holds, pickup windows, documents (3 ready), stock +1 works", async () => {
    await loginAs("bookseller@bookstore.test");
    let v = await screen("/staff/books");
    expect(v.container.textContent).toContain("Brass Almanac");
    const before = v.container.textContent;
    fireEvent.click(v.container.querySelector("tbody button")); // first "+1 new"
    await waitFor(() => expect(v.container.textContent).not.toBe(before), { timeout: 15000 });
    noErrors(v);
    cleanup();
    for (const [p, t] of [["/staff/holds", "Reservations"], ["/staff/pickup", "Pickup windows"], ["/dashboard", "Shop today"]]) {
      v = await screen(p); expect(v.container.textContent).toContain(t); noErrors(v); cleanup();
    }
    v = await screen("/staff/documents");
    expect(v.container.textContent).toContain("Bookstore Policies");
    expect(v.container.querySelectorAll(".badge.ready").length).toBeGreaterThanOrEqual(3);
  });

  test("admin: users, invitations, audit log, dashboard", async () => {
    await loginAs("admin@bookstore.test");
    for (const [p, t] of [["/admin/users", "Users and roles"], ["/admin/invitations", "Staff invitations"], ["/admin/audit", "Audit log"], ["/dashboard", "Administration"]]) {
      const v = await screen(p);
      expect(v.container.textContent).toContain(t);
      noErrors(v);
      cleanup();
    }
  });

  // The AI answers need Ollama, so here the two AI endpoints are replaced by realistic fake answers.
  // This checks that the chat and agent screens DRAW them correctly and that "Confirm" calls the right endpoint.
  test("assistant screens: chat answer with sources, agent proposal, confirm button", async () => {
    await loginAs("moderator@bookstore.test");
    const calls = [];
    const wrapped = globalThis.fetch;
    const bookId = await idOf("/api/books?q=Lantern", (j) => j.books[0].id);
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    globalThis.fetch = async (url, opts = {}) => {
      if (String(url).endsWith("/api/book-chat")) {
        calls.push(["chat", JSON.parse(opts.body)]);
        return json({ success: true, conversationId: "c1", answer: "Reservations are held for 48 hours [1].", enoughInformation: true, spoilerNote: "Tell me which chapter you have reached.",
          sources: [{ number: 1, label: "Document", kind: "store_policy", section: "Document", chapter: 0, pageStart: null, snippet: "A reservation is held for 48 hours." }] });
      }
      if (String(url).endsWith("/api/reading-agent")) {
        calls.push(["agent", JSON.parse(opts.body)]);
        return json({ success: true, runId: "r1", status: "completed", answer: "Two good picks.",
          toolRuns: [{ tool: "searchCatalog", status: "ok", durationMs: 12, input: { query: "mystery" } }, { tool: "checkStockAndLength", status: "ok", durationMs: 5, input: {} }],
          proposal: { status: "completed", failedChecks: [], actions: [{ action: "reserve", bookId, title: "Lantern" }, { action: "select_club_book", bookId, title: "Lantern" }],
            items: [{ bookId, title: "The Lantern Keeper's Secret", author: "Nora Whitlock", genres: ["mystery"], pageCount: 180, matchedAttributes: ["cosy"], matchStrength: "strong", suitable: true,
              stock: { reservableCopies: 2, estimatedReadingHours: 4.5, reasons: [] }, club: { notes: ["12 pages/day needed (club limit 30)"] } }] } });
      }
      if (String(url).includes("/api/agent-runs/r1/confirm")) {
        calls.push(["confirm", JSON.parse(opts.body)]);
        return json({ success: true, message: "Lantern is now the club book" });
      }
      return wrapped(url, opts);
    };
    try {
      // chat
      let v = await screen("/assistant");
      fireEvent.change(v.container.querySelector(".chat-form input"), { target: { value: "How long is a reservation held?" } });
      fireEvent.submit(v.container.querySelector(".chat-form"));
      await waitFor(() => expect(v.container.textContent).toContain("held for 48 hours"), { timeout: 10000 });
      expect(v.container.textContent).toContain("Sources");
      expect(v.container.textContent).toContain("Tell me which chapter");
      cleanup();

      // agent + confirm
      v = await screen("/assistant");
      fireEvent.click([...v.container.querySelectorAll(".tabs button")].find((b) => b.textContent.includes("Reading agent")));
      fireEvent.change(v.container.querySelector("#ac"), { target: { value: v.container.querySelector("#ac option:nth-child(2)").value } });
      fireEvent.submit(v.container.querySelector("form.card"));
      await waitFor(() => expect(v.container.textContent).toContain("Proposal"), { timeout: 10000 });
      expect(v.container.textContent).toContain("checkStockAndLength");
      expect(v.container.textContent).toContain("12 pages/day");
      fireEvent.click([...v.container.querySelectorAll("button")].find((b) => b.textContent.includes("make it the club book")));
      await waitFor(() => expect(v.container.textContent).toContain("is now the club book"), { timeout: 10000 });
      expect(calls.find((c) => c[0] === "agent")[1].clubId).toBeTruthy();
      expect(calls.find((c) => c[0] === "confirm")[1]).toMatchObject({ action: "select_club_book", bookId });
    } finally {
      globalThis.fetch = wrapped;
    }
  });
});
