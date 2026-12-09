// Page assembly: one slide of the v3 deck to one page of the planner's
// deckPlan (`composeSlide`). The slide's keys are checked (`SLIDE_KEYS`), the
// rewrite passes run (compose-passes.mjs), the non-analytical kinds take their
// fixed shapes (`KINDS`), and an analytical page takes the layout chosen for it
// (compose-layouts.mjs) built from the arrangements (compose-arrangements.mjs).
import { SIZE, HUG, LAYOUT } from "./compose-body.mjs";
import { referencePlan } from "./reference-page.mjs";
import { GROUNDS as GROUND_TONES } from "./palettes.mjs";
import { imageProps, normalizePictures, sourcedPicture } from "./compose-pictures.mjs";
import { proseOf, bridgeVariant, resolvePointsStyle, pointsItem, sideTreatment, soWhatItem } from "./compose-points.mjs";
import { metricsStrip, metricsBesideExhibit } from "./compose-metrics.mjs";
import { SLIDE_PASSES } from "./compose-passes.mjs";
import { chooseLayout } from "./compose-layouts.mjs";
import { SLOTS, resolveTemplate } from "./layout-templates.mjs";
import { templatePage, builtInGrid, peerExhibitsRow, exhibitOverCommentary, labelledRows, centredCards, centredFigure, figureWithPoints,
  tableHalves, exhibitDashboard } from "./compose-arrangements.mjs";
import { exhibitItem } from "./compose-exhibits.mjs";
import { picturesAcross, photoBackdrop } from "./compose-picture-pages.mjs";
import { sidebarPage, textPage } from "./compose-text-pages.mjs";

/** Walk the composed tree and join every chart's unit to its heading. */
function inlineChartUnits(items) {
  for (const item of items || []) {
    if (item?.component && String(item.component).startsWith("chart.") && item.props?.unit && !item.props.unitPlacement) {
      item.props.unitPlacement = "inline";
    }
    if (Array.isArray(item?.items)) inlineChartUnits(item.items);
  }
}

/**
 * Every key a slide may carry, with the one line that says what it is for.
 *
 * Without it, a misspelled key - `subtitile`, `footnote`, `insite` - would
 * compose silently and the page would miss the thing the author wrote. The
 * check is a spelling check, not a schema: the value's shape is still the
 * business of whichever pass reads it.
 */
export const SLIDE_KEYS = Object.freeze({
  reference: "supplied image reconstructed on this page",
  nodes: "bounded editable reference nodes",
  uncertainties: "unresolved observations of the reference image",
  // what the page is
  id: "the page's own id; one is derived from its position when absent",
  kind: "statement, takeaways, section, agenda or cover; absent means an analytical page",
  shape: "one of the four heavy-page shapes: findings-matrix, measure-table, model-page, half-and-half",
  layout: "force a layout instead of letting the composer choose one; \"arranged\" lets the engine set the exhibit and its commentary beside each other or one over the other, whichever reads better",
  arrange: "row, stack, grid, sequence (a row joined by arrows), breakout (an overview and the detail of one mark) or dashboard (a grid of areas), when the page carries more than one exhibit",
  choices: "where the engine chose between ways of setting the page (`decisions` in the build's scene), the candidate a judge chose instead: { <decision id>: <candidate label> | { label, frame } } - with `frame` (written by judge), the choice holds only while the flow is arranged in the frame it was judged in",
  grid: "the page's own grid, as CSS grid writes one - { columns, rows, gap, areas, place } - or the name of one of the deck's `layouts`; on a dashboard, its tracks and each exhibit's area on them",
  breakout: "on a breakout, the overview's mark ({ from: { exhibit, category, series }, to }) fanned out to the panel that splits it",
  spread: "on a row of panels, the gap between a mark in one and a mark in a later one ({ from, to, label }), bracketed and named",
  density: "this page's density profile, overriding the deck's",
  // the title band
  title: "the action title: the finding, not the subject",
  titleLead: "a lead-in phrase set before the title in the accent",
  titlePlacement: "side sets the title in a dark panel down the left, the body beside it; top (the default) runs it across the page",
  titleNumeral: "on a side title, the finding's figure set large over it (\"47%\")",
  highlight: "the phrase the reader should see first, set in the accent wherever the page says it",
  subtitle: "the standfirst under the title: the measure, the population and the period",
  kicker: "the small label above the title naming the part of the argument",
  tag: "PRELIMINARY, ILLUSTRATIVE, Exhibit 3 - the page's badge",
  tracker: "the section tracker shown on this page",
  // the evidence
  exhibit: "the page's one exhibit",
  exhibits: "two or more exhibits, arranged by `arrange`",
  rows: "a label-and-text table written at slide level",
  blocks: "on a labelled-rows page, the rows down the page: each { label, points, metric | exhibit }",
  columns: "the headers for that table",
  photo: "a photograph beside the copy",
  pictures: "one to five photographs, each with its label and line: the picture-led pages",
  image: "a full-bleed picture, on the fixed-shape pages",
  metrics: "a strip of measured tiles",
  metricsPosition: "top (the default) or bottom",
  metricsTone: "the tiles' treatment",
  kpi: "the one big number the exhibit proves, at the top of the side column",
  // the commentary
  points: "the commentary column: a lead and a sentence per point",
  pointsHeading: "the heading over that column, or false for none",
  pointsStyle: "how the column is marked: icon-lead, icon-framed, prose, ruled, boxed (under an exhibit, a tinted panel a point), ledger (under an exhibit, a row-header table: each lead a side head, its sentence beside it), lettered, numbered, bulleted, inline (a bullet, its bold lead before a colon) or checklist; unset, led findings vary page by page",
  pointsTone: "open, dark, muted, tint or primary",
  pointsAlign: "top starts a column beside an exhibit, photograph or stack level with its top (the default beside a chart, table or stack); middle centres it on that height (the default beside a photograph) and sets points under a stair, not over its steps",
  paragraphs: "body prose, on a text page",
  textColumns: "1, 2 or 3: how many columns a text page sets its paragraphs in (default by length)",
  panel: "on a sidebar page, { text, kicker, tone }: the statement the side panel carries",
  photoSide: "on a photo-backdrop page, which side of the photograph the card leaves clear: left (default) or right",
  text: "the sentence a statement page carries",
  subtext: "the line under that sentence",
  insight: "the so-what as a box in the side column",
  insights: "two statements in that column: a plain one above a boxed one",
  callout: "a boxed aside beside the evidence",
  soWhat: "the page's close, under everything else; { text, style: \"bar\" } is the filled so-what bar",
  implication: "the gutter mark joining evidence to meaning, beside an exhibit: true or \"divider-chevron\", \"chevron\", \"rule\", \"arrow\", or false when the words carry it",
  items: "the entries on an agenda or takeaways page",
  active: "which agenda entry the deck is on",
  summary: "a section's detail on the contents page (the divider itself carries no paragraph)",
  role: "semantic page role, including executive-summary",
  evidenceStatus: "a qualifier on the evidence (Preliminary, Illustrative), drawn as the page's badge (`tag`)",
  number: "a section divider's number",
  contents: "the deck's sections, listed down a divider with this one banded",
  contentsActive: "which of those sections the divider opens",
  // the footer
  source: "where the numbers came from",
  sourceForms: "written by the compiler for a citation it derived from registry keys: the forms the footer may show, fullest first",
  note: "the footnote line, or a list of numbered notes",
  footnotes: "notes tied to a label, printed with a superscript marker",
  notes: "the speaker notes, which print in the file and never on the page",
  hidden: "true keeps the slide in the file but out of the slide show (PowerPoint's Hide Slide); it is still rendered and reviewed. An imported hidden slide carries it",
  // the rest
  serves: "an authoring note: which of the deck's ranked criteria this page answers; kept in the file, never drawn",
  sourceSlide: "on a revision's section or agenda page, the imported slide it stands for (a typed page keeps its own in `pageType`); never drawn",
  pageType: "the page type and choices the page was compiled from (author-deck.mjs); the build checks the structure still matches",
  tone: "the page's ground: dark (the house's own dark) or primary (a field of its primary) on an analytical page, light to keep it on the light page in a dark deck; on a statement dark, light or primary, on takeaways dark or light",
  accent: "an accent phrase inside a statement",
  style: "a per-kind style switch (an agenda in columns, say)",
  stackWeights: "the height shares of stacked exhibits",
  pairedWeights: "the width shares of paired exhibits",
});

function assertKnownSlideKeys(slide, id) {
  const known = Object.keys(SLIDE_KEYS);
  for (const key of Object.keys(slide)) {
    if (key in SLIDE_KEYS) continue;
    const lower = key.toLowerCase();
    // The nearest known key by a cheap edit distance: a misspelling is almost
    // always a transposition, a doubled letter or a dropped one.
    const near = known.filter((candidate) => {
      const other = candidate.toLowerCase();
      if (Math.abs(other.length - lower.length) > 2) return false;
      const shared = [...new Set(lower)].filter((ch) => other.includes(ch)).length;
      return shared >= Math.max(3, Math.min(other.length, lower.length) - 2);
    });
    const hint = near.length ? ` Did you mean ${near.slice(0, 3).map((k) => `\`${k}\``).join(" or ")}?` : "";
    throw new Error(`${id}: unknown slide key \`${key}\`.${hint} The page keys are ${known.join(", ")}.`);
  }
}

/**
 * The page's `tone`, held to the grounds a page of its kind is drawn on (`allowed`).
 * Each was read only where it meant something and passed over in silence
 * elsewhere: a divider given a tone, or an analytical page given one the
 * runtime had no ground for, drew as if it had none.
 */
function fixedTone(slide, id, allowed) {
  if (slide.tone === undefined) return undefined;
  if (!allowed.length) throw new Error(`${id}: a ${slide.kind} page takes no \`tone\` - it is drawn on the design system's own ground for it, on the deck's \`tone\``);
  if (!allowed.includes(slide.tone)) throw new Error(`${id}: \`tone\` on a ${slide.kind ?? "content"} page is ${allowed.map((t) => `"${t}"`).join(", ")}; it was given ${JSON.stringify(slide.tone)}`);
  return slide.tone;
}

/**
 * The four pages that are not analytical pages.
 *
 * Each is a fixed shape with no layout to negotiate, so each is one function
 * from the spec to the plan rather than an early return buried in the
 * composer. They share the picture and the speaker notes, which is what
 * `chrome` carries.
 */
const KINDS = {
  // The page is its one sentence: an exhibit written with it was dropped without a word, so it is refused.
  statement: (slide, { id }) => (slide.exhibit || (slide.exhibits || []).length ? (() => { throw new Error(`${id}: a statement page is its one sentence and draws no exhibit - set the evidence on its own page, or put a photograph behind the sentence as \`image\``); })() : { kind: "statement", text: slide.text || slide.title,
    ...(slide.accent ? { accent: slide.accent } : {}),
    ...(slide.subtext ? { subtext: slide.subtext } : {}),
    // Dark paints the statement's own navy surface; light and primary set the sentence on that ground.
    ...(fixedTone(slide, id, ["dark", "light", "primary"]) === "dark" ? { mode: "dark" } : slide.tone ? { ground: slide.tone } : {}) }),
  takeaways: (slide, { id }) => ({ kind: "takeaways",
    ...(slide.title ? { title: slide.title } : {}),
    items: slide.points || slide.items,
    ...(fixedTone(slide, id, ["dark", "light"]) === "light" ? { mode: "light", ground: "light" } : {}) }),
  // A divider's ground is the design system's (a navy panel, a field of the primary, the page) on the deck's own ground.
  // A divider is its numeral and title beside the deck's contents: it carries no paragraph. A section's `summary` is the
  // detail the contents page prints under its name.
  section: (slide, { id }) => ({ kind: "divider", title: slide.title, ...(fixedTone(slide, id, []) ?? {}),
    ...(Array.isArray(slide.contents) ? { contents: slide.contents, contentsActive: slide.contentsActive } : {}),
    ...(slide.number !== undefined ? { number: slide.number } : {}) }),
  agenda: (slide, { id }) => ({ title: slide.title || "Contents", layout: "flow.column", ...(fixedTone(slide, id, ["dark", "light"]) ? { ground: slide.tone } : {}),
    items: [{ id: `${id}-agenda`, component: "agenda", props: { items: slide.items,
      ...(slide.active !== undefined ? { active: slide.active } : {}),
      ...(slide.style === "columns" ? { variant: "columns" } : {}) }, size: SIZE }] }),
};

/**
 * Compose one page, and say which page when it cannot.
 *
 * Most of the runtime's error messages do not name the page they came from -
 * "A soWhat list needs at least one line" names no page, no title and no
 * field. This is the only place a slide is composed and the only place that
 * knows both the id and the title, so the page is named here rather than in
 * every throw.
 *
 * A message that already names its page keeps its own wording.
 */
export function composeSlide(slide, index, baseDir, fill = "balanced", elements = 1, recent = [], recentStyles = [], deck = {}) {
  const id = slide?.id || `s${String(index + 1).padStart(2, "0")}`;
  try {
    return composePage(slide, index, baseDir, fill, elements, recent, recentStyles, deck);
  } catch (error) {
    if (!(error instanceof Error) || error.composedPage) throw error;
    const title = typeof slide?.title === "string" && slide.title.trim() ? ` ("${slide.title.trim()}")` : "";
    const named = error.message.startsWith(`${id}:`) || error.message.includes(`${id} `);
    const next = new Error(named ? error.message : `${id}${title}: ${error.message}`);
    next.composedPage = id;
    next.cause = error;
    throw next;
  }
}

/**
 * One slide to one page. Every page runs the first three passes; a page of a
 * fixed kind (section, agenda, statement, takeaways) then takes its own shape,
 * and an analytical page runs the remaining passes, takes the layout chosen
 * for it, and is arranged, closed and given its footer in that order.
 */
function composePage(slide, index, baseDir, fill = "balanced", elements = 1, recent = [], recentStyles = [], deck = {}) {
  const id = slide.id || `s${String(index + 1).padStart(2, "0")}`;
  assertKnownSlideKeys(slide, id);
  // Any other value read as the default, without a word, on every page that reads the key.
  if (slide.pointsAlign !== undefined && !["top", "middle"].includes(slide.pointsAlign))
    throw new Error(`${id}: \`pointsAlign\` is "top" or "middle"; it was given ${JSON.stringify(slide.pointsAlign)}`);
  if (slide.kind === "reference") return referencePlan(slide, baseDir);
  // `deck`: what the deck holds across its pages - its conventions and the players they name (conventions.mjs).
  const ctx = { id, baseDir, fill, conventions: deck.conventions ?? null, players: deck.players ?? null };

  // The first three passes run for every page; the fixed-shape pages then take
  // their own route and the rest go on through the pipeline.
  for (const [, run] of SLIDE_PASSES.slice(0, 3)) slide = run(slide, ctx);
  if (KINDS[slide.kind]) {
    return { id, ...KINDS[slide.kind](slide, ctx),
      ...(slide.image && sourcedPicture(slide.image) ? { image: imageProps(slide.image, baseDir) } : {}),
      ...(slide.notes ? { notes: slide.notes } : {}) };
  }
  // A page with a grid of its own is set on it (layout-templates.mjs); a dashboard's grid is its exhibits' cells.
  if (slide.grid && slide.arrange !== "dashboard" && !slide.grid.areas?.[0]?.content) slide = { ...slide, layout: "template", grid: resolveTemplate(slide.grid, deck.layouts, id) };
  let slideIn;
  ({ slide, slideIn } = analyticalPasses(slide, id, ctx));
  const { pictures, layout, pointsStyle, exhibits } = pagePlan(slide, id, recent, recentStyles);
  const items = [];
  // On a grid of its own the page's areas take its content; the furniture every page sets for itself - the strip of
  // figures over the body, the reading note, the close - is set only where no area has taken it.
  const taken = layout === "template" ? new Set(slide.grid.areas.flatMap((area) => area.content).map((name) => SLOTS[name] ?? name)) : null;
  const furniture = taken ? Object.fromEntries(Object.entries(slide).filter(([key]) => !taken.has(key) && !(key === "insights" && taken.has("insight")))) : slide;
  const { metricsBelow, metricsBeside } = measuresOverPage(items, { id, slide: furniture, layout, exhibits });
  const pointsPlaced = arrangePage(items, { id, slide, layout, exhibits, baseDir, fill, pointsStyle, pictures, metricsBeside });
  // A page photograph is drawn where its layout keeps a place for it - a strip beside the copy, a picture page's hero or
  // backdrop - and was dropped unseen anywhere else.
  if (slide.photo && !placesItem(items, (itemId) => itemId === `${id}-photo` || itemId === `${id}-backdrop`))
    throw new Error(`${id}: \`photo\` is set as a strip beside the copy, and this ${layout} page keeps no place for it - choose commentary "beside" or "beside-left" so the page has a column beside the exhibit, or make the picture the page's subject (a picture page, or a \`pictures\` entry)`);
  closePage(items, { id, slide: furniture, layout, fill, pointsStyle, metricsBelow, pointsPlaced });
  return pageRecord(items, { id, slide, slideIn });
}

/** Whether an item whose id passes `match` is anywhere in the layout tree. */
// A choice's options are each a way the page may be drawn, so a place any of them keeps is a place.
const placesItem = (items, match) => items.some((item) => item && (match(String(item.id ?? "")) || placesItem([...(item.items || []), ...(item.options || [])], match)));

/** The passes after the first three, with the standfirst read off first; returns the slide they produce and the slide they started from. */
function analyticalPasses(slide, id, ctx) {
  // A qualifier on the evidence is a badge, not a phrase joined to the subtitle with a middle dot (SKILL.md: two facts are
  // never joined by punctuation inside a line): it is drawn as the page's `tag`.
  if (slide.evidenceStatus) {
    if (slide.tag && slide.tag !== slide.evidenceStatus) throw new Error(`${id}: \`evidenceStatus\` is drawn as the page's badge, and \`tag\` sets one too - keep one`);
    slide = { ...slide, tag: slide.evidenceStatus };
  }
  // The journal sets the finding as the standfirst under the title, where a
  // reader of a data briefing looks for it, instead of closing the page on it.
  // It is still the page's takeaway, so it keeps a takeaway's role and counts
  // as body; an authored standfirst (the scope) is title-band furniture.
  if (LAYOUT.takeaway === "standfirst" && typeof slide.soWhat === "string" && !slide.subtitle && slide.soWhat.length <= 200) {
    const { soWhat, ...rest } = slide;
    slide = { ...rest, subtitle: soWhat, _standfirstTakeaway: true };
  }
  const slideIn = slide;
  for (const [name, run] of SLIDE_PASSES.slice(3)) {
    try {
      slide = run(slide, ctx);
    } catch (error) {
      throw new Error(`${id} (${name}): ${error.message}`, { cause: error });
    }
  }
  return { slide, slideIn };
}

/** The page's pictures, its layout (recorded in `recent`), its points style (recorded in `recentStyles`) and its exhibits. */
function pagePlan(slide, id, recent, recentStyles) {
  const pictures = normalizePictures(slide, id);
  const chosen = chooseLayout(slide, recent);
  // Editorial pages read commentary first: the mirror, on every page of the
  // deck, so the reading order is still one the reader can rely on.
  const layout = chosen === "exhibit-left" && !slide.layout && LAYOUT.commentary === "left" ? "exhibit-right" : chosen;
  if (Array.isArray(recent)) recent.unshift(chosen);
  const columnPoints = slide.points;
  const pointsStyle = columnPoints?.length ? resolvePointsStyle(slide, columnPoints, { recentStyles, layout }) : null;
  if (pointsStyle && Array.isArray(recentStyles)) recentStyles.unshift(pointsStyle);
  const exhibits = [...(slide.exhibits || (slide.exhibit ? [slide.exhibit] : []))];
  const look = tableLook(exhibits, recentStyles);
  if (look) exhibits.forEach((ex, at) => { if (ex?.type === "table") exhibits[at] = { ...ex, _look: look }; });
  // A lone table whose density the composer chose (a findings matrix defaults
  // to compact, pagination picks the lightest step its estimate fits) may be
  // set a type step up when its frame holds it (`fillDensity` in tables.mjs).
  // An author's density is kept, and so are peer tables, which must share one
  // type size, and the pages of a split table, which must match each other.
  if (exhibits.length === 1 && ["table", "rows", "compare", "phase-table"].includes(exhibits[0]?.type) && ["exhibit-full", "metrics-over-exhibit", "exhibit-top", "exhibit-left", "exhibit-right"].includes(layout)
      && (exhibits[0]?.density === undefined || exhibits[0]?._densityChosen === true)) exhibits[0] = { ...exhibits[0], _typeStep: true };
  return { pictures, layout, pointsStyle, exhibits };
}

/**
 * The chrome a table of the author's takes when it names none, varied page by page (compose-exhibits.mjs TABLE_LOOKS):
 * under the reference surfaces every table drew the same filled header, tinted label column and banded rows, and a deck
 * of twenty word tables read as one table twenty times. Of the looks, the one the last pages used least, never the last
 * table's; recorded in `recentStyles` as `table:<look>`. Tables on one page share one look, and the parts of a table cut
 * across pages (compose-deck.mjs paginateTable, `_continued` on each after the first) the first part's: they are one
 * table. A page composed alone, or a table whose treatment, variant, row style or bands are written, keeps the house's.
 */
const TABLE_LOOK_ORDER = ["banded", "lined", "open"];
const TABLE_AUTHORED = ["treatment", "variant", "rowStyle", "headerBand", "labelColumn", "zebra", "headerShape", "split"];
function tableLook(exhibits, recentStyles) {
  const tables = exhibits.filter((ex) => ex?.type === "table");
  if (!tables.length || !Array.isArray(recentStyles) || tables.some((ex) => TABLE_AUTHORED.some((key) => ex[key] !== undefined))) return null;
  const used = recentStyles.filter((style) => String(style).startsWith("table:")).map((style) => style.slice(6));
  const uses = (look) => used.filter((one) => one === look).length;
  const candidates = TABLE_LOOK_ORDER.filter((look) => look !== used[0]);
  // A part carries no points (paginateTable drops them), so the last look recorded is the part before it's.
  const look = tables.every((ex) => ex._continued) && used[0] ? used[0]
    : candidates.reduce((best, one) => (uses(one) < uses(best) ? one : best), candidates[0]);
  recentStyles.unshift(`table:${look}`);
  return look;
}

/** The measures over the page, with the bridge across under them; returns where the measures go instead when they do not. */
function measuresOverPage(items, { id, slide, layout, exhibits }) {
  // Explicit layouts must preserve their author's commentary too. Side-only
  // fields cannot be silently dropped by a layout that has no side track.
  if ((slide.insight || slide.insights?.length || slide.kpi) && !["exhibit-left", "exhibit-right", "arranged", "hero-number", "stack", "picture-hero", "template"].includes(layout)) {
    throw new Error(`${id}: ${layout} cannot place insight/insights/kpi; choose an exhibit-left or exhibit-right layout`);
  }
  const metricsBelow = slide.metricsPosition === "bottom";
  const metricsBeside = metricsBesideExhibit(slide, exhibits, layout);
  if (Array.isArray(slide.metrics) && slide.metrics.length && !metricsBelow && !metricsBeside) {
    items.push(metricsStrip(slide.metrics, `${id}-metrics`, slide.metricsTone));
    // `implication` draws the marker across the page, between the measures and
    // what follows from them: the same mark the gutter carries between an
    // exhibit and its meaning, turned on its side, in the variant asked for.
    // Off unless asked for - a page that puts numbers above their own detail is
    // not making an inference, and a chevron on every metrics page is a device
    // that has stopped meaning anything.
    const acrossBridge = bridgeVariant(slide, id);
    if (acrossBridge) items.push({ id: `${id}-implication`, component: "connector", props: { variant: acrossBridge }, size: { width: { fr: 1 }, height: 32 } });
  }
  return { metricsBelow, metricsBeside };
}

/** The page's evidence and words, in the layout chosen for it; returns whether the points were placed under a figure. */
function arrangePage(items, page) {
  const { id, slide, layout, exhibits, baseDir, fill, pointsStyle, pictures } = page;
  // A full-width table needs no heading of its own: the action title and the
  // header row already say what it is. Heading bands exist for the row rule only.

  // A staircase, a cycle and a chevron process are all figures with a natural
  // size: a three-step staircase wants about 230px whatever the page offers it,
  // and handed the whole body it spreads into small islands with a hundred
  // pixels of nothing between them. They hug their natural size at the top of
  // the body with the points directly under them, and the frame's slack is
  // its foot: centred in it, the staircase would carry as much air above as
  // below, and the points would sit under the lower band.

  // `metrics-over-exhibit` is `exhibit-full` with the measures above it: the
  // exhibit still takes the whole width and the height the strip leaves.
  const fullWidth = layout === "exhibit-full" || layout === "metrics-over-exhibit";
  if (fullWidth && (centredCards(exhibits[0]) || centredFigure(exhibits[0]))) return figureWithPoints(items, page);
  const grid = layout === "template" ? slide.grid : builtInGrid(fullWidth && page.metricsBeside ? "metrics-beside" : layout, slide, exhibits, id);
  // The page's own grid, or the grid a built-in arrangement is (compose-arrangements.mjs builtInGrid).
  if (grid) templatePage(items, { ...page, slide: { ...slide, grid } });
  // An exhibit across the page is one block in the body, at its own size: it needs no grid, and no heading band of its
  // own - the action title and its own header say what it is.
  else if (fullWidth) {
    const item = exhibitItem(exhibits[0], `${id}-exhibit`, baseDir);
    if (String(exhibits[0].type).startsWith("chart.") && item.props?.unit && !item.props.unitPlacement) item.props.unitPlacement = "inline";
    items.push(item);
  }
  // A table in halves with points sets them in columns under the panels, as the page with one table over its points does.
  else if (layout === "table-halves" && slide.points?.length) { exhibitOverCommentary(items, { id, slide, exhibits, baseDir, fill, pointsStyle, halves: true }); return true; }
  else if (layout === "table-halves") tableHalves(items, page);
  else if (layout === "exhibit-top") exhibitOverCommentary(items, { id, slide, exhibits, baseDir, fill, pointsStyle });
  else if (layout === "dashboard") exhibitDashboard(items, page);
  else if (layout === "two-up" || layout === "two-up-contrast" || layout === "sequence" || layout === "breakout") peerExhibitsRow(items, { id, slide, layout, exhibits, baseDir, fill, pointsStyle, pictures });
  else if (layout === "labelled-rows") labelledRows(items, { id, slide, baseDir, fill });
  else if (layout === "picture-pair" || layout === "picture-strip") picturesAcross(items, page);
  else if (layout === "sidebar") sidebarPage(items, page);
  else if (layout === "photo-backdrop") photoBackdrop(items, page);
  else textPage(items, page);
  return false;
}

/** What every page closes with: points and prose under full-width evidence, measures at the foot, the reading note, the so-what. */
function closePage(items, { id, slide, layout, fill, pointsStyle, metricsBelow, pointsPlaced }) {
  // These full-width/paired layouts keep supplied points in a measured track
  // below the evidence, just like the two-up recipe.
  if (["exhibit-full", "table-halves", "split-tone"].includes(layout) && slide.points?.length && !pointsPlaced) {
    items.push(pointsItem(slide.points, `${id}-points`, sideTreatment(slide), fill, pointsStyle));
  }
  // Authored prose on a full-width page goes under the evidence, for the same
  // reason the points do: the page was given the words, so the page prints them.
  if (["exhibit-full", "metrics-over-exhibit", "table-halves", "split-tone", "exhibit-top"].includes(layout)) {
    items.push(...proseOf(slide, id));
  }
  // A reading note sits at the top of the side column when there is one,
  // otherwise as a full-width band above the content.
  if (Array.isArray(slide.metrics) && slide.metrics.length && metricsBelow) items.push(metricsStrip(slide.metrics, `${id}-metrics`, slide.metricsTone));
  if (slide.callout) {
    const note = { id: `${id}-callout`, component: "callout", props: typeof slide.callout === "string" ? { text: slide.callout } : slide.callout, size: HUG };
    // Beside an exhibit the note sits over the side column, in the page's grid (builtInGrid); on any other page it sits under the exhibit, above the takeaway.
    if (!["exhibit-left", "exhibit-right"].includes(layout)) items.push(note);
  }
  if (slide.soWhat) items.push(soWhatItem(slide.soWhat, `${id}-sowhat`, slide.highlight, !slide.callout));
  if (!items.length) throw new Error(`${id}: a slide needs an exhibit, points, paragraphs or a soWhat`);
}

/** The page record the planner reads: the slide's furniture, its footer lines, and the items. */
function pageRecord(items, { id, slide, slideIn }) {
  // A chart's unit joins its heading on one line, on every architecture. A
  // page's shape decides where things sit, never what they are.
  inlineChartUnits(items);
  // Footer: "Source:" and "Note:" lead their lines, as on a consulting page.
  const prefixed = (label, text) => (text && !/^(source|sources|note|notes)\s*:/i.test(text) ? `${label}: ${text}` : text);
  // `note` takes a list as well as a line: a well-made page carries two to four
  // numbered notes under the page, and a numbered note is what a superscript in
  // a label or a heading ("Revenue¹") points at.
  const noteLine = Array.isArray(slide.note)
    ? (slide.note.length ? `Notes: ${slide.note.map((item, index) => `${index + 1}. ${String(item).trim().replace(/^\d+\.\s*/, "")}`).join("   ")}` : null)
    : prefixed("Note", slide.note);
  return { id, ...(slide.choices ? { choices: slide.choices } : {}), role: slide.role ?? (slideIn.shape === "executive-summary" ? "executive-summary" : undefined), title: slide.title, layout: "flow.column", ...(fixedTone(slide, id, GROUND_TONES) ? { ground: slide.tone } : {}), ...(slide.titleLead ? { titleLead: slide.titleLead } : {}), ...(slide.titlePlacement ? { titlePlacement: slide.titlePlacement } : {}), ...(slide.titleNumeral ? { titleNumeral: slide.titleNumeral } : {}), ...(slide.tag ? { tag: slide.tag } : {}), ...(slide.kicker ? { kicker: slide.kicker } : {}), ...(slide.subtitle ? { subtitle: slide.subtitle } : {}), ...(slide._standfirstTakeaway ? { subtitleRole: "takeaway-standfirst" } : {}), ...(slide.density ? { density: slide.density } : {}), ...(slide.source ? { source: prefixed("Source", slide.source) } : {}), ...(slide.source && Array.isArray(slide.sourceForms) && slide.sourceForms.length ? { sourceForms: slide.sourceForms } : {}), ...(noteLine ? { note: noteLine } : {}), ...(slide.notes ? { notes: slide.notes } : {}), ...(slide.tracker ? { tracker: slide.tracker } : {}), items };
}
