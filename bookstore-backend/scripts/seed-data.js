// All demo content is ORIGINAL and fictional (no copyrighted text).

export const users = [
  { key: "admin", name: "Store Admin", email: "admin@bookstore.test", role: "admin" },
  { key: "bookseller", name: "Bina Bookseller", email: "bookseller@bookstore.test", role: "bookseller" },
  { key: "moderator", name: "Mira Moderator", email: "moderator@bookstore.test", role: "reader" }, // moderator of one club
  { key: "reader1", name: "Ravi Reader", email: "reader1@bookstore.test", role: "reader" },
  { key: "reader2", name: "Rhea Reader", email: "reader2@bookstore.test", role: "reader" },
];

// stock: [new, used]
export const books = [
  { key: "lantern", title: "The Lantern Keeper's Secret", author: "Nora Whitlock", genres: ["mystery"], themes: ["small town secrets", "cosy", "lighthouse"], contentTags: ["death"], pageCount: 180, year: 2019, stock: [1, 1], priceNew: 399, priceUsed: 199,
    synopsis: "When the old lighthouse keeper of Marrow Bay disappears, young archivist Tess Arden is asked to catalogue his belongings. Among the logbooks she finds a pattern that suggests the whole town has been hiding something for thirty years. A short, cosy mystery full of tea, fog and quiet suspicion." },
  { key: "ledger", title: "A Ledger of Small Lies", author: "Hamish Orrell", genres: ["mystery"], themes: ["small town secrets", "financial fraud", "village life"], contentTags: ["fraud"], pageCount: 220, year: 2021, stock: [3, 0], priceNew: 449,
    synopsis: "Village accountant Dilip Rao notices that the parish charity accounts never quite balance. As he follows the numbers, he learns that each small lie in the ledger protects a person he has known all his life. A gentle puzzle mystery about trust and bookkeeping." },
  { key: "midnight", title: "Midnight at Harlow Station", author: "Celia Ferrant", genres: ["mystery", "thriller"], themes: ["train journey", "locked room", "night"], contentTags: ["violence", "death"], pageCount: 340, year: 2022, stock: [0, 0], priceNew: 599,
    synopsis: "A night train stops at an empty platform and one passenger is missing from a locked compartment. Detective Anya Sol has until dawn to find out who is lying before the train moves on. A fast, tense mystery that is very popular with reading groups." },
  { key: "tidewater", title: "Tidewater Letters", author: "Ines Calloway", genres: ["literary fiction"], themes: ["family", "letters", "coast", "grief"], contentTags: ["death", "grief"], pageCount: 290, year: 2018, stock: [2, 1], priceNew: 499,
    synopsis: "After her mother's death, Maya returns to a coastal village and finds a box of unsent letters addressed to three different people. Delivering them forces her to meet the family she never knew. A quiet, emotional novel about forgiveness." },
  { key: "ember", title: "Ember Court", author: "Lucan Voss", genres: ["fantasy"], themes: ["found family", "magic", "court intrigue"], contentTags: ["war", "violence"], pageCount: 520, year: 2020, stock: [2, 0], priceNew: 699,
    synopsis: "Orphan thief Kesh is hired to steal a crown jewel and discovers it holds the memory of a dead queen. Hunted by the court, Kesh gathers a crew of misfits and must decide who deserves the throne. A long, epic fantasy about loyalty." },
  { key: "orbit", title: "The Last Orbit of Ellis Crane", author: "Priya Nandan", genres: ["science fiction"], themes: ["space", "loneliness", "first contact"], contentTags: ["isolation"], pageCount: 310, year: 2023, stock: [2, 2], priceNew: 549, priceUsed: 249,
    synopsis: "Engineer Ellis Crane is alone on a repair station when a signal arrives from beyond the solar system. With supplies running low, Ellis must choose between answering it or going home. A thoughtful story about loneliness and curiosity." },
  { key: "cardamom", title: "Cardamom and Rain", author: "Meera Joshi", genres: ["romance"], themes: ["food", "second chances", "monsoon"], contentTags: [], pageCount: 260, year: 2022, stock: [3, 1], priceNew: 399, priceUsed: 179,
    synopsis: "Chef Aarav reopens his late grandmother's tea stall during the monsoon, and old flame Zoya returns to the city as a food critic. Between cups of masala chai they must decide whether second chances are worth the risk. A warm, sweet romance." },
  { key: "cartographer", title: "The Cartographer of Salt", author: "Idris Bell", genres: ["historical fiction"], themes: ["maps", "desert", "exploration"], contentTags: ["war"], pageCount: 410, year: 2017, stock: [1, 0], priceNew: 649,
    synopsis: "In 1840 a young mapmaker joins a caravan crossing the salt desert and slowly realises that his maps are being used to plan a conquest. A slow, atmospheric novel about conscience and exploration." },
  { key: "quietbook", title: "How to Keep a Quiet Mind", author: "Dr. Selma Reyes", genres: ["self-help"], themes: ["mindfulness", "habits", "stress"], contentTags: [], pageCount: 150, year: 2020, stock: [4, 2], priceNew: 299, priceUsed: 129,
    synopsis: "A short, practical guide to calming a busy mind with five-minute daily exercises. Each chapter ends with a simple habit to try. Not medical advice." },
  { key: "gardenlogic", title: "Garden Logic", author: "Tomas Wren", genres: ["non-fiction"], themes: ["gardening", "science", "sustainability"], contentTags: [], pageCount: 240, year: 2021, stock: [2, 0], priceNew: 429,
    synopsis: "A gardener explains soil, water and seasons with simple experiments you can do on a balcony. Friendly, clear and full of diagrams." },
  { key: "neonrain", title: "Neon Rain Protocol", author: "Kai Morrow", genres: ["science fiction", "thriller"], themes: ["cyberpunk", "artificial intelligence", "city"], contentTags: ["violence"], pageCount: 380, year: 2024, stock: [2, 0], priceNew: 599,
    synopsis: "In a rain-soaked megacity a courier discovers that the delivery she carries is an AI asking for asylum. Chased by corporate agents she has one night to find a safe place for it. A fast cyberpunk thriller." },
  { key: "foxhollow", title: "The Fox of Hollow Hill", author: "Rosa Tindall", genres: ["children"], themes: ["animals", "friendship", "forest"], contentTags: [], pageCount: 96, year: 2019, stock: [3, 2], priceNew: 249, priceUsed: 99,
    synopsis: "A young fox who is afraid of the dark learns to find her way home with the help of a firefly and a grumpy badger. A gentle picture-rich story for young readers." },
  { key: "outofprint", title: "The Brass Almanac", author: "Wilhelm Strand", genres: ["mystery"], themes: ["antiques", "puzzle"], contentTags: [], pageCount: 200, year: 1998, catalogStatus: "unavailable", stock: [0, 0],
    synopsis: "An antique dealer inherits a brass almanac whose margins hide a treasure map. This title is out of print and cannot currently be ordered." },
];

export const storePolicy = `Bookstore Policies

Reservations
Readers can reserve one copy of a book at a time. A reservation is held for 48 hours. If the book is not collected within 48 hours the hold expires and the copy goes back on the shelf.

Pickup
Reserved books can be collected at the front desk during opening hours: Monday to Saturday, 10 am to 7 pm. The shop is closed on Sundays. Please bring your reservation confirmation.

Used books
Used books are described honestly by condition. Used books cannot be returned unless they are not as described.

Returns
New books can be returned within 14 days with a receipt if they are unread and undamaged.

Reading clubs
Anyone can join a reading club. Clubs meet in the shop. Members should not discuss events beyond the chapter agreed for the meeting. Moderators may remove members who break the discussion rules.`;

// original "approved discussion notes", one section per chapter (used for spoiler tests)
export const lanternNotes = `Chapter 1
Tess Arden arrives in Marrow Bay in heavy fog to catalogue the belongings of Silas Penhale, the lighthouse keeper who vanished two weeks ago. The harbour master, Gwen Pryce, hands her the keys and warns her to stay out of the lamp room.

Chapter 2
In Silas's cottage Tess finds twelve logbooks. The most recent one has several pages cut out. The baker, Owen Marsh, tells Tess that Silas often argued with the mayor about the old harbour fund.

Chapter 3
Tess notices that the lamp was lit on three nights when no ship was due. She follows the dates and finds they match the days the harbour fund accounts were changed. Gwen Pryce asks her to stop asking questions.

Chapter 4
Tess is locked in the lamp room by an unknown person. She discovers that Gwen Pryce has been secretly moving money from the harbour fund to repay a debt, and that Silas had threatened to expose her. Silas is found alive, hiding in a sea cave.`;

export const orbitNotes = `Chapter 1
Ellis Crane works alone on Repair Station Seven, orbiting a cold gas giant. Supplies are low and the relief ship is delayed by three months.

Chapter 2
A faint repeating signal arrives from beyond the solar system. Ellis records it and cannot decode it, but notices it repeats every 41 minutes.

Chapter 3
Ellis builds a small transmitter from spare parts and sends a short reply. The signal changes pattern a few hours later, as if it had been heard.

Chapter 4
The signal turns out to be a map of the station's own orbit. Ellis realises that the senders have been watching the station for years, and decides to stay and wait for them instead of going home.`;

export const clubs = [
  { key: "mystery", name: "Tuesday Mystery Club", description: "Cosy and classic mysteries, discussed over tea.", theme: "mystery", discussionRules: "No spoilers beyond the agreed chapter. Be kind. One voice at a time.", maxPagesPerDay: 30, avoidContentTags: ["violence"], currentBook: "lantern", moderator: "moderator", members: ["reader1", "reader2"], meetingInDays: 9 },
  { key: "scifi", name: "Orbit Readers", description: "Science fiction and big ideas.", theme: "science fiction", discussionRules: "Respect different tastes. No spoilers beyond the agreed chapter.", maxPagesPerDay: 50, avoidContentTags: [], currentBook: "orbit", moderator: null, members: ["reader2"], meetingInDays: 14 },
];
