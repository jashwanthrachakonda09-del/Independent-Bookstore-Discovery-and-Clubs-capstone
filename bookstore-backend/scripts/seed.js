// Run:  npm run seed      (WARNING: it clears the bookstore collections first)
import bcrypt from "bcryptjs";
import { connect, disconnect } from "mongoose";
import { env } from "../config.js";
import { UserModel } from "../models/user.model.js";
import { BookModel } from "../models/book.model.js";
import { ClubModel } from "../models/club.model.js";
import { ClubMembershipModel } from "../models/clubmembership.model.js";
import { MeetingModel } from "../models/meeting.model.js";
import { ReadingProgressModel } from "../models/readingprogress.model.js";
import { PickupWindowModel } from "../models/pickupwindow.model.js";
import { InvitationModel } from "../models/invitation.model.js";
import { ReservationModel } from "../models/reservation.model.js";
import { DocumentModel, DocumentTextModel } from "../models/document.model.js";
import { ChunkModel } from "../models/chunk.model.js";
import { SessionModel } from "../models/session.model.js";
import { AuthTokenModel } from "../models/authtoken.model.js";
import { AgentRunModel } from "../models/agentrun.model.js";
import { ConversationModel } from "../models/conversation.model.js";
import { embedBook } from "../services/book-search.service.js";
import { createAndIngestText } from "../services/document-ingest.service.js";
import { reserveBook } from "../services/reservation.service.js";
import { books, clubs, lanternNotes, orbitNotes, storePolicy, users } from "./seed-data.js";

await connect(env.dbUrl);

// 1. clear old demo data
for (const Model of [UserModel, BookModel, ClubModel, ClubMembershipModel, MeetingModel, ReadingProgressModel, ReservationModel, DocumentModel, DocumentTextModel, ChunkModel, SessionModel, AuthTokenModel, PickupWindowModel, InvitationModel, AgentRunModel, ConversationModel]) {
  await Model.deleteMany({});
}

// 2. users (all verified, same demo password)
const passwordHash = await bcrypt.hash(process.env.SEED_PASSWORD || "Demo@12345", 10);
const userByKey = {};
for (const u of users) {
  userByKey[u.key] = await UserModel.create({ name: u.name, email: u.email, role: u.role, passwordHash, emailVerified: true });
}
console.log(`users: ${users.length}`);

// 3. books (+ embeddings)
const bookByKey = {};
let embedFailed = 0;
for (const b of books) {
  const { key, stock, ...fields } = b;
  const book = await BookModel.create({
    ...fields,
    availableNew: stock[0],
    availableUsed: stock[1],
    createdBy: userByKey.bookseller._id,
  });
  bookByKey[key] = book;
  try {
    await embedBook(book);
  } catch (err) {
    embedFailed++;
  }
}
console.log(`books: ${books.length} (embedding failed for ${embedFailed}${embedFailed ? " - is Ollama running? run npm run seed again or POST /api/books/reindex" : ""})`);

// 4. approved documents -> chunks with embeddings
const seedDoc = (title, kind, text, bookId) =>
  createAndIngestText({
    fields: { title, kind, bookId, uploadedBy: userByKey.bookseller._id, fileName: `${title}.txt`, mimeType: "text/plain", size: text.length, approved: true },
    pages: [{ page: null, text }],
  });
const docs = [
  await seedDoc("Bookstore Policies", "store_policy", storePolicy),
  await seedDoc("Lantern Keeper discussion notes", "excerpt", lanternNotes, bookByKey.lantern._id),
  await seedDoc("Last Orbit discussion notes", "excerpt", orbitNotes, bookByKey.orbit._id),
];
console.log("documents:", docs.map((d) => `${d.title} (${d.status}, ${d.chunkCount} chunks)`).join("; "));

// 5. clubs, memberships, meetings
for (const c of clubs) {
  const club = await ClubModel.create({
    name: c.name, description: c.description, theme: c.theme, discussionRules: c.discussionRules,
    maxPagesPerDay: c.maxPagesPerDay, avoidContentTags: c.avoidContentTags,
    currentBookId: bookByKey[c.currentBook]._id, createdBy: userByKey.admin._id,
  });
  if (c.moderator) await ClubMembershipModel.create({ clubId: club._id, userId: userByKey[c.moderator]._id, role: "moderator" });
  for (const m of c.members) await ClubMembershipModel.create({ clubId: club._id, userId: userByKey[m]._id, role: "member" });
  await MeetingModel.create({
    clubId: club._id, bookId: club.currentBookId, meetingDate: new Date(Date.now() + c.meetingInDays * 86400000),
    location: "Reading corner, ground floor", readThroughChapter: 3, createdBy: userByKey.admin._id,
  });
}

// 6. reading progress (spoiler boundary demo): reader1 is on chapter 2, reader2 on chapter 4
await ReadingProgressModel.create({ userId: userByKey.reader1._id, bookId: bookByKey.lantern._id, chapter: 2, visibility: "club" });
await ReadingProgressModel.create({ userId: userByKey.reader2._id, bookId: bookByKey.lantern._id, chapter: 4, visibility: "private" });

// 6b. pickup windows: tomorrow and the day after, 2 hours each
for (const day of [1, 2]) {
  const start = new Date(); start.setDate(start.getDate() + day); start.setHours(11, 0, 0, 0);
  const end = new Date(start); end.setHours(13, 0, 0, 0);
  await PickupWindowModel.create({ startsAt: start, endsAt: end, capacity: 5, note: "Front desk", createdBy: userByKey.bookseller._id });
}

// 7. one reservation through the real (atomic) service
await reserveBook({ userId: userByKey.reader2._id, bookId: bookByKey.tidewater._id, condition: "new" });

console.log(`\nDemo logins (password: ${process.env.SEED_PASSWORD || "Demo@12345"}):`);
users.forEach((u) => console.log(`  ${u.email}  (${u.key})`));
console.log("moderator@bookstore.test is the moderator of Tuesday Mystery Club.");
await disconnect();
