// How much a page says, held to how the deck is read.
//
// A deck read alone (`density: "pre-read"`) has no presenter to say what a chart means, so its pages carry that in
// words; a deck presented to a room (`live-pitch`) leaves it to the speaker. The skill held every deck to the room's
// rule - put the point on the chart as a callout and stop - and a 50-page investor pre-read shipped chart after chart
// with a ten-word callout and nothing else, and a page of six figures with no word on what they meant. Its guide asked
// for 65 to 275 words a page and 20 to 40 words a block; nothing held a page to either.
//
// Two findings, both from the page as written (the compile has it before anything is laid out). A pre-read is refused
// them - it is the deck no one will explain; an executive deck, presented or sent with a cover note, is advised them:
//
//   COPY_THIN        an evidence page whose commentary - its points, paragraphs, rail, bar, takeaway, captions, the
//                    callouts on its chart, the sentences in its table or diagram - falls short of the deck's floor.
//   INSIGHT_MISSING  a page of figures (numbers/*) that says nothing of what they mean: no points, no takeaway, no bar.
//
// A deck that sets no `density`, or is presented live, is held to neither. Appendix pages are reference and are not
// held. The words a chart or a table draws as data - labels, categories, figures - are not commentary and do not count.

/** The fewest words of commentary an evidence page carries, by how the deck is read. */
export const COPY_FLOOR = Object.freeze({ "pre-read": 80, executive: 50 });
/**
 * A chart page that carries its point on the chart (`commentary: "on-exhibit"`) - the title says the finding and two
 * notes or more on the marks say why - is held to what its notes say, not to a column's length: three callouts hold
 * about thirty words, and a floor of eighty made a page carried by its exhibit impossible in a pre-read, though
 * well-made decks read alone set about a third of their exhibit pages that way. A deck may carry up to this share of
 * its evidence pages so; past it, each further page is held to the floor.
 */
export const ON_EXHIBIT_NOTES = 2, ON_EXHIBIT_WORDS = 12, ON_EXHIBIT_SHARE = 0.35;
/**
 * The floor is how much a page read alone usually needs to say what its evidence means, not a quota: a page refused at
 * 79 words was padded to 80 with "along the way". A pre-read page is refused only well short of it - under this share
 * of the floor, where it is a chart with a caption and nothing more - and advised between, where the test is whether
 * it says its finding, the evidence and what follows, never whether it reaches the number.
 */
export const COPY_REFUSAL_SHARE = 0.75;
/** Within a tenth of the typical length a page is of typical length: nothing to advise (72 of a pre-read's 80 words). */
export const COPY_TYPICAL_SHARE = 0.9;
/** A point or block shorter than this reads as a caption, not a finding (references/storylining.md: 20 to 40 words). */
export const POINT_WORDS_MIN = 15;

// Pages whose words are their structure, not commentary on evidence: the agenda and summary pages, a statement, a
// picture, a memo or sidebar argued in prose (its paragraphs are its evidence and are long by nature).
const EXEMPT_TYPES = new Set(["summary", "statement", "picture", "argument"]);
const NUMBERS = "numbers";

const words = (value) => (typeof value === "string" ? value.trim().split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length : 0);

/** The sentences of a point, a block or an item, wherever they are written: `text`, `lead`, nested `points`. */
function pointText(point) {
  if (typeof point === "string") return [point];
  if (!point || typeof point !== "object") return [];
  return [point.lead, point.text, ...(Array.isArray(point.points) ? point.points.flatMap(pointText) : [])].filter((t) => typeof t === "string");
}

/** A table cell's sentence: a string of four words or more (a label or a figure is data, not commentary). */
function cellSentence(cell) {
  const text = typeof cell === "string" ? cell : cell && typeof cell === "object" && typeof cell.text === "string" ? cell.text : null;
  return text && words(text) >= 4 ? [text] : [];
}

function exhibitText(exhibit) {
  if (!exhibit || typeof exhibit !== "object") return [];
  const out = [];
  if (typeof exhibit.caption === "string") out.push(exhibit.caption);
  for (const note of [...(exhibit.annotations || []), ...(exhibit.changeAnnotations || [])]) if (typeof note?.text === "string") out.push(note.text); else if (typeof note?.label === "string") out.push(note.label);
  // Items that carry a sentence: icon rows, cards, timeline stages, steps.
  // An item's bullets count as its cells do, a line of four words or more: a card's "Inbound, outbound and batch calls"
  // is read as what the card says; "Voice" is its label.
  for (const item of exhibit.items || []) {
    if (!item || typeof item !== "object") continue;
    for (const said of [item.text, item.quote]) if (typeof said === "string" && words(said) >= 4) out.push(said);
    for (const bullet of Array.isArray(item.points) ? item.points : []) out.push(...pointText(bullet).filter((text) => words(text) >= 4));
  }
  // What a customer said is what the page argues from, quoted.
  for (const voice of exhibit.quotes || []) { const said = typeof voice === "string" ? voice : voice?.quote ?? voice?.text; if (typeof said === "string") out.push(said); }
  for (const side of [exhibit.left, exhibit.right]) if (side && typeof side === "object") out.push(...(side.points || []).flatMap(pointText), ...(typeof side.text === "string" ? [side.text] : []));
  for (const row of exhibit.rows || []) {
    const cells = Array.isArray(row) ? row : Array.isArray(row?.cells) ? row.cells : [];
    for (const cell of cells) out.push(...cellSentence(cell));
  }
  return out;
}

/** Every sentence of commentary a page writes, and the points among them too short to read as findings. */
export function pageCommentary(page) {
  const exhibits = [...(page.exhibits || []), ...(page.exhibit ? [page.exhibit] : [])];
  const points = [...(page.points || []), ...(page.blocks || []).flatMap((block) => block?.points || [])];
  const texts = [
    ...points.flatMap(pointText),
    ...(page.paragraphs || []).flatMap(pointText),
    ...[page.rail, page.bar, typeof page.takeaway === "string" ? page.takeaway : null, page.panel?.text].filter((t) => typeof t === "string"),
    ...exhibits.flatMap(exhibitText),
  ];
  const thin = (page.points || []).map((point) => pointText(point).join(" ")).filter((text) => text && words(text) < POINT_WORDS_MIN);
  return { words: texts.reduce((sum, text) => sum + words(text), 0), thin };
}

/** The refusal a pre-read page earns for what it says, if any: `{ code, message }` or null. */
export function copyProblem(page, density, { appendix = false, carried = null } = {}) {
  if (density !== "pre-read") return null;
  const found = copyFinding(page, density, { appendix, carried });
  return found && (found.code !== "COPY_THIN" || found.words < COPY_FLOOR[density] * COPY_REFUSAL_SHARE) ? found : null;
}

/** Notes enough on a chart page set `on-exhibit` to carry it: two sentence callouts or more, saying enough between them. */
function carriedOnChart(page) {
  if (page.commentary !== "on-exhibit") return false;
  const exhibits = [...(page.exhibits || []), ...(page.exhibit ? [page.exhibit] : [])];
  const notes = exhibits.flatMap((exhibit) => (exhibit?.annotations || []).map((note) => note?.text).filter((text) => words(text) >= 3));
  return notes.length >= ON_EXHIBIT_NOTES && notes.reduce((sum, text) => sum + words(text), 0) >= ON_EXHIBIT_WORDS;
}

/**
 * The pages a deck may carry on their charts: a share of its evidence pages (those held to the floor), counted as they
 * are compiled - `take()` grants one while the share lasts. Null where no floor applies.
 */
export function carriedAllowance(doc) {
  const density = doc?.deck?.density;
  if (!COPY_FLOOR[density]) return null;
  const held = (doc.pages || []).filter((page) => page && page.kind === undefined && page.type && !EXEMPT_TYPES.has(page.type)).length;
  let left = Math.floor(held * ON_EXHIBIT_SHARE);
  return { limit: left, take: () => (left > 0 ? (left -= 1, true) : false) };
}

/** What an executive deck is advised of what its pages say: advisory findings, one a page held short. */
export function copyAdvisories(doc) {
  const density = doc?.deck?.density;
  if (density !== "executive" && density !== "pre-read") return [];
  const pages = [...(doc.pages || []).map((page) => [page, false]), ...(doc.appendix || []).map((page) => [page, true])];
  const carried = carriedAllowance(doc);
  return pages.flatMap(([page, appendix]) => { const found = copyFinding(page, density, { appendix, carried });
    // A pre-read is advised only what it is not refused (copyProblem): a page a little under the floor.
    if (!found || (density === "pre-read" && (found.code !== "COPY_THIN" || found.words < COPY_FLOOR[density] * COPY_REFUSAL_SHARE))) return [];
    if (density === "pre-read" && found.code === "COPY_THIN" && found.words >= COPY_FLOOR[density] * COPY_TYPICAL_SHARE) return [];
    const message = density === "pre-read" ? nearMiss(page.id ?? "page", found.words, COPY_FLOOR[density]) : found.message;
    return [{ code: found.code, id: page.id, severity: "advisory", ...(found.words !== undefined ? { measured: found.words } : {}), repair: message }]; });
}

const nearMiss = (id, count, floor) => `${id}: says ${count} words of commentary, a little under the ${floor} a page read alone usually carries. Read it as the reader will, without you: if it says what the exhibit shows, why, and what follows for their decision, it is complete - leave it, and never add words to reach the number. If one of those is missing, write that one (COPY_THIN)`;

function copyFinding(page, density, { appendix = false, carried = null } = {}) {
  const floor = COPY_FLOOR[density];
  // A page with a `kind` - a section divider, a contents page - is the runtime's navigation, not a page of argument.
  if (!floor || appendix || !page || page.kind !== undefined || EXEMPT_TYPES.has(page.type)) return null;
  const id = page.id ?? "page";
  if (page.type === NUMBERS) {
    const says = (page.points || []).length || [page.bar, page.rail, typeof page.takeaway === "string" ? page.takeaway : null].some((t) => typeof t === "string" && t.trim());
    if (!says) return { code: "INSIGHT_MISSING", message: `${id}: a page of figures in a deck read as a ${density} says nothing of what they mean. The figures are the evidence; the page still owes the reader the finding - what they add up to, what changed, what follows for the decision. Write it as points under the figures (\`points\` with \`commentary: "below"\`), a \`takeaway\`, or a filled \`bar\` (INSIGHT_MISSING)` };
  }
  const { words: count, thin } = pageCommentary(page);
  if (count >= floor) return null;
  if (carriedOnChart(page) && carried?.take()) return null;
  const share = carriedOnChart(page) && carried ? ` The deck already carries ${carried.limit} page${carried.limit === 1 ? "" : "s"} on their charts' notes, the most a deck read alone takes (about a third of its evidence pages).` : "";
  const short = thin.length ? ` ${thin.length} of its points run under ${POINT_WORDS_MIN} words and read as captions (${thin.slice(0, 2).map((t) => `"${t.length > 60 ? `${t.slice(0, 57)}...` : t}"`).join(", ")}): develop each into a claim with its evidence and what follows, 20 to 40 words.` : "";
  return { code: "COPY_THIN", words: count, message: `${id}: says ${count} words of commentary, under the ${floor} a page of a ${density} deck carries - read without a presenter, the page has to say what its evidence means.${short} Add what the exhibit cannot show: the mechanism, the cause, the consequence for the reader's decision - as points beside or below it, a rail, a takeaway, or an implication column in a table. A callout on the chart counts, but one callout alone is a caption; a chart page set \`on-exhibit\` with two notes or more saying why may stand on them, on up to a third of the deck's evidence pages.${share} (COPY_THIN)` };
}
