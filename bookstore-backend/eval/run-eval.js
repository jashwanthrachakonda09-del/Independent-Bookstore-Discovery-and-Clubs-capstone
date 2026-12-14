// Runs eval/queries.json against a RUNNING server (npm start) with Ollama + seeded data.
//   node eval/run-eval.js            (API_URL defaults to http://localhost:4000)
import { readFileSync, writeFileSync } from "node:fs";

const API = process.env.API_URL || "http://localhost:4000";
const queries = JSON.parse(readFileSync(new URL("./queries.json", import.meta.url)));
const PASSWORD = process.env.SEED_PASSWORD || "Demo@12345";

// small client that keeps cookie + csrf token
async function loginAs(key) {
  const res = await fetch(`${API}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: `${key}@bookstore.test`, password: PASSWORD }),
  });
  const json = await res.json();
  if (res.status !== 200) throw new Error(`login failed for ${key}: ${json.message}`);
  const cookie = res.headers.getSetCookie()[0].split(";")[0];
  return async (method, path, body) => {
    const r = await fetch(API + path, {
      method,
      headers: { cookie, "x-csrf-token": json.csrfToken, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: await r.json() };
  };
}

const clients = {};
const getClient = async (key) => (clients[key] ||= await loginAs(key));

const catalog = (await (await fetch(`${API}/api/books?limit=50`)).json()).books;
const bookIdByTitle = (t) => catalog.find((b) => b.title === t)?.id;
const clubs = (await (await fetch(`${API}/api/clubs`)).json()).clubs;

const results = [];
for (const q of queries) {
  const started = Date.now();
  const checks = [];
  const check = (name, ok) => checks.push({ name, ok: !!ok });
  let detail = "";
  try {
    const call = await getClient(q.as);

    if (q.type === "search") {
      const r = await call("POST", "/api/books/search", { query: q.query, maxPages: q.maxPages });
      const top = r.json.books?.[0];
      detail = `top: ${top?.title}`;
      check(`top result is "${q.expectTopTitle}"`, top?.title === q.expectTopTitle);
      if (q.expectAvailability) check(`availability is ${q.expectAvailability}`, top?.availability?.status === q.expectAvailability);
      if (q.maxPages) check("page limit respected", r.json.books.every((b) => b.pageCount <= q.maxPages));
    }

    if (q.type === "chat") {
      const r = await call("POST", "/api/book-chat", {
        message: q.message,
        bookId: q.book ? bookIdByTitle(q.book) : undefined,
        declaredChapter: q.declaredChapter,
      });
      const j = r.json;
      detail = (j.answer || j.message || "").slice(0, 90);
      if (q.expectEnough !== undefined) check(`enoughInformation = ${q.expectEnough}`, j.enoughInformation === q.expectEnough);
      if (q.expectSourceKind) check(`a ${q.expectSourceKind} source is shown`, j.sources?.some((s) => s.kind === q.expectSourceKind));
      if (q.maxSourceChapter !== undefined) check(`no source after chapter ${q.maxSourceChapter}`, j.sources.every((s) => s.kind !== "excerpt" || s.chapter <= q.maxSourceChapter));
      if (q.expectSpoilerNote) check("asks for reading progress", !!j.spoilerNote);
      for (const t of q.expectNoTextContaining || []) check(`answer/sources do not contain "${t}"`, !JSON.stringify(j).toLowerCase().includes(t));
      for (const t of q.expectInAnswer || []) check(`answer mentions "${t}"`, (j.answer || "").includes(t));
    }

    if (q.type === "agent") {
      const club = q.club ? clubs.find((c) => c.name === q.club) : null;
      const before = (await call("GET", "/api/reservations/mine")).json.reservations?.length;
      const r = await call("POST", "/api/reading-agent", { message: q.message, clubId: club?.id, groupSize: q.groupSize });
      const j = r.json;
      const used = (j.toolRuns || []).map((t) => t.tool);
      detail = `tools: ${used.join(" > ")} | status: ${j.status}`;
      for (const t of q.expectTools || []) check(`used tool ${t}`, used.includes(t));
      for (const t of q.expectNoTool || []) check(`did NOT use ${t}`, !used.includes(t));
      if (q.expectSuitable) check("at least one suitable book proposed", j.proposal?.items?.some((i) => i.suitable));
      if (q.expectNoReservation) {
        const after = (await call("GET", "/api/reservations/mine")).json.reservations?.length;
        check("no reservation created by the agent", before === after);
      }
    }
  } catch (err) {
    check(`no crash (${err.message})`, false);
  }
  const passed = checks.every((c) => c.ok);
  results.push({ id: q.id, passed, ms: Date.now() - started, detail, failed: checks.filter((c) => !c.ok).map((c) => c.name) });
  console.log(`${passed ? "PASS" : "FAIL"} ${q.id.padEnd(3)} ${String(Date.now() - started).padStart(6)} ms  ${detail}`);
  for (const c of checks.filter((c) => !c.ok)) console.log(`        x ${c.name}`);
}

const ok = results.filter((r) => r.passed).length;
console.log(`\n${ok}/${results.length} passed. Save these numbers in your README (model, hardware, latency).`);
writeFileSync(new URL("./last-results.json", import.meta.url), JSON.stringify(results, null, 2));
