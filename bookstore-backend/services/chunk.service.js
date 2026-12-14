// Splits document pages into small chunks (about 900 characters).
// A heading like "Chapter 3" starts a new chunk and sets the chapter number
// for every chunk after it - this is what makes spoiler filtering possible.

const CHAPTER_RE = /^(?:#{1,3}\s*)?chapter\s+(\d+)\b/i;

// cut a long paragraph into pieces of at most `max` characters, at sentence ends
function splitLong(text, max) {
  if (text.length <= max) return [text];
  const sentences = text.split(/(?<=[.!?])\s+/);
  const pieces = [];
  let current = "";
  for (let sentence of sentences) {
    while (sentence.length > max) {
      // a single huge sentence: hard cut
      if (current) {
        pieces.push(current);
        current = "";
      }
      pieces.push(sentence.slice(0, max));
      sentence = sentence.slice(max);
    }
    if (current && current.length + sentence.length + 1 > max) {
      pieces.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

// pages: [{ page: 1 | null, text: "..." }]
export function splitIntoChunks(pages, { maxChars = 900 } = {}) {
  const chunks = [];
  let chapter = 0;
  let buf = null;

  const flush = () => {
    if (buf && buf.text.trim()) chunks.push({ ...buf, text: buf.text.trim() });
    buf = null;
  };

  for (const { page, text } of pages) {
    // make sure a "Chapter N" line always starts its own paragraph
    const prepared = text.replace(/\r/g, "").replace(/\n(\s*(?:#{1,3}\s*)?chapter\s+\d+)/gi, "\n\n$1");
    const paragraphs = prepared
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter(Boolean);

    for (const para of paragraphs) {
      const heading = para.match(CHAPTER_RE);
      if (heading) {
        flush();
        chapter = Number(heading[1]);
      }
      for (const piece of splitLong(para, maxChars)) {
        if (buf && (buf.chapter !== chapter || buf.text.length + piece.length + 1 > maxChars)) flush();
        if (!buf) buf = { text: "", chapter, pageStart: page ?? null, pageEnd: page ?? null };
        buf.text += (buf.text ? " " : "") + piece;
        buf.pageEnd = page ?? null;
      }
    }
  }
  flush();

  return chunks.map((c, i) => ({
    ...c,
    chunkIndex: i,
    section: c.chapter > 0 ? `Chapter ${c.chapter}` : c.pageStart ? `Page ${c.pageStart}` : "Document",
  }));
}
