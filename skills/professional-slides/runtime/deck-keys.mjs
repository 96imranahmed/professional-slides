// The deck-level keys of a pages file, in one table.
//
// `deck` in `<id>.pages.json` carries what is true of the whole deck: who
// reads it and what they already know, the entities it compares, its design
// and its page furniture. Until this table nothing listed them, so
// a key was learned from a reference page or from the refusal of whichever
// stage first read it - and an author's own key (`template`, to record which
// storyline template the deck follows) could collide with one the runtime
// already read for something else and be refused by the composer in the
// composer's words. One definition now serves both ends: `--schema deck`
// prints it (author-deck.mjs), and the compile holds `deck` to it - a key the
// table does not hold is refused with the keys it is nearest to, and a value
// of the wrong kind with what the key takes. What each value means in detail
// stays with the stage that reads it, which still checks it.
import { MARK_KINDS, playerProblems } from "./players.mjs";
import { assetsDeclarationErrors } from "./asset-needs.mjs";
import { TOKENS } from "./core.mjs";
import { PALETTES, overridableTokens } from "./palettes.mjs";
import { IDENTITY_KEYS, identityColors } from "./design-systems.mjs";

const PALETTE_TOKENS = overridableTokens(TOKENS);

// The kinds a value is read as: what `accepts` names, checked shallowly.
const KINDS = Object.freeze({
  string: (value) => typeof value === "string",
  number: (value) => typeof value === "number" && Number.isFinite(value),
  boolean: (value) => typeof value === "boolean",
  array: (value) => Array.isArray(value),
  object: (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value),
});

// The words the footer's deck line may run to.
export const FOOTER_LINE_WORDS = 5;
const key = (type, accepts, about, test = null) => Object.freeze({ type, accepts: Object.freeze(accepts), about, ...(test ? { test } : {}) });

// A cover's logos are the author's decision, made from what the deck is about, and a deck that declares `players` makes
// it in words: the runtime cannot tell a head-to-head deck, whose cover names its two companies, from a deck about one
// company or a market that declares players only so its charts and tables carry their marks. Taking every player unasked
// opened a 50-page IPO deck on four logo tiles, a four-way comparison it was not; taking none, or the first, would be
// the runtime guessing the other way.
const COVER_MARKS_MAX = 4;
function coverMarksProblem(cover, deck) {
  const players = Array.isArray(deck?.players) ? deck.players : [];
  const named = players.map((player) => (typeof player === "string" ? player : player?.name)).filter(Boolean);
  const marks = cover?.marks;
  if (marks === undefined) {
    if (!named.length || cover?.image) return null;
    return `does not say which logos it shows, and the deck declares ${named.length} player${named.length === 1 ? "" : "s"} (${named.slice(0, 6).join(", ")}${named.length > 6 ? ", ..." : ""}). Decide from what the deck is about, not from the list: name the companies the deck is about - two or three compared head to head, the parties to a deal, the brands of a portfolio - in \`cover.marks\` (up to ${COVER_MARKS_MAX}, in order); set \`cover.marks: false\` where the deck is about one company or a market and the players are marked on its pages, where their logos stay (COVER_MARKS_UNCHOSEN)`;
  }
  if (marks === false) return null;
  const list = Array.isArray(marks) ? marks : [marks];
  if (!list.every((name) => typeof name === "string" && name.trim())) return "names `marks` as player names, a list of strings, or false for none";
  if (list.length > COVER_MARKS_MAX) return `names ${list.length} players in \`marks\`; the cover holds ${COVER_MARKS_MAX} at most - name the ones the deck is about`;
  const known = new Set(players.flatMap((player) => (typeof player === "string" ? [player] : [player?.name, player?.short, ...(player?.aliases ?? [])])).filter(Boolean).map((name) => String(name).trim().toLowerCase()));
  const unknown = list.filter((name) => !known.has(name.trim().toLowerCase()));
  return unknown.length ? `names ${unknown.map((name) => `"${name}"`).join(", ")} in \`marks\`, not among the deck's players${named.length ? ` (${named.join(", ")})` : ""}; declare ${unknown.length === 1 ? "it" : "them"} in \`players\` or take ${unknown.length === 1 ? "it" : "them"} off the cover` : null;
}

/** Every key `deck` takes: its `type` as an author reads it, the kinds of value it `accepts`, and what it is `about` in a line. */
const DECK_KEYS = Object.freeze({
  // what the deck is
  schema: key("\"professional-slides.deck/v3\"", ["string"], "the deck spec's schema"),
  id: key("string", ["string"], "the deck's id: it names the files beside the pages file (<id>.insights.json, <id>.deck.json)"),
  workflow: key("\"new_deck\" | \"existing_deck_revision\"", ["string"], "a new deck, or a revision of an imported one"),
  inventory: key("string (a path)", ["string"], "a revision's source inventory, <id>.inventory.json beside the pages file, as import-deck.py wrote it"),
  // who reads it
  audience: key("string", ["string"], "who reads the deck, and on what occasion"),
  readerKnows: key("string", ["string"], "what the reader already knows - the source, its terms, the context - so the pages explain what they do not and skip what they do"),
  decision: key("string", ["string"], "the decision the deck is for"),
  question: key("string", ["string"], "the question the deck answers"),
  brief: key("string | object", ["string", "object"], "the author's notes on the brief: horizon, set compared, criteria, constraints"),
  // who and what it shows
  // Each entry declares the mark it is introduced by, by what it is (players.mjs): a name alone is an organisation marked by its logo.
  players: key("array of names or { name, short, aliases, mark, logo | outline | image, ... }", ["array"],
    `the entities the deck compares, each introduced by its own mark before it is compared. \`mark\` says which: ${Object.entries(MARK_KINDS).map(([kind, about]) => `"${kind}"${kind === "logo" ? " (the default)" : ""} - ${about}`).join("; ")}`,
    (value) => { const problems = playerProblems(value); return problems.length ? `declares what the build cannot draw - ${problems.join("; ")}` : null; }),
  playersHint: key("string", ["string"], "a word that tells the logo search what the players marked by logos are (\"bank\", \"retailer\")"),
  assets: key("{ fetch: \"build\" | \"none\", reason }", ["object"], "whether the build may fetch logos, photographs and places; \"none\" declares the deck is built without the network, with the reason",
    (value, deck) => { const errors = assetsDeclarationErrors(deck); return errors.length ? `is not in the form the build reads: ${errors.join("; ")}` : null; }),
  // the design
  design: key("string (a design system)", ["string"], "the design system: the frame of every page"),
  variation: key("string | number", ["string", "number"], "the seed of what the design leaves open; a new deck takes a fresh one (variation.mjs)"),
  // The token names are listed here because nothing else an author reads lists them: a brand's deck was set by sixteen
  // overrides whose names were learned from the runtime's source. A name outside the list is refused where the palette
  // resolves (palettes.mjs resolvePalette), with the list.
  palette: key("string | { base, colors }", ["string", "object"],
    `a named palette (${Object.keys(PALETTES).join(", ")}), or { base, colors } - single tokens laid over one, for what \`identity\` does not reach. \`colors\` takes ${PALETTE_TOKENS.filter((name) => name.startsWith("color.")).join(", ")} (each #RRGGBB), and the style, font, type, line and layout tokens: ${PALETTE_TOKENS.filter((name) => !name.startsWith("color.")).join(", ")}`),
  identity: key(`{ ${Object.keys(IDENTITY_KEYS).join(", ")} }`, ["object"],
    `the subject's own colours, as #RRGGBB, which dress every page: ${Object.entries(IDENTITY_KEYS).map(([name, about]) => `\`${name}\` - ${about}`).join("; ")}. Only \`primary\` is required; a colour not given is derived from the ones that are (the tint from the accent, the secondary type from the ink, the hairline from the primary)`,
    (value) => { try { identityColors(value); return null; } catch (error) { return `is not in the form the palette reads: ${error.message}`; } }),
  typography: key("object", ["object"], "the deck's typefaces"),
  chrome: key("{ left, right, titleTop, bodyTop, footerTop }", ["object"], "the page margins and the title band's place, in pixels"),
  pageTemplate: key("string | object", ["string", "object"], "the page furniture: footer, page number, logo slot"),
  surfaces: key("\"reference\" | \"open\"", ["string"], "the filled or the light set of table and card surfaces"),
  tone: key("\"light\" | \"dark\"", ["string"], "the ground every page is set on: dark sets the deck on the house's own dark, every colour derived from its palette; a page's own `tone` overrides it",
    (value) => (["light", "dark"].includes(value) ? null : `is "light" (the default) or "dark"; a single page takes "primary", the house's primary as its ground, with \`tone\` on the page`)),
  density: key("\"live-pitch\" | \"executive\" | \"pre-read\"", ["string"], "how much a page of this deck carries; it sets the body size"),
  fill: key("string", ["string"], "how full a page reads, where it is not left to follow `density`"),
  template: key("string (a path ending .json)", ["string"], "a house profile written by import-template.py from a template deck - its palette, typography, chrome and density become the deck's defaults. Not a storyline template: record that in `brief`",
    (value) => (/\.json$/i.test(value) ? null : "names a house profile `.json` beside the pages file (run runtime/import-template.py on the template .pptx first); to record which storyline template or decision architecture the deck follows, use `brief`")),
  layouts: key("{ <name>: { columns, rows, areas } }", ["object"], "the house's own page grids, written as CSS grid writes one - `columns: \"2fr 1fr 1fr\"`, `rows: \"1fr 1fr\"`, `areas: [\"hero a\", \"hero b\"]` - for a page to take by name (`grid: \"<name>\"`): its content sits in the areas of those names, and on a dashboard each exhibit names its area"),
  // the front matter and the navigation
  cover: key("{ title, subtitle, date, logo, marks, image, layout, tone, notes }", ["object"], "the cover page; where the deck declares `players`, `marks` says which of their logos the cover shows - their names, up to four, in order, or false for none", coverMarksProblem),
  logo: key("string | { path, alt }", ["string", "object"], "the presenting organisation's mark on the cover: a wordmark it prints, or its logo file (`{ path, alt }`, a PNG or JPEG beside the pages file) - the reversed one on a dark cover"),
  // Printed on every page, so it is read past on every page: a short name, as strong decks set it. A 55-page deck's six-word
  // line was half its footer's words.
  footer: key("string", ["string"], `the short name printed in the footer beside the page number, ${FOOTER_LINE_WORDS} words at most`,
    // A revision's footer is the user's own line, carried from the deck it imports.
    (value, deck) => (deck?.workflow !== "existing_deck_revision" && value.trim().split(/\s+/).filter(Boolean).length > FOOTER_LINE_WORDS ? `runs to ${value.trim().split(/\s+/).length} words, and it is printed on every page: a short name of ${FOOTER_LINE_WORDS} words or fewer ("Manhattan real estate, Oct 2026"), the full title on the cover` : null)),
  contents: key("true | false | \"once\"", ["boolean", "string"], "whether the deck draws a contents page; on from two sections"),
  agenda: key("true | false | \"once\"", ["boolean", "string"], "the older spelling of `contents` and `tracker: \"repeat-contents\"` together"),
  agendaStyle: key("\"list\" | \"columns\"", ["string"], "how the contents page sets the sections"),
  tracker: key("\"pills\" | \"label\" | \"breadcrumb\" | \"number-strip\" | \"repeat-contents\" | false", ["string", "boolean"], "how a page says which section it is in"),
  sectionTabs: key("boolean", ["boolean"], "false takes the section tracker off every page"),
});

// Keys older pages files carry that nothing reads any more: read past, as a comment is.
const RETIRED = new Set(["purpose", "rulesVersion", "rulesVersionReason", "request", "requestProvenance", "evidenceScope", "subQuestions", "criteria",
  "targetPages", "storylinePasses", "answer", "answerStatus", "answerLimits", "conventions", "noPictures", "waivers", "weight"]);

const kindOf = (value) => (value === null ? "null" : Array.isArray(value) ? "an array" : typeof value === "object" ? "an object" : `a ${typeof value}`);

/** The known keys nearest `name`: one a slip of the keyboard away, or one that contains it or is contained in it. */
function nearest(name, known) {
  const a = name.toLowerCase();
  const distance = (b) => { const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) { let prev = row[0]; row[0] = i; for (let j = 1; j <= b.length; j += 1) { const keep = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = keep; } }
    return row[b.length]; };
  return known.map((candidate) => [candidate, candidate.toLowerCase()]).filter(([, b]) => distance(b) <= Math.max(1, Math.floor(Math.min(a.length, b.length) / 3)) || (a.length >= 4 && (b.includes(a) || a.includes(b))))
    .map(([candidate]) => candidate).slice(0, 4);
}

/**
 * Every problem with the keys of `deck`, as sentences: a key the table does
 * not hold, with the keys it is nearest to, and a value that is not of a kind
 * its key takes. A key that begins with `$` is a comment and is read past, as
 * is a retired key, and a key set to null, which sets nothing.
 */
export function deckKeyProblems(deck) {
  if (!deck || typeof deck !== "object" || Array.isArray(deck)) return [];
  const known = Object.keys(DECK_KEYS), problems = [];
  for (const [name, value] of Object.entries(deck)) {
    if (name.startsWith("$") || RETIRED.has(name) || value === undefined || value === null) continue;
    const entry = DECK_KEYS[name];
    if (!entry) {
      const near = nearest(name, known);
      problems.push(`\`${name}\` is not a deck-level key${near.length ? ` - did you mean ${near.map((k) => `\`${k}\` (${DECK_KEYS[k].about.split(/[:;.]/)[0]})`).join(" or ")}?` : ""} Nothing reads it, so what it says would be lost: \`node runtime/author-deck.mjs --schema deck\` lists every key \`deck\` takes with its type; a note of your own goes in \`brief\`, or under a key that begins with \`$\``);
      continue;
    }
    if (!entry.accepts.some((kind) => KINDS[kind](value))) { problems.push(`\`${name}\` on \`deck\` is ${entry.type} - ${entry.about}; it was given ${kindOf(value)}`); continue; }
    const wrong = entry.test?.(value, deck);
    if (wrong) problems.push(`\`${name}\` on \`deck\` ${wrong}`);
  }
  return problems;
}

/** The deck-level keys as a JSON Schema: what `--schema deck` prints, and the `deck` property of the pages file's schema. */
export function deckSchema() {
  const json = { string: "string", number: "number", boolean: "boolean", array: "array", object: "object" };
  return { $schema: "https://json-schema.org/draft/2020-12/schema", $id: "professional-slides.pages/v1#deck", type: "object", required: ["schema", "id"],
    description: "The deck-level keys of a pages file (`deck`). A key not listed is refused at the compile, with the keys it is nearest to; a key that begins with `$` is a comment. The pages go in `pages` and `appendix`, the citations in `sources`, beside `deck`",
    additionalProperties: false, patternProperties: { "^\\$": {} },
    properties: Object.fromEntries(Object.entries(DECK_KEYS).map(([name, entry]) => [name, { type: entry.accepts.length === 1 ? json[entry.accepts[0]] : entry.accepts.map((kind) => json[kind]), "x-takes": entry.type, description: entry.about }])) };
}
