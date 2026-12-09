// The page's words beside and under its evidence: points lists and their
// styles (`pointsItem`, `resolvePointsStyle`), points set in rows, prose and
// document columns, the summary ledger, the side column's tone and the bridge
// drawn to it, the so-what close, and how full a page should read (`fill`).
import { resolveDensityTokens, TOKENS, token, tokenValue } from "./core.mjs";
import { activeDesignTokens, withDesignTokens } from "./design-context.mjs";
import { textWords, proseParts, proseText } from "./text-contract.mjs";
import { measureProse, proseMeasure, measureList } from "./registry-text.mjs";
import { ENGINE_RESERVE, measureText } from "./text-layout.mjs";
import { HUG, SIZE, BODY_HEIGHT, LAYOUT, BODY_WIDTH } from "./compose-body.mjs";

// A paragraph of the page's prose. It carries the phrase to set in the
// accent (the page's highlight, or its point's) and, where a point's lead
// runs into its sentence, the lead to set in bold; the component cuts the
// runs itself (registry-text.mjs paragraphRuns), so every paragraph a page draws
// takes its emphasis one way, wherever it was built.
export const paragraph = (id, text, highlight, props = {}) => ({ id, component: "paragraph", props: { text, ...(highlight == null ? {} : { highlight }), ...props }, size: HUG });
/** One authored paragraph - a string or `{ lead, text }` - with its lead as the subheading above it. */
export const ledParagraph = (id, p, highlight) => {
  const { lead, text, highlight: own } = proseParts(p);
  // A paragraph's own phrase joins the page's, as a point's does.
  const marked = own.length ? [...[highlight ?? []].flat(), ...own] : highlight;
  return paragraph(id, text, marked, lead ? { heading: lead } : {});
};
/** A point's short bullets under its lead (`points: [string]`), or null: the shape strong decks use most for a claim and its facts. */
export const pointBullets = (point) => (point && typeof point === "object" && Array.isArray(point.points) && point.points.length ? point.points : null);
/** A bullet's words: a string, or a `{ lead, text }` bullet as "lead: text". */
export const bulletText = (sub) => (typeof sub === "string" ? sub : [sub?.lead, sub?.text].filter(Boolean).join(": "));
/** The page's authored `paragraphs`, each carrying the page's highlight. */
export const proseOf = (slide, id) => (slide.paragraphs || []).map((p, at) => ledParagraph(`${id}-p${at}`, p, slide.highlight));
// Points set in columns run up to three across, four two by two and more
// three across, reading along each row: four across the body are 270px
// columns, under the measure prose needs, and fail CPL for a placement
// that is sound. `most` is the row's limit on a narrower track.
export const pointsPerRow = (count, most = 3) => (count <= most ? count : count === 4 ? 2 : most);
/** Point columns in rows of `pointsPerRow`: one row, or a column of rows `${rowId}-${r}`. */
export function pointColumns(columns, rowId, most) {
  const perRow = pointsPerRow(columns.length, most), rows = [];
  for (let at = 0; at < columns.length; at += perRow) rows.push(columns.slice(at, at + perRow));
  return rows.length === 1 ? { layout: "flow.row", items: columns }
    : { layout: "flow.column", items: rows.map((row, r) => ({ id: `${rowId}-${r}`, layout: "flow.row", size: HUG, items: row })) };
}

// Words of prose one column carries before a document page opens a second.
// A single column is capped at a readable measure of about 600px, so past a
// hundred words or so it leaves the right half of the page standing empty; a
// report designer opens the second column there rather than letting one
// narrow column run down the left.
const DOCUMENT_COLUMN_WORDS = 110;

/**
 * A text page carrying only prose: the paragraphs flow from the top, in one to
 * three columns, as a report page sets them. Pushed one by one into the page's
 * body column, which spreads leftover height between its items, two paragraphs
 * sit pinned to the top and the foot of the page with the body empty between
 * them.
 */
export function documentItem(slide, id, pointCount) {
  const paragraphs = slide.paragraphs || [];
  if (!paragraphs.length || pointCount) return null;
  const total = paragraphs.reduce((sum, p) => sum + textWords(proseText(p)), 0);
  const asked = slide.textColumns;
  if (asked !== undefined && ![1, 2, 3].includes(asked)) throw new Error(`${id}: textColumns is 1, 2 or 3`);
  const count = Math.min(asked ?? Math.min(3, Math.ceil(total / DOCUMENT_COLUMN_WORDS)), paragraphs.length) || 1;
  const columns = balancedColumns(paragraphs, count);
  const column = (texts, c) => ({ id: `${id}-doc-${c}`, layout: "flow.column", gap: "space.4",
    size: { width: { fr: 1 }, height: "fill" },
    items: texts.map((p, i) => ledParagraph(`${id}-doc-${c}-p${i}`, p, slide.highlight)) });
  return { id: `${id}-document`, layout: "flow.row", textFlow: "columns", gap: "space.6", size: SIZE,
    items: columns.filter((texts) => texts.length).map(column) };
}

/** Paragraphs into `count` columns balanced by words, whole and in reading order. */
function balancedColumns(paragraphs, count) {
  const total = paragraphs.reduce((sum, p) => sum + textWords(proseText(p)), 0);
  const columns = Array.from({ length: count }, () => []);
  let at = 0, filled = 0;
  for (const p of paragraphs) {
    if (at < count - 1 && filled >= total * (at + 1) / count) at += 1;
    columns[at].push(p); filled += textWords(proseText(p));
  }
  return columns.filter((texts) => texts.length);
}

// The depth prose may reach: the body less a line, so a two-line title (a
// body some 14px shorter) still takes it; and the depth that reads as a full
// column, some 70px above the foot, well inside the column check's bar.
const PROSE_DEPTH = 488, PROSE_FULL = 440;

/**
 * Prose beside a panel, in one column or two, each as narrow as lets the
 * prose reach the foot of the body and no wider than a paragraph's measure;
 * the panel beside it takes the rest of the width. `room` is the width the
 * prose may take at most.
 *
 * A fixed share of the row does not fit prose: a memo in two equal columns
 * needs some 500 words to reach the foot, against a text page's ceiling of
 * 329, and a sidebar's copy in two thirds of the row stops at the paragraph's
 * measure, 165px short of its column's right edge. Sized to the text, 150 to
 * 330 words fill the page: one column from the measure's floor (45
 * characters) to its cap (80), and two when one at the cap runs past the foot.
 */
export function proseBeside(paragraphs, id, room, highlight, density) {
  return atDensity(density, () => proseBesideAt(paragraphs, id, room, highlight));
}

/**
 * `measure` run at a page's density: a pre-read or appendix page sets its
 * type and its gaps a step smaller than the deck's tokens say, and what is
 * sized by measuring text - a list's depth, a column of prose - has to be
 * measured at the size it will be drawn at, or it stops short of the foot.
 */
const atDensity = (density, measure) => (density && density !== "executive" ? withDesignTokens(resolveDensityTokens(activeDesignTokens() ?? TOKENS, density), measure) : measure());

function proseBesideAt(paragraphs, id, room, highlight) {
  const { columns, width, columnGap } = proseFit(paragraphs, room);
  const column = (texts, c) => ({ id: `${id}-doc-${c}`, layout: "flow.column", gap: "space.4", size: { width, height: "fill" },
    items: texts.map((p, i) => ledParagraph(`${id}-doc-${c}-p${i}`, p, highlight)) });
  return { id: `${id}-document`, layout: "flow.row", textFlow: "columns", gap: "space.6",
    size: { width: columns.length * width + columnGap * (columns.length - 1), height: "fill" }, items: columns.map(column) };
}

/**
 * The columns prose beside a panel is set in, at the density in force:
 * `{ columns, width, reach, columnGap }` - the paragraphs of each column, the
 * width each takes, and how far down the body the deepest runs (`reach`,
 * absent where the prose is longer than two columns at the measure hold).
 *
 * One column is kept for as long as it fits at the measure's cap, so the
 * choice turns at one length only: where a column at the cap would run past
 * the foot. There two columns at the measure's floor hold the same words at
 * nine tenths of the depth (two lines of 45 characters against one of 80), so
 * the pair opens within a line or two of full and never as two short columns:
 * a few words either side of the turn change which layout is drawn, not
 * whether it fills.
 */
function proseFit(authored, room) {
  // Each paragraph as `{ lead, text }`: a lead is a line of its own above the
  // prose, and a paragraph broken at a sentence keeps its lead on the first part.
  const paragraphs = authored.map(proseParts);
  const { widest, narrowest } = proseMeasure();
  // The document columns' own gaps, at the density in force: space.4 between paragraphs, space.6 between columns.
  const PROSE_PARAGRAPH_GAP = tokenValue(token("space.4")), PROSE_COLUMN_GAP = tokenValue(token("space.6"));
  const depth = (texts, width) => texts.reduce((sum, p) => sum + measureProse(p.text, width, p.lead), 0) + PROSE_PARAGRAPH_GAP * (texts.length - 1);
  // One column, or two broken where the deeper of them is shallowest at that
  // width: between paragraphs, or inside one at a sentence, as a column of
  // type runs on. Balanced by whole paragraphs alone, 91, 71 and 94 words go
  // left and 78 right, and the right column stops a quarter of the page short.
  // A clause is a break too: under its leads a page's paragraphs move between
  // the columns a heading line at a time, and at sentences alone the two
  // columns of a 299-word memo stood 361 and 438px deep.
  const sentences = (text) => text.split(/(?<=[.!?])\s+(?=[A-Z0-9£$€"“])|(?<=[,;:])\s+/);
  const breaks = paragraphs.flatMap((p, at) => {
    const parts = sentences(p.text);
    const whole = at ? [[paragraphs.slice(0, at), paragraphs.slice(at)]] : [];
    return [...whole, ...parts.slice(1).map((_, cut) => [
      [...paragraphs.slice(0, at), { ...p, text: parts.slice(0, cut + 1).join(" ") }],
      [{ ...p, lead: "", text: parts.slice(cut + 1).join(" ") }, ...paragraphs.slice(at + 1)]])];
  });
  const deepest = (columns, width) => Math.max(...columns.map((texts) => depth(texts, width)));
  const split = (count, width) => count === 1 || !breaks.length ? [paragraphs]
    : breaks.reduce((best, columns) => (deepest(columns, width) < deepest(best, width) ? columns : best));
  const most = (count) => Math.min(widest, Math.floor((room - PROSE_COLUMN_GAP * (count - 1)) / count));
  const counts = breaks.length ? [1, 2] : [1];
  // Of the widths at which the prose fits, the widest that still reaches
  // PROSE_FULL: the narrowest that fits can put 263 words in a 474px column
  // beside a panel half as wide again, the prose reading as the aside. Prose
  // too short to reach it at any width takes the narrowest, its deepest.
  let chosen = null;
  for (const count of counts) {
    const fits = [];
    for (let width = Math.min(narrowest, most(count)); width <= most(count); width += 8) {
      const columns = split(count, width), reach = deepest(columns, width);
      if (reach <= PROSE_DEPTH) fits.push({ columns, width, reach });
    }
    chosen = fits.filter((fit) => fit.reach >= PROSE_FULL).at(-1) ?? fits[0] ?? null;
    if (chosen) break;
  }
  // Longer than two columns at the measure hold: the widest, and the overflow
  // is the layout's to report.
  if (!chosen) chosen = { columns: split(counts.at(-1), most(counts.at(-1))), width: most(counts.at(-1)) };
  return { ...chosen, columnGap: PROSE_COLUMN_GAP };
}

/**
 * The bridge between the evidence and what is read off it, in the gutter.
 *
 * A well-made deck carries this relation four or five different ways and draws
 * it in the gutter on very few pages. One page sets the right-hand heading to
 * say the relation in words ("As a result of piracy and internationalization")
 * and puts nothing between the columns. A diagnostic runs "KEY FACTS AND DATA"
 * against a bordered "PERSPECTIVES" panel, ten pages running, with no mark in
 * the gutter at all. A plain comparison leaves white space. Another page closes
 * the exhibit with a filled band underneath it. The dashed rule with a disc on it
 * is one member of that set, not the house style: a deck that draws it on every
 * page has made the reader stop seeing it, and the pages where the inference is
 * genuinely authored no longer stand out.
 *
 * So `implication` names which bridge the page wants rather than switching one
 * on. `true` is the dashed rule.
 */
export const BRIDGE_VARIANTS = new Map([
  [true, "divider-chevron"], ["divider-chevron", "divider-chevron"],
  ["chevron", "disc-chevron"], ["rule", "divider"], ["arrow", "arrow"],
  [false, null], ["none", null], [undefined, null], [null, null],
]);
/**
 * The values `implication` accepts, in the order the guidance presents them.
 *
 * Named once here, for the error message and the references alike;
 * `test_authoring_surface` checks the docs list exactly these.
 */
export const IMPLICATION_NAMES = Object.freeze(["divider-chevron", "arrow", "chevron", "rule"]);

export function bridgeVariant(slide, id) {
  const asked = slide.implication;
  if (!BRIDGE_VARIANTS.has(asked)) {
    throw new Error(`${id}: unknown implication ${JSON.stringify(asked)}; use `
      + IMPLICATION_NAMES.map((name) => JSON.stringify(name)).join(", ") + " or false. "
      + "A relation stated in the commentary's heading, or in a `pointsTone` panel, or in a closing `soWhat` band, needs no gutter mark at all");
  }
  return BRIDGE_VARIANTS.get(asked);
}
const LIST_BODY_PX = 14, LIST_ITEM_GAP = 16, LIST_LEAD_GAP = 4, LIST_MARKER_OFFSET = 22;
/**
 * A composed points list's height at a width, by the list's own measure, at
 * the page's density: a pre-read page sets its points a size smaller than the
 * deck's tokens say, and measured at the deck's size a column reads as deep
 * enough and stops a fifth of the page short of its foot.
 */
export function listDepth(list, width, density) {
  return atDensity(density, () => { try { return measureList({ x: 0, y: 0, width, height: BODY_HEIGHT }, list.props); } catch { return pointsHeight(list.props.items, width); } });
}

/** The height a points list wants at a given column width. */
function pointsHeight(points, width) {
  const textWidth = Math.max(60, width - LIST_MARKER_OFFSET);
  let total = 0;
  (points || []).forEach((point, index) => {
    const object = point && typeof point === "object";
    const lead = object && point.lead ? measureText(String(point.lead), textWidth, { fontFamily: "Arial", fontSize: LIST_BODY_PX, bold: true, wrapWidthRatio: ENGINE_RESERVE }) : null;
    const text = String(object ? point.text ?? "" : point ?? "");
    const body = text ? measureText(text, textWidth, { fontFamily: "Arial", fontSize: LIST_BODY_PX, wrapWidthRatio: ENGINE_RESERVE }) : null;
    total += (lead ? lead.height + (body ? LIST_LEAD_GAP : 0) : 0) + (body ? body.height : 0);
    for (const sub of pointBullets(point) ?? []) total += LIST_LEAD_GAP + measureText(bulletText(sub), Math.max(60, textWidth - LIST_MARKER_OFFSET), { fontFamily: "Arial", fontSize: LIST_BODY_PX, wrapWidthRatio: ENGINE_RESERVE }).height;
    if (index < (points || []).length - 1) total += LIST_ITEM_GAP;
  });
  return total;
}

/**
 * The shapes a commentary column can take.
 *
 * In a well-made deck the numbered disc is one device among six. It numbers a
 * set the reader refers to by number - steps in order, priorities, the "four
 * challenges" a title counts - and parallel findings carry a bold lead and no
 * mark. A composer with one shape sets page after page of identical numbered
 * lists; these are the alternatives a strong deck actually uses. A page that
 * numbers a sequence or letters options says so (`pointsStyle`).
 */
const POINT_STYLES = {
  // Icon, then the lead running into the sentence in the house accent.
  "icon-lead": { marker: "icon", inlineLead: true },
  // The icon in a ring, the lead above its own text: for points that each
  // carry their own evidence.
  "icon-framed": { marker: "icon-ring" },
  // A bold lead and its paragraph, nothing in the gutter.
  prose: { marker: "none" },
  // A hairline over each item, the first too, instead of a mark beside it.
  ruled: { marker: "rule" },
  // A / B / C: options, not steps.
  lettered: { marker: "letter" },
  // The numbered disc: steps, priorities, a set the title counts.
  numbered: { marker: "number" },
  // The plain house bullet, led points too: under "auto" a led point takes a numbered disc, and a deck whose
  // rotation reached bulleted as often as numbered set discs on two pages in five.
  bulleted: { marker: "bullet" },
  // A bullet whose bold lead runs into its sentence after a colon - "Engines: the XWB-97 is shared ..." - the
  // fourth way a strong deck sets a point, beside a lead above its sentence, a highlighted sentence and a lead over bullets.
  inline: { marker: "dot", inlineLead: true, leadStop: ":", leadAccent: false },
  // Each point in a tinted panel under its exhibit, its lead the panel's heading; in a column, a hairline over each item.
  boxed: { marker: "rule" },
  // Under an exhibit, a row-header table: each lead a side head down the left, its sentence beside it, a hairline
  // between the rows - the commonest way well-made decks set led findings. In a column too narrow for a side head, the
  // lead over its sentence with a hairline over each item.
  ledger: { marker: "rule" },
  // A box per item: questions to answer, criteria to meet. An item may set
  // `state: "yes"` or `"no"` once it is judged; unset, the box stays open.
  checklist: { marker: "check" },
};

export const POINT_STYLE_NAMES = Object.freeze(Object.keys(POINT_STYLES));

/**
 * Honour the author, then choose markers from the content semantics.
 */
// The ways a page's points are set when the author does not say, varied page by page: a deck that set every page's
// points the one way read as one template from cover to close. Led findings under an exhibit take a lead over its
// sentence or a tinted panel a point; in a column, a lead over its paragraph, a hairline over each point, or the house
// bullet. Plain points take the house bullet or hairlines. Numbered discs are not in the rotation: a numeral says the
// points run in order or key to marks on the exhibit (`mark`), and on findings that do neither it is decoration the
// reader tries to decode. Points that carry a `number` or a `state`, or that the author numbers, keep them.
// A bold lead run into its sentence (`inline`) is on call, not in the rotation: well-made decks set it on fewer than one
// page in thirty, and a rotation that reached it every third page made it the deck's look. The row-header table under
// an exhibit (`ledger`) is on call too: its rows stand taller than the same findings in columns, and the page has to
// be planned for that height.
const ROTATION = { below: ["prose", "boxed"], column: ["prose", "ruled", "bulleted"], plain: ["bulleted", "ruled"] };
export function resolvePointsStyle(slide, points, { recentStyles = null, layout = null } = {}) {
  if (slide.pointsStyle) {
    if (!POINT_STYLES[slide.pointsStyle]) throw new Error(`Unknown pointsStyle: ${slide.pointsStyle}; use one of ${POINT_STYLE_NAMES.join(", ")}`);
    return slide.pointsStyle;
  }
  const entries = points.map((point) => (typeof point === "string" ? { text: point } : point || {}));
  // Content decides first, where it speaks clearly.
  if (entries.some((e) => e.icon)) return "icon-lead";
  if (entries.some((e) => e.state)) return "numbered";
  if (entries.every((e) => e.number !== undefined)) return "numbered";
  if (!entries.some((e) => e.lead)) return varyPoints("plain", "bulleted", recentStyles);
  return varyPoints(layout === "exhibit-top" || layout === "table-halves" ? "below" : "column", LAYOUT.variation?.leadPoints ?? "prose", recentStyles);
}

/**
 * The style a page's points take: of the rotation for what they are and where they sit, the one the last pages used
 * least, never the last page's own, ties broken from the deck's drawn style on. With no memory of earlier pages (a
 * page composed alone), the drawn style.
 */
// A row-header table takes led findings, two to four, each one sentence: a side head over bullets is a column's.
export const ledgerFits = (entries) => entries.length >= 2 && entries.length <= 4 && entries.every((e) => e && typeof e === "object" && e.lead && e.text && !(e.points || []).length);
function varyPoints(kind, drawn, recentStyles) {
  if (!Array.isArray(recentStyles)) return drawn;
  const rotation = ROTATION[kind];
  const order = [drawn, ...rotation.filter((style) => style !== drawn)].filter((style) => rotation.includes(style));
  const recent = recentStyles.filter((style) => POINT_STYLES[style]);
  const uses = (style) => recent.filter((used) => used === style).length;
  const candidates = order.filter((style) => style !== recent[0]);
  return candidates.reduce((best, style) => (uses(style) < uses(best) ? style : best), candidates[0] ?? drawn);
}

/**
 * The ways a page's points can be set, the plainest first: one list; each point a block of its own, for the engine to
 * set down or across; the same blocks centred, as a row of parallel findings can be; one point as a statement. A way is offered where the component that draws it takes that many
 * points (`takes`, on its definition), and the engine chooses among those offered by how each reads in the room it
 * has (tasteful-layout), unless a judge chose for it (`choices`). It is a list of ways and not a rule per case: a new
 * way is a line here and a component that says what it takes.
 *
 * A way is offered only for points it draws whole. Each says what of a point it carries (`carries`, of `POINT_CONTENT`;
 * the list ways draw all of it): a statement or a centred row that set a point's lead and text was offered a point with
 * sub-points too, and won, and the sub-points were in neither output.
 */
// What a point can say, by the field that says it (registry-text.mjs normalizeListItems): its lead and text, the
// sub-points that develop it, an icon, a state (a box ticked or crossed) and a number its author gave it. Emphasis
// (`highlight`) is how the words are set, not more words.
const POINT_CONTENT = Object.freeze(["lead", "text", "points", "icon", "state", "number"]);
const says = (point) => (typeof point === "string" ? ["text"]
  : POINT_CONTENT.filter((key) => { const value = point?.[key]; return value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && !value.length); }));
const POINT_WAYS = [
  { label: "list", component: "bullet-list", item: (points, { id, tone, fill, style }) => pointsItem(points, id, tone, fill, style) },
  { label: "blocks", component: "bullet-list", each: [2, 8], item: (points, { id, tone, fill, style }) => ({ id, layout: "flow.best", size: HUG, items: points.map((point, at) =>
    pointsItem([pointAt(point, at)], `${id}-${at}`, tone, fill, style === "ruled" ? "prose" : style)) }) },
  { label: "centred", component: "paragraph", each: [2, 4], carries: ["lead", "text"], item: (points, { id, highlight }) => {
    // Centred text reads to about three lines: a block's floor is the width that sets it in three (a character averages half its size across), and the group's is its widest block's.
    const items = points.map((point, at) => { const { lead, text } = proseParts(point);
      return { ...paragraph(`${id}-${at}`, text, highlight, { align: "center", ...(lead ? { heading: lead } : {}) }), hints: { minWidth: Math.max(240, Math.ceil(text.length * LIST_BODY_PX * 0.5 / 3)) } }; });
    return { id, layout: "flow.best", size: HUG, items, hints: { minWidth: Math.max(...items.map((item) => item.hints.minWidth)) } }; } },
  { label: "statement", component: "insight", carries: ["lead", "text"], item: ([point], { id, highlight }) => { const { lead, text } = proseParts(point);
    return { id, component: "insight", props: { variant: "tonal", align: "center", text, ...(lead ? { heading: lead } : {}), ...(highlight === undefined ? {} : { highlight }) }, size: HUG }; } },
];
export function pointWays(points, context, registry) {
  const within = ([least, most], count) => count >= least && count <= most;
  const whole = (way) => points.every((point) => says(point).every((key) => (way.carries ?? POINT_CONTENT).includes(key)));
  return POINT_WAYS.filter((way) => within(way.each ?? registry.get(way.component).takes.points, points.length) && whole(way)).map((way) => ({ label: way.label, ...way.item(points, context) }));
}

/**
 * A point set in a list of its own, carrying its place in the page's set. A list numbers (or letters) its items from
 * its own first, so a point split out to stand as a block, a column or a panel would be numbered 1 wherever it stood -
 * and not only under `numbered`: the house marker (`bulleted`, marker "auto") draws numbered discs for led points
 * (registry-text.mjs), and a 50-page deck's commentary columns read 1, 1, 1. A number the author gave is kept.
 */
export function pointAt(point, at) {
  const item = typeof point === "string" ? { text: point } : { ...(point ?? {}) };
  return item.number === undefined ? { ...item, number: at + 1 } : item;
}

/** The points as a list, as tall as its content: the column it sits in places it, with whatever else it holds, as one group in the middle of it. */
export function pointsItem(points, id, tone, fill, style = null) {
  const shape = style && POINT_STYLES[style] ? POINT_STYLES[style] : {};
  // Numbered discs count the points in the order the page wrote them, where the author numbered none.
  if (style === "numbered") points = points.map((p, at) => { const item = typeof p === "string" ? { text: p } : { ...p }; return item.number === undefined ? { ...item, number: at + 1 } : item; });
  if (style === "checklist") points = points.map((p) => {
    const item = typeof p === "string" ? { text: p } : { ...p };
    return item.state === undefined ? { ...item, state: "open" } : item;
  });
  return { id, component: "bullet-list", props: { variant: "body", items: points, ...shape, ...(tone === "dark" || tone === "primary" ? { tone: "inverse" } : {}) }, size: HUG };
}

/**
 * A summary's developed points as a ledger: one row a finding, its lead as a
 * side head and its statement beside it at a reading measure, a hairline
 * between rows, and the rows spread down the body so the page is read to its
 * foot.
 *
 * Four findings set two by two sit as two pairs, each centred in half the
 * body, with a band of air a third of the body tall between the pairs.
 * Stacked, the same words reach from the rule under the title to the footer,
 * the gaps between rows are the only air, and a reader takes the findings in
 * order.
 */
const LEDGER_HEAD_WIDTH = 264, LEDGER_GAP = "space.6";
export function summaryLedger(points, { id, tone, pointsStyle, under = false }) {
  // The statement's measure: the widest a paragraph runs to, which holds it
  // under the points' CPL bar.
  const measure = Math.min(BODY_WIDTH - LEDGER_HEAD_WIDTH - 32, Math.round(proseMeasure().widest * 0.98));
  const inverse = tone === "dark" || tone === "primary" ? { tone: "inverse" } : {};
  const numbered = pointsStyle === "numbered";
  const rows = points.map((point, at) => {
    const { lead, points: parts, ...said } = point;
    const head = { id: `${id}-ledger-${at}-head`, component: "bullet-list",
      props: { variant: "body", marker: numbered ? "number" : "none", items: [{ lead, ...(numbered ? { number: point.number ?? at + 1 } : {}), ...(point.highlight ? { highlight: point.highlight } : {}) }], ...inverse },
      size: { width: LEDGER_HEAD_WIDTH, height: "hug" } };
    const body = { id: `${id}-ledger-${at}-text`, component: "bullet-list",
      props: { variant: "body", marker: "none", items: [{ ...said, ...(parts ? { points: parts } : {}) }], ...inverse },
      size: { width: measure, height: "hug" } };
    return { id: `${id}-ledger-${at}`, layout: "flow.row", gap: LEDGER_GAP, size: { width: { fr: 1 }, height: "hug" }, items: [head, body] };
  });
  const rule = (at) => ({ id: `${id}-ledger-rule-${at}`, component: "section-boundary", props: { variant: "subsection" }, size: { width: { fr: 1 }, height: 16 } });
  // Under an exhibit (`under`), the rows take the height they need and the exhibit the rest.
  return { id: `${id}-ledger`, layout: "flow.column", ...(under ? { size: HUG } : { leftover: "distribute", size: SIZE }),
    // Under an exhibit the first row takes a rule over it too, which sets the table of findings off from the exhibit.
    items: rows.flatMap((row, at) => (at || under ? [rule(at), row] : [row])) };
}

/**
 * How full a page should read. `fill` on the deck: "full" (the pre-read page —
 * the side column's points spread down the column and the gates want more ink),
 * "balanced" (the default working page) or "airy" (a live-pitch page, where
 * white space is the point and the gates relax). Absent, it follows the density:
 * pre-read and appendix fill, live-pitch is airy, executive is balanced.
 */
export const FILL_LEVELS = Object.freeze(["full", "balanced", "airy"]);
export function resolveFill(spec = {}) {
  if (spec.fill !== undefined) {
    if (!FILL_LEVELS.includes(spec.fill)) throw new Error(`Unknown fill: ${spec.fill}; use one of ${FILL_LEVELS.join(", ")}`);
    return spec.fill;
  }
  return { "pre-read": "full", appendix: "full", "live-pitch": "airy" }[spec.density] ?? "balanced";
}

/**
 * `pointsTone`: the side column as a panel — "dark" (a navy "Key insights"
 * column, white text), "muted" (grey commentary), "tint" (accent-tinted
 * message) or "primary". Absent, the column is open with a rule.
 */
const POINTS_TONES = ["open", "dark", "muted", "tint", "primary"];
export function sideTreatment(slide) {
  const asked = slide.pointsTone ?? "open";
  if (!POINTS_TONES.includes(asked)) throw new Error(`Unknown pointsTone: ${asked}; use one of ${POINTS_TONES.join(", ")}`);
  // The design system translates a panel into its own grammar: the editorial
  // page has no navy column, the journal no coloured one, and the keynote
  // turns the navy column into its colour field.
  return LAYOUT.panelTones?.[asked] ?? asked;
}

const TAKEAWAY_VARIANT = { band: "tonal", rule: "rule", statement: "statement", standfirst: "rule" };

/**
 * The page's close, under everything else.
 *
 * One sentence is the tonal band. A list is the other common closing
 * device: two or three square-bulleted lines on a muted surface under a dense
 * table, each carrying its own finding, rather than one long band that says
 * three things in a row.
 */
export function soWhatItem(text, id, highlight, tinted = true) {
  const accent = highlight === undefined || highlight === null ? {} : { highlight };
  // `{ text, style: "bar" }`: the so-what bar, a band in the house colour with
  // the implication in bold white across the foot of the exhibit. It is a
  // different device from the closing line - the page's commentary lives in
  // it, not after it - so it is drawn the same way in every design system,
  // and it stays filled beside a callout: it is the page's one box.
  if (text && typeof text === "object" && !Array.isArray(text)) {
    if (text.style !== "bar" || typeof text.text !== "string" || !text.text.trim()) throw new Error("A soWhat object is the so-what bar: { text, style: \"bar\" }");
    return { id, component: "insight", props: { text: text.text.trim(), variant: "primary", ...accent }, size: HUG };
  }
  // One tinted box per page. A callout is already a tinted box saying "read
  // this"; a second one underneath in a different tint reads as two competing
  // boxes rather than as a page with a close, which is what a reviewer sees
  // first and cannot explain.
  // A design whose takeaway is not a box closes the page its own way.
  if (LAYOUT.takeaway !== "band" && !Array.isArray(text)) return { id, component: "insight", props: { text, variant: TAKEAWAY_VARIANT[LAYOUT.takeaway], ...accent }, size: HUG };
  if (!tinted) {
    const plain = Array.isArray(text) ? { items: text } : { text };
    return { id, component: "insight", props: { ...plain, variant: "plain", ...accent }, size: HUG };
  }
  if (Array.isArray(text)) {
    if (!text.length) throw new Error("A soWhat list needs at least one line");
    if (text.length > 3) throw new Error("A soWhat list carries at most three lines; the rest belongs in the page");
    return { id, component: "insight", props: { items: text, variant: "tonal", ...accent }, size: HUG };
  }
  return { id, component: "insight", props: { text, variant: "tonal", ...accent }, size: HUG };
}
