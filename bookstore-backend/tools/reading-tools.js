import { tool } from "langchain";
import { z } from "zod";
import { BookModel } from "../models/book.model.js";
import { ClubModel } from "../models/club.model.js";
import { MeetingModel } from "../models/meeting.model.js";
import { availabilityOf, semanticSearchBooks } from "../services/book-search.service.js";
import { requireClubMember } from "../services/club.service.js";

const PAGES_PER_HOUR = 40; // simple fixed reading speed used for estimates
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "must be a book id from searchCatalog");

// Wraps a plain function as a LangChain tool and records what happened.
//  - the model asks for the tool with arguments
//  - LangChain checks the arguments with the zod schema
//  - OUR code runs. The user / club always come from `ctx` (the login session),
//    NEVER from the model's arguments.
function makeTool(ctx, { name, description, schema, run }) {
  return tool(
    async (input) => {
      const started = Date.now();
      try {
        const output = await run(input);
        ctx.results[name] = output;
        ctx.toolRuns.push({ tool: name, input, status: "ok", durationMs: Date.now() - started });
        return JSON.stringify(output);
      } catch (err) {
        // a failed tool is recorded as a failure; it is never turned into a success story
        ctx.toolRuns.push({
          tool: name,
          input,
          status: "error",
          durationMs: Date.now() - started,
          error: String(err.message).slice(0, 200),
        });
        return JSON.stringify({ error: `The tool "${name}" failed. Do not guess its result.` });
      }
    },
    { name, description, schema }
  );
}

export function buildReadingTools(ctx) {
  // ---------- tool 1: searchCatalog ----------
  const searchCatalog = makeTool(ctx, {
    name: "searchCatalog",
    description:
      "Search the bookstore catalog by meaning. Use for themes, moods, genres or reading preferences. Returns candidate books with their ids.",
    schema: z.object({
      query: z.string().min(2).max(200).describe("what the reader wants, e.g. 'short cosy mystery'"),
      maxPages: z.number().int().positive().max(2000).optional().describe("hard limit on page count"),
      genres: z.array(z.string().max(40)).max(5).optional(),
      limit: z.number().int().min(1).max(8).optional(),
    }),
    run: async ({ query, maxPages, genres, limit }) => {
      const books = await semanticSearchBooks({ query, maxPages, genres, limit: limit || 6 });
      return {
        books: books.map((b) => ({
          bookId: String(b.id),
          title: b.title,
          author: b.author,
          genres: b.genres,
          pageCount: b.pageCount,
          availabilityStatus: b.availability.status,
          matchedAttributes: b.matchedAttributes,
          matchStrength: b.matchStrength,
        })),
      };
    },
  });

  // ---------- tool 2: checkStockAndLength ----------
  const checkStockAndLength = makeTool(ctx, {
    name: "checkStockAndLength",
    description:
      "Check REAL shop stock and reading length for books. Always use this before saying a book can be reserved.",
    schema: z.object({
      bookIds: z.array(objectId).min(1).max(8),
      groupSize: z.number().int().min(1).max(50).optional().describe("copies needed, default 1"),
      maxPages: z.number().int().positive().max(2000).optional(),
    }),
    run: async ({ bookIds, groupSize = 1, maxPages }) => {
      const books = await BookModel.find({ _id: { $in: bookIds }, catalogStatus: { $in: ["active", "unavailable"] } });
      const found = new Set(books.map((b) => String(b._id)));
      return {
        groupSize,
        notFound: bookIds.filter((id) => !found.has(id)),
        books: books.map((b) => {
          const a = availabilityOf(b);
          const enoughCopies = a.totalReservable >= groupSize;
          const withinMaxPages = maxPages ? b.pageCount <= maxPages : true;
          const reasons = [];
          if (a.status === "unavailable") reasons.push("title is unavailable");
          else if (!enoughCopies) reasons.push(`only ${a.totalReservable} reservable copies, ${groupSize} needed`);
          if (!withinMaxPages) reasons.push(`longer than ${maxPages} pages`);
          return {
            bookId: String(b._id),
            title: b.title,
            pageCount: b.pageCount,
            estimatedReadingHours: Number((b.pageCount / PAGES_PER_HOUR).toFixed(1)),
            stockStatus: a.status,
            reservableCopies: a.totalReservable,
            enoughCopies,
            withinMaxPages,
            suitable: enoughCopies && withinMaxPages && a.status !== "unavailable",
            reasons,
          };
        }),
      };
    },
  });

  // ---------- tool 3: compareClubConstraints ----------
  const compareClubConstraints = makeTool(ctx, {
    name: "compareClubConstraints",
    description:
      "Compare books with the reading club's time limit and content rules. Only works when a club is selected. The club is chosen by the app, do not pass it.",
    schema: z.object({ bookIds: z.array(objectId).min(1).max(8) }),
    run: async ({ bookIds }) => {
      if (!ctx.clubId) throw new Error("No club is selected for this request");
      // the user must be an ACTIVE member of this club (checked again here, inside the tool)
      await requireClubMember(ctx.user._id, ctx.clubId);
      const club = await ClubModel.findById(ctx.clubId);
      const meeting = await MeetingModel.findOne({ clubId: ctx.clubId, meetingDate: { $gt: new Date() } }).sort({ meetingDate: 1 });
      const daysLeft = meeting ? Math.max(1, Math.ceil((meeting.meetingDate - Date.now()) / 86400000)) : null;
      const books = await BookModel.find({ _id: { $in: bookIds } });

      return {
        club: { name: club.name, maxPagesPerDay: club.maxPagesPerDay, avoidContentTags: club.avoidContentTags },
        nextMeetingDate: meeting ? meeting.meetingDate : null,
        daysLeft,
        books: books.map((b) => {
          const pagesPerDay = daysLeft ? Math.ceil(b.pageCount / daysLeft) : null;
          const fitsTime = pagesPerDay === null ? null : pagesPerDay <= club.maxPagesPerDay;
          const contentConflicts = b.contentTags.filter((t) => club.avoidContentTags.includes(t));
          const notes = [];
          if (pagesPerDay === null) notes.push("no upcoming meeting is scheduled, time fit unknown");
          else notes.push(`${pagesPerDay} pages/day needed (club limit ${club.maxPagesPerDay})`);
          if (contentConflicts.length) notes.push(`content the club avoids: ${contentConflicts.join(", ")}`);
          return { bookId: String(b._id), title: b.title, pagesPerDay, fitsTime, contentConflicts, notes };
        }),
      };
    },
  });

  return [searchCatalog, checkStockAndLength, compareClubConstraints];
}
