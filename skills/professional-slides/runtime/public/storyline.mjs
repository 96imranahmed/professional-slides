// The storyline: the deck's argument as data, shown to the user and approved before any page is drawn.
//
// A workspace started with `init` is a new argument. Its pages file carries a `storyline` block beside `deck` and `pages`;
// `storyline WORK` prints the one approval message (the page count, the argument tree, the comparison and data behind
// each page) and stops; `--approve "<the user's words>"` records the reply with the storyline's hash; `--scaffold` writes
// the approved pages. `inspect`, `edit` and `build` hold a new argument to it: no page before approval, and no page added
// or dropped after it without a new approval. The A350F deck (Oct 2026) went from a request to twelve rendered pages
// with its reader assumed and its storyline never shown; nothing in the CLI knew a storyline existed.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { PAGE_TYPES, COMMENTARY, placementsOf } from "../page-types.mjs";
import { writeJsonWhole } from "../cli.mjs";
import { pagesOf, readPagesFileSync } from "../pages-file.mjs";
import { ON_EXHIBIT_SHARE } from "../copy-floor.mjs";
import { readFileSync } from "node:fs";

// The figures the deck census holds a built deck to (gates/deck-targets.json), read here so the storyline is held to the
// same bars before a page is written, when changing what carries a page costs a line.
const DECK_TARGETS_FILE = JSON.parse(readFileSync(new URL("../gates/deck-targets.json", import.meta.url), "utf8"));
const DECK_TARGETS = DECK_TARGETS_FILE.measures;
// A deck shorter than this has no mix to read: the census holds it to no deck bar, and neither does the storyline.
const MINIMUM_PAGES = DECK_TARGETS_FILE.minimumPages;

/**
 * Whether `count` pages of `of` meet a share's bar, by the census's own rule (deck_census.py, meets_bar): a share is a
 * count of pages, so it is met to the nearest whole page. Four evidence pages of nine meet a 45% floor of 4.05 pages,
 * and two diagrams of eight a 20% ceiling of 1.6. The storyline compared the raw fractions and advised both, and the
 * built deck's census then passed them: the author was told to change a page the deck was never short of.
 */
export function meetsBar(target, count, of) {
  const bar = target.target * of;
  return target.op === "min" ? count > bar - 0.5 : count < bar + 0.5;
}

export const ROLES = Object.freeze(["opening", "setup", "finding", "closing", "appendix"]);
const DENSITIES = ["live-pitch", "executive", "pre-read"];
// Pages the runtime draws from the sections and the deck: they are not part of the argument the user approves.
const STRUCTURAL = new Set(["section", "contents", "agenda", "cover"]);
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
// What a page's words are, planned with the page from its content: how many there are and in what shape. The A350F rebuild
// planned none and wrote three led sentences on 27 of its 28 commentary pages; strong decks spread a page's groups from two
// to six and more, and set no one form on more than a sixth of their text pages.
const SAYS_SHAPES = Object.freeze({
  callouts: "callouts on the exhibit", "lead-text": "title over its sentence", "lead-inline": "bold lead: sentence",
  highlighted: "highlighted sentences", "lead-bullets": "title over bullets", rows: "labelled rows", columns: "headed columns",
  steps: "numbered steps", quotes: "quotes", paragraphs: "paragraphs", figures: "figures", none: "the exhibit alone",
});
// The four ways a strong deck sets a page's points, which a deck varies page by page from what each carries.
const POINT_STYLES = ["lead-text", "lead-inline", "highlighted", "lead-bullets"];
// Shapes whose count is a page's groups of words: callouts are capped by the frame, figures and the bare exhibit are not words.
const GROUPED = new Set([...POINT_STYLES, "rows", "columns", "steps", "quotes", "paragraphs"]);

// The placements a storyline page can settle before it is written: the advice it is given (a short chart's commentary
// beside it) has to be something the storyline can record, or it is repeated through approval whatever the author does.
// Every placement a page can take; each page is held to those its own type and form draw (placementsOf), so a plan
// cannot settle on one its page will refuse.
const PLANNED_PLACEMENTS = Object.keys(COMMENTARY);
export const STORYLINE_SCHEMA = Object.freeze({
  type: "object", required: ["question", "answer", "reader", "sections", "alternative"],
  properties: {
    question: { type: "string", description: "the question the deck answers" },
    answer: { type: "string", description: "one sentence that answers it, sized in the reader's terms (money, units or share, with a range)" },
    reader: { type: "object", required: ["audience", "readerKnows", "decision", "density"], properties: {
      audience: { type: "string" }, readerKnows: { type: "string" }, decision: { type: "string" }, density: { enum: DENSITIES } } },
    sections: { type: "array", items: { type: "object", required: ["pages"], properties: {
      role: { enum: ROLES, default: "finding" },
      claim: { type: "string", description: "the section's claim, a full sentence; required for a finding section" },
      name: { type: "string", description: "a short handle for the contents page and its divider" },
      pages: { type: "array", items: { type: "object", required: ["id", "title", "type"], properties: {
        id: { type: "string", pattern: ID.source }, title: { type: "string" },
        type: { type: "string", description: "type or type/form from `catalog`" },
        compares: { type: "string", description: "what against what; required for a chart, table or scorecard" },
        members: { type: "integer", description: "for a chart: how many members or periods it compares" },
        series: { type: "integer", default: 1, description: "for a chart: how many series" },
        candidates: { type: "array", items: { type: "string" }, description: "for a chart: the charts that draw its comparison, best first" },
        data: { type: "object", required: ["status", "what"], properties: {
          status: { enum: ["found", "to-find", "derived"] }, what: { type: "string" }, source: { type: "string" } } },
        commentary: { enum: PLANNED_PLACEMENTS, description: "where the page's words sit, where the plan settles it: beside or under a short chart; `--scaffold` writes it onto the page" },
        picture: { type: "string", description: "what the page's photograph shows, where the page carries one beside or behind its words" },
        says: { type: "object", required: ["shape"], description: "the page's words, planned from its content: how many and in what shape", properties: {
          shape: { enum: Object.keys(SAYS_SHAPES) },
          count: { type: "integer", minimum: 1, description: "how many the content has - its reasons, risks, steps, statements - not a house number; required unless the shape is none" },
          of: { type: "string", description: "what each one is: reasons, risks, steps, callouts" } } } } } } } } },
    alternative: { type: "string", description: "one other length and what it drops or adds" },
    approval: { type: "object", description: "written by `storyline WORK --approve`, never by hand" },
  },
});

const formOf = (type) => { const [name, form] = String(type || "").split("/"); return { name, form: form ?? (PAGE_TYPES[name] ? Object.keys(PAGE_TYPES[name].forms)[0] : undefined) }; };
const drawnBy = (type) => { const { name, form } = formOf(type); return PAGE_TYPES[name]?.forms?.[form]; };
// "an argument/memo page", "a trend/line page": the article the type's name is read with.
const article = (word) => (/^[aeiou]/i.test(String(word)) ? "an" : "a");
const isChart = (type) => String(drawnBy(type) ?? "").startsWith("chart.");
const holdsData = (type) => isChart(type) || ["lookup", "scorecard", "matrix"].includes(formOf(type).name);

/** Every page of the storyline in order, with its section's role. */
export function storylinePages(storyline) {
  return (storyline?.sections ?? []).flatMap((section) => (section?.pages ?? []).map((page) => ({ ...page, role: section.role ?? "finding" })));
}

/** The storyline's hash, without its approval, over keys in a fixed order. */
export function storylineHash(storyline) {
  const canonical = (value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).filter((key) => key !== "approval").sort().map((key) => [key, canonical(value[key])])) : value;
  return crypto.createHash("sha256").update(JSON.stringify(canonical(storyline))).digest("hex");
}

/** Every problem with the storyline's shape, as sentences; empty when it can be shown. */
export function storylineProblems(storyline) {
  if (!storyline || typeof storyline !== "object" || Array.isArray(storyline)) return ["`storyline` is an object: { question, answer, reader, sections, alternative }"];
  const problems = [];
  const text = (value) => typeof value === "string" && value.trim().length > 0;
  for (const key of ["question", "answer", "alternative"]) if (!text(storyline[key])) problems.push(`\`storyline.${key}\` is missing`);
  const reader = storyline.reader ?? {};
  for (const key of ["audience", "readerKnows", "decision"]) if (!text(reader[key])) problems.push(`\`storyline.reader.${key}\` is missing: ask the user who reads the deck, what they know and what it is for`);
  if (!DENSITIES.includes(reader.density)) problems.push(`\`storyline.reader.density\` is one of ${DENSITIES.join(", ")}`);
  if (!Array.isArray(storyline.sections) || !storyline.sections.length) return [...problems, "`storyline.sections` lists the sections, each with its pages"];
  if (!storyline.sections.some((s) => (s?.role ?? "finding") === "finding")) problems.push("the storyline has no finding section: the sections that prove the answer");
  const seen = new Set();
  storyline.sections.forEach((section, s) => {
    const where = `section ${s + 1}`;
    if (!ROLES.includes(section?.role ?? "finding")) problems.push(`${where}: \`role\` is one of ${ROLES.join(", ")}`);
    if ((section?.role ?? "finding") === "finding" && !text(section?.claim)) problems.push(`${where}: a finding section states its \`claim\` as a sentence`);
    if (!Array.isArray(section?.pages) || !section.pages.length) { problems.push(`${where}: \`pages\` lists its pages`); return; }
    for (const page of section.pages) {
      const id = page?.id;
      const at = `${where}, page ${text(id) ? `"${id}"` : "?"}`;
      if (!text(id) || !ID.test(id)) problems.push(`${at}: \`id\` is a filename-safe identifier`);
      else if (seen.has(id)) problems.push(`${at}: the id is used twice`); else seen.add(id);
      if (!text(page?.title)) problems.push(`${at}: \`title\` is missing`);
      const says = page?.says;
      if (!says || typeof says !== "object" || !SAYS_SHAPES[says.shape]) problems.push(`${at}: \`says\` plans the page's words from its content: { shape: ${Object.keys(SAYS_SHAPES).join(" | ")}, count, of }`);
      else if (says.shape !== "none" && (!Number.isInteger(says.count) || says.count < 1)) problems.push(`${at}: \`says.count\` is how many ${text(says.of) ? says.of : "items"} the content has`);
      if (page?.commentary !== undefined && !PLANNED_PLACEMENTS.includes(page.commentary)) problems.push(`${at}: \`commentary\` is one of ${PLANNED_PLACEMENTS.join(", ")}`);
      if (page?.picture !== undefined && !text(page.picture)) problems.push(`${at}: \`picture\` says what the page's photograph shows`);
      const { name, form } = formOf(page?.type);
      if (!PAGE_TYPES[name] || !PAGE_TYPES[name].forms[form]) { problems.push(`${at}: \`type\` "${page?.type ?? ""}" is not a type/form from \`catalog\``); continue; }
      if (PLANNED_PLACEMENTS.includes(page?.commentary) && !placementsOf(name, form).includes(page.commentary))
        problems.push(`${at}: ${article(name)} ${name}/${form} page takes \`commentary\` ${placementsOf(name, form).join(", ")}, not "${page.commentary}"`);
      // A photograph is drawn by a picture page or as one panel of a row; planned on any other form it was dropped
      // when the pages were written, and the page that was to carry it went without.
      if (text(page?.picture) && name !== "picture" && name !== "panels")
        problems.push(`${at}: \`picture\` plans a photograph, and ${article(name)} ${name}/${form} page draws none: plan it as a \`picture\` page (picture-hero beside its words, picture-pair, picture-strip, photo-backdrop) or a \`panels/row\` with the picture beside the evidence, or drop \`picture\``);
      // What people said is drawn as quotes (a quote-cluster, or a speech of two to four turns), and only a page that
      // sets exhibits side by side or is made of quotes draws one: planned as a chart page's commentary, the quote had
      // nowhere to go until the build refused it.
      if (page?.says?.shape === "quotes" && name !== "panels" && !(name === "statement" && form === "quotes"))
        problems.push(`${at}: quotes are drawn as an exhibit of their own: plan the page as \`panels/row\` (the evidence and a \`quote-cluster\` side by side) or \`statement/quotes\`, not ${name}/${form}`);
      if (holdsData(page.type)) {
        if (!text(page.compares)) problems.push(`${at}: \`compares\` names what the exhibit sets against what`);
        if (!page.data || !["found", "to-find", "derived"].includes(page.data.status) || !text(page.data.what)) problems.push(`${at}: \`data\` is { status: found | to-find | derived, what, source }`);
      }
      if (isChart(page.type)) {
        if (!Number.isInteger(page.members) || page.members < 1) problems.push(`${at}: \`members\` counts the members or periods the chart compares`);
        if (!Array.isArray(page.candidates) || !page.candidates.length) problems.push(`${at}: \`candidates\` lists the charts that draw its comparison, best first`);
        else for (const candidate of page.candidates) if (!drawnBy(candidate)) problems.push(`${at}: candidate "${candidate}" is not a type/form`);
      }
    }
  });
  return problems;
}

/** The sections a contents page lists and a divider opens: the named ones between the opening and the appendix. */
const dividedSections = (storyline) => (storyline.sections ?? []).filter((s) => typeof s.name === "string" && s.name.trim() && !["opening", "appendix"].includes(s.role ?? "finding"));
/** Whether the deck draws a contents page and a divider a section: on unless `contents: false`, from two named sections. */
export const drawsContents = (storyline, deck = {}) => deck.contents !== false && dividedSections(storyline).length >= 2;
/**
 * Whether a divider opens each named section: where the deck draws a contents page, and also where it tracks. The
 * tracker reads the deck's sections off its dividers, so a deck with `contents: false` and no dividers had no tracker
 * at all - the BA benchmark's twelve pages lost the numbered tracker the source deck carried on every page. Off only when the
 * deck neither lists its sections nor tracks them (`tracker: false` or `sectionTabs: false`).
 */
export const drawsDividers = (storyline, deck = {}) => dividedSections(storyline).length >= 2
  && (drawsContents(storyline, deck) || (deck.tracker !== false && deck.sectionTabs !== false));

/** A page whose data is still to find: its title's figures are a guess until the research is done. */
const unverified = (page) => page.data?.status === "to-find";

/** A page's planned words in a few: "4 × lead + bullets (risks)", or "the exhibit alone". */
const saysLine = (says) => !says || !SAYS_SHAPES[says.shape] ? null : says.shape === "none" ? `words: ${SAYS_SHAPES.none}`
  : `words: ${says.count} × ${SAYS_SHAPES[says.shape]}${typeof says.of === "string" && says.of.trim() ? ` (${says.of.trim()})` : ""}`;

/**
 * The deck's words in one line: each shape and the pages planning it, then how many groups a page carries. A storyline
 * whose pages all plan one shape and one count shows it here, at approval, where it costs a line to change.
 */
function wordsTally(pages) {
  const planned = pages.map((p) => p.says).filter((s) => s && SAYS_SHAPES[s.shape]);
  if (!planned.length) return null;
  const shapes = new Map();
  for (const s of planned) shapes.set(s.shape, (shapes.get(s.shape) ?? 0) + 1);
  const groups = new Map();
  for (const s of planned.filter((s) => GROUPED.has(s.shape) && Number.isInteger(s.count))) { const n = s.count >= 5 ? "5+" : String(s.count); groups.set(n, (groups.get(n) ?? 0) + 1); }
  const order = ["1", "2", "3", "4", "5+"].filter((n) => groups.has(n));
  return `Words: ${[...shapes].sort((a, b) => b[1] - a[1]).map(([shape, n]) => `${SAYS_SHAPES[shape]} ${n}`).join(" · ")}${order.length ? `. Groups a page: ${order.map((n) => `${n} (${groups.get(n)} page${groups.get(n) === 1 ? "" : "s"})`).join(" · ")}` : ""}.`;
}

/**
 * The approval message: the count and its breakdown with the pages the build adds, the reader, the answer, the argument
 * tree a line or two a page, the alternative. One shape at every length: each page's comparison, candidates and data are
 * in storyline.md beside the pages file (approvalDetail), so a 98-page storyline is not 32 KB of chat. `written` is the
 * pages file's pages, body and appendix.
 */
export function approvalMessage(storyline, deck = {}, written = []) {
  const pages = storylinePages(storyline);
  const count = (role) => pages.filter((p) => p.role === role).length;
  const findings = storyline.sections.filter((s) => (s.role ?? "finding") === "finding");
  const body = pages.filter((p) => p.role !== "appendix").length, appendix = count("appendix");
  const parts = [count("opening") && `${count("opening")} opening`, count("setup") && `${count("setup")} setup`,
    `${count("finding")} in ${findings.length} section${findings.length === 1 ? "" : "s"}`, count("closing") && `${count("closing")} closing`].filter(Boolean);
  // The pages the build draws besides the argument: the cover, a contents page and a divider a section where the deck
  // draws them, an appendix divider, and a credits page once a picture whose licence asks for credit (CC BY) is used. The A350F deck planned 100 and got 101.
  const dividers = drawsDividers(storyline, deck) ? dividedSections(storyline).length : 0, contents = drawsContents(storyline, deck);
  const added = ["the cover", contents && "a contents page", dividers && `${dividers} section dividers`, appendix && "an appendix divider"].filter(Boolean);
  const total = body + appendix + 1 + dividers + (contents ? 1 : 0) + (appendix ? 1 : 0);
  // The build draws only the dividers the pages file holds, and `--scaffold` writes them: pages written without them, by
  // a scaffold from before it wrote dividers or by hand, are told so. The A350F deck was counted at 122 and built 101.
  const held = written.filter((p) => p.kind === "section").length;
  const unwritten = written.length && held < dividers ? ` The pages file holds ${held ? `${held} of the ${dividers} section dividers` : `none of the ${dividers} section dividers yet`}: \`storyline WORK --scaffold\` writes ${held ? `the other ${dividers - held}` : "them"}; until then the build draws only the dividers the pages file holds.` : "";
  const r = storyline.reader;
  const lines = [`Storyline: ${body} page${body === 1 ? "" : "s"} (${parts.join(" · ")})${appendix ? ` + appendix of ${appendix}` : ""}. The build adds ${added.join(", ").replace(/, ([^,]*)$/, " and $1")}: ${total} pages in all, ${total + 1} if a photograph's licence asks to be credited (a credits page, for CC BY pictures; the user's own and licence-free pictures need none).${unwritten}`,
    `Reader: ${r.audience} · knows: ${r.readerKnows} · for: ${r.decision} · read as: ${r.density}`,
    `Question: ${storyline.question}`, `Answer: ${storyline.answer}`, ...[evidenceTally(storyline), wordsTally(pages)].filter(Boolean), ""];
  let n = 0, a = 0, finding = 0;
  for (const section of storyline.sections) {
    const role = section.role ?? "finding";
    lines.push(role === "finding" ? `${++finding}. ${section.claim}` : `${role[0].toUpperCase()}${role.slice(1)}${section.claim ? `: ${section.claim}` : ""}`);
    for (const page of section.pages) {
      const number = role === "appendix" ? `A${++a}` : String(++n);
      const first = page.candidates?.[0];
      const detail = [page.type, Number.isInteger(page.members) && `${page.members} members${(page.series ?? 1) > 1 ? ` × ${page.series} series` : ""}`,
        first && first !== page.type && `not its first candidate, ${first}`, page.data && `data ${page.data.status}`, saysLine(page.says)].filter(Boolean).join(" · ");
      lines.push(`   ${number.padStart(3)}${unverified(page) ? "*" : " "} ${page.title}`, `        ${detail}`);
    }
  }
  if (pages.some(unverified)) lines.push("", "* The data behind this page is still to find: its figures are a guess until the research is done, and may change the title.");
  lines.push("", `Alternative: ${storyline.alternative}`, "", "Reply to approve it, or change any line: titles, order, pages, length.");
  return lines.join("\n");
}

/** Each page's comparison, candidate charts and data, as Markdown: storyline.md, which the approval message points to. */
export function approvalDetail(storyline) {
  const lines = [`# Storyline: ${storyline.question}`, "", `**Answer:** ${storyline.answer}`, ""];
  let n = 0, a = 0;
  for (const section of storyline.sections) {
    const role = section.role ?? "finding";
    lines.push(`## ${section.name ?? role[0].toUpperCase() + role.slice(1)}${section.claim ? `: ${section.claim}` : ""}`, "");
    for (const page of section.pages) {
      const number = role === "appendix" ? `A${++a}` : String(++n);
      lines.push(`${number}. **${page.title}**${unverified(page) ? " (data still to find)" : ""}`, `   - ${page.type}${page.compares ? `, compares ${page.compares}` : ""}${Number.isInteger(page.members) ? ` (${page.members} members${(page.series ?? 1) > 1 ? ` × ${page.series} series` : ""})` : ""}`);
      if (page.candidates) lines.push(`   - candidates, best first: ${page.candidates.join(", ")}`);
      if (page.data) lines.push(`   - data ${page.data.status}: ${page.data.what}${page.data.source ? ` (${page.data.source})` : ""}`);
      if (saysLine(page.says)) lines.push(`   - ${saysLine(page.says)}`);
    }
    lines.push("");
  }
  lines.push(`**Alternative:** ${storyline.alternative}`, "");
  return lines.join("\n");
}

/**
 * Pages the storyline plans too short to fill a page: a chart of three members or fewer in one series, set across the
 * page. Said at the storyline, where planning its commentary beside it costs nothing; the A350F deck met two dozen of them
 * as empty bands after its pages were written.
 */
export function shortPages(storyline) {
  return storylinePages(storyline).filter((page) => isChart(page.type) && Number.isInteger(page.members) && page.members <= 3 && (page.series ?? 1) <= 1
    && !["beside", "beside-left"].includes(page.commentary))
    .map((page) => ({ code: "STORYLINE_SHORT_PAGE", id: page.id, severity: "advisory",
      repair: `${page.id}: ${page.members} member${page.members === 1 ? "" : "s"} in one series leave the page short: pair it with a second exhibit for the same claim (\`panels/row\`: a second cut, a table or figures beside it), add members or a second series, or plan its words beside it (\`commentary: "beside"\` on the storyline page) - where the deck already sets many pages so, set figures, a quote or a second exhibit in that column rather than another list` }));
}

/**
 * A storyline that plans almost no pictures for the length it runs: a picture page for every fifteen or so, at least
 * one. Said at the storyline as an advisory: a recognisable subject - an aircraft, a site, a product, the companies
 * compared - is shown as well as measured, and the A350F deck planned one photograph in a hundred pages.
 */
export const PAGES_PER_PICTURE = 15;
export function fewPictures(storyline, deck = {}) {
  const pages = storylinePages(storyline);
  if (pages.length < 12) return [];
  const pictured = pages.filter((page) => formOf(page.type).name === "picture" || page.picture || page.photo || page.pictures).length;
  // The cover's photograph is one of the deck's pictures, set in the pages file's `deck` rather than a storyline page.
  const cover = Boolean(deck?.cover?.image);
  const wanted = Math.max(1, Math.floor(pages.length / PAGES_PER_PICTURE));
  if (pictured + (cover ? 1 : 0) >= wanted) return [];
  return [{ code: "STORYLINE_PICTURES_FEW", severity: "advisory",
    repair: `${pictured} of ${pages.length} pages plan a picture${cover ? ", and the cover a photograph" : ""}: where the subject can be seen, plan about ${wanted} - a \`picture\` page (picture-hero, picture-pair, picture-strip, photo-backdrop), a photograph beside or behind a page's words (\`picture: "<what it shows>"\` on the storyline page)${cover ? "" : ", a cover photograph (`deck.cover.image`)"} - each a \`{ search, alt }\` the build fetches` }];
}

/**
 * A storyline whose points are planned in one style, or at one count, on more than half the pages that carry them: said
 * at the storyline, where each page's style is chosen, as an advisory. The A350F rebuild set a lead over its sentence,
 * three to a page, on 27 of 28 commentary pages; strong decks use no one style on more than a sixth of their text pages.
 */
export function uniformWords(storyline) {
  const planned = storylinePages(storyline).map((page) => page.says).filter((says) => says && SAYS_SHAPES[says.shape]);
  const most = (values) => { const tally = new Map(); for (const v of values) tally.set(v, (tally.get(v) ?? 0) + 1); return [...tally].sort((a, b) => b[1] - a[1])[0] ?? [null, 0]; };
  const found = [];
  const styled = planned.filter((says) => POINT_STYLES.includes(says.shape));
  const [style, styleCount] = most(styled.map((says) => says.shape));
  if (styled.length >= 6 && styleCount > styled.length / 2) found.push({ code: "STORYLINE_WORDS_UNIFORM", severity: "advisory",
    repair: `${styleCount} of ${styled.length} pages with points plan them as ${SAYS_SHAPES[style]}: vary the styles page by page from what each carries - a title over its sentence, a bold lead before a colon, a sentence with its phrase highlighted, a title over bullets` });
  const grouped = planned.filter((says) => GROUPED.has(says.shape) && Number.isInteger(says.count));
  const [count, countPages] = most(grouped.map((says) => Math.min(says.count, 5)));
  if (grouped.length >= 6 && countPages > grouped.length / 2) found.push({ code: "STORYLINE_WORDS_UNIFORM", severity: "advisory",
    repair: `${countPages} of ${grouped.length} pages plan ${count === 5 ? "five or more" : count} groups of words: plan each page's count from what its content holds` });
  return found;
}

/**
 * A storyline that sets nearly every chart alone on its page. Strong decks pair about three chart pages in ten - two to
 * four exhibits for one claim, a second cut beside the first - and a deck of single charts each beside its column of
 * points reads as one page repeated: a 50-page investor deck planned two pairs in thirty-four chart pages. Said at the
 * storyline, with the neighbouring single-chart pages of one section that could share a page.
 */
export const PAIRED_SHARE = 0.25;
export function fewPairs(storyline) {
  const sections = Array.isArray(storyline?.sections) ? storyline.sections : [];
  const isPanels = (page) => formOf(page.type).name === "panels";
  const charted = sections.flatMap((section) => (section.pages || []).filter((page) => isChart(page.type) || isPanels(page)));
  if (charted.length < 8) return [];
  const paired = charted.filter(isPanels).length;
  if (paired >= Math.ceil(charted.length * PAIRED_SHARE)) return [];
  const pairs = [];
  for (const section of sections) {
    const pages = section.pages || [];
    for (let at = 0; at + 1 < pages.length; at += 1) {
      if (isChart(pages[at].type) && isChart(pages[at + 1].type)) { pairs.push(`${pages[at].id} + ${pages[at + 1].id}`); at += 1; }
    }
  }
  return [{ code: "STORYLINE_PAIRS_FEW", severity: "advisory",
    repair: `${paired} of ${charted.length} chart pages set two exhibits or more; strong decks pair about ${Math.round(PAIRED_SHARE * 100)}%. Where two charts prove one claim, set them on one page (\`panels/row\`, a caption or a boxed point under each) and give the page it frees to an analysis the argument lacks${pairs.length ? `. Neighbours that could share a page: ${pairs.slice(0, 6).join(", ")}` : ""}` }];
}

/**
 * Runs of pages built the same way: three or more in a row with one arrangement - a lone chart, a table, a diagram - and
 * one shape of words. Varied in their charts, they still read as one page turned over, the column beside each exhibit
 * in the same place with the same three blocks in it.
 */
export function alikeRuns(storyline) {
  const pages = storylinePages(storyline);
  const arrangement = (page) => `${isChart(page.type) ? "chart" : formOf(page.type).name}${page.commentary ? ` ${page.commentary}` : ""}|${page.says?.shape ?? ""}`;
  const runs = [];
  let start = 0;
  for (let at = 1; at <= pages.length; at += 1) {
    if (at < pages.length && arrangement(pages[at]) === arrangement(pages[start])) continue;
    if (at - start >= 3) runs.push(pages.slice(start, at).map((page) => page.id));
    start = at;
  }
  return runs.map((ids) => ({ code: "STORYLINE_PAGES_ALIKE", severity: "advisory", pages: ids,
    repair: `${ids.join(", ")}: ${ids.length} pages in a row set the same way - ${arrangement(pages.find((p) => p.id === ids[0])).replace("|", " with ") || "one arrangement"} words. Break the run: pair two of the charts on one page, give one its words in a table or a diagram, or move a page whose claim belongs elsewhere` }));
}

/**
 * A storyline that plans one placement of words on most of its exhibit pages. Well-made decks set about a third of
 * their exhibit pages with a column beside the exhibit, about a third carried by the exhibit alone - the title, the
 * exhibit's heading and notes on its marks - and the rest under it, to its left or across two exhibits paired; outside a
 * run of parallel pages built alike on purpose, no one placement takes much over two in five. Said where each page's
 * placement is planned, once eight exhibit pages plan one.
 */
export const PLACEMENT_SHARE = 0.4;
export function uniformPlacements(storyline) {
  const planned = storylinePages(storyline).filter((page) => page.commentary && ["chart", "table", "diagram", "metrics"].includes(plannedFamily(page.type)));
  if (planned.length < 8) return [];
  const tally = new Map();
  for (const page of planned) tally.set(page.commentary, (tally.get(page.commentary) ?? 0) + 1);
  const [placement, count] = [...tally].sort((a, b) => b[1] - a[1])[0];
  if (count <= planned.length * PLACEMENT_SHARE) return [];
  const alone = (tally.get("on-exhibit") ?? 0) + (tally.get("in-exhibit") ?? 0);
  // The bar as counts, and the mix as it stands: told only that one placement had too many, a storyline moved them all
  // to the next placement and was told the same of that one.
  const most = Math.floor(planned.length * PLACEMENT_SHARE), third = Math.round(planned.length / 3);
  const mix = [...tally].sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ${n}`).join(", ");
  return [{ code: "STORYLINE_PLACEMENT_UNIFORM", severity: "advisory", pages: planned.filter((page) => page.commentary === placement).map((page) => page.id),
    measured: { placement, count, of: planned.length, most, mix: Object.fromEntries(tally) },
    repair: `${count} of ${planned.length} exhibit pages plan their words ${placement} (${mix}); no one placement should take more than ${most}. Well-made decks set about ${third} of ${planned.length} beside the exhibit, about ${third} on the exhibit alone (${alone} here), and the rest under it, to its left or across two exhibits paired: move the ${count - most} or more whose words do something else to the placement that fits them, not all to one. Plan each page's placement from what its words do: notes on the marks they explain (\`on-exhibit\`), a table's own implication column (\`in-exhibit\`), the lead-in read before the exhibit (\`beside-left\`), the findings the whole exhibit supports under it (\`below\`), or a column beside it holding what the exhibit cannot show - figures, a quote, a second exhibit as well as points` }];
}

/**
 * Pages a read-alone deck plans with no words but the chart's own: callouts or nothing. Read without a presenter, the
 * page has to say what its evidence means (copy-floor.mjs refuses it at the check, COPY_THIN); said here, where the
 * words are planned, it costs a line of the storyline rather than a page rewritten.
 */
export function thinPlans(storyline) {
  if (storyline?.reader?.density !== "pre-read") return [];
  const held = storylinePages(storyline).filter((page) => !["summary", "statement", "picture", "argument"].includes(formOf(page.type).name));
  // A chart page may stand on two notes or more on its marks, on up to ON_EXHIBIT_SHARE (35%) of the deck's evidence
  // pages, rounded down (copy-floor.mjs).
  const room = Math.floor(held.length * ON_EXHIBIT_SHARE);
  const onNotes = held.filter((page) => page.says?.shape === "callouts" && isChart(page.type));
  const thin = [...held.filter((page) => page.says?.shape === "none" || (page.says?.shape === "callouts" && !isChart(page.type))), ...onNotes.slice(room)];
  if (!thin.length) return [];
  return [{ code: "STORYLINE_COPY_THIN", severity: "advisory", pages: thin.map((page) => page.id),
    repair: `${thin.length} page${thin.length === 1 ? " plans" : "s plan"} no words but the exhibit's own (${thin.slice(0, 8).map((page) => page.id).join(", ")}${thin.length > 8 ? ", ..." : ""}), in a deck read alone, past the ${room} chart page${room === 1 ? "" : "s"} a deck may carry on two notes or more on their marks: each needs what its evidence means for the reader's decision - the mechanism, the cause, the consequence - as points, a rail or a table's implication column, about 80 words or more (COPY_THIN at the check)` }];
}

/**
 * What will carry a planned page, by its type and form, in the families the deck census reads off the built deck: a
 * chart, a table, measured figures, a picture, a diagram or words. Panels hold two exhibits or more for one claim and
 * count as charts; a scorecard, a lookup and a findings matrix are tables.
 */
const FAMILY_OF_TYPE = { lookup: "table", scorecard: "table", matrix: "table", numbers: "metrics", panels: "chart",
  picture: "image", place: "diagram", mechanism: "diagram", schedule: "diagram",
  parallel: "text", options: "text", argument: "text", statement: "text", summary: "text", reference: "text" };
const FAMILY_OF_FORM = { "profiles/logos": "image", "profiles/people": "image", "profiles/logo-table": "table", "profiles/cards": "text",
  "trend/model": "table", "ranking/aligned-bars": "chart", "composition/pictogram": "chart", "composition/radial-bars": "chart", "schedule/horizons": "chart",
  // A schedule drawn on a time axis is a chart of time, as the census counts a gantt (TIME_CHART_COMPONENTS); a roadmap
  // or a timeline of stages is a diagram to both.
  "schedule/gantt": "chart" };
export function plannedFamily(type) {
  const { name, form } = formOf(type);
  return FAMILY_OF_FORM[`${name}/${form}`] ?? (isChart(type) ? "chart" : FAMILY_OF_TYPE[name] ?? "text");
}
const EVIDENCE = new Set(["chart", "table", "metrics"]);
// What the census reads as navigation, by what a page draws (gate_config.py STRUCTURAL_COMPONENTS, and the agenda's
// rows, deck_census.py): a statement page (`statement/statement`), the closing takeaways (`summary/takeaways`) and the
// agenda (`summary/agenda`). A page of quotes (`statement/quotes`) draws a quote-cluster, words the census counts.
const NAVIGATION_DRAWN = new Set(["statement", "takeaways", "agenda-rows"]);
// The pages the census reads as content: not the appendix (its slides are set at `density: "appendix"`) and not the
// navigation above. The page sets differ only where the storyline cannot see the built deck: the cover and the build's
// own pages (picture credits, source limits) are never in a storyline, and a table the composer continues onto a
// second slide is one planned page and two built ones.
export const contentPlanned = (storyline) => storylinePages(storyline).filter((page) => page.role !== "appendix" && !NAVIGATION_DRAWN.has(drawnBy(page.type)));

/** What will carry the deck's pages, in one line of the approval message, against what carries a well-made deck's. */
function evidenceTally(storyline) {
  const pages = contentPlanned(storyline);
  if (!pages.length) return null;
  const tally = new Map();
  for (const page of pages) { const f = plannedFamily(page.type); tally.set(f, (tally.get(f) ?? 0) + 1); }
  const evidence = pages.filter((page) => EVIDENCE.has(plannedFamily(page.type))).length;
  const names = { chart: "charts", table: "tables", metrics: "figures", diagram: "diagrams", image: "pictures", text: "words alone" };
  const share = DECK_TARGETS.evidenceShare;
  return `Evidence: ${evidence} of ${pages.length} pages (${Math.round((100 * evidence) / pages.length)}%) carried by a chart, a table or figures; well-made decks ${Math.round(share.reference * 100)}%, held to ${Math.round(share.target * 100)}%. `
    + `${[...tally].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${names[f]} ${n}`).join(" · ")}.`;
}

/**
 * A storyline whose claims are mostly asserted: under the census's bar of pages carried by a chart, a table or figures,
 * or drawing more than twice the diagrams a well-made deck does. A sales deck built on the skill drew 38% of its pages
 * as boxes and arrows against a well-made deck's 10%, and 13% as charts against 30%: its layouts varied, and it still
 * read as plain, because what carried each page was a drawing of words. The diagram bar is the census's, twice a
 * well-made deck's share. Said at the storyline with the pages to look at first, where choosing what carries a page
 * costs a line.
 */
export function thinEvidence(storyline) {
  const pages = contentPlanned(storyline);
  const bar = DECK_TARGETS.evidenceShare, diagrams = DECK_TARGETS.diagramShare;
  // Held as the census holds the built deck: from the deck's minimum and the measure's own `from`, to whole pages.
  const applies = (target) => pages.length >= Math.max(MINIMUM_PAGES, target.from ?? 0);
  const asserted = pages.filter((page) => !EVIDENCE.has(plannedFamily(page.type)) && !["summary", "picture"].includes(formOf(page.type).name));
  const drawn = pages.filter((page) => plannedFamily(page.type) === "diagram");
  const evidence = pages.filter((page) => EVIDENCE.has(plannedFamily(page.type))).length;
  const found = [];
  if (applies(bar) && !meetsBar(bar, evidence, pages.length)) found.push({ code: "STORYLINE_EVIDENCE_THIN", severity: "advisory", pages: asserted.map((page) => page.id),
    repair: `${evidence} of ${pages.length} pages are carried by a chart, a table or figures; well-made decks carry ${Math.round(bar.reference * 100)}% and the deck is held to ${Math.round(bar.target * 100)}%. For each page that asserts a claim, name the evidence a sceptic would ask for and draw it: a result as the before-and-after measures (\`trend\`, \`bridge\`, \`ranking\`), a capability or option against criteria as a scorecard, a claim about customers or a market as the counts or shares behind it, a case as its figures beside the chart that proves them. Keep words or a diagram where the claim is an argument or a structure. Pages to look at first: ${asserted.slice(0, 10).map((page) => page.id).join(", ")}${asserted.length > 10 ? ", ..." : ""}` });
  if (applies(diagrams) && !meetsBar(diagrams, drawn.length, pages.length)) found.push({ code: "STORYLINE_DIAGRAMS_MANY", severity: "advisory", pages: drawn.map((page) => page.id),
    repair: `${drawn.length} of ${pages.length} pages are diagrams (${Math.round((100 * drawn.length) / pages.length)}%; well-made decks draw about ${Math.round(diagrams.reference * 100)}%). A diagram is evidence only where the structure is the claim - how a system works, what happens when. Where it lists the parts of an offer or the steps of a pitch, the claim behind it wants its measure: what each part delivers, as figures or a scored table. Diagrams: ${drawn.slice(0, 10).map((page) => page.id).join(", ")}${drawn.length > 10 ? ", ..." : ""}` });
  return found;
}

/** The pages file's pages, body and appendix. */
// The pages as the deck is built from them, parts spliced in: a page written in a part is a written page.
const writtenPages = (doc) => pagesOf(doc);
// A part that cannot be read is the compile's to report, with its file and entry; the storyline's own messages then
// fall back to the pages file as written rather than failing before the author sees them.
const builtDoc = (work) => { try { return readPagesFileSync(work.file); } catch { return work.doc; } };

/** What a new argument still needs before pages: a storyline, its shape, the user's approval of this version. Null when held. */
export function storylineNeed(work) {
  if (work.project?.argument !== "new") return null;
  const storyline = work.doc.storyline;
  if (!storyline) return { kind: "storyline", target: work.file, discover: "catalog --type storyline --schema",
    message: "Write the `storyline` block in the pages file - question, answer, reader, sections and their pages, one alternative length - then run `storyline WORK` and show the user its message. No page is written before they approve it." };
  const problems = storylineProblems(storyline);
  if (problems.length) return { kind: "storyline", target: work.file, problems, message: `The storyline cannot be shown yet:\n- ${problems.join("\n- ")}` };
  if (!storyline.approval) return { kind: "storyline-approval", message: approvalMessage(storyline, work.doc.deck, writtenPages(builtDoc(work))),
    ask: "Show the user this message and end your turn. Record their reply with `storyline WORK --approve \"<their words>\"`. A request to make a deck is not approval." };
  if (storyline.approval.hash !== storylineHash(storyline)) return { kind: "storyline-approval", message: approvalMessage(storyline, work.doc.deck, writtenPages(builtDoc(work))),
    ask: "The storyline changed after the user approved it: show them this version and record their reply with `--approve`." };
  return null;
}

/** The body pages that differ from the approved storyline: added, dropped, retitled. */
export function storylineDrift(work) {
  const approved = storylinePages(work.doc.storyline);
  const written = writtenPages(builtDoc(work)).filter((page) => !(page.kind && STRUCTURAL.has(page.kind)));
  const ids = new Set(approved.map((p) => p.id)), have = new Set(written.map((p) => String(p.id)));
  const titles = new Map(approved.map((p) => [p.id, p.title]));
  return { missing: approved.filter((p) => !have.has(p.id)).map((p) => p.id), added: written.filter((p) => !ids.has(String(p.id))).map((p) => String(p.id)),
    retitled: written.filter((p) => titles.has(String(p.id)) && typeof p.title === "string" && p.title !== titles.get(String(p.id))).map((p) => String(p.id)),
    titles: Object.fromEntries(written.filter((p) => titles.has(String(p.id)) && typeof p.title === "string" && p.title !== titles.get(String(p.id))).map((p) => [String(p.id), { approved: titles.get(String(p.id)), now: p.title }])) };
}

/**
 * Whether a deck's pages are held to a storyline the user approved: null when they are, or when the deck is not a new
 * argument; else `{ need }` (no storyline, an unshaped one, or one not approved as it stands) or `{ drift }` (pages added
 * or dropped since). A new argument is a workspace `init` started, or any pages file that writes a `storyline` - so
 * `author-deck` and `build-deck`, which the public CLI does not stand in front of, hold it the same way.
 */
export function storylineHold({ doc, project = null, file = null }) {
  if (project?.argument !== "new" && doc?.storyline === undefined) return null;
  const work = { doc, file, project: { argument: "new" } };
  const need = storylineNeed(work);
  if (need) return { need };
  const drift = storylineDrift(work);
  return drift.missing.length || drift.added.length ? { drift } : null;
}

/** The hold as one refusal for the scripts' own output: its code, and what to do. */
export function holdRefusal(hold) {
  if (hold.need) return `STORYLINE_UNAPPROVED: ${hold.need.message}${hold.need.ask ? `\n\n${hold.need.ask}` : ""}\nNo page is compiled or built before the user approves it: a deck is started with \`node runtime/command.mjs init <work>\`, and \`storyline <work>\` shows and records the approval.`;
  const { added, missing } = hold.drift;
  return `STORYLINE_PAGES_CHANGED: the pages differ from the storyline the user approved${added.length ? `; added: ${added.join(", ")}` : ""}${missing.length ? `; not written: ${missing.join(", ")}` : ""}. Write the pages they approved, or change the storyline and show them the new version (\`node runtime/command.mjs storyline <work>\`).`;
}

/** `storyline WORK`: the approval message, or what the storyline still lacks; storyline.md beside the pages file holds each page's detail. */
export async function showStoryline(work, results) {
  if (!work.doc.storyline) return results.needed([storylineNeed({ ...work, project: { argument: "new" } })]);
  const problems = storylineProblems(work.doc.storyline);
  if (problems.length) return results.blocked("STORYLINE_INVALID", `The storyline cannot be shown yet:\n- ${problems.join("\n- ")}`);
  const detail = path.join(path.dirname(work.file), "storyline.md");
  await fs.writeFile(detail, approvalDetail(work.doc.storyline));
  const message = `${approvalMessage(work.doc.storyline, work.doc.deck, writtenPages(builtDoc(work)))}\n\nEach page's comparison, candidate charts, data and words: ${detail}`;
  const advisories = [...shortPages(work.doc.storyline), ...uniformWords(work.doc.storyline), ...fewPictures(work.doc.storyline, work.doc.deck), ...thinPlans(work.doc.storyline), ...fewPairs(work.doc.storyline), ...alikeRuns(work.doc.storyline), ...uniformPlacements(work.doc.storyline), ...thinEvidence(work.doc.storyline)];
  const approved = work.doc.storyline.approval?.hash === storylineHash(work.doc.storyline);
  return approved ? results.complete({ message: "Approved; this is the version the user approved.", storyline: message, artifacts: [detail], ...(advisories.length ? { advisories } : {}) })
    : results.needed([{ kind: "storyline-approval", message,
      ask: "Show the user this message and end your turn. Record their reply with `storyline WORK --approve \"<their words>\"`. A request to make a deck is not approval." }], { artifacts: [detail], ...(advisories.length ? { advisories } : {}) });
}

/** `storyline WORK --approve "<words>"`: the user's reply, verbatim, bound to this version of the storyline. */
export async function approveStoryline(work, words, results) {
  if (typeof words !== "string" || !words.trim()) throw new Error("--approve takes the user's reply, verbatim");
  const problems = storylineProblems(work.doc.storyline);
  if (problems.length) return results.blocked("STORYLINE_INVALID", `The storyline cannot be approved yet:\n- ${problems.join("\n- ")}`);
  work.doc.storyline.approval = { words: words.trim(), hash: storylineHash(work.doc.storyline), at: new Date().toISOString() };
  await writeJsonWhole(work.file, work.doc);
  return results.complete({ message: "Approved. Run `storyline WORK --scaffold` to write the approved pages." });
}

/** `storyline WORK --scaffold`: each approved page not yet in the pages file, with its id, title, type and form, in order. */
export async function scaffoldStoryline(work, results) {
  const need = storylineNeed({ ...work, project: { argument: "new" } });
  if (need) return results.needed([need]);
  const storyline = work.doc.storyline;
  for (const [key, value] of Object.entries({ ...storyline.reader, question: storyline.question })) work.doc.deck[key] = value;
  const lists = { body: work.doc.pages, appendix: (work.doc.appendix ??= []) };
  const have = new Set([...lists.body, ...lists.appendix].map((p) => String(p.id)));
  const written = [];
  let previous = { body: null, appendix: null };
  // A divider opens each named section where the deck draws a contents page or tracks its sections: without two,
  // `contents` drew nothing (the A350F deck set it "once" and had no contents page) and the tracker had no sections to
  // number. A divider is the runtime's page, not the argument's.
  const opens = new Map(drawsDividers(storyline, work.doc.deck) ? dividedSections(storyline).map((section, i) => [section.pages[0]?.id, { id: `section-${i + 1}`, kind: "section", title: section.name, ...(section.claim ? { summary: section.claim } : {}) }]) : []);
  for (const page of storylinePages(storyline)) {
    const list = page.role === "appendix" ? "appendix" : "body";
    const divider = opens.get(page.id);
    if (divider && !have.has(divider.id)) {
      const at = previous[list] === null ? 0 : lists[list].findIndex((p) => String(p.id) === previous[list]) + 1;
      lists[list].splice(at, 0, divider);
      written.push(divider.id);
      previous[list] = divider.id;
    }
    if (!have.has(page.id)) {
      const { name, form } = formOf(page.type);
      const at = previous[list] === null ? 0 : lists[list].findIndex((p) => String(p.id) === previous[list]) + 1;
      lists[list].splice(at, 0, { id: page.id, title: page.title, type: name, form, ...(page.commentary ? { commentary: page.commentary } : {}) });
      written.push(page.id);
    }
    previous[list] = page.id;
  }
  if (!lists.appendix.length) delete work.doc.appendix;
  await writeJsonWhole(work.file, work.doc);
  return results.complete({ message: written.length ? `Wrote ${written.length} page${written.length === 1 ? "" : "s"}: ${written.join(", ")}. Fill each from \`catalog --type <type>/<form> --example\`.` : "Every approved page is already in the pages file.", pages: written });
}
