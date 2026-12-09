import { mediaNode, logoFrame, markDrawable, flagFrame, flagPlaceholder, isFlag, FLAG_ASPECT } from "./media.mjs";
import { formatValue, figureUnit } from "./value-format.mjs";
import {
  token,
  tokenValue,
  stableId,
  textPrimitive,
  rectPrimitive,
  ellipsePrimitive,
  wedgePrimitive,
  linePrimitive,
  shapePrimitive,
  chartAnnotationStyle,
  houseStyle,
  readableOn,
  onFill,
  reversedFill,
  reversedType,
} from "./core.mjs";
import { measureTextRuns, accentRuns } from "./text-layout.mjs";
import { strongestContrastIndex } from "./palettes.mjs";
import { SUBJECT } from "./chart-axes.mjs";
import { contrastRatio } from "./color.mjs";
import { numberMarker, stateMarker, iconMarker, markerSize, MARK_TOKENS } from "./marks.mjs";
import { iconDefinition, unknownIcon } from "./icons.mjs";
import { quoted, textWords } from "./text-contract.mjs";
import { measureAt } from "./draw.mjs";
import { textStyle as baseTextStyle } from "./text-style.mjs";

// One table compiler. Columns select defaults; individual cells may override the
// encoding (e.g. options as columns with prose and rating rows in the same table).
export const CELL_TYPES = Object.freeze([
  "text",
  "logo",
  "photo",
  "bullets",
  "category",
  "highlight",
  "number",
  "binary",
  "harvey",
  "heatmap",
  "bars",
  "implication",
  "rag",
  "tag",
  "lights",
  "progress",
  "dot",
  "check",
  "trend",
  "sparkline",
  "quote",
]);
// A quote cell holds a voice in a sentence or two: past this it is a passage, and the table a transcript.
const QUOTE_CELL_WORDS = 40;
// A sparkline cell's line: its least width, and the most points it draws before it is a chart, not a cell.
const SPARK = Object.freeze({ width: 56, height: 18, points: 24 });
// A photo cell's height: three body lines, which is where a thumbnail stops
// being a sliver and starts showing what it is of.
const PHOTO_CELL_HEIGHT = 64;
// A row-group label set on its side may stretch the rows it spans by half again their own height: "Definitions" down
// one row of a two-line definition. Further, the rows are pushed apart for a word, and the label is too long for them.
const VERTICAL_STRETCH = 1.5;
// A portrait picture - a poster, a book cover - cropped to a landscape cell
// would keep a band across its middle, a row of posters a row of unreadable
// strips. It keeps its own shape, a little taller than a landscape
// thumbnail so its width is still enough to recognise.
const PORTRAIT_PHOTO_HEIGHT = 84;
const isPortrait = (media) => media?.width > 0 && media?.height > media.width * 1.15;
// A logo cell's height and the ink each logo in it gets. Held to one body line
// (20px), a wordmark keeps its width but a square or upright mark shrinks to a
// 17x20 speck beside it. The cell takes two lines and every logo the same
// visual area (`logoFrame`, as chart category logos do), so a wide wordmark
// runs long and low and a square mark stands to the cell's height.
const LOGO_CELL_HEIGHT = 40;
const LOGO_AREA = LOGO_CELL_HEIGHT * LOGO_CELL_HEIGHT * 2;
// A flag alone in its cell stands this tall, every flag in the column alike:
// flags differ only in proportion, so they share a height where logos share
// an area, and a flag at a logo's 40px would outweigh its row.
const FLAG_CELL_HEIGHT = 24;
// Below this a wordmark squeezed by a narrow column stops being legible.
const LOGO_MIN_HEIGHT = 12;
// Cells that may lead with an icon before their label.
const ICON_LED_CELLS = new Set(["category", "text"]);
// Outlook cells (as in a sector outlook table): an arrow in a ring, green up, grey flat, red down.
export const TREND_STATES = Object.freeze({ up: { glyph: "↑", color: "color.positive" }, flat: { glyph: "→", color: "color.textSecondary" }, down: { glyph: "↓", color: "color.negative" } });
/**
 * The colour a trend arrow takes: by merit, not by sign. A cost, a churn rate
 * or a wait that rises is bad news drawn as an arrow that points up, so a row,
 * a column or a cell that says `better: "down"` turns the colours round - its
 * falling arrow is the good one. Rising is better unless the table says not.
 */
export const POLARITIES = Object.freeze(["up", "down"]);
export function trendColor(key, better = "up") {
  if (!POLARITIES.includes(better)) throw new Error(`A trend's \`better\` is "up" or "down" (got ${JSON.stringify(better)}): the direction that is good news for this measure`);
  if (key === "flat") return TREND_STATES.flat.color;
  return key === better ? "color.positive" : "color.negative";
}
// Status vocabularies. Pill labels are the canonical words; the composer maps
// free text onto them.
export const RAG_STATES = Object.freeze({
  "on-track": { label: "On track", color: "color.positive" },
  complete: { label: "Complete", color: "color.positive" },
  behind: { label: "Behind plan", color: "color.caution" },
  "at-risk": { label: "At risk", color: "color.negative" },
  "not-started": { label: "Not started", color: "color.rule" },
  // An adjudication rather than a delivery status: a scorecard whose last
  // column says whether the subject won, drew or lost the comparison beside
  // it. A colour says at a glance what plain grey text takes six words to say.
  won: { label: "Wins", color: "color.positive" },
  drawn: { label: "Ties", color: "color.caution" },
  lost: { label: "Loses", color: "color.negative" },
  // No verdict: a split, an unranked row, a measure with nothing to compare it
  // to. Grey, because amber says "behind" and these are not behind anything.
  neutral: { label: "No verdict", color: "color.rule" },
});
// A category or a priority in a pill - High / Medium / Low, Launched / In development - which is a label, not a verdict:
// set in a status colour it would read as red, amber or green news. A tag is drawn in the deck's own colours instead, in
// one of three weights the author picks by `tone`: the accent, the primary, or the quiet tint with ink type.
export const TAG_TONES = Object.freeze({ accent: "color.accent", primary: "color.componentPrimary", neutral: "color.componentPrimaryTint" });
/** What a pill cell prints and the token it is filled in: a `rag` state's, or a `tag`'s own word in its tone. Null for any other cell. */
function pillOf(cell) {
  if (cell.type === "rag") {
    const state = RAG_STATES[cell.value];
    if (!state) throw new Error(`Table rag cells take one of ${Object.keys(RAG_STATES).join(", ")}; a category or a priority that is not a status is a \`tag\` cell`);
    return { label: cell.text || state.label, color: state.color };
  }
  if (cell.type === "tag") {
    const tone = cell.tone ?? "neutral", label = String(cell.text ?? "").trim();
    if (!Object.hasOwn(TAG_TONES, tone)) throw new Error(`Table tag "${label.slice(0, 40)}" takes \`tone\` ${Object.keys(TAG_TONES).join(", ")} (got ${JSON.stringify(tone)}); a red, amber or green status is a \`rag\` cell`);
    if (!label) throw new Error("A table tag cell needs the word its pill prints, as a string or `text`");
    return { label, color: TAG_TONES[tone] };
  }
  return null;
}
export const LIGHT_STATES = Object.freeze({ green: "color.positive", amber: "color.caution", red: "color.negative" });
export const TABLE_TOKENS = [
  "font.body",
  "font.bodySemibold",
  "weight.semibold",
  "type.body",
  "type.compact",
  "type.label",
  "type.heading",
  "color.ink",
  "color.onPrimary",
  "color.componentPrimary",
  "color.componentPrimaryTint",
  "color.surfaceTint",
  // A header band and a total row on a page whose type is pale (core.mjs reversedFill).
  "color.band",
  "color.accent",
  "color.chartSubject",
  "color.accentTint",
  "color.surface",
  "color.surfaceMuted",
  "color.rule",
  "color.chartGrid",
  "color.positive",
  "color.caution",
  "color.negative",
  "color.textSecondary",
  ...Array.from({ length: 6 }, (_, i) => `color.chartSeries${i + 1}`),
  "space.1",
  "space.2",
  "space.3",
  "space.4",
  "space.5",
  "space.6",
  "space.8",
  "icon.small",
  "icon.medium",
  "line.hairline",
  "line.standard",
  "radius.none",
  // The white chip a header logo sits on over a filled header.
  "radius.small",
  "radius.round",
];
const t = token,
  v = (key) => tokenValue(t(key));
TABLE_TOKENS.push(...MARK_TOKENS.filter((id) => !TABLE_TOKENS.includes(id)));
TABLE_TOKENS.push(
  ...["theme-sequential", "red-white", "red-white-green"].flatMap((p) =>
    Array.from({ length: 11 }, (_, i) => `color.heat.${p}.${i}`),
  ),
);
const ink = t("color.ink"),
  primary = t("color.componentPrimary"),
  white = t("color.onPrimary");
const box = (fill) => ({
  fill,
  stroke: "none",
  lineWidth: t("line.hairline"),
  radius: t("radius.none"),
});
// A cell names what it is before how it looks, so this file puts `bold` first.
// Over the shared builder.
const textStyle = (
  bold = false,
  color = ink,
  align = "left",
  size = "type.body",
) => baseTextStyle({ fontFamily: t("font.body"), fontSize: t(size), color, bold, align, valign: "top", wrap: false });
const measure = (text, width, bold = false, size = "type.body") => measureAt(text, width, { size, bold });
// A cell may carry `highlight`: the phrase inside it that reads in the house
// accent, the way a well-made table marks the figure that decides the row.
const measureRuns = (text, highlight, width, bold = false, size = "type.body") => {
  const runs = accentRuns(String(text), highlight, { bold: true, strict: false });
  if (!runs) return measure(text, width, bold, size);
  return measureTextRuns(runs.map((run) => ({ ...run, bold: run.accent ? true : bold })), width, {
    fontFamily: v("font.body"),
    fontSize: v(size),
  });
};
const line = (id, x1, y1, x2, y2, role = "table-rule", data = {}) =>
  linePrimitive({
    id,
    role,
    x1,
    y1,
    x2,
    y2,
    style: { stroke: t("color.rule"), lineWidth: t("line.hairline") },
    data,
  });
const requireText = (value, name) => {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`Table ${name} requires nonempty text`);
  return value;
};
const sum = (values) => values.reduce((a, b) => a + b, 0);
const bodySize = (props) =>
  props.density === "dense"
    ? "type.label"
    : props.density === "compact"
      ? "type.compact"
      : "type.body";
function barColor(scale, index) {
  if (scale.series.length !== 2 || index === 0)
    return t(`color.chartSeries${index + 1}`);
  const candidates = Array.from({ length: 6 }, (_, i) =>
    t(`color.chartSeries${i + 1}`),
  );
  return candidates[strongestContrastIndex(candidates.map(tokenValue))];
}

// How a bar cell's figure was written, when not as an exact figure: an
// approximation, a lower or upper bound, or a range.
const BAR_BOUNDS = Object.freeze(["approx", "lower", "upper", "range"]);

// A figure as a pill carries it (value-format.mjs SCALAR_FIGURE). "n/a" or a
// dash says there is none.
const PILL_NONE = /^(n\/a|na|n\.a\.|–|—|-)$/i;

/**
 * A column of pills is one kind of thing. A column of figure pills read
 * "$12.5B" over "Duration unclear": the pill promised a value and delivered a
 * caveat, and the reader compared a number with a sentence. Every pill in a
 * column is a figure, in one unit; a row with no figure says "n/a" and is set
 * as a plain dash, not a pill, and the reason it has none goes in a footnote
 * or the implication column.
 */
function pillColumnsOfOneKind(columns, cells) {
  const label = (c) => { const col = columns[c]; return typeof col === "string" ? col : col?.label ?? `column ${c + 1}`; };
  for (let c = 0; c < columns.length; c += 1) {
    const pills = cells.map((row) => row[c]).filter((cell) => cell && !cell.blank && cell.type === "highlight" && cell.surface === "bubble");
    if (!pills.length) continue;
    const text = (cell) => String(cell.text ?? cell.value ?? "").trim();
    const words = pills.filter((cell) => figureUnit(text(cell)) === null && !PILL_NONE.test(text(cell)));
    if (words.length) throw new Error(`Table pill column "${label(c)}" mixes figures with words ("${text(words[0])}"): every pill in a column is the same kind of thing. Give each row its figure, or "n/a" where there is none (set as a plain dash), and move the qualification to a footnote or the implication column`);
    const units = [...new Set(pills.map((cell) => figureUnit(text(cell))).filter((unit) => unit !== null))];
    if (units.length > 1) throw new Error(`Table pill column "${label(c)}" mixes units (${units.map((u) => `"${u || "plain"}"`).join(", ")}): pills in one column are compared at a glance, so they share one unit - convert them, or split the column`);
    for (const cell of pills) if (PILL_NONE.test(text(cell))) { cell.type = "text"; cell.surface = undefined; cell.text = "–"; }
  }
}

/**
 * Figures in a table align one way: on the right, where their digits, decimals
 * and units stack, as the figures beside a column's bars and in a number column
 * already stood. A column of figures typed as text stood flush left under its
 * header, and a total row's figure under bars - set as text, since a total drawn
 * on its parts' scale runs off the end - stood at the bar's origin, a column's
 * width left of the figures it adds up. So a column whose every body cell is a
 * figure, a bar or a heat cell sets its figures, its total's among them, on the
 * right; a column of bubbles centres them, as its figures centre in their pills.
 * A dash or "n/a" standing in for a figure takes the column's alignment, and an
 * alignment the author sets is kept. The first column holds the rows' labels,
 * and a column of years is a column of labels too.
 */
const YEAR = /^\s*(?:19|20)\d{2}\s*$/;
const NO_FIGURE = /^\s*(?:-|–|—|n\/?a|n\/?d|tbc|nil|none)\s*$/i;
const plainText = (cell) => cell && !cell.blank && (cell.type === "text" || (cell.type === "highlight" && cell.surface !== "bubble")) && !cell.lead;
const cellString = (cell) => String(cell.text ?? cell.value ?? "");
const figureCell = (cell) => plainText(cell) && figureUnit(cellString(cell)) !== null && !YEAR.test(cellString(cell));
const standIn = (cell) => plainText(cell) && NO_FIGURE.test(cellString(cell));
function alignFigures(columns, rows, cells, props) {
  const bandRow = (r) => ["total", "group"].includes(rows[r].style ?? props.rowStyle);
  columns.forEach((column, c) => {
    if (c === 0 || column.vertical) return;
    const body = cells.filter((_, r) => !bandRow(r)).map((row) => row[c]).filter((cell) => cell && !cell.blank && !standIn(cell));
    if (!body.length) return;
    const all = (test) => body.every(test);
    const align = all((cell) => cell.type === "bars") || all((cell) => cell.type === "heatmap") || all(figureCell) ? "right"
      : all((cell) => cell.type === "highlight" && cell.surface === "bubble") ? "center" : null;
    if (!align) return;
    for (const row of cells) {
      const cell = row[c];
      if (cell && cell.align === undefined && (figureCell(cell) || standIn(cell))) cell.align = align;
    }
  });
}

function normalize(props) {
  if (
    !Array.isArray(props.columns) ||
    !props.columns.length ||
    !Array.isArray(props.rows) ||
    !props.rows.length
  )
    throw new Error("Table requires columns and rows");
  const columns = props.columns.map((col, i) =>
    typeof col === "string"
      ? {
          id: String(i),
          label: col,
          type: "text",
          bold: i === 0,
          // Unset, not "left": a column of figures aligns right (alignFigures).
          ...(props.columnAlignments?.[i] !== undefined ? { align: props.columnAlignments[i] } : {}),
        }
      : { id: String(i), label: "", type: "text", ...col },
  );
  if (new Set(columns.map((c) => c.id)).size !== columns.length)
    throw new Error("Duplicate table column id");
  // A label is printed as it stands: an object there was set as "[object Object]".
  const unlabelled = columns.find((c) => c.label !== undefined && c.label !== null && !["string", "number"].includes(typeof c.label));
  if (unlabelled) throw new Error(`Table column ${Number(unlabelled.id) + 1}'s \`label\` is its heading text (got ${JSON.stringify(unlabelled.label).slice(0, 60)})`);
  // `headerIcon` stands over a column's label: one with no label has nothing to stand over, a header already naming a
  // player by its mark has the place taken, and a chevron's point leaves no room over its label.
  // `vertical: true` on a column: each of its labels set on its side, reading upward, down the rows it spans - the
  // row-group label a well-made table runs down its left edge in a filled cell. The column is as narrow as its lines,
  // so it carries no header, and it holds labels: a category or a text cell.
  for (const column of columns.filter((c) => c.vertical !== undefined)) {
    const name = `Table column ${Number(column.id) + 1}`;
    if (column.vertical !== true) throw new Error(`${name}: \`vertical\` is true (its labels set on their side down their rows) or left out`);
    if (!["category", "text"].includes(column.type)) throw new Error(`${name}: a vertical column sets row-group labels, as category or text cells; a ${column.type} column is read across`);
    if (String(column.label ?? "").trim()) throw new Error(`${name}: a vertical column is as narrow as its labels' lines, with no room for a header; leave its \`label\` empty ("${column.label}")`);
  }
  for (const column of columns.filter((c) => c.headerIcon !== undefined)) {
    const name = `Table column ${Number(column.id) + 1}${column.label ? ` ("${column.label}")` : ""}`;
    if (!iconDefinition(column.headerIcon)) throw new Error(`${name}: ${unknownIcon(column.headerIcon, "column header icon")}`);
    if (!String(column.label ?? "").trim()) throw new Error(`${name}: \`headerIcon\` stands over the column's label, and this column has none`);
    if (markDrawable(column.logo)) throw new Error(`${name}: a header carries a player's mark (\`logo\`) or an icon (\`headerIcon\`), not both`);
    if (props.headerShape === "chevron") throw new Error(`${name}: a chevron header has no room over its labels for an icon; drop \`headerIcon\` or the chevrons`);
  }
  // `group`: the band above the header that names what a run of columns
  // measures ("Size", "Growth", "Specialization"); `unit`: the measure's unit
  // under the label, so the cells carry the number alone. Groups must be
  // contiguous - a band that reappears further along is two different things.
  const seenGroups = new Set();
  let runningGroup = null;
  for (const column of columns) {
    const group = column.group === undefined || column.group === null ? null : String(column.group);
    if (group !== runningGroup) {
      if (group && seenGroups.has(group)) throw new Error(`Table column group "${group}" is not contiguous`);
      if (group) seenGroups.add(group);
      runningGroup = group;
    }
  }
  const rows = props.rows.map((row) =>
    Array.isArray(row) ? { cells: row } : row,
  );
  const occupied = rows.map(() => Array(columns.length).fill(false));
  const cells = rows.map((row, r) => {
    if (!Array.isArray(row.cells) || row.cells.length !== columns.length)
      throw new Error(
        `Table row ${r + 1} must have exactly ${columns.length} cells, including null span continuations`,
      );
    if (!["plain", "accented", "total", "group"].includes(row.style ?? props.rowStyle ?? "plain"))
      throw new Error("Unknown table row style");
    const groupRow = (row.style ?? props.rowStyle) === "group";
    return row.cells.map((value, c) => {
      if (occupied[r][c]) {
        if (value !== null)
          throw new Error("Table row span collides with a populated cell; put null in the cells a rowSpan covers");
        return null;
      }
      if (value === null || value === undefined)
        throw new Error(
          "Missing table evidence must be explicit, not a blank cell",
        );
      const column = columns[c];
      // A group row is one label across a grey band; its other cells stay blank.
      const bandRow = groupRow || (row.style ?? props.rowStyle) === "total";
      const cell = {
        ...column,
        // A row's polarity reaches its trend cells: a cost row reads its
        // falling arrow as the good one, whatever the column says.
        ...(row.better !== undefined ? { better: row.better } : {}),
        ...(typeof value === "object" && !Array.isArray(value)
          ? value
          : { text: String(value), value }),
      };
      // A total row's filler is whitespace however it arrives: the composer's
      // verdict styling wraps the total row's " " in `{ text: " ", type:
      // "highlight" }`, which is still no evidence, not a cell missing its text.
      const emptyValue = (typeof value === "string" && !value.trim())
        || (bandRow && value && typeof value === "object" && !Array.isArray(value) && typeof value.text === "string" && !value.text.trim()
          && ["values", "items", "media", "value", "state", "score", "number"].every((key) => value[key] === undefined));
      // `{ blank: true }` is an explicit empty cell: the shorter side of a
      // compare, where a padded " " would read as a missing value.
      if ((emptyValue && (bandRow ? c > 0 : c === 0)) || (value && typeof value === "object" && value.blank === true)) { cell.blank = true; cell.type = "text"; }
      if (bandRow) cell.bold = true;
      // A cell naming a declared player is drawn as the player's mark, in the
      // kind it declares (page-types.mjs markPlayerCells): a logo, a place's
      // outline, a photograph. Before its file is on disk - an offline build, a
      // player with no article - it keeps the name as text rather than failing
      // the table; an outline is drawn from the geography data and is never missing.
      if (cell.type === "logo" && cell.player && !markDrawable(cell.media)) { cell.type = "text"; cell.text = cell.text ?? cell.player; delete cell.media; }
      // A wordmark already says the name: beside it the verdict keeps only its
      // other words ("Firm A leads" is the mark and "leads"), and a bare name
      // is the mark alone. An outline or a photograph says no name.
      if (cell.type === "logo" && cell.text && cell.player && cell.media?.dataUri && cell.media.mark !== "image" && cell.media?.width / cell.media?.height >= 2.5
          && String(cell.text).trim().toLowerCase().startsWith(String(cell.player).toLowerCase())) {
        const rest = String(cell.text).trim().slice(String(cell.player).length).trim();
        if (rest) cell.text = rest; else delete cell.text;
      }
      // The page's highlight reaches a cell as `highlight: [phrase]` (the
      // composer's highlight pass); a cell draws a phrase as `accent`, and
      // `highlight: true` is the older flag for the whole cell, so a phrase
      // moves to `accent` rather than be read as that flag's truthy cousin.
      if (cell.accent === undefined && (typeof cell.highlight === "string" || Array.isArray(cell.highlight))) { cell.accent = cell.highlight; delete cell.highlight; }
      if (!CELL_TYPES.includes(cell.type))
        throw new Error(`Unknown table cell type: ${cell.type}`);
      // A label is set on its side by its column (`vertical`), which is narrowed to hold it; a cell turned in a column
      // read across would run out of its box, and a figure or a mark in a vertical column has no side to be set on.
      if (cell.vertical && !column.vertical) throw new Error(`Table cell "${String(cell.text ?? "").slice(0, 40)}" is set \`vertical\` in a column read across; set \`vertical: true\` on its column`);
      if (column.vertical && !cell.blank && !["category", "text"].includes(cell.type)) throw new Error(`Table cell in vertical column ${c + 1} is a ${cell.type} cell; a vertical column holds row-group labels, as category or text cells`);
      if (column.vertical && (cell.sectionNumber !== undefined || cell.icon !== undefined)) throw new Error(`Table cell "${String(cell.text ?? "").slice(0, 40)}" is set on its side, where a numbered disc or an icon would stand across it; drop the \`sectionNumber\` or \`icon\`, or set the column across`);
      // `quote`: what someone said, in quotation marks, and `by` the voice under it - the market feedback a well-made
      // page sets a column of. `by` names who said a quote, so on any other cell it would be dropped unseen.
      if (cell.by !== undefined && cell.type !== "quote") throw new Error(`Table cell "${String(cell.text ?? "").slice(0, 40)}" names \`by\`, who said it, and is a ${cell.type ?? "text"} cell; set \`type: "quote"\` on the cell or its column`);
      if (cell.type === "quote" && !cell.blank) {
        const said = textWords(cell.text);
        if (said > QUOTE_CELL_WORDS) throw new Error(`Table quote "${String(cell.text).slice(0, 40)}..." runs to ${said} words; a cell holds a voice in a sentence or two (${QUOTE_CELL_WORDS} words at most) - cut it to the words that carry the point`);
        if (cell.by !== undefined && !(typeof cell.by === "string" && cell.by.trim())) throw new Error("A quote cell's `by` names who said it, as text");
      }
      if (!["left", "center", "right"].includes(cell.align ?? "left"))
        throw new Error("Unknown table alignment");
      if (cell.sectionNumber !== undefined) {
        if (cell.type !== "category")
          throw new Error(
            "Table section numbers belong only on category cells",
          );
        if (!Number.isInteger(cell.sectionNumber) || cell.sectionNumber < 1)
          throw new Error(
            "Table section numbers must be positive natural integers",
          );
      }
      const span = cell.rowSpan ?? 1;
      if (!Number.isInteger(span) || span < 1 || r + span > rows.length)
        throw new Error("Invalid table row span");
      if (span > 1 && cell.type !== "category")
        throw new Error("Only category cells may span rows");
      for (let k = r + 1; k < r + span; k++) occupied[k][c] = true;
      return { ...cell, row: r, column: c, rowSpan: span };
    });
  });
  pillColumnsOfOneKind(columns, cells);
  alignFigures(columns, rows, cells, props);
  const sectionNumbers = cells
    .flat()
    .filter(Boolean)
    .map((cell) => cell.sectionNumber)
    .filter((number) => number !== undefined);
  if (new Set(sectionNumbers).size !== sectionNumbers.length)
    throw new Error("Table section numbers must be unique");
  return { columns, rows, cells };
}

function resolveWidths(columns, props, width) {
  if (props.columnWidths) {
    if (
      props.columnWidths.length !== columns.length ||
      props.columnWidths.some((w) => !Number.isFinite(w) || w <= 0) ||
      Math.abs(sum(props.columnWidths) - 1) > 1e-6
    )
      throw new Error(
        "Table columnWidths must be positive fractions summing to one",
      );
    return props.columnWidths.map((w) => w * width);
  }
  // A `width` under one is a share of the table, as `columnWidths` are, when
  // other columns carry weights. The composer weights every column by the
  // measured width of its text (84 to 444), so an author's `width: 0.6` on a
  // logo column read as a weight against those would come out at one pixel.
  // Only beside such weights (a width of one or more) is a fraction a share;
  // fractions among themselves, or beside unweighted columns, divide in
  // proportion.
  const share = (c) => typeof c.width === "number" && c.width > 0 && c.width < 1;
  const shares = columns.some((c) => typeof c.width === "number" && c.width >= 1);
  const fixed = columns.map((c) =>
    typeof c.width === "object" ? c.width.px : shares && share(c) ? c.width * width : 0,
  );
  if (fixed.some((n) => !Number.isFinite(n) || n < 0) || sum(fixed) >= width)
    throw new Error(shares && columns.some(share)
      ? `Table column width fractions (${columns.filter(share).map((c) => c.width).join(", ")}) leave no width for the other columns; a width under one is a share of the table`
      : "Invalid fixed table column widths");
  const weights = columns.map((c, i) => (fixed[i] ? 0 : (c.width ?? 1)));
  if (weights.some((n) => !Number.isFinite(n) || n < 0))
    throw new Error("Table widths must be positive weights or {px}");
  const widths = columns.map(
    (c, i) => fixed[i] || ((width - sum(fixed)) * weights[i]) / sum(weights),
  );
  return widths;
}

// After widening (widenForWords), a column still under its minimum means the
// table as a whole is too narrow for its columns.
function assertMinimumWidths(columns, widths) {
  const narrow = widths.findIndex((w, i) => w < (columns[i].minWidth ?? v("space.6")) - 0.01);
  if (narrow >= 0)
    throw new Error(`Table column ${JSON.stringify(columns[narrow].label ?? narrow)} is narrower than its minimum width (${Math.round(widths[narrow])}px); widen the table, drop a column, or give this column a larger width`);
  return widths;
}

function scaleFor(cell, props, used) {
  const scale = props.scales?.[cell.scale];
  if (!scale)
    throw new Error(`Table ${cell.type} requires a declared scale ID`);
  if (scale.type !== cell.type)
    throw new Error("Table cell and scale encodings disagree");
  requireText(scale.label, "scale label");
  if (cell.type === "binary") {
    requireText(scale.test, "binary confirmation test");
    if (
      !scale.states ||
      !["yes", "no", "missing"].every(
        (k) => typeof scale.states[k] === "string" && scale.states[k].trim(),
      )
    )
      throw new Error("Binary scale requires yes, no and missing labels");
    if (!Object.hasOwn(scale.states, cell.value))
      throw new Error("Unknown binary state");
    if (
      !["none", "state"].includes(
        cell.labelDisplay ?? scale.labelDisplay ?? "none",
      )
    )
      throw new Error("Binary labelDisplay must be none or state");
  } else if (cell.type === "harvey" || cell.type === "heatmap") {
    const { min, max, anchors } = scale;
    if (
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      max <= min ||
      !anchors ||
      !anchors[min] ||
      !anchors[max]
    )
      throw new Error(
        "Table rating scale requires integer bounds and named endpoint anchors",
      );
    if (
      cell.type === "harvey" &&
      (min !== 0 ||
        max !== 4 ||
        Array.from({ length: 5 }, (_, i) => i).some((i) => !anchors[i]))
    )
      throw new Error(
        "Harvey balls require five named ordinal anchors from 0 to 4",
      );
    if (
      cell.value !== "missing" &&
      cell.value !== "na" &&
      (!Number.isInteger(cell.value) || cell.value < min || cell.value > max)
    )
      throw new Error("Table score is outside its declared domain");
    if (
      cell.type === "heatmap" &&
      !["theme-sequential", "red-white", "red-white-green"].includes(
        scale.palette ?? "theme-sequential",
      )
    )
      throw new Error("Unknown heatmap palette");
    if (
      scale.palette === "red-white-green" &&
      (scale.midpoint !== (min + max) / 2 || !anchors[scale.midpoint])
    )
      throw new Error("Diverging heatmap requires a named neutral midpoint");
    if (cell.type === "heatmap" && scale.ramp !== undefined && (typeof scale.ramp?.low !== "string" || !scale.ramp.low.trim() || typeof scale.ramp?.high !== "string" || !scale.ramp.high.trim()))
      throw new Error("A heat ramp names its lowest and highest figures in their units (`ramp: { low, high }`)");
  } else if (cell.type === "bars") {
    if (
      !Number.isFinite(scale.min) ||
      !Number.isFinite(scale.max) ||
      scale.max <= scale.min ||
      scale.min > 0 || scale.max < 0 ||
      !Array.isArray(scale.series) ||
      !scale.series.length ||
      scale.series.length > 6
    )
      throw new Error(
        "Bar cells require a shared finite domain containing zero and 1 to 6 named series",
      );
    requireText(scale.unit, "bar unit");
    if (cell.markFocus !== undefined && typeof cell.markFocus !== "boolean")
      throw new Error("Bar markFocus must be boolean");
    if (cell.markFocus && scale.series.length !== 1)
      throw new Error("Bar markFocus requires one series; preserve multi-series identity with a local annotation");
    // A bound or a range is one figure written as more than a point
    // (compose-tables.mjs quantity): a range's `low` is its bottom end, on the scale.
    if (cell.bound !== undefined && (!BAR_BOUNDS.includes(cell.bound) || scale.series.length !== 1))
      throw new Error(`Bar bound must be one of ${BAR_BOUNDS.join(", ")}, on a single-series bar`);
    if (cell.bound === "range" && (!Number.isFinite(cell.low) || cell.low < scale.min || !(cell.low < cell.values?.[0])))
      throw new Error("A range bar needs a low end on its scale, below its high end");
    if (
      !Array.isArray(cell.values) ||
      cell.values.length !== scale.series.length ||
      cell.values.some((n) => !Number.isFinite(n) || n < scale.min || n > scale.max)
    )
      throw new Error(
        "Bar values must match the series and remain within the shared domain",
      );
    scale.series.forEach((s) => requireText(s, "bar series"));
  }
  used.set(cell.scale, scale);
  return scale;
}

const missing = (value) =>
  value === "missing" ? "Not available" : value === "na" ? "N/A" : null;
function heatFill(scale, value) {
  if (missing(value)) return t("color.surfaceMuted");
  const fraction = (value - scale.min) / (scale.max - scale.min);
  return t(
    `color.heat.${scale.palette ?? "theme-sequential"}.${Math.round(fraction * 10)}`,
  );
}
const foreground = onFill;
// A group row is a subheading, not a band: drawn in the zebra's grey it read
// as one more striped row, so it is a bold label on a heavier rule instead.
const rowBand = (style) =>
  style === "accented" ? t("color.accentTint") : style === "total" ? reversedFill(primary) : null;
const categorySurface = (cell, props) =>
  cell.surface ?? (props.treatment === "dimensions" || props.variant === "plain" ? "plain" : "primary");

// A player's mark set on a line of text - a column header, a verdict cell:
// one line tall, and no wider than `most`.
// A column's header icon, the glyph alone: a sixth over a numbered disc, smaller than a card's ringed icon as a table's
// header is smaller than a card's title (28px at executive density).
const headerIconSize = () => Math.round((markerSize() * 7) / 6);
const headerMark = (media, lineHeight, most) =>
  logoFrame({ x: 0, y: 0, width: Math.min(most, lineHeight * 4), height: lineHeight }, media.width, media.height, { area: lineHeight * lineHeight * 2.4 });
// Any mark set on a line of text, with the `slot` its words start after: a
// logo as headerMark sets it, its slot its own width; a flag at the line's
// height at its own proportions, centred in a 2:3 slot every flag shares, so
// the names in a column of flags start level; and a mark whose file is still
// to come as the slot it keeps, a flag's 2:3 or a wordmark's 1:2.
const lineMark = (media, lineHeight, most) => {
  if (isFlag(media)) {
    const slot = Math.min(most, lineHeight * FLAG_ASPECT);
    const frame = markDrawable(media) ? flagFrame({ x: 0, y: 0, width: slot, height: lineHeight }, media.width, media.height) : { x: 0, y: 0, width: slot, height: lineHeight };
    return { ...frame, slot };
  }
  const frame = markDrawable(media) ? headerMark(media, lineHeight, most) : { x: 0, y: 0, width: Math.min(most, lineHeight * 2), height: lineHeight };
  return { ...frame, x: 0, slot: frame.width };
};
// Whether a column header carries a mark: one drawn, or a flag still to come, which keeps its slot as a cell's does. A
// player's logo still to come leaves the header to its name.
const headerCarriesMark = (column) => markDrawable(column.logo) || (isFlag(column.logo) && Boolean(String(column.logo.alt ?? "").trim()));

function contentLayout(cell, width, props, used) {
  const dense = props.density === "dense",
    compact = props.density === "compact" || dense;
  const padding = v(dense ? "space.1" : compact ? "space.2" : "space.3"),
    gap = v(compact ? "space.1" : "space.2");
  const marker =
    cell.type === "binary" || dense ? v("icon.small") : v("icon.medium");
  const inner = width - padding * 2;
  if (inner <= 0) throw new Error("Table cell is too narrow for padding; widen the column or use compact density");
  if (["binary", "harvey", "heatmap", "bars"].includes(cell.type))
    cell.scaleRecord = scaleFor(cell, props, used);
  if (cell.vertical && !cell.blank) return verticalLayout(cell, inner, { padding, size: dense ? "type.label" : compact ? "type.compact" : "type.body" });
  const fixed = fixedCellLayout(cell, { props, padding, gap, marker, inner });
  if (fixed) return fixed;
  if (!["body", "compact", "dense"].includes(props.density ?? "body"))
    throw new Error("Unknown table density");
  let texts,
    offset = 0,
    bold = Boolean(cell.bold),
    size = dense ? "type.label" : compact ? "type.compact" : "type.body";
  if (cell.blank) return { padding, offset: 0, blocks: [], bold, size, marker, numberMarker: 0, numberWidth: 0, blockHeight: 0, height: 0 };
  const marked = markCellLayout(cell, { padding, gap, marker, inner, bold, size });
  if (marked) return marked;
  ({ texts, offset, bold } = cellTexts(cell, { gap, marker, bold }));
  // A numbered section marker sits at the left of its category cell, on the
  // label's centre line, whatever the surface; the label starts after it.
  // A row label carries a numbered disc, an icon, or both: a well-made matrix
  // numbers its rows and gives each one its own mark, and the label starts after
  // whatever is there.
  // A text cell may lead with an icon too, not only a category cell: `{ text,
  // icon }` in an ordinary row label is the icon-led row a well-made table
  // uses for drivers, channels or trends.
  const leadsWithIcon = ICON_LED_CELLS.has(cell.type) && Boolean(cell.icon);
  const inlineSectionMarker = cell.sectionNumber !== undefined || leadsWithIcon;
  const iconInline = leadsWithIcon;
  if (inlineSectionMarker) {
    const disc = cell.sectionNumber !== undefined ? v("icon.medium") + gap : 0;
    const glyph = iconInline ? Math.round(v("icon.medium") * 1.5) + gap : 0;
    offset = disc + glyph;
  }
  const blocks = texts.map((s) => measureRuns(s, cell.accent, inner - offset, bold, size));
  // A bullets cell may open with a bold lead line: the finding, then the
  // evidence under it. A well-made matrix page sets every cell this way.
  const leadText = cell.type === "bullets" && typeof cell.lead === "string" && cell.lead.trim() ? cell.lead.trim() : null;
  const lead = leadText ? measureRuns(leadText, cell.accent, inner, true, size) : null;
  // `sub`: the qualifier under a measure, in the small type - "10,156" over
  // "+18% since 2014". Blocks without another column, which is how a reference
  // measure column carries two readings in one width.
  const subText = typeof cell.sub === "string" && cell.sub.trim() ? cell.sub.trim() : null;
  const sub = subText ? measure(subText, inner - offset, false, "type.label") : null;
  // A quote's voice, bold at the right under its words, as a well-made page signs each one.
  const by = cell.type === "quote" && typeof cell.by === "string" && cell.by.trim() ? measure(cell.by.trim(), inner, true, "type.label") : null;
  // `accent`: the phrase inside the cell that reads in the house colour.
  // (`highlight: true` is the older flag that marks a whole cell.)
  if (cell.accent !== undefined && cell.accent !== null) {
    const phrases = Array.isArray(cell.accent) ? cell.accent : [cell.accent];
    // In any case, as accentRuns matches it.
    const everything = [leadText, ...texts].filter(Boolean).join("\u0000").toLowerCase();
    for (const phrase of phrases) {
      if (!everything.includes(String(phrase).toLowerCase())) throw new Error(`Table cell accent "${phrase}" does not occur in the cell`);
    }
  }
  // Under a bubble the qualifier clears the pill, not the figure: the row is taller by the pill's own padding and the gap
  // the qualifier is set off by (bubbleUnder), so the pill keeps its one-line height with the line beneath it.
  const underBubble = sub && cell.type === "highlight" && cell.surface === "bubble" ? 2 * BUBBLE_PAD_Y() + bubbleUnder({ sub }) - sub.height : 0;
  const blockHeight = (blocks.length
    ? sum(blocks.map((b) => b.height)) + (blocks.length - 1) * gap
    : 0) + (lead ? lead.height + gap : 0) + (sub ? sub.height : 0) + underBubble + (by ? v("space.1") + by.height : 0);
  const numberMarker =
    cell.type === "number" && cell.numberDisplay !== "plain"
      ? Math.max(
          marker,
          cell.numberDisplay === "circle" ? blocks[0].width + 2 * gap : 0,
          blocks[0].height + 2 * v("space.1"),
        )
      : 0;
  const numberWidth =
    cell.numberDisplay === "oval"
      ? Math.max(numberMarker * 2.2, blocks[0].width + 2 * gap)
      : numberMarker;
  if (numberWidth > inner)
    throw new Error(
      "Table number bubble does not fit its column; widen the column or use numberDisplay: plain",
    );
  return {
    padding,
    offset,
    blocks,
    lead,
    sub,
    by,
    bold,
    size,
    marker,
    numberMarker,
    numberWidth,
    numberDisplay: cell.numberDisplay,
    inlineSectionMarker,
    blockHeight,
    height: Math.max(
      inlineSectionMarker ? v("icon.medium") : 0,
      ["binary", "harvey"].includes(cell.type) ? marker : 0,
      numberMarker,
      blockHeight,
    ),
  };
}

/**
 * A label set on its side: laid out on one line along its rows, its `height`
 * the run it needs down them (which a span then holds, measureRows); on two
 * lines - `run` the narrower measure - when the column holds two and its rows
 * are short of one. `lines` says how many the column's width holds.
 */
function verticalLayout(cell, inner, { padding, size, run = null }) {
  const bold = cell.type === "category" || Boolean(cell.bold);
  const text = requireText(cell.text, "cell");
  const block = measure(text, run ?? 100000, bold, size);
  return { padding, offset: 0, blocks: [block], bold, size, marker: 0, numberMarker: 0, numberWidth: 0, vertical: true,
    lines: Math.max(1, Math.floor((inner + 0.5) / block.lineHeight)), blockHeight: block.width, height: Math.ceil(block.width) };
}

/** A cell whose height is its picture's or its mark's, not its text's: a logo, a photo, an implication disc, in-cell bars. Undefined for any other cell. */
function fixedCellLayout(cell, { props, padding, gap, marker, inner }) {
  if (cell.type === "logo" && !markDrawable(cell.media) && !String(cell.media?.alt ?? "").trim())
    throw new Error("A logo cell needs its mark: a file, a country's `flag`, or `{ alt }` naming the logo still to come");
  if (cell.type === "logo" && cell.text) {
    // A verdict naming its player, or a row led by its country: the mark at
    // the height of a line of body type, the cell's words beside it ("Firm A
    // leads", a flag and "France").
    const media = cell.media;
    if (markDrawable(media)) mediaNode({ id: "logo-measure", frame: { x: 0, y: 0, width: inner, height: 20 }, props: media, role: "table-logo" });
    const lineHeight = measure("M", inner, false, bodySize(props)).lineHeight;
    const mark = lineMark(media, lineHeight, inner / 2);
    const label = measure(cell.text, Math.max(1, inner - mark.slot - gap), cell.bold, bodySize(props));
    return { height: Math.max(lineHeight, label.height), padding, mark, blocks: [label] };
  }
  if (cell.type === "logo" && isFlag(cell.media)) {
    // A flag alone in its cell: the flag's height, which every flag in the column shares, at its own proportions.
    const height = Math.max(FLAG_CELL_HEIGHT, measure("M", inner, false, bodySize(props)).lineHeight);
    const media = cell.media, drawable = markDrawable(media);
    if (drawable) mediaNode({ id: "logo-measure", frame: { x: 0, y: 0, width: inner, height }, props: media, role: "table-logo" });
    const logo = flagFrame({ x: 0, y: 0, width: inner, height }, drawable ? media.width : FLAG_ASPECT, drawable ? media.height : 1, { most: FLAG_CELL_HEIGHT });
    if (logo.height < LOGO_MIN_HEIGHT) throw new Error(`Logo column is too narrow for ${media.alt} at a legible size (${Math.round(logo.height)}px tall); widen the column`);
    return { height, padding, logo };
  }
  if (cell.type === "logo") {
    const height = Math.max(LOGO_CELL_HEIGHT, measure("M", inner, false, bodySize(props)).lineHeight);
    const media = cell.media, drawable = markDrawable(media);
    // mediaNode validates the embedded bitmap; logoFrame sizes it. A logo
    // still to come keeps a wordmark's slot, as a chart category's does.
    if (drawable) mediaNode({id:"logo-measure", frame:{x:0,y:0,width:inner,height}, props:media, role:"table-logo"});
    const logo = logoFrame({ x: 0, y: 0, width: inner, height }, drawable ? media.width : 2, drawable ? media.height : 1, { area: LOGO_AREA });
    if (logo.height < LOGO_MIN_HEIGHT) throw new Error(`Logo column is too narrow for ${media.alt || "a logo"} at a legible size (${Math.round(logo.height)}px tall); widen the column`);
    return {height, padding, logo};
  }
  if (cell.type === "photo") {
    // A photograph leading a row: component and category tables often
    // set a thumbnail of the thing the row describes, cropped to the column.
    // A logo cell is held to one body line so marks share a height; a photo at
    // that height is a sliver nobody can read, so it takes its own.
    if (!cell.media) throw new Error("A photo cell needs an image, or `{ alt }` naming the one still to come");
    // A photo the author has yet to supply is planned as `{ alt }`: the cell
    // draws its frame with the line naming what goes there, as a page picture
    // does, and UNSOURCED_PICTURE holds the deck until the file arrives.
    if (!cell.media.dataUri) {
      if (!String(cell.media.alt ?? "").trim()) throw new Error("A photo cell with no file needs `alt` saying what the photo will show");
      return { height: PHOTO_CELL_HEIGHT, padding, blocks: [measure(cell.media.alt, inner - 8, false, "type.label")] };
    }
    return { height: isPortrait(cell.media) ? PORTRAIT_PHOTO_HEIGHT : PHOTO_CELL_HEIGHT, padding };
  }
  if (cell.type === "implication") {
    if (cell.relation !== "implies")
      throw new Error("Arrow cells require relation: implies");
    if (inner < marker)
      throw new Error(
        "Implication column must reserve the compact disc and cell padding",
      );
    return { height: marker, padding };
  }
  if (cell.type === "bars") {
    // `labels` keeps what the author wrote. The house rounding reads 14.8 as
    // 15, which is right for a figure the runtime derived and wrong for one
    // the author typed - a page cannot say 14.8 in its takeaway and 15 in
    // the table it is drawn from.
    const labels = cell.values.map((n, i) => cell.labels?.[i] ?? formatValue(n, { ...cell.scaleRecord, values: cell.scaleValues ?? cell.values }));
    const size = bodySize(props);
    const labelWidth = Math.max(
      ...[...labels, ...(cell.scaleRecord.labelTexts || [])].map((s) => measure(s, inner, true, size).width),
      v("space.6"),
    );
    const rowHeight = Math.max(
      v("space.4"),
      ...labels.map((s) => measure(s, inner, true, size).height),
    );
    if (inner - labelWidth - gap < v("space.6"))
      throw new Error("Bar cell leaves no usable plot width; widen the column or shorten its value labels");
    return {
      height: cell.values.length * rowHeight + (cell.values.length - 1) * gap,
      padding,
      labelWidth,
      rowHeight,
      size,
    };
  }
}

/** A cell drawn as a mark with at most a label: a status or tag pill, lights, a progress bar, a trend ring, a dot or check. Undefined for any other cell. */
function markCellLayout(cell, { padding, gap, marker, inner, bold, size }) {
  const pillState = pillOf(cell);
  if (pillState) {
    const label = measure(pillState.label, inner, true, "type.label");
    const pillWidth = label.width + 2 * v("space.3"), pillHeight = label.height + 2 * v("space.1");
    if (pillWidth > inner) throw new Error(`Table ${cell.type === "tag" ? "tag" : "status"} pill does not fit its column; widen the column`);
    return { padding, offset: 0, blocks: [label], bold: true, size: "type.label", marker, numberMarker: 0, numberWidth: 0, blockHeight: label.height, pill: { width: pillWidth, height: pillHeight, color: t(pillState.color) }, height: pillHeight };
  }
  if (cell.type === "lights") {
    if (!LIGHT_STATES[cell.value]) throw new Error("Table lights cells take green, amber or red");
    const dot = v("icon.small");
    if (inner < 3 * dot + 2 * gap) throw new Error("Table lights cell is too narrow for three lamps; widen the column");
    return { padding, offset: 0, blocks: [], bold, size, marker, numberMarker: 0, numberWidth: 0, blockHeight: 0, lights: { dot, gap }, height: dot };
  }
  if (cell.type === "progress") {
    const value = Number(cell.value);
    if (!(value >= 0 && value <= 100)) throw new Error("Table progress cells take a percentage from 0 to 100");
    const label = measure(cell.text || `${Math.round(value)}%`, inner, true, "type.label");
    const labelWidth = Math.max(label.width, v("space.6"));
    if (inner - labelWidth - gap < v("space.6")) throw new Error("Table progress cell leaves no bar width; widen the column");
    return { padding, offset: 0, blocks: [label], bold: true, size: "type.label", marker, numberMarker: 0, numberWidth: 0, blockHeight: label.height, progress: { value, labelWidth, barHeight: v("space.2") }, height: Math.max(label.height, v("space.2")) };
  }
  if (cell.type === "sparkline") {
    const values = Array.isArray(cell.values) ? cell.values.map(Number) : [];
    if (values.length < 3 || values.length > SPARK.points || values.some((value) => !Number.isFinite(value))) throw new Error(`Table sparkline cells take three to ${SPARK.points} numbers in \`values\`, in order`);
    const label = measure(cell.text ?? String(cell.values.at(-1)), inner, true, "type.label");
    if (inner - label.width - gap < SPARK.width) throw new Error("Table sparkline cell leaves no room for its line; widen the column");
    return { padding, offset: 0, blocks: [label], bold: true, size: "type.label", marker, numberMarker: 0, numberWidth: 0, blockHeight: label.height, spark: { values, labelWidth: label.width }, height: Math.max(label.height, SPARK.height) };
  }
  if (cell.type === "trend") {
    const key = { up: "up", positive: "up", strong: "up", improving: "up", flat: "flat", neutral: "flat", moderate: "flat", stable: "flat", down: "down", negative: "down", weak: "down", declining: "down" }[String(cell.value).toLowerCase()];
    if (!key) throw new Error(`Table trend cells take up, flat or down (got ${cell.value})`);
    const size = v("icon.small") + v("space.2");
    if (inner < size) throw new Error("Table trend cell is too narrow for its mark; widen the column");
    return { padding, offset: 0, blocks: [], bold, size: "type.label", marker, numberMarker: 0, numberWidth: 0, blockHeight: 0, trend: { size, key, better: cell.better ?? "up", color: trendColor(key, cell.better ?? "up") }, height: size };
  }
  if (cell.type === "dot" || cell.type === "check") {
    const size = v("icon.small") + (cell.type === "check" ? v("space.2") : 0);
    if (inner < size) throw new Error("Table mark cell is too narrow for its mark; widen the column");
    return { padding, offset: 0, blocks: [], bold, size: "type.label", marker, numberMarker: 0, numberWidth: 0, blockHeight: 0, mark: { size, on: cell.value === true || cell.value === "yes" || cell.value === "done" }, height: size };
  }
}

/** The text a cell sets, by type, and how far it starts after its mark; a binary, number or bullets cell settles its display too. */
function cellTexts(cell, { gap, marker, bold }) {
  let texts, offset = 0;
  if (cell.type === "binary") {
    cell.labelDisplay =
      cell.labelDisplay ?? cell.scaleRecord.labelDisplay ?? "none";
    texts =
      cell.labelDisplay === "state"
        ? [cell.scaleRecord.states[cell.value]]
        : [];
    offset = texts.length ? marker + gap : 0;
  } else if (cell.type === "harvey") {
    // The word the scale gives that value, not "3/4". The fraction reads as a
    // score out of four, which is not what a rating on a named scale means, and
    // it says the same thing the disc already says - so the column would carry
    // a number nobody asked for beside a picture of the same number. Plain
    // words without the disc are the right call against "3/4" and the wrong
    // one against a scale you can scan.
    const anchor = cell.scaleRecord?.anchors?.[cell.value];
    texts = [missing(cell.value) ?? anchor ?? `${cell.value}/4`];
    offset = missing(cell.value) ? 0 : marker + gap;
  } else if (cell.type === "heatmap") {
    // A heat cell over a column of figures keeps the figure its author wrote;
    // the fill is its step on the scale.
    texts = [missing(cell.value) ?? (typeof cell.figure === "string" && cell.figure.trim() ? cell.figure : String(cell.value))];
  } else if (cell.type === "number") {
    const value = cell.value ?? cell.text;
    if (
      !(
        Number.isFinite(value) ||
        (typeof value === "string" && value.trim() && /\d/.test(value))
      )
    )
      throw new Error(
        "Table number cells require a finite number or formatted numeric text",
      );
    cell.numberDisplay = cell.numberDisplay ?? "circle";
    if (!["circle", "oval", "plain"].includes(cell.numberDisplay))
      throw new Error("Table numberDisplay must be circle, oval or plain");
    texts = [String(value)];
    bold = true;
  } else if (cell.type === "bullets") {
    if (!Array.isArray(cell.items) || !cell.items.length)
      throw new Error("Table bullets require items");
    texts = cell.items.map((s) => requireText(s, "bullet"));
    offset = v("space.4");
  } else if (cell.type === "quote") {
    texts = [quoted(requireText(cell.text, "quote"))];
  } else if (cell.type === "category" && cell.sectionNumber !== undefined && !String(cell.text ?? "").trim()) {
    texts = []; // a bare numbered disc, as in a "#" column
  } else {
    texts = [requireText(cell.text, "cell")];
    bold = cell.type === "category" || bold;
  }
  return { texts, offset, bold };
}

// A key names the missing and not-applicable states only where a cell on its
// scale is one: under a table with none it defines marks nobody can find.
function legendText(scale, absent = false) {
  if (scale.type === "binary")
    return `${scale.label}: ${scale.test}. ${scale.states.yes}; ${scale.states.no}; ${scale.states.missing}.`;
  if (scale.type === "bars")
    return `${scale.label} (${scale.unit}, common scale ${scale.min} to ${scale.max})`;
  return `${scale.label}: ${Object.entries(scale.anchors)
    .map(([n, label]) => `${n} = ${label}`)
    .join("; ")}.${absent ? " Missing = Not available; N/A = not applicable." : ""}`;
}

// A heat scale over figures (`ramp`, which the composer sets when every cell
// prints the figure its shade stands for) is keyed as a ramp from the lowest
// figure to the highest in the figures' own units - "10.4%" to "25.6%" - with
// no line of text: swatches numbered one to five under "1 = 10.4; 5 = 25.6"
// read as a second scale the table does not have.
// Under a table of two ramps or more, each opens with the columns it keys - "Research, Memo (of 15)" - or the reader
// cannot tell which shades which: a heatmap with a domain a column drew a bare "0 to 15" and "0 to 25" one under the other.
function rampName(scale) {
  const columns = scale.ramp.columns ?? [scale.label];
  const tails = new Set(columns.map((label) => String(label).match(/\s*\([^()]*\)\s*$/)?.[0].trim() ?? ""));
  const tail = tails.size === 1 ? [...tails][0] : "";
  return `${columns.map((label) => (tail ? String(label).slice(0, String(label).lastIndexOf(tail)).trim() : label)).join(", ")}${tail ? ` ${tail}` : ""}`;
}

function layoutRamp(id, scale, width, size, gap, named = false) {
  const name = named ? measure(`${rampName(scale)}:`, Math.max(1, width / 2), false, size) : null;
  const low = measure(scale.ramp.low, width, true, size), high = measure(scale.ramp.high, width, true, size);
  // The shades take what the name and two figures leave, up to a column's width
  // each and down to an icon's, as the numbered key's swatches did.
  const count = scale.max - scale.min + 1, slot = Math.min(v("space.6"), (width - (name ? name.width + gap : 0) - low.width - high.width - 4 * gap) / count);
  if (slot < v("icon.medium"))
    throw new Error(`The heat key (${scale.ramp.low} to ${scale.ramp.high}) does not fit under its table; widen the table or set \`legend: false\` - every cell prints its figure`);
  return { id, scale, ramp: { name, low, high, slot, count }, entries: [], height: Math.max(v("icon.medium"), name?.height ?? 0, low.height, high.height) + gap };
}

function layoutLegend(id, scale, width, size, gap, absent = false, named = false) {
  if (scale.type === "heatmap" && scale.ramp && !absent) return layoutRamp(id, scale, width, size, gap, named);
  const text = legendText(scale, absent),
    layout = measure(text, width, false, size);
  const entries = [];
  let extraHeight = scale.type === "heatmap" ? v("icon.medium") + gap : 0;
  // A bar column of one series is named by its own column header, so a swatch
  // row under the table repeats the heading and says nothing. Two or more
  // series share a cell and do need the key.
  if (scale.type === "bars" && scale.series.length > 1) {
    const swatch = v("space.3");
    let x = 0,
      y = 0,
      rowHeight = 0;
    for (const [index, name] of scale.series.entries()) {
      const label = measure(name, width - swatch - gap - 1, false, size);
      const entryWidth = swatch + gap + label.width + 1;
      if (x && x + entryWidth > width) {
        y += rowHeight + gap;
        x = 0;
        rowHeight = 0;
      }
      entries.push({ index, label, x, y, swatch });
      rowHeight = Math.max(rowHeight, v("icon.medium"), label.height);
      x += entryWidth + v("space.5");
    }
    extraHeight = y + rowHeight + gap;
  }
  return {
    id,
    scale,
    text,
    layout,
    entries,
    height: layout.height + gap + extraHeight,
  };
}

/**
 * Widen any column narrower than the longest word it must print.
 *
 * Text wraps at spaces, so a column narrower than one of its words cannot
 * print it: "Performance" as a group band over a single narrow score column,
 * or "Score" in a column weighted to 40px, fails the table with "Unbreakable
 * text exceeds its width". A designer gives such a column the width of its
 * longest word and takes it from the columns with room to spare, in
 * proportion to that room. When the table as a whole is too narrow for its
 * words the widths are left as they are and the measurement fails, naming the
 * word.
 */
// The inner width a drawn cell cannot go below (the same sums `contentLayout`
// refuses on), or 0 for a cell of words.
function minimumDrawnWidth(cell, props = {}) {
  const gap = v(props.density === "compact" || props.density === "dense" ? "space.1" : "space.2");
  if (cell.type === "rag" || cell.type === "tag") {
    // A cell the layout will refuse (an unknown state, a tag with no word) reserves nothing here; the layout says why.
    const label = cell.type === "rag" ? cell.text || RAG_STATES[cell.value]?.label : String(cell.text ?? "").trim();
    return label ? Math.ceil(measure(label, 100000, true, "type.label").width + 2 * v("space.3")) : 0;
  }
  if (cell.type === "lights") return 3 * v("icon.small") + 2 * gap;
  if (cell.type === "progress") {
    const value = Number(cell.value);
    const label = measure(cell.text || `${Math.round(Number.isFinite(value) ? value : 0)}%`, 100000, true, "type.label").width;
    return Math.ceil(Math.max(label, v("space.6")) + gap + v("space.6"));
  }
  if (cell.type === "trend") return v("icon.small") + v("space.2");
  if (cell.type === "sparkline") return Math.ceil(measure(cell.text ?? String((cell.values || []).at(-1) ?? ""), 100000, true, "type.label").width + gap + SPARK.width);
  if (cell.type === "dot" || cell.type === "check") return v("icon.small") + (cell.type === "check" ? v("space.2") : 0);
  // A Harvey ball prints its scale's word beside the disc ("High"): the disc, the gap and the word's longest piece. Weighted
  // by its header alone, a "How sure" column at two thirds of the page left "High" 13px.
  if (cell.type === "harvey" && Number.isInteger(cell.value)) {
    const word = props.scales?.[cell.scale]?.anchors?.[cell.value];
    if (typeof word !== "string" || !word.trim()) return 0;
    const dense = props.density === "dense";
    const longest = Math.max(0, ...word.split(/\s+/).filter(Boolean).map((piece) => measure(piece, 100000, false, bodySize(props)).width));
    return Math.ceil(v(dense ? "icon.small" : "icon.medium") + gap + longest);
  }
  // A verdict with its player's mark, or a flag before its country: the mark (or the slot it keeps), the gap and the longest word.
  if (cell.type === "logo" && cell.text && (cell.media?.width || String(cell.media?.alt ?? "").trim())) {
    const lineHeight = measure("M", 1000, false, bodySize(props)).lineHeight;
    const words = String(cell.text).split(/\s+/).filter(Boolean).map((word) => measure(word, 100000, cell.bold, bodySize(props)).width);
    return Math.ceil(lineMark(cell.media, lineHeight, lineHeight * 4).slot + v("space.2") + Math.max(0, ...words));
  }
  return 0;
}

function widenForWords(model, widths, props, { padding, textSize, chevronInset }) {
  const longest = (text, bold, size) => Math.max(0, ...String(text ?? "").split(/\s+/).filter(Boolean).map((word) => measure(word, 100000, bold, size).width));
  const need = model.columns.map((column, c) => {
    let word = Math.max(longest(column.label, true, textSize) + 2 * chevronInset + (headerCarriesMark(column) ? lineMark(column.logo, measure("M", 1000, true, textSize).lineHeight, 1000).width + v("space.2") : 0), longest(column.unit, false, "type.label"));
    // A group band over this column alone must fit its label in this column.
    const group = column.group === undefined || column.group === null ? null : String(column.group);
    if (group && model.columns[c - 1]?.group !== column.group && model.columns[c + 1]?.group !== column.group) word = Math.max(word, longest(group, true, textSize));
    // A header icon is a word the column cannot break.
    if (column.headerIcon !== undefined) word = Math.max(word, headerIconSize());
    for (const row of model.cells) {
      const cell = row[c];
      if (!cell || cell.blank) continue;
      // A drawn cell has a width below which it does not exist: a status pill
      // is its label plus its own padding, three lamps are three lamps. Its
      // measured width is reserved before the rest is shared, like the longest
      // word, so a status column beside long sentence columns never comes out
      // narrower than "At risk" in a pill.
      const drawn = minimumDrawnWidth(cell, props);
      if (drawn) { word = Math.max(word, drawn); continue; }
      // A heat cell prints the figure its shade stands for, and that figure
      // breaks no more than a text cell's does.
      if (cell.type === "heatmap" && typeof cell.figure === "string") { word = Math.max(word, longest(cell.figure, false, bodySize(props))); continue; }
      if (!["text", "category", "highlight", "number"].includes(cell.type ?? "text")) continue;
      word = Math.max(word, longest(cell.text, cell.bold || cell.type === "category", bodySize(props)));
    }
    return Math.max(column.minWidth ?? v("space.6"), Math.ceil(word) + 2 * padding + 2);
  });
  // A width the author fixed in pixels is theirs: it neither widens nor gives up room.
  const fixed = model.columns.map((column) => typeof column.width === "object" && column.width !== null);
  const deficit = widths.reduce((total, width, c) => total + (fixed[c] ? 0 : Math.max(0, need[c] - width)), 0);
  if (deficit <= 0) return widths;
  const slack = widths.map((width, c) => fixed[c] ? 0 : Math.max(0, width - need[c]));
  const room = sum(slack);
  if (room < deficit) return widths;
  return widths.map((width, c) => fixed[c] ? width : width < need[c] ? need[c] : width - (slack[c] / room) * deficit);
}

/**
 * `props` with every bar column the composer inferred given the treatment that
 * needs no width, where its bars do not fit - too narrow a panel, or columns
 * beside it wrapping past the frame. Every figure stays as its author wrote it,
 * and the table is never left plain while an honest treatment exists:
 *
 *   - Heat, when every figure in the column is a point (or an approximation of
 *     one): each cell shaded at its step of the column's range, with no key -
 *     every cell prints its figure (measureTable omits a heat key on those
 *     terms), and the panel that could not hold the bars has no row to spare.
 *   - The row the page's title ranks (`fallbackRow`, compose-tables.mjs: "cheapest"
 *     over a column whose least figure is one row's), tinted as an accented
 *     row, when a figure is a bound or a range: one shade cannot state "500+"
 *     or "$4,500-5,600", but the row the argument turns on can still be found.
 *   - Otherwise the figures alone.
 */
export function withoutInferredBars(props) {
  const at = (props.columns || []).flatMap((c, i) => (c?.inferred === true && c.type === "bars" ? [i] : []));
  const cellsOf = (row) => (Array.isArray(row) ? row : row.cells || []);
  const columns = [...props.columns];
  let rows = props.rows.map((row) => (Array.isArray(row) ? [...row] : { ...row, cells: [...(row.cells || [])] }));
  const scales = { ...(props.scales || {}) };
  for (const i of at) {
    const bars = rows.map((row) => cellsOf(row)[i]).filter((cell) => cell?.type === "bars");
    const values = bars.map((cell) => cell.values[0]), lo = Math.min(...values), hi = Math.max(...values);
    const heat = bars.length >= 2 && hi > lo && bars.every((cell) => !cell.bound || cell.bound === "approx");
    const id = `${bars[0]?.scale ?? i}-heat`;
    if (heat) scales[id] = { type: "heatmap", label: String(columns[i].label ?? ""), min: 1, max: 5, legend: false, palette: "theme-sequential",
      anchors: { 1: String(bars[values.indexOf(lo)].labels?.[0] ?? lo), 5: String(bars[values.indexOf(hi)].labels?.[0] ?? hi) } };
    const cellOf = (cell) => (cell?.type !== "bars" ? cell : heat
      ? { type: "heatmap", value: 1 + Math.round(((cell.values[0] - lo) / (hi - lo)) * 4), figure: String(cell.labels?.[0] ?? ""), scale: id }
      : { type: "text", text: String(cell.labels?.[0] ?? "") });
    const { fallbackRow, ...column } = columns[i];
    columns[i] = { ...column, type: heat ? "heatmap" : "text", width: typeof column.width === "number" ? column.width / 2 : column.width };
    rows = rows.map((row, r) => {
      const cells = cellsOf(row).map((cell, c) => (c === i ? cellOf(cell) : cell));
      const accent = !heat && r === fallbackRow && (Array.isArray(row) || (row.style ?? props.rowStyle ?? "plain") === "plain");
      return Array.isArray(row) ? (accent ? { style: "accented", cells } : cells) : { ...row, cells, ...(accent ? { style: "accented" } : {}) };
    });
  }
  return { ...props, columns, rows, ...(Object.keys(scales).length ? { scales } : {}) };
}

// A header that already ends on its unit ("Committed round, $B", "Rent (£)")
// takes no unit line under it: the unit would be printed twice.
const labelCarriesUnit = (c) => {
  const label = String(c.label ?? "").trim(), unit = String(c.unit ?? "").trim();
  return Boolean(unit) && (label.endsWith(`, ${unit}`) || label.endsWith(`(${unit})`));
};

export function measureTable({ frame, props }) {
  const model = normalize(props),
    density = props.density ?? "body";
  if (props.rowAlignment !== undefined) {
    const { group, keys } = props.rowAlignment ?? {};
    if (typeof group !== "string" || !group.trim() || !Array.isArray(keys) ||
        keys.length !== model.cells.length || keys.some(key => typeof key !== "string" || !key.trim()) || new Set(keys).size !== keys.length)
      throw new Error("Table rowAlignment requires a group and one unique key per row");
  }
  if (!["body", "compact", "dense"].includes(density))
    throw new Error("Unknown table density");
  const tableProps = { ...props, density },
    used = new Map();
  // The figures beside a scale's bars are read down the column, so they share
  // one precision; each cell choosing its own would print 15 above 14.9.
  const scaleValues = new Map();
  for (const cell of model.cells.flat())
    if (cell?.type === "bars" && Array.isArray(cell.values))
      scaleValues.set(cell.scale, [...(scaleValues.get(cell.scale) || []), ...cell.values]);
  for (const cell of model.cells.flat())
    if (cell?.type === "bars") cell.scaleValues = scaleValues.get(cell.scale);
  const compact = density !== "body",
    padding = v(
      density === "dense" ? "space.1" : compact ? "space.2" : "space.3",
    ),
    gap = v(compact ? "space.1" : "space.2");
  // A vertical column is as wide as its labels' lines and no wider: one, or two where a label set on one line would
  // stretch its rows past half again their height (measureRows, then measured again here at two).
  const verticalLines = props._verticalLines ?? 1;
  const cellSize = density === "dense" ? "type.label" : compact ? "type.compact" : "type.body";
  for (const column of model.columns) if (column.vertical) column.width = { px: Math.ceil(verticalLines * measure("M", 1000, true, cellSize).lineHeight + 2 * padding + gap) };
  const resolve = () => widenForWords(model, resolveWidths(model.columns, tableProps, frame.width), tableProps, {
    padding, chevronInset: props.headerShape === "chevron" ? v("space.5") : 0,
    textSize: density === "dense" ? "type.label" : density === "compact" ? "type.compact" : "type.body" });
  let widths = resolve();
  // Bars the composer inferred (compose-tables.mjs inferredTreatments) are drawn only
  // where the column leaves them a plot: three times the narrowest column. A
  // bar shorter than that shows a tenth's difference as a few pixels and
  // squeezes its neighbours into wrapping. Where they do not fit, the table is
  // measured again with the treatment that needs no width (withoutInferredBars).
  const cramped = model.columns.some((column, c) => {
    if (column.inferred !== true || column.type !== "bars") return false;
    const cells = model.cells.map((row) => row[c]).filter((cell) => cell?.type === "bars");
    const label = Math.max(v("space.6"), ...cells.map((cell) => measure(String(cell.labels?.[0] ?? ""), 4000, true, bodySize(tableProps)).width));
    return widths[c] - 2 * padding - label - gap < 3 * v("space.6");
  });
  if (cramped) return measureTable({ frame, props: withoutInferredBars(props) });
  widths = assertMinimumWidths(model.columns, widths);
  if (props.rowSpacing !== undefined && !["normal", "tight"].includes(props.rowSpacing))
    throw new Error("Table rowSpacing must be normal or tight");
  // Compact line spacing and compact type are separate decisions. A long
  // list of short records can keep body type while reducing vertical padding.
  const paddingY = props.rowSpacing === "tight" ? v("space.1") : padding;
  const textSize =
    density === "dense"
      ? "type.label"
      : density === "compact"
        ? "type.compact"
        : "type.body";
  const { headerMarks, headers, units, unitHeight, groups, groupHeight, headerHeight, naturalHeaderHeight, iconSize, iconBand } = measureHeader({ props, model, padding, widths, paddingY, textSize });
  const { layouts, sectionMarkerSize, heights, overrun } = measureRows({ props, model, density, tableProps, used, padding, gap, widths, paddingY });
  if (overrun) {
    if (verticalLines < 2) return measureTable({ frame, props: { ...props, _verticalLines: 2 } });
    throw new Error(`Table row label "${overrun.text}" runs ${Math.ceil(overrun.run)}px down rows ${Math.floor(overrun.natural)}px tall, set on its side on ${overrun.lines === 1 ? "one line" : "two lines"}; a vertical label stretches its rows by half again at most - shorten it to the words that name the group, or let it span more rows`);
  }
  const legends = measureLegends({ frame, model, used, gap, textSize });
  // Reserve visible scale bars/swatches and labels together. Never infer row-local scales.
  const legendHeight = sum(legends.map((l) => l.height));
  let height =
    headerHeight +
    sum(heights) +
    (legends.length ? v("space.4") + legendHeight : 0);
  if (Number.isFinite(frame.height) && height > frame.height + 0.01) {
    // Inferred bars widen their column, and the columns beside it can wrap
    // past the frame: the table is measured again with its figures as text.
    if ((props.columns || []).some((c) => c?.inferred === true && c.type === "bars")) return measureTable({ frame, props: withoutInferredBars(props) });
    throw new Error(
      `Table content needs ${height.toFixed(1)}px, but only ${frame.height}px is allocated; widen, simplify or split the table`,
    );
  }
  // A table given more height than it needs spreads some of the surplus across
  // its rows, so a hero table fills its frame the way a consulting scorecard
  // does. Only some: at 2.5× a four-row table of one-line cells grows 100px rows
  // with a short phrase floating in each, which reads as an unfinished page, not
  // a scorecard. Rows grow by at most 60% and 24px each; the page composer, not
  // the table, owns what is left.
  // Stretched rows read as bands, so every cell's content is then centred on
  // the row rather than hanging from its top edge beside a centred category.
  let stretched = props._sharedRowHeights !== undefined;
  if (props._sharedRowHeights === undefined && props.fillHeight === true && Number.isFinite(frame.height) && frame.height > height + 0.01 && heights.length) {
    const surplus = Math.min(frame.height - height, heights.reduce((a, b) => a + b, 0) * 0.6, heights.length * 24);
    const per = surplus / heights.length;
    for (let r = 0; r < heights.length; r += 1) heights[r] += per;
    height += surplus;
    stretched = per > gap;
  }
  return {
    ...model,
    density,
    textSize,
    widths,
    headers,
    headerMarks,
    units,
    unitHeight,
    groups,
    groupHeight,
    headerHeight,
    naturalHeaderHeight,
    iconSize,
    iconBand,
    layouts,
    heights,
    stretched,
    sectionMarkerSize,
    legends,
    height,
    padding,
    paddingY,
    gap,
  };
}

/** The header: each column's label, unit and player's mark, the column groups over their runs, and the band's height - natural, or the band a row of peers shares. */
function measureHeader({ props, model, padding, widths, paddingY, textSize }) {
  // Chevron headers keep their label clear of the point: inset by half the
  // band height on both sides (measured at a taller band so the label fits).
  const chevronInset = props.headerShape === "chevron" ? v("space.5") : 0;
  // A header naming a player sets the player's mark before its label.
  const headerMarks = model.columns.map((c, i) => (c.label && headerCarriesMark(c)
    ? lineMark(c.logo, measure("M", widths[i], true, textSize).lineHeight, (widths[i] - 2 * padding) / 3) : null));
  const headers = model.columns.map((c, i) =>
    c.label ? measure(c.label, widths[i] - 2 * padding - 2 * chevronInset - (headerMarks[i] ? headerMarks[i].width + v("space.2") : 0), true, textSize) : null,
  );
  // A unit sits under its column's label at label size: "Jobs, 2019" over "#",
  // so every cell in the column prints the number and nothing else.
  const units = model.columns.map((c, i) =>
    c.unit && !labelCarriesUnit(c) ? measure(String(c.unit), widths[i] - 2 * padding, false, "type.label") : null,
  );
  const unitHeight = units.some(Boolean) ? Math.max(...units.map((u) => u?.height ?? 0)) + v("space.1") : 0;
  // The group band runs above the header over each contiguous run of columns
  // that share a `group`, with its own rule under it.
  const groupRuns = [];
  model.columns.forEach((column, i) => {
    const group = column.group === undefined || column.group === null ? null : String(column.group);
    const last = groupRuns.at(-1);
    if (last && last.group === group) last.end = i;
    else groupRuns.push({ group, start: i, end: i });
  });
  const groups = groupRuns.filter((run) => run.group).map((run) => ({
    ...run,
    layout: measure(run.group, sum(widths.slice(run.start, run.end + 1)) - 2 * padding, true, textSize),
  }));
  const groupHeight = groups.length ? Math.max(...groups.map((g) => g.layout.height)) + paddingY + v("space.1") : 0;
  // `headerIcon`: a line icon over a column's label, as a card sets one over its title. The band is the header's,
  // so every label sits on one line under it whether its column has an icon or not.
  const iconSize = headerIconSize(), iconBand = model.columns.some((c) => c.headerIcon !== undefined) ? iconSize + v("space.1") : 0;
  model.columns.forEach((c, i) => {
    if (c.headerIcon !== undefined && widths[i] - 2 * padding < iconSize) throw new Error(`Table column "${c.label}" is ${Math.floor(widths[i])}px wide, too narrow for its ${iconSize}px header icon; widen the column or drop the icon`);
  });
  const naturalHeaderHeight = headers.some(Boolean)
    ? Math.max(...headers.map((h) => h?.height ?? 0)) + unitHeight + 2 * paddingY + (chevronInset ? paddingY : 0) + groupHeight + iconBand
    : 0;
  // The shared band excludes the rule gap, as it does for chart and section
  // headings. Reserve it during measurement so peer rules align before rows
  // receive their height; headerless and chevron tables keep their own grammar.
  const headerHeight = naturalHeaderHeight && !chevronInset
    ? Math.max(naturalHeaderHeight, props.headerBandHeight === undefined ? 0 : props.headerBandHeight + v("space.1"))
    : naturalHeaderHeight;
  return { headerMarks, headers, units, unitHeight, groups, groupHeight, headerHeight, naturalHeaderHeight, iconSize, iconBand };
}

/** Each cell's layout at its column's width - bar columns on a shared scale sharing one plot width - and the row heights: the minimum, the tallest cell, spans, and the heights a row-aligned peer shares. */
function measureRows({ props, model, density, tableProps, used, padding, gap, widths, paddingY }) {
  const layouts = model.cells.map((row) =>
    row.map((cell) =>
      cell ? contentLayout(cell, widths[cell.column], tableProps, used) : null,
    ),
  );
  const sectionMarkerSize = v("icon.medium");
  const cellHeight = layout => layout.height + 2 * paddingY;
  // A column shares a plot width across its rows; a scale shared across
  // columns must also retain the same physical length per unit. Connect both
  // constraints before reserving label gutters (including unequal columns).
  const barColumns = model.columns.map((_, c) => ({
    column: c,
    entries: layouts.flatMap((row, r) => model.cells[r][c]?.type === "bars"
      ? [{ layout: row[c], scale: model.cells[r][c].scaleRecord }] : []),
  })).filter(group => group.entries.length);
  const pending = new Set(barColumns);
  while (pending.size) {
    const group = [pending.values().next().value];
    pending.delete(group[0]);
    const scales = new Set(group[0].entries.map(entry => entry.scale));
    for (let i = 0; i < group.length; i++) {
      for (const candidate of pending) {
        if (!candidate.entries.some(entry => scales.has(entry.scale))) continue;
        pending.delete(candidate);
        group.push(candidate);
        candidate.entries.forEach(entry => scales.add(entry.scale));
      }
    }
    const plotWidth = Math.min(...group.flatMap(({ column, entries }) =>
      entries.map(({ layout }) => widths[column] - 2 * padding - layout.labelWidth - gap)));
    if (plotWidth < v("space.6")) throw new Error("Bar column leaves no usable plot width; widen the column or shorten its value labels");
    group.forEach(({ column, entries }) => entries.forEach(({ layout }) => {
      layout.labelWidth = widths[column] - 2 * padding - gap - plotWidth;
    }));
  }
  const minimumRowHeight = v(
    props.rowSpacing === "tight" || density === "dense"
      ? "space.5"
      : density === "compact"
        ? "space.6"
        : "space.8",
  );
  // A label set on its side runs down its rows rather than across its column, so its rows are measured without it
  // and then hold it, last of all.
  const across = (cell) => cell && !cell.vertical;
  const heights = layouts.map((row, r) =>
    Math.max(
      minimumRowHeight,
      ...row.map((l, c) =>
        l && across(model.cells[r][c]) && model.cells[r][c].rowSpan === 1 ? cellHeight(l) : 0,
      ),
    ),
  );
  const hold = (r, cell, required) => {
    const allocated = sum(heights.slice(r, r + cell.rowSpan));
    if (required > allocated) {
      const extra = (required - allocated) / cell.rowSpan;
      for (let k = r; k < r + cell.rowSpan; k++) heights[k] += extra;
    }
  };
  model.cells.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (across(cell) && cell.rowSpan > 1) hold(r, cell, cellHeight(layouts[r][c]));
    }),
  );
  // A vertical label may stretch its rows by half again their own height, set on one line or, where its column holds
  // two, on two; past that it would push its rows apart for a word, and `overrun` asks the table for a second line or
  // says the label is too long for its rows.
  let overrun = null;
  model.cells.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (!cell?.vertical || cell.blank) return;
      const natural = sum(heights.slice(r, r + cell.rowSpan)), most = natural * VERTICAL_STRETCH;
      let layout = layouts[r][c];
      if (cellHeight(layout) > most && layout.lines >= 2 && layout.blocks[0].lines.length === 1) {
        const width = layout.blocks[0].width, words = Math.max(...String(cell.text).split(/\s+/).map((word) => measure(word, 100000, layout.bold, layout.size).width));
        for (let run = Math.max(words, width / 2); run < width; run += 2) {
          const two = verticalLayout(cell, widths[c] - 2 * padding, { padding, size: layout.size, run: Math.ceil(run) });
          if (two.blocks[0].lines.length <= 2) { layout = layouts[r][c] = two; break; }
        }
      }
      if (cellHeight(layout) > most && !overrun) overrun = { text: String(cell.text), run: layout.height, natural, lines: layout.blocks[0].lines.length };
      hold(r, cell, cellHeight(layout));
    }),
  );
  if (props._sharedRowHeights !== undefined) {
    if (!props.rowAlignment || !Array.isArray(props._sharedRowHeights) || props._sharedRowHeights.length !== heights.length ||
        props._sharedRowHeights.some((height, r) => !Number.isFinite(height) || height < heights[r] - 0.01))
      throw new Error("Shared table rows must preserve every measured cell height");
    heights.splice(0, heights.length, ...props._sharedRowHeights);
  }
  return { layouts, sectionMarkerSize, heights, overrun };
}

/**
 * The legends under the table, one for each scale that keeps one. A scale
 * whose legend is dropped must read without it - binary marks under headers
 * that ask a question, heat cells that print their figures, or one bar series
 * whose unit every column it draws in names - or the table is refused.
 */
function measureLegends({ frame, model, used, gap, textSize }) {
  for (const [id, scale] of used) {
    if (scale.legend !== false) continue;
    const columns = model.columns.filter((column, c) => model.cells.some(row => row[c]?.scale === id));
    // A tick and a cross under a header that asks a question need no key, and
    // the generic one - "Meets requirement: The option meets the requirement.
    // Yes; No; Not assessed." - defines its own term with itself under a table
    // that says neither "requirement" nor "option".
    if (scale.type === "binary" && columns.length && columns.every(column => /\?\s*$/.test(String(column.label ?? "").trim()))) continue;
    // A heat cell that prints its figure says what its shade stands for; the
    // key would only add that darker is more.
    const cells = model.cells.flat().filter((cell) => cell?.scale === id);
    if (scale.type === "heatmap" && cells.length && cells.every((cell) => typeof cell.figure === "string" && cell.figure.trim())) continue;
    if (scale.type !== "bars" || scale.series.length !== 1 || columns.some(column => !column.label.includes(scale.unit) && String(column.unit ?? "").trim() !== scale.unit))
      throw new Error("Only single-series bar legends may be omitted, with their unit visible in every using column header or its unit line, a binary scale whose every column header asks a question, or a heat scale whose every cell prints its figure");
  }
  const absent = new Set(model.cells.flat().filter((cell) => cell && ["missing", "na"].includes(cell.value)).map((cell) => cell.scale));
  const kept = [...used.entries()].filter(([, scale]) => scale.legend !== false);
  const ramps = kept.filter(([id, scale]) => scale.type === "heatmap" && scale.ramp && !absent.has(id)).length;
  const legends = kept.map(([id, scale]) => layoutLegend(id, scale, frame.width, textSize, gap, absent.has(id), ramps > 1));
  return legends;
}

// Degradation ladder for tables: body → compact → dense before refusing. A table
// that loses its band height to a shared heading steps its type down one notch
// rather than failing the page.
const DENSITY_LADDER = Object.freeze(["body", "compact", "dense"]);

/**
 * The density a filling table is set at: one type step lighter than asked
 * when the frame holds the table at that step.
 *
 * A findings matrix defaults to compact type, and on a page with nothing else
 * to hold it the rows would be padded out by the stretch cap and still leave a
 * 50px band between the table and its takeaway. A designer handed that room
 * sets the table a size up before padding it. Only when the composer chose
 * the density (`typeStep`), only one step, and only when the whole table fits
 * at it - an author's density, peer tables with shared rows and a table that
 * is already at body type keep what they have.
 */
function fillDensity({ frame, props }) {
  const start = props.density ?? "body";
  const at = DENSITY_LADDER.indexOf(start);
  if (at <= 0 || props.typeStep !== true || props.fillHeight !== true || props.rowAlignment || props._sharedRowHeights !== undefined || !Number.isFinite(frame.height)) return start;
  try {
    measureTable({ frame, props: { ...props, density: DENSITY_LADDER[at - 1], fillHeight: false } });
    return DENSITY_LADDER[at - 1];
  } catch {
    return start;
  }
}

/**
 * The most height a filling table uses: its natural height at the density it
 * will be set at, plus the capped row growth. Past that it stops, and the page
 * keeps the rest as its bottom margin rather than a band under the table.
 */
export function tableCeiling({ frame, props }) {
  if (props.fillHeight !== true || props.rowAlignment || props._sharedRowHeights !== undefined || !Number.isFinite(frame.height)) return null;
  try {
    return measureTable({ frame, props: { ...props, density: fillDensity({ frame, props }) } }).height;
  } catch {
    return null;
  }
}

// A chart's data table (`chartData`, set by the composer under a chart that
// prints its figures) marks every node it draws, so the gates can tell the
// chart's own figures from a table the page is built on.
const chartData = (result, props) => {
  if (props.chartData === true) for (const node of result.nodes) node.data = { ...node.data, chartData: true };
  return result;
};

export function renderTable(input) {
  // Peer rows were measured at the authored density; a local fallback would
  // invalidate their shared geometry and silently change only one table.
  if (input.props.rowAlignment) return chartData(renderTableAt(input), input.props);
  const ladder = DENSITY_LADDER;
  const stepped = fillDensity(input);
  if (stepped !== (input.props.density ?? "body")) input = { ...input, props: { ...input.props, density: stepped } };
  const start = Math.max(0, ladder.indexOf(input.props.density ?? "body"));
  let lastError = null;
  for (let i = start; i < ladder.length; i += 1) {
    try {
      const result = renderTableAt({ ...input, props: { ...input.props, density: ladder[i] } });
      if (i > start) for (const node of result.nodes) node.data = { ...node.data, fitStep: ladder[i] };
      return chartData(result, input.props);
    } catch (error) {
      if (!/only \d+(?:\.\d+)?px is allocated/.test(error.message)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

/**
 * A table drawn at its frame, in the order its layers stack: the header (the
 * column groups and the header cells), the bands under the rows (zebra, the
 * label column, the highlighted column, row fills, the implication gutter),
 * every cell with its treatment, and the scale legends under the table. The
 * steps share one record, `table`, holding the measured layout and the nodes
 * drawn so far.
 */
function renderTableAt({ id, frame, props }) {
  assertComparisonAxis(props);
  const table = tableGeometry({ id, frame, props });
  drawTableHeader(table);
  Object.assign(table, drawRowBands(table));
  Object.assign(table, cellPlacements(table));
  table.m.cells.forEach((row, r) => row.forEach((cell, c) => drawTableCell(table, cell, r, c)));
  drawTableLegends(table);
  return { nodes: table.nodes };
}

/** `comparisonAxis` and the category hierarchy, checked against the treatment and the columns. */
function assertComparisonAxis(props) {
  if (props.comparisonAxis !== undefined) {
    if (!["rows", "columns"].includes(props.comparisonAxis)) throw new Error("Table comparisonAxis must be rows or columns");
    if (props.comparisonAxis === "rows" && ["dimensions", "standard"].includes(props.treatment)) throw new Error("Row dimensions require first-column emphasis, not a filled item header");
    if (props.comparisonAxis === "rows" && props.columns?.[0]?.type !== "category") throw new Error("Row dimensions require a category first column");
    if (props.comparisonAxis === "columns" && !["dimensions", "categories"].includes(props.treatment)) throw new Error("Column dimensions require dimensions treatment or a higher category hierarchy");
  }
  if (props.treatment === "categories" && !props.columns?.some(column => column.type === "category")) throw new Error("Category hierarchy requires a category column: type the grouping column `{ label, type: \"category\" }` in `columns` (the column, not its cells), and give a cell that spans its group `rowSpan`, with null in the cells it covers");
}

/** The measured table placed in its frame: column and row origins, the rules' runs, the text writer, and the header and label surfaces. */
function tableGeometry({ id, frame, props }) {
  const m = measureTable({ frame, props }),
    nodes = [],
    xs = m.widths.map((_, c) => frame.x + sum(m.widths.slice(0, c)));
  // Runs of columns between implication gutters: where a split rule starts and ends.
  const isGutter = (c) => m.columns[c]?.type === "implication";
  const runStart = (c) => !isGutter(c) && (c === 0 || isGutter(c - 1));
  const runEndX = (c) => { let e = c; while (e + 1 < m.columns.length && !isGutter(e + 1)) e += 1; return xs[e] + m.widths[e] - m.gap; };
  const ys = m.heights.map(
    (_, r) =>
      frame.y +
      m.headerHeight +
      sum(m.heights.slice(0, r)),
  );
  const putText = (nodeId, role, area, layout, style, data = {}) =>
    nodes.push(
      textPrimitive({
        id: nodeId,
        role,
        frame: { ...area, height: layout.height },
        text: layout.text,
        ...(layout.runs && layout.runs.some((run) => run.accent) ? { runs: layout.runs } : {}),
        style: { ...style, lineHeight: layout.lineHeight },
        data: { ...data, textLayout: layout },
      }),
    );
  const header = props.treatment ?? "open";
  if (!["open", "standard", "dimensions", "categories"].includes(header))
    throw new Error("Unknown table header treatment");
  // Surface treatments (core.mjs). An open table is type on the page with a
  // rule under its header and one between rows: at a glance a block of text.
  // Under the reference weight its header is the filled band a standard table
  // carries, and a column of row labels sits on the filled surface, so the
  // table reads as a table before a word of it is read. `headerBand: false` or
  // `labelColumn: false` keeps one open.
  // A row matrix is a category table whose categories are plain labels, not
  // filled boxes: it is drawn open too, and takes the same two surfaces.
  const plainCategories = header === "categories" && m.cells.every((row) => row.every((cell) => !cell || cell.type !== "category" || categorySurface(cell, props) === "plain"));
  const bandedOpen = (header === "open" || plainCategories) && props.headerBand !== false && houseStyle("style.tableHeader") === "band";
  const tint = t("color.surfaceTint");
  const labelCell = (cell) => !cell || cell.blank
    || (cell.type === "text" && cell.bold && !cell.highlight)
    || (cell.type === "category" && categorySurface(cell, props) === "plain" && !cell.highlight);
  const labelTint = props.labelColumn !== false && houseStyle("style.tableLabels") === "tint"
    && props.headerShape !== "chevron" && m.columns.length > 1 && m.cells.length > 1
    && m.cells.every((row) => labelCell(row[0])) && m.cells.some((row) => row[0] && !row[0].blank);
  return { id, frame, props, m, nodes, xs, runStart, runEndX, ys, putText, header, bandedOpen, tint, labelTint };
}

// Cells whose content is drawn centred in its column whatever the column's alignment: a pill, lamps, a dot, a trend
// ring, a tick.
const CENTRED_CELLS = new Set(["rag", "tag", "lights", "dot", "trend", "check"]);
/** Where a cell's content stands across its column, as drawn: left, center or right; null for an empty cell. */
function drawnAlign(cell, layout) {
  if (!cell || cell.blank) return null;
  if (CENTRED_CELLS.has(cell.type) || (cell.type === "highlight" && cell.surface === "bubble") || cell.vertical) return "center";
  if (cell.type === "number") return (layout?.numberDisplay ?? cell.numberDisplay ?? "circle") !== "plain" ? "center" : cell.align ?? "right";
  if (cell.type === "heatmap") return cell.align ?? "right";
  if (cell.type === "binary") return cell.labelDisplay === "state" ? "left" : "center";
  if (cell.type === "logo") return layout?.mark ? "left" : "center";
  // A bar runs from the column's left edge (its figure stands at the right, but the bar is what the column draws), and
  // a rating disc, a track or a photograph starts there.
  if (["bars", "harvey", "progress", "sparkline", "photo", "implication", "bullets", "quote"].includes(cell.type)) return "left";
  return cell.align ?? "left";
}

/**
 * The alignment each column's header label takes: the alignment its body is drawn at. A header over a column of
 * centred pills or bubbles was set flush left, so the label stood off to one side of everything under it, and a header
 * over right-aligned figures stood at the other edge from them. A column whose cells disagree, and a label led by a
 * player's mark, keep the column's own alignment, flush left by default. A total or group row is not the column's body.
 */
function headerAligns(m, props) {
  return m.columns.map((column, c) => {
    if (m.headerMarks?.[c]) return "left";
    const seen = new Set();
    m.cells.forEach((row, r) => {
      if (["total", "group"].includes(m.rows[r].style ?? props.rowStyle)) return;
      const align = drawnAlign(row[c], m.layouts[r]?.[c]);
      if (align) seen.add(align);
    });
    return seen.size === 1 ? [...seen][0] : column.align ?? "left";
  });
}

/** The header: the column groups over their runs of columns, and each column's header cell. */
function drawTableHeader(table) {
  const { id, frame, props, m, nodes, xs, runStart, runEndX, putText, header, bandedOpen } = table;
  // The group band: what a run of columns measures, over its own rule. The
  // reference wide table heads four measures with three groups this way, so a
  // reader takes the table in two passes instead of reading six labels.
  if (m.headerHeight && m.groups.length) {
    for (const group of m.groups) {
      const x = xs[group.start];
      const width = sum(m.widths.slice(group.start, group.end + 1)) - m.gap;
      putText(
        stableId(id, "group-text", group.start),
        "table-group-text",
        { x: x + m.padding, y: frame.y + v("space.1"), width: width - 2 * m.padding },
        group.layout,
        textStyle(true, ink, "left", m.textSize),
        { columnGroup: group.group },
      );
      nodes.push(
        line(
          stableId(id, "group-rule", group.start),
          x,
          frame.y + m.groupHeight - v("space.1"),
          x + width,
          frame.y + m.groupHeight - v("space.1"),
          "table-group-rule",
          { columnGroup: group.group },
        ),
      );
    }
  }
  // A column's header is filled where the table's header is a band.
  const banded = (col) => Boolean(col) && col.type !== "implication" && (header === "standard" || bandedOpen || (header === "dimensions" && col.type !== "category"));
  // The implication gutter carries no label, but on a banded header it takes the band's fill: strong decks run the band
  // straight across to the verdict column's header, and set the verdict apart in the body - the dashed rule and its
  // chevron down the gutter - not with a notch cut out of the header. Between open headers it stays open.
  const bandedGutter = (c) => m.columns[c]?.type === "implication" && props.headerShape !== "chevron" && banded(m.columns[c - 1]) && banded(m.columns[c + 1]);
  const filled = m.columns.map((column, c) => Boolean(m.headerHeight) && (banded(column) || bandedGutter(c)));
  table.headerFilled = filled;
  // Each label takes the alignment its column's content is drawn at (headerAligns).
  const aligns = headerAligns(m, props);
  // A band shared with peers measured at another density, or with a taller heading beside it, is taller than its own
  // labels. Set from the band's top they sat over an empty strip at its foot; a filled band holds them in its middle.
  // An open header keeps them on its top line, where a peer's heading sits (registry-shared.mjs headingLayout).
  // Centred is the labels' block - the icon band, the tallest label and the unit line under it - in the band below
  // the column groups.
  const slack = Math.max(0, m.headerHeight - (m.naturalHeaderHeight ?? m.headerHeight));
  const block = m.iconBand + Math.max(0, ...m.headers.map((h) => h?.height ?? 0)) + Math.max(0, ...m.units.map((u) => u?.height ?? 0));
  const drop = slack > 0 && filled.some(Boolean) && props.headerShape !== "chevron"
    ? Math.max(0, (m.headerHeight - m.groupHeight - block) / 2 - m.paddingY) : 0;
  // A filled band end to end, the implication gutter included.
  const wholeBand = props.headerShape !== "chevron" && m.columns.length > 0 && filled.every(Boolean);
  const hc = Number.isInteger(props.highlightColumn) && filled[props.highlightColumn] ? props.highlightColumn : -1;
  m.columns.forEach((column, c) => {
    if (!m.headerHeight) return;
    const filledHeader = filled[c];
    // The reversed white on the accent of the recommended column, the band's own type on the band.
    const headerType = (at) => (at === props.highlightColumn ? white : reversedType());
    if (filledHeader && props.headerShape === "chevron")
      // Phase tables: each header is a chevron pointing along the sequence.
      nodes.push(
        shapePrimitive({
          id: stableId(id, "header-cell", c),
          role: "table-header-cell",
          geometry: "chevron",
          frame: { x: xs[c], y: frame.y, width: m.widths[c] - m.gap, height: m.headerHeight },
          style: box(reversedFill(ink)),
          data: { column: c, headerShape: "chevron" },
        }),
      );
    else if (filledHeader)
      nodes.push(
        rectPrimitive({
          id: stableId(id, "header-cell", c),
          role: "table-header-cell",
          // Under the group band, not behind it: the group labels are set in
          // ink above the header, and a band drawn from the frame's top would
          // put them in dark type on the dark fill.
          // Each cell overlaps the next by a pixel, so abutting fills render as
          // one band rather than a band with a hairline seam at every column,
          // and the last stops where the rules do.
          // The recommended column's accent stops where its tinted band below does, a gutter short of the next
          // column: run a gutter on, its edge and the band's stood apart. The band beside it reaches back over the
          // gutter, so the run of fills has no gap.
          frame: {
            x: c === hc + 1 && hc >= 0 ? xs[c] - m.gap : xs[c],
            y: frame.y + m.groupHeight,
            width: c === hc ? m.widths[c] - m.gap : m.widths[c] + (c === hc + 1 && hc >= 0 ? m.gap : 0) + (c < m.columns.length - 1 ? 1 : -m.gap),
            height: m.headerHeight - m.groupHeight,
          },
          // The recommended column's header takes the accent so the column
          // reads as the answer from the header down.
          style: box(c === props.highlightColumn ? t("color.accent") : reversedFill(ink)),
          data: { column: c, ...(c === props.highlightColumn ? { highlightColumn: true } : {}) },
        }),
      );
    if (m.headers[c]) {
      const chevron = filledHeader && props.headerShape === "chevron";
      const inset = chevron ? m.headerHeight / 2 : 0;
      // Every label stands under the header's icon band, a column with no icon of its own included: one baseline.
      const labelY = frame.y + m.paddingY + m.groupHeight + m.iconBand + drop;
      if (column.headerIcon !== undefined) {
        const align = aligns[c], room = m.widths[c] - 2 * m.padding;
        const x = xs[c] + m.padding + (align === "center" ? (room - m.iconSize) / 2 : align === "right" ? room - m.iconSize : 0);
        // In the white of a filled header's band, else in the house's primary.
        nodes.push(...iconMarker({ id: stableId(id, "header-icon", c), role: "table-header-icon", x, y: frame.y + m.paddingY + m.groupHeight + drop, size: m.iconSize, icon: column.headerIcon, tone: filledHeader ? "inverse" : "plain", data: { column: c } }));
      }
      const mark = m.headerMarks?.[c];
      if (mark) {
        const markBox = { x: xs[c] + m.padding + inset, y: labelY + (m.headers[c].lineHeight - mark.height) / 2, width: mark.width, height: mark.height };
        // On a filled header the mark sits on a white chip: a dark wordmark
        // on the navy band is a mark nobody can see.
        if (filledHeader) nodes.push(rectPrimitive({ id: stableId(id, "header-chip", c), role: "table-header-chip", frame: { x: markBox.x - 3, y: markBox.y - 2, width: markBox.width + 6, height: markBox.height + 4 }, style: { ...box(reversedType()), radius: t("radius.small") }, data: { column: c } }));
        nodes.push(markDrawable(column.logo) ? mediaNode({ id: stableId(id, "header-logo", c), frame: markBox, props: column.logo, role: "table-header-logo" })
          : flagPlaceholder({ id: stableId(id, "header-logo-placeholder", c), role: "table-header-logo-placeholder", frame: markBox, data: { column: c, alt: column.logo.alt, flag: column.logo.flag } }));
      }
      const markShift = mark ? mark.width + v("space.2") : 0;
      putText(
        stableId(id, "header-text", c),
        "table-header-text",
        {
          x: xs[c] + m.padding + inset + markShift,
          y: labelY,
          width: m.widths[c] - 2 * m.padding - 2 * inset - markShift,
        },
        m.headers[c],
        textStyle(
          true,
          filledHeader ? headerType(c) : ink,
          chevron ? "center" : aligns[c],
          m.textSize,
        ),
      );
      if (m.units[c])
        putText(
          stableId(id, "header-unit", c),
          "table-header-unit",
          {
            x: xs[c] + m.padding + inset,
            y: labelY + m.headers[c].height,
            width: m.widths[c] - 2 * m.padding - 2 * inset,
          },
          m.units[c],
          textStyle(false, filledHeader ? headerType(c) : t("color.textSecondary"), chevron ? "center" : aligns[c], "type.label"),
        );
    }
    // One continuous header rule unless an open header has an implication gutter, or the header sits over a chevron or
    // category run whose slits are by design. A gutter under a banded header is part of the band, and so is its rule.
    const continuousHeader = !m.columns.some((col, at) => col.type === "implication" && !bandedGutter(at)) && props.headerShape !== "chevron" && header !== "categories";
    // An open header's implication gutter splits the rule in two - evidence, verdict - and
    // no further: a rule broken at every column read as a damaged table.
    const gutterSplit = !continuousHeader && props.headerShape !== "chevron" && header !== "categories";
    // A band filled from end to end is its own rule: a light hairline along its foot showed as a notch cut out of the
    // band - under the first cell where one rule was covered by the cells after it, at every gutter where a category
    // header drew a rule per column. So it is one rule, in the band's ink, across the whole band.
    if (wholeBand) {
      if (c === 0) {
        const rule = line(stableId(id, "header-rule", c), xs[c], frame.y + m.headerHeight, frame.x + frame.width - m.gap, frame.y + m.headerHeight);
        nodes.push({ ...rule, style: { ...rule.style, stroke: reversedFill(ink) } });
      }
    } else if (!(filledHeader && props.headerShape === "chevron") && (continuousHeader ? c === 0 : column.type !== "implication" && (!gutterSplit || runStart(c)))) {
      nodes.push(line(
        stableId(id, "header-rule", c),
        xs[c],
        frame.y + m.headerHeight,
        continuousHeader ? frame.x + frame.width - m.gap : gutterSplit ? runEndX(c) : xs[c] + m.widths[c] - m.gap,
        frame.y + m.headerHeight,
      ));
    }
  });
}

/** The bands under the cells: zebra rows, the label column, the highlighted column, row fills and the implication gutter; returns whether the rows are zebra. */
function drawRowBands(table) {
  const { id, frame, props, m, nodes, xs, ys, tint, labelTint } = table;
  // Zebra rows (house style): every second body row on a muted band, no row
  // rules, for open and standard tables that carry no filled category column.
  // Banding is an aid to reading across many rows. It stands down where a row is already marked out (a band beside a
  // highlighted row reads as a second highlight) and on a table short enough to read without it, unless the author asks.
  const marked = props.highlightRow !== undefined || (props.rows || []).some((row) => !Array.isArray(row) && ["accented", "total"].includes(String(row?.style ?? "")));
  const zebra = (props.zebra ?? (houseStyle("style.tableRows") === "zebra" && !marked && (props.rows || []).length >= 5)) && props.treatment !== "categories" && props.headerShape !== "chevron";
  // The stripes restart under each group subheading, so every group opens on
  // a white row rather than on whichever parity the rows above left it.
  const striped = new Set();
  let inGroup = 0;
  m.rows.forEach((row, r) => {
    if ((row.style ?? props.rowStyle) === "group") { inGroup = 0; return; }
    if (inGroup++ % 2 === 1) striped.add(r);
  });
  if (zebra) m.cells.forEach((row, r) => {
    if (!striped.has(r) || rowBand(m.rows[r].style ?? props.rowStyle)) return;
    nodes.push(rectPrimitive({ id: stableId(id, "zebra", r), role: "table-zebra-band", frame: { x: frame.x, y: ys[r] + m.gap / 2, width: frame.width - m.gap, height: m.heights[r] - m.gap }, style: box(t("color.surfaceMuted")), data: { row: r, zebra: true } }));
  });
  // The row labels on one filled column from the header to the last row, over
  // the zebra (the labels stay one surface) and under the row bands (a total
  // stays a total). The rules between rows cross it, so rows still read across.
  if (labelTint) {
    const top = frame.y + m.headerHeight + m.gap / 2;
    nodes.push(rectPrimitive({ id: stableId(id, "label-column"), role: "table-label-column", frame: { x: xs[0], y: top, width: m.widths[0] - m.gap, height: sum(m.heights) - m.gap }, style: box(tint), data: { column: 0, labelColumn: true } }));
  }
  // The recommended option's column is one tinted band from the header rule
  // to the last row; row bands (total, group) paint over it so a total stays a total.
  if (Number.isInteger(props.highlightColumn) && m.widths[props.highlightColumn] !== undefined) {
    const c = props.highlightColumn;
    nodes.push(rectPrimitive({ id: stableId(id, "column-band", c), role: "table-column-band", frame: { x: xs[c], y: frame.y + m.headerHeight + m.gap / 2, width: m.widths[c] - m.gap, height: sum(m.heights) - m.gap }, style: box(t("color.accentTint")), data: { column: c, highlightColumn: true } }));
  }
  // Row-level fills (accented, total, group) are one continuous band so the
  // row reads as a band rather than a run of tinted cells with slits between.
  m.cells.forEach((row, r) => {
    const band = props.treatment === "categories" && (m.rows[r].style ?? props.rowStyle) === "total"
      ? t("color.surfaceMuted") : rowBand(m.rows[r].style ?? props.rowStyle);
    if (!band) return;
    nodes.push(rectPrimitive({ id: stableId(id, "row-band", r), role: "table-row-band", frame: { x: frame.x, y: ys[r] + m.gap / 2, width: frame.width - m.gap, height: m.heights[r] - m.gap }, style: box(band), data: { row: r, rowStyle: m.rows[r].style ?? props.rowStyle } }));
    // The deck's subject row carries the subject's one colour at its edge (chart-axes.mjs SUBJECT): the colour its bar
    // and its line take on every chart.
    if (m.rows[r].subject === true) nodes.push(rectPrimitive({ id: stableId(id, "row-subject", r), role: "table-row-subject", frame: { x: frame.x, y: ys[r] + m.gap / 2, width: 4, height: m.heights[r] - m.gap }, style: box(SUBJECT), data: { row: r } }));
  });
  // A group subheading: its bold label sits on one heavier rule across the
  // whole table, as the reference decks split a table into its groups.
  m.rows.forEach((row, r) => {
    if ((row.style ?? props.rowStyle) !== "group") return;
    const y = ys[r] + m.heights[r];
    nodes.push(linePrimitive({ id: stableId(id, "group-rule", r), role: "table-group-rule", x1: frame.x, y1: y, x2: frame.x + frame.width - m.gap, y2: y,
      style: { stroke: primary, lineWidth: t("line.standard") }, data: { row: r, rowStyle: "group" } }));
  });
  // A verdict column's tint is one highlight; on a table already carrying a
  // row device - stripes, a highlighted row or column, group subheadings, an
  // implication gutter - it boxed every verdict cell against the stripes and
  // read as a second highlight on every row, so there it is set as text.
  const quietVerdict = zebra || Number.isInteger(props.highlightColumn)
    || m.rows.some((row) => ["accented", "group"].includes(row.style ?? props.rowStyle))
    || m.columns.some((column) => column?.type === "implication");
  // The implication gutter as one device for the whole table: a dashed rule down
  // its own column and one disc, rather than a chevron sitting on whichever row
  // happens to be halfway down. On a twelve-market scorecard that chevron read
  // as a mark against France. It is the same marker the gutter between an
  // exhibit and its commentary carries, which is the point: the reader has
  // already learned what it means.
  // The disc stands in the header, in the gutter between the evidence's labels and the verdict's: the one place that
  // belongs to the whole table. Set level with the middle row it was a mark against that row; moved to the row
  // boundary nearest the middle it sat on the divider attached to nothing, a dot between two rows it was not about.
  // A table with no header keeps it on the boundary nearest the middle of the evidence, the rule broken round it.
  m.columns.forEach((column, c) => {
    if (!column || column.type !== "implication" || column.divider !== true) return;
    const centreX = xs[c] + (m.widths[c] - m.gap) / 2;
    // The rule spans the evidence, and a total is not evidence: it is the same
    // rows added up. Drawn to the foot of the table the hairline would cross
    // the dark total band.
    let last = m.rows.length - 1;
    while (last > 0 && (m.rows[last].style ?? props.rowStyle) === "total") last -= 1;
    const top = frame.y + m.headerHeight + m.gap / 2;
    const bottom = ys[last] + m.heights[last] - m.gap / 2;
    const data = { column: c, relation: "implies", arrowVariant: "divider-chevron" };
    const inHeader = m.headerHeight - m.groupHeight > 0;
    const band = m.headerHeight - m.groupHeight;
    const diameter = Math.min(v("icon.medium"), m.widths[c] - m.gap, inHeader ? band - 2 * v("space.1") : Infinity);
    let centreY, rules;
    if (inHeader) {
      centreY = frame.y + m.groupHeight + band / 2;
      rules = [["top", top, bottom]];
    } else {
      const middle = (top + bottom) / 2, bounds = m.rows.slice(0, last).map((_, r) => ys[r] + m.heights[r]);
      centreY = bounds.length ? bounds.reduce((best, y) => (Math.abs(y - middle) < Math.abs(best - middle) ? y : best)) : middle;
      const reach = diameter / 2 + v("space.2");
      rules = [["top", top, centreY - reach], ["bottom", centreY + reach, bottom]];
    }
    for (const [suffix, y1, y2] of rules) {
      if (y2 <= y1) continue;
      nodes.push(linePrimitive({ id: stableId(id, "implication-rule", c, suffix), role: "table-implication",
        x1: centreX, y1, x2: centreX, y2,
        style: { stroke: t("color.rule"), lineWidth: t("line.hairline"), dash: "dash" }, data }));
    }
    // On a filled band the disc is reversed - white, its chevron in the band's ink - or it is a dark disc on a dark band.
    const onBand = inHeader && table.headerFilled?.[c];
    const disc = onBand ? reversedType() : primary, chevron = onBand ? reversedFill(ink) : foreground(primary);
    nodes.push(ellipsePrimitive({ id: stableId(id, "implication-disc", c), role: "table-implication",
      frame: { x: centreX - diameter / 2, y: centreY - diameter / 2, width: diameter, height: diameter },
      style: box(disc), data: { ...data, arrowPart: 0, ...(inHeader ? { placement: "header" } : {}) } }));
    [[centreX - diameter * 0.11, centreY - diameter * 0.23, centreX + diameter * 0.12, centreY],
     [centreX + diameter * 0.12, centreY, centreX - diameter * 0.11, centreY + diameter * 0.23],
    ].forEach(([x1, y1, x2, y2], part) => nodes.push(linePrimitive({
      id: stableId(id, "implication-chevron", c, part), role: "table-implication", x1, y1, x2, y2,
      style: { stroke: chevron, lineWidth: t("line.standard") }, data: { ...data, arrowPart: part + 1 } })));
  });
  return { zebra, striped, quietVerdict };
}

// A bubble's padding above and below its figure, and the room its cell keeps under the pill for a `sub` line: the line
// and a small gap. The pill and the line are centred in the row as one stack.
const BUBBLE_PAD_Y = () => v("space.1");
const bubbleUnder = (layout) => (layout?.sub ? layout.sub.height + v("space.1") : 0);

/** Where cells sit: one pill per bubble column. Every cell centres in its row (drawTextCell). */
function cellPlacements(table) {
  const { m } = table;

  // A bubble column is one pill repeated, not a pill per figure: sized to its
  // own text each pill would make "6.7%" a visibly different object from
  // "29.7%", and the row's height a tall capsule whose size reads as a value
  // it does not carry. Every pill in a column takes the width of
  // the widest figure in it and the height of one line of type - the same pill
  // the change annotation puts a CAGR in - so the reader compares the numbers
  // and not the shapes.
  const isBubble = (cell) => cell && cell.type === "highlight" && cell.surface === "bubble";
  const bubbleText = new Map();
  m.cells.forEach((row, r) => row.forEach((cell, c) => {
    if (!isBubble(cell)) return;
    const block = m.layouts[r]?.[c]?.blocks?.[0];
    if (!block) return;
    const seen = bubbleText.get(c) ?? { width: 0, height: 0 };
    bubbleText.set(c, { width: Math.max(seen.width, block.width), height: Math.max(seen.height, block.height) });
  }));
  const BUBBLE_PAD_X = v("space.3");
  // `under`: the height kept beneath the pill for the cell's `sub` line (bubbleUnder), 0 for a figure alone.
  const bubblePill = (c, area, height, under = 0) => {
    const text = bubbleText.get(c) ?? { width: 0, height: 0 };
    const width = Math.min(text.width + 2 * BUBBLE_PAD_X, area.width - m.gap);
    const pillHeight = Math.min(text.height + 2 * BUBBLE_PAD_Y(), height - m.gap - under);
    return { x: area.x + (area.width - m.gap - width) / 2, y: area.y + (height - pillHeight - under) / 2, width, height: pillHeight };
  };
  return { bubblePill };
}

/**
 * One cell: its surface (a filled category, a highlight, a heat colour, a
 * bubble), then its content by type, the section number and icon it leads
 * with, and the rule under its row.
 */
function drawTableCell(table, cell, r, c) {
  const { id, props, m, xs, ys, nodes, bubblePill, labelTint, tint } = table;
  if (!cell) return;
  const l = m.layouts[r][c],
    height = sum(m.heights.slice(r, r + cell.rowSpan)),
    area = { x: xs[c], y: ys[r], width: m.widths[c], height };
  const cellId = stableId(id, "cell", r, c),
    data = {
      row: r,
      column: c,
      cellType: cell.type,
      rowSpan: cell.rowSpan,
      scale: cell.scale,
      value: cell.value,
      labelDisplay: cell.labelDisplay,
      numberDisplay: cell.numberDisplay,
    };
  const categoryTotal = props.treatment === "categories" && (m.rows[r].style ?? props.rowStyle) === "total";
  const band = categoryTotal ? t("color.surfaceMuted") : rowBand(m.rows[r].style ?? props.rowStyle);
  let fill = null;
  if (cell.type === "category" && categorySurface(cell, props) === "primary")
    fill = reversedFill(primary);
  // `surface: "bubble"` sets the value in a filled pill rather than a
  // tinted cell - the same device the change annotation uses on a chart, so
  // one column of an otherwise flat table carries the emphasis.
  const bubble = cell.type === "highlight" && cell.surface === "bubble";
  if (cell.type === "highlight") fill = bubble ? primary : table.quietVerdict ? null : t("color.componentPrimaryTint");
  if (cell.type === "heatmap")
    fill = heatFill(cell.scaleRecord, cell.value);
  if (cell.highlight === true) {
    if (cell.type === "heatmap")
      throw new Error(
        "Use an outline outside heatmap cells to preserve the declared colour scale",
      );
    fill = t("color.componentPrimaryTint");
  }
  if (categoryTotal) fill = c === 0 ? t("color.accent") : null;
  if (fill)
    nodes.push(
      rectPrimitive({
        id: cellId,
        role: bubble ? "table-bubble" : "table-cell",
        frame: bubble
          ? bubblePill(c, area, height, bubbleUnder(l))
          : {
              ...area,
              y: area.y + m.gap / 2,
              height: area.height - m.gap,
              width: area.width - m.gap,
            },
        style: bubble
          ? { fill, stroke: "none", lineWidth: t("line.hairline"), radius: t("radius.round") }
          : box(fill),
        data,
      }),
    );
  // `tone: "positive" | "negative"` on a text cell colours a signed change
  // (the "difference to prior year" rows of the financial tables).
  const onLabel = labelTint && c === 0 && !band;
  const groupLabel = (m.rows[r].style ?? props.rowStyle) === "group";
  const color = fill ? foreground(fill) : band ? foreground(band) : groupLabel ? primary : onLabel ? foreground(tint) : cell.tone === "positive" ? t("color.positive") : cell.tone === "negative" ? t("color.negative") : ink;
  const inner = {
    x: area.x + m.padding,
    y: area.y + m.paddingY,
    width: area.width - 2 * m.padding,
    height: height - 2 * m.paddingY,
  };
  const at = { r, c, l, height, area, cellId, data, band, fill, bubble, onLabel, color, inner };
  drawCellContent(table, cell, at);
  drawCellMarkers(table, cell, at);
  drawRowRule(table, cell, at);
}

/** The section number and the icon a category or text cell leads with. */
function drawCellMarkers(table, cell, at) {
  const { m, nodes } = table;
  const { cellId, data, fill, inner } = at;
  if (cell.sectionNumber !== undefined) {
    // The deck's one numbered disc, at the left of the cell on the label's
    // centre line; reversed (white disc, primary numeral) on a filled box.
    const diameter = m.sectionMarkerSize;
    nodes.push(...numberMarker({
      id: stableId(cellId, "section"),
      role: "table-section-marker",
      labelRole: "table-section-number",
      x: inner.x,
      y: inner.y + inner.height / 2 - diameter / 2,
      size: diameter,
      number: cell.sectionNumber,
      reverse: fill === primary,
      data: { ...data, sectionNumber: cell.sectionNumber, placement: "inline-start" },
    }));
  }
  if (ICON_LED_CELLS.has(cell.type) && cell.icon) {
    // The icon sits where the label starts: alone at the cell's left edge,
    // or just after the numbered disc when the row carries both.
    const size = Math.round(m.sectionMarkerSize * 1.5);
    const x = inner.x + (cell.sectionNumber !== undefined ? m.sectionMarkerSize + m.gap : 0);
    nodes.push(...iconMarker({ id: stableId(cellId, "icon"), role: "table-cell-icon", x, y: inner.y + inner.height / 2 - size / 2, size, icon: cell.icon, tone: fill === primary ? "inverse" : "accent", data: { ...data, icon: cell.icon } }));
  }
}

/** The rule under the cell's row: one continuous rule, split at the implication gutter, or none where zebra bands replace it. */
function drawRowRule(table, cell, at) {
  const { frame, props, m, nodes, zebra } = table;
  const { r, c, height, area, cellId, data } = at;
  // A group subheading draws its own heavier rule (drawRowBands).
  if ((m.rows[r].style ?? props.rowStyle) === "group") return;
  if (cell.type !== "implication" && r + cell.rowSpan < m.rows.length) {
    // One continuous rule per row unless the row is a run of filled
    // category boxes, whose slits are part of the design. The rule crosses
    // the implication gutter: split there, the verdict's rows stopped lining
    // up with the evidence they are read from.
    const continuous = props.treatment !== "categories" && cell.rowSpan === 1;
    if (zebra && continuous) { /* zebra bands replace the row rules */ } else if (!continuous || c === 0) nodes.push(
      line(
        stableId(cellId, "rule"),
        area.x,
        area.y + height,
        continuous ? frame.x + frame.width - m.gap : area.x + area.width - m.gap,
        area.y + height,
        "table-rule",
        { ...data, rule: "row" },
      ),
    );
  }
}

/** A cell's content, by its type; a type with no treatment of its own is set as text. */
function drawCellContent(table, cell, at) {
  const { l, bubble } = at;
  if (cell.blank) {
    // nothing to draw: a group row's continuation cells
  } else if (cell.type === "rag" || cell.type === "tag") drawStatusPill(table, cell, at);
  else if (cell.type === "lights") drawLights(table, cell, at);
  else if (cell.type === "progress") drawProgress(table, cell, at);
  else if (cell.type === "sparkline") drawSparkline(table, cell, at);
  else if (cell.type === "dot") drawDot(table, cell, at);
  else if (cell.type === "trend") drawTrend(table, cell, at);
  else if (cell.type === "check") drawCheck(table, cell, at);
  else if (cell.type === "photo") drawPhoto(table, cell, at);
  else if (cell.type === "logo" && l.mark) drawLabelledLogo(table, cell, at);
  else if (cell.type === "logo") drawLogo(table, cell, at);
  else if (cell.type === "implication") drawImplicationMark(table, cell, at);
  else if (bubble) drawBubbleLabel(table, cell, at);
  else if (cell.type === "bars") drawBars(table, cell, at);
  else if (cell.vertical) drawVerticalLabel(table, cell, at);
  else drawTextCell(table, cell, at);
}

/** A row-group label set on its side: laid out unturned along its rows, centred on its cell, then turned a quarter to read upwards. */
function drawVerticalLabel(table, cell, at) {
  const { nodes } = table;
  const { r, c, l, inner, color, data } = at;
  const block = l.blocks[0], width = Math.ceil(block.width) + 2;
  const cx = inner.x + inner.width / 2, cy = inner.y + inner.height / 2;
  nodes.push(textPrimitive({ id: stableId(table.id, "cell-text", r, c, 0), role: "table-cell-text", frame: { x: cx - width / 2, y: cy - block.height / 2, width, height: block.height }, text: block.text,
    style: { ...textStyle(l.bold, color, "center", l.size), lineHeight: block.lineHeight, rotate: -90 }, data: { ...data, textLayout: block, vertical: true } }));
}

/**
 * A status or a tag as a pill with its word. The word is set in whichever of the reversed white and the ink reads better
 * on the pill's own fill (onFill): white on every fill put white on the rule grey of a "not started" pill, 1.2:1 where a
 * brand's hairline is pale, and the build's own contrast gate refused the page.
 */
function drawStatusPill(table, cell, at) {
  const { m, nodes, putText } = table;
  const { l, height, area, cellId, data } = at;
  const { width: pw, height: ph, color: pc } = l.pill;
  const px0 = area.x + (area.width - m.gap - pw) / 2, py0 = area.y + (height - ph) / 2;
  const pillData = cell.type === "tag" ? { tone: cell.tone ?? "neutral" } : { state: cell.value };
  nodes.push(rectPrimitive({ id: stableId(cellId, "pill"), role: "table-status-pill", frame: { x: px0, y: py0, width: pw, height: ph }, style: { fill: pc, stroke: "none", lineWidth: t("line.hairline"), radius: t("radius.round") }, data: { ...data, ...pillData } }));
  putText(stableId(cellId, "pill-label"), "table-status-label", { x: px0, y: py0 + (ph - l.blocks[0].height) / 2, width: pw }, l.blocks[0], textStyle(true, foreground(pc), "center", "type.label"), { ...data, ...pillData });
}

/** Three lamps, the cell's state lit. */
function drawLights(table, cell, at) {
  const { m, nodes } = table;
  const { l, height, area, cellId, data } = at;
  const { dot, gap } = l.lights, total = 3 * dot + 2 * gap;
  const x0 = area.x + (area.width - m.gap - total) / 2, y0 = area.y + (height - dot) / 2;
  ["red", "amber", "green"].forEach((lamp, i) => nodes.push(ellipsePrimitive({ id: stableId(cellId, "lamp", lamp), role: "table-lamp", frame: { x: x0 + i * (dot + gap), y: y0, width: dot, height: dot }, style: { fill: cell.value === lamp ? t(LIGHT_STATES[lamp]) : t("color.chartGrid"), stroke: "none", lineWidth: t("line.hairline"), radius: t("radius.round") }, data: { ...data, lamp, lit: cell.value === lamp } })));
}

/** A progress track with its fill and percentage. */
function drawProgress(table, cell, at) {
  const { m, nodes, putText } = table;
  const { l, height, area, cellId, data, color, inner } = at;
  const { value, labelWidth, barHeight } = l.progress;
  const trackWidth = inner.width - labelWidth - m.gap, y0 = area.y + (height - barHeight) / 2;
  nodes.push(rectPrimitive({ id: stableId(cellId, "track"), role: "table-progress-track", frame: { x: inner.x, y: y0, width: trackWidth, height: barHeight }, style: box(t("color.chartGrid")), data }));
  if (value > 0) nodes.push(rectPrimitive({ id: stableId(cellId, "fill"), role: "table-progress-fill", frame: { x: inner.x, y: y0, width: trackWidth * value / 100, height: barHeight }, style: box(primary), data: { ...data, value } }));
  putText(stableId(cellId, "progress-label"), "table-progress-label", { x: inner.x + trackWidth + m.gap, y: area.y + (height - l.blocks[0].height) / 2, width: labelWidth }, l.blocks[0], textStyle(true, color, "right", "type.label"), data);
}

/**
 * A row's values as a small line on the row's own scale - its shape, the
 * reading a sparkline is for - with its last value printed beside it for the
 * level, and a dot on that last point.
 */
function drawSparkline(table, cell, at) {
  const { m, nodes, putText } = table;
  const { l, height, area, cellId, data, color, inner } = at;
  const { values, labelWidth } = l.spark;
  const width = inner.width - labelWidth - m.gap, top = area.y + (height - SPARK.height) / 2;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const point = (value, i) => ({ x: inner.x + (width * i) / (values.length - 1), y: top + SPARK.height - ((value - lo) / span) * SPARK.height });
  const points = values.map(point);
  points.slice(1).forEach((p, i) => nodes.push(linePrimitive({ id: stableId(cellId, "spark", i), role: "table-sparkline", x1: points[i].x, y1: points[i].y, x2: p.x, y2: p.y, style: { stroke: primary, lineWidth: t("line.standard") }, data })));
  const end = points.at(-1), dot = 5;
  nodes.push(ellipsePrimitive({ id: stableId(cellId, "spark-end"), role: "table-sparkline-end", frame: { x: end.x - dot / 2, y: end.y - dot / 2, width: dot, height: dot }, style: { fill: primary, stroke: primary, lineWidth: t("line.hairline"), radius: t("radius.round") }, data: { ...data, value: values.at(-1) } }));
  putText(stableId(cellId, "spark-label"), "table-sparkline-label", { x: inner.x + width + m.gap, y: area.y + (height - l.blocks[0].height) / 2, width: labelWidth }, l.blocks[0], textStyle(true, color, "right", "type.label"), data);
}

/** A dot, filled or open. */
function drawDot(table, cell, at) {
  const { m, nodes } = table;
  const { l, height, area, cellId, data } = at;
  const { size, on } = l.mark, x0 = area.x + (area.width - m.gap - size) / 2, y0 = area.y + (height - size) / 2;
  nodes.push(ellipsePrimitive({ id: stableId(cellId, "dot"), role: "table-dot", frame: { x: x0, y: y0, width: size, height: size }, style: { fill: on ? primary : "none", stroke: on ? "none" : t("color.rule"), lineWidth: t("line.hairline"), radius: t("radius.round") }, data: { ...data, on } }));
}

/** A trend ring with its arrow glyph, coloured by whether the move is better. */
function drawTrend(table, cell, at) {
  const { m, nodes, putText } = table;
  const { l, height, area, cellId, data } = at;
  const { size, key } = l.trend, x0 = area.x + (area.width - m.gap - size) / 2, y0 = area.y + (height - size) / 2;
  const color = t(l.trend.color);
  nodes.push(ellipsePrimitive({ id: stableId(cellId, "trend-ring"), role: "table-trend", frame: { x: x0, y: y0, width: size, height: size }, style: { fill: "none", stroke: color, lineWidth: t("line.standard"), radius: t("radius.round") }, data: { ...data, trend: key, better: l.trend.better } }));
  const glyph = measure(TREND_STATES[key].glyph, size, true, "type.compact");
  putText(stableId(cellId, "trend-glyph"), "table-trend-glyph", { x: x0, y: y0 + (size - glyph.height) / 2, width: size }, glyph, textStyle(true, color, "center", "type.compact"), { ...data, trend: key });
}

/** A check or cross mark. */
function drawCheck(table, cell, at) {
  const { m, nodes } = table;
  const { l, height, area, cellId, data } = at;
  const { size, on } = l.mark, x0 = area.x + (area.width - m.gap - size) / 2, y0 = area.y + (height - size) / 2;
  nodes.push(...stateMarker({ id: stableId(cellId, "check"), role: "table-check", x: x0, y: y0, size, state: on ? "yes" : "no", data }));
}

/** A photograph cropped to the row, or its slot with the alt line until it is supplied. */
function drawPhoto(table, cell, at) {
  const { nodes, putText } = table;
  const { l, height, area, cellId, data, inner } = at;
  const portraitWidth = isPortrait(cell.media) ? Math.min(inner.width, l.height * cell.media.width / cell.media.height) : inner.width;
  const box = { x: inner.x, y: area.y + (height - l.height) / 2, width: portraitWidth, height: l.height };
  if (cell.media.dataUri) {
    const photo = mediaNode({ id: stableId(cellId, "photo"), frame: box, props: cell.media, role: "table-photo", fit: "cover" });
    photo.data = { ...photo.data, ...data };
    nodes.push(photo);
  } else {
    nodes.push(rectPrimitive({ id: stableId(cellId, "photo-slot"), role: "table-photo-placeholder", frame: box,
      style: { fill: t("color.surfaceMuted"), stroke: t("color.rule"), lineWidth: t("line.hairline") }, data: { ...data, alt: cell.media.alt } }));
    putText(stableId(cellId, "photo-alt"), "table-photo-alt", { x: box.x + 4, y: box.y + (box.height - l.blocks[0].height) / 2, width: box.width - 8 },
      l.blocks[0], textStyle(false, t("color.textSecondary"), "center", "type.label"), data);
  }
}

/** A logo set before its label, on the label's first line. */
function drawLabelledLogo(table, cell, at) {
  const { m, nodes, putText } = table;
  const { l, height, area, cellId, data, color, inner } = at;
  const top = area.y + (height - l.height) / 2, label = l.blocks[0];
  const markBox = { x: inner.x + l.mark.x, y: top + (label.lineHeight - l.mark.height) / 2, width: l.mark.width, height: l.mark.height };
  nodes.push(cellMark(cell, markBox, cellId, { ...data, labelled: true }));
  putText(stableId(cellId, "text"), "table-cell-text", { x: inner.x + l.mark.slot + v("space.2"), y: top, width: inner.width - l.mark.slot - v("space.2") }, label, textStyle(cell.bold, color, "left", m.textSize), data);
}

/** A logo alone, sized to the common logo area; a flag alone, at the height its column's flags share. */
function drawLogo(table, cell, at) {
  const { nodes } = table;
  const { l, height, area, cellId, data, inner } = at;
  const slot = { x: inner.x, y: area.y + (height - l.height) / 2, width: inner.width, height: l.height };
  const drawable = markDrawable(cell.media), [w, h] = drawable ? [cell.media.width, cell.media.height] : [isFlag(cell.media) ? FLAG_ASPECT : 2, 1];
  const box = isFlag(cell.media) ? flagFrame(slot, w, h, { most: FLAG_CELL_HEIGHT }) : logoFrame(slot, w, h, { area: LOGO_AREA });
  nodes.push(cellMark(cell, box, cellId, { ...data, cellHeight: l.height, ...(isFlag(cell.media) ? {} : { logoArea: LOGO_AREA }) }));
}

/** A cell's mark in its box: the picture, or - its file still to come - the empty slot UNSOURCED_PICTURE counts. */
function cellMark(cell, frame, cellId, data) {
  if (!markDrawable(cell.media)) return flagPlaceholder({ id: stableId(cellId, "logo-placeholder"), role: "table-logo-placeholder", frame, data: { ...data, alt: cell.media.alt, ...(isFlag(cell.media) ? { flag: cell.media.flag } : {}) } });
  const logo = mediaNode({ id: stableId(cellId, "logo"), frame, props: cell.media, role: "table-logo" });
  logo.data = { ...logo.data, ...data };
  return logo;
}

/** The implication marker in its gutter cell. */
function drawImplicationMark(table, cell, at) {
  const { nodes } = table;
  const { height, area, cellId, data } = at;
  // `draw: false` keeps the gutter and leaves the row unmarked: the
  // `single` treatment draws one chevron for the whole table rather than
  // repeating it down every row.
  const diameter = v("icon.medium"),
    x = area.x + area.width / 2,
    y = area.y + height / 2;
  const arrowData = {
    ...data,
    relation: "implies",
    arrowVariant: "disc-chevron",
  };
  if (cell.draw !== false) nodes.push(
    ellipsePrimitive({
      id: stableId(cellId, "arrow", 0),
      role: "table-implication",
      frame: {
        x: x - diameter / 2,
        y: y - diameter / 2,
        width: diameter,
        height: diameter,
      },
      style: box(primary),
      data: { ...arrowData, arrowPart: 0 },
    }),
  );
  (cell.draw === false ? [] : [
    [x - diameter * 0.11, y - diameter * 0.23, x + diameter * 0.12, y],
    [x + diameter * 0.12, y, x - diameter * 0.11, y + diameter * 0.23],
  ]).forEach(([x1, y1, x2, y2], part) =>
    nodes.push(
      linePrimitive({
        id: stableId(cellId, "arrow", part + 1),
        x1,
        y1,
        x2,
        y2,
        role: "table-implication",
        style: {
          stroke: foreground(primary),
          lineWidth: t("line.standard"),
        },
        data: { ...arrowData, arrowPart: part + 1 },
      }),
    ),
  );
}

/** A bubble's figure, centred in its column's pill, and the cell's `sub` line centred under the pill. */
function drawBubbleLabel(table, cell, at) {
  const { m, putText, bubblePill, tint } = table;
  const { c, l, height, area, cellId, data, color, band, onLabel } = at;
  // The figure sits centred in its pill, not on the cell's own alignment:
  // a column of identical pills whose numbers are not on one centre line
  // reads as a column of near-misses.
  const pill = bubblePill(c, area, height, bubbleUnder(l));
  putText(stableId(cellId, "bubble-label"), "table-bubble-label",
    { x: pill.x, y: pill.y + (pill.height - l.blocks[0].height) / 2, width: pill.width },
    l.blocks[0], textStyle(true, color, "center", l.size), data);
  // The qualifier a text cell sets under its figure ("+18% since 2014"), here under the pill: in a bubble column it was
  // measured into the row's height and then never drawn. It sits on the row, not the pill, so it takes the row's type colour, on the pill's centre line.
  if (l.sub)
    putText(stableId(cellId, "cell-sub"), "table-cell-sub",
      { x: area.x, y: pill.y + pill.height + v("space.1"), width: area.width - m.gap },
      l.sub, textStyle(false, band ? foreground(band) : onLabel ? readableOn(t("color.textSecondary"), tint) : t("color.textSecondary"), "center", "type.label"), data);
}

/**
 * In-cell bars on the column's shared scale, each with its value: a value bar
 * from zero, a range or an upper bound as a tinted span between its ends, and
 * a lower bound as the bar to the bound left open past it by an arrow.
 */
function drawBars(table, cell, at) {
  const { props, m, nodes, putText, zebra } = table;
  const { r, c, l, height, area, cellId, data, band, fill, color, inner } = at;
  const plot = inner.width - l.labelWidth - m.gap,
    scale = cell.scaleRecord,
    xScale = value => inner.x + plot * (value - scale.min) / (scale.max - scale.min),
    zeroX = xScale(0),
    contentY = inner.y + (inner.height - l.height) / 2,
    focusSurface = fill || band || (props.highlightColumn === c ? t("color.accentTint") : zebra && table.striped.has(r) ? t("color.surfaceMuted") : t("color.surface"));
  if (scale.min < 0) nodes.push(line(stableId(cellId, "zero"), zeroX, area.y, zeroX, area.y + height, "table-bar-axis", { ...data, domain: [scale.min, scale.max] }));
  cell.values.forEach((value, i) => {
    const y = contentY + i * (l.rowHeight + m.gap),
      barHeight = v("space.4"),
      markColor = cell.markFocus ? SUBJECT : barColor(scale, i),
      labelColor = cell.markFocus
        ? contrastRatio(tokenValue(t("color.accent")), tokenValue(focusSurface)) >= 4.5 ? t("color.accent") : foreground(focusSurface)
        : color,
      markData = { ...data, ...(cell.markFocus ? { markFocus: true } : {}) };
    // A range or an upper bound claims no point inside its span, so the
    // span is drawn as a tint between its ends, outlined in the bar's
    // colour. A lower bound is the bar to the bound, left open past it
    // by an arrow: the true value lies further along.
    const spans = cell.bound === "range" || cell.bound === "upper",
      from = cell.bound === "range" ? cell.low : 0,
      barY = y + (l.rowHeight - barHeight) / 2,
      bound = cell.bound ? { bound: cell.bound, ...(spans ? { low: from } : {}) } : {};
    if (value !== 0 || spans)
      nodes.push(
        rectPrimitive({
          id: stableId(cellId, "bar", i),
          role: spans ? "table-bar-range" : "table-bar",
          frame: {
            x: Math.min(xScale(from), xScale(value)),
            y: barY,
            width: Math.abs(xScale(value) - xScale(from)),
            height: barHeight,
          },
          style: spans
            ? { ...box(t("color.componentPrimaryTint")), stroke: markColor, lineWidth: t("line.hairline") }
            : {
            ...box(markColor),
            ...((cell.markFocus || fill || band) && contrastRatio(tokenValue(markColor), tokenValue(cell.markFocus ? focusSurface : fill || band)) < 3
              ? { stroke: foreground(cell.markFocus ? focusSurface : fill || band), lineWidth: t("line.hairline") } : {}),
          },
          data: { ...markData, series: i, value, zeroX, domain: [scale.min, scale.max], ...bound },
        }),
      );
    if (cell.bound === "lower")
      nodes.push(
        linePrimitive({
          id: stableId(cellId, "open", i),
          role: "table-bar-open",
          x1: xScale(value),
          y1: barY + barHeight / 2,
          x2: Math.min(xScale(value) + v("space.4"), inner.x + plot),
          y2: barY + barHeight / 2,
          style: { stroke: markColor, lineWidth: t("line.standard") },
          data: { ...markData, series: i, value, ...bound, endArrow: true, endArrowType: "triangle" },
        }),
      );
    const label = measure(cell.labels?.[i] ?? formatValue(value, { ...scale, values: cell.scaleValues ?? cell.values }), l.labelWidth, true, l.size);
    putText(
      stableId(cellId, "value", i),
      "table-cell-text",
      { x: inner.x + plot + m.gap, y, width: l.labelWidth },
      label,
      {
        ...chartAnnotationStyle(),
        ...textStyle(true, labelColor, "right", l.size),
      },
      markData,
    );
  });
}

/**
 * A cell set as text - category, number, binary, Harvey ball, heatmap,
 * bullets - centred on its row where the row or the type asks for it, with
 * its mark (a binary tick or cross, a Harvey ball, a number disc) where it has one.
 */
function drawTextCell(table, cell, at) {
  const { l, inner } = at;
  // Every cell's content is centred in its row: a cell of one line beside a cell of three, an icon or a bar sat at the
  // top of the row while the marks beside it sat in its middle. A cell
  // that fills its row is where centring puts it anyway.
  const y = inner.y + (inner.height - l.height) / 2;
  const markerY = l.inlineSectionMarker ? y + (l.height - l.blockHeight) / 2 : y;
  if (cell.type === "binary") drawBinaryMark(table, cell, at);
  if (cell.type === "harvey" && !missing(cell.value)) drawHarveyBall(table, cell, at, markerY);
  if (cell.type === "number" && l.numberDisplay !== "plain") drawNumberDisc(table, cell, at);
  else drawCellText(table, cell, at, markerY);
}

/** A binary cell's tick, cross or dash. */
function drawBinaryMark(table, cell, at) {
  const { nodes } = table;
  const { l, height, area, cellId, data, inner } = at;
  const s = l.marker,
    markY = area.y + (height - s) / 2,
    x =
      cell.labelDisplay === "none"
        ? area.x + (area.width - s) / 2
        : inner.x,
    cy = markY + s / 2,
    pad = s * 0.16;
  const points =
    cell.value === "yes"
      ? [
          [x + pad, cy, x + s * 0.4, markY + s - pad],
          [x + s * 0.4, markY + s - pad, x + s - pad, markY + pad],
        ]
      : cell.value === "no"
        ? [
            [x + pad, markY + pad, x + s - pad, markY + s - pad],
            [x + pad, markY + s - pad, x + s - pad, markY + pad],
          ]
        : [[x + pad, cy, x + s - pad, cy]];
  points.forEach(([x1, y1, x2, y2], k) =>
    nodes.push(
      linePrimitive({
        id: stableId(cellId, "binary", k),
        x1,
        y1,
        x2,
        y2,
        role: "table-binary-mark",
        style: { stroke: ink, lineWidth: t("line.standard") },
        data,
      }),
    ),
  );
}

/** A Harvey ball: the track and the quarter sectors the rating fills. */
function drawHarveyBall(table, cell, at, y) {
  const { nodes } = table;
  const { l, cellId, data, inner } = at;
  // The same size the measurement reserved (a dense table reserves the
  // small marker), so the disc clears the word beside it.
  const discSize = l.marker ?? v("icon.medium");
  const disc = {
    x: inner.x,
    y,
    width: discSize,
    height: discSize,
  };
  nodes.push(
    ellipsePrimitive({
      id: stableId(cellId, "track"),
      role: "table-rating-track",
      frame: disc,
      style: box(t("color.chartGrid")),
      data,
    }),
  );
  if (cell.value === 4)
    nodes.push(
      ellipsePrimitive({
        id: stableId(cellId, "sector"),
        role: "table-rating-sector",
        frame: disc,
        style: box(primary),
        data,
      }),
    );
  else if (cell.value > 0)
    nodes.push(
      wedgePrimitive({
        id: stableId(cellId, "sector"),
        role: "table-rating-sector",
        frame: disc,
        startAngle: -90,
        endAngle: -90 + cell.value * 90,
        style: box(primary),
        data,
      }),
    );
}

/** A number set in a filled disc. */
function drawNumberDisc(table, cell, at) {
  const { m, nodes, putText } = table;
  const { l, height, area, cellId, data } = at;
  const diameter = l.numberMarker,
    width = l.numberWidth,
    cx = area.x + (area.width - m.gap) / 2,
    cy = area.y + height / 2,
    numberData = { ...data, numberDisplay: l.numberDisplay };
  nodes.push(
    ellipsePrimitive({
      id: stableId(cellId, "number-circle"),
      role: "table-number-circle",
      frame: {
        x: cx - width / 2,
        y: cy - diameter / 2,
        width,
        height: diameter,
      },
      style: {
        fill: primary,
        stroke: "none",
        lineWidth: t("line.hairline"),
        radius: t("radius.round"),
      },
      data: numberData,
    }),
  );
  putText(
    stableId(cellId, "number-value"),
    "table-number-value",
    { x: cx - width / 2, y: cy - l.blocks[0].height / 2, width },
    l.blocks[0],
    textStyle(true, foreground(primary), "center", l.size),
    numberData,
  );
}

/** The cell's lead, its text blocks (bulleted, for a bullets cell) and its sub-line, from `y` down. */
function drawCellText(table, cell, at, y) {
  const { id, m, nodes, putText, tint } = table;
  const { r, c, l, cellId, data, onLabel, color, inner } = at;
  if (l.lead) {
    putText(
      stableId(id, "cell-lead", r, c),
      "table-cell-text",
      { x: inner.x, y, width: inner.width },
      l.lead,
      textStyle(true, color, cell.align ?? "left", l.size),
      data,
    );
    y += l.lead.height + m.gap;
  }
  l.blocks.forEach((block, k) => {
    if (cell.type === "bullets")
      nodes.push(
        rectPrimitive({
          id: stableId(cellId, "bullet", k),
          role: "table-bullet",
          frame: {
            x: inner.x,
            y: y + (block.lineHeight - v("space.1")) / 2,
            width: v("space.1"),
            height: v("space.1"),
          },
          style: box(color),
          data,
        }),
      );
    // A heat cell prints a figure, and a figure aligns right (alignFigures): centred, a column whose cells took the
    // lightest shade - no visible cell around its figures - read as aligned differently from the filled ones beside it.
    const alignment =
      cell.type === "heatmap" || cell.type === "number"
        ? (cell.align ?? "right")
        : (cell.align ?? "left");
    putText(
      stableId(id, "cell-text", r, c, k),
      "table-cell-text",
      { x: inner.x + l.offset, y, width: inner.width - l.offset },
      block,
      textStyle(l.bold, color, alignment, l.size),
      data,
    );
    y += block.height + m.gap;
  });
  if (l.sub)
    putText(
      stableId(id, "cell-sub", r, c),
      "table-cell-sub",
      { x: inner.x + l.offset, y: y - m.gap, width: inner.width - l.offset },
      l.sub,
      textStyle(false, onLabel ? readableOn(t("color.textSecondary"), tint) : t("color.textSecondary"), cell.align ?? "left", l.size === "type.label" ? "type.label" : "type.label"),
      data,
    );
  if (l.by)
    putText(
      stableId(id, "cell-by", r, c),
      "table-cell-attribution",
      { x: inner.x, y: y - m.gap + (l.sub ? l.sub.height : 0) + v("space.1"), width: inner.width },
      l.by,
      textStyle(true, color, "right", "type.label"),
      data,
    );
}

/** The scale legends under the table: each scale's ramp, swatches or key. */
function drawTableLegends(table) {
  const { id, frame, m, nodes, putText } = table;
  let y =
    frame.y + m.headerHeight + sum(m.heights) + v("space.4");
  m.legends.forEach(
    ({ id: scaleId, scale, layout, entries, ramp, height: legendHeight }) => {
      const legendTop = y;
      if (ramp) {
        // Lowest figure, the shades in order, highest figure: one row.
        const row = Math.max(v("icon.medium"), ramp.name?.height ?? 0, ramp.low.height, ramp.high.height);
        const start = ramp.name ? frame.x + ramp.name.width + 1 + m.gap : frame.x;
        if (ramp.name) putText(stableId(id, "legend-name", scaleId), "table-legend", { x: frame.x, y: y + (row - ramp.name.height) / 2, width: ramp.name.width + 1 }, ramp.name, textStyle(false, ink, "left", m.textSize));
        putText(stableId(id, "legend-low", scaleId), "table-legend", { x: start, y: y + (row - ramp.low.height) / 2, width: ramp.low.width + 1 }, ramp.low, textStyle(true, ink, "left", m.textSize));
        const x0 = start + ramp.low.width + 1 + m.gap;
        for (let value = scale.min; value <= scale.max; value++) {
          nodes.push(rectPrimitive({ id: stableId(id, "legend-swatch", scaleId, value), role: "table-legend-swatch",
            frame: { x: x0 + (value - scale.min) * ramp.slot, y: y + (row - v("icon.medium")) / 2, width: ramp.slot, height: v("icon.medium") },
            style: box(heatFill(scale, value)), data: { heatStep: value } }));
        }
        // A hairline round the ramp: its lightest step is the page's own
        // white, and unframed it reads as a gap before the shades begin.
        nodes.push(rectPrimitive({ id: stableId(id, "legend-ramp", scaleId), role: "table-legend-swatch",
          frame: { x: x0, y: y + (row - v("icon.medium")) / 2, width: ramp.count * ramp.slot, height: v("icon.medium") },
          style: { fill: "none", stroke: t("color.rule"), lineWidth: t("line.hairline"), radius: t("radius.none") }, data: { heatRamp: true } }));
        putText(stableId(id, "legend-high", scaleId), "table-legend", { x: x0 + ramp.count * ramp.slot + m.gap, y: y + (row - ramp.high.height) / 2, width: ramp.high.width + 1 }, ramp.high, textStyle(true, ink, "left", m.textSize));
        y = legendTop + legendHeight;
        return;
      }
      putText(
        stableId(id, "legend", scaleId),
        "table-legend",
        { x: frame.x, y, width: frame.width },
        layout,
        textStyle(false, ink, "left", m.textSize),
      );
      y += layout.height + m.gap;
      if (scale.type === "heatmap") {
        const count = scale.max - scale.min + 1,
          slot = Math.min(v("space.8"), frame.width / count);
        if (slot < v("icon.medium"))
          throw new Error(
            "Heatmap domain is too large for a readable same-slide legend",
          );
        for (let value = scale.min; value <= scale.max; value++) {
          const fill = heatFill(scale, value),
            area = {
              x: frame.x + (value - scale.min) * slot,
              y,
              width: slot - m.gap,
              height: v("icon.medium"),
            };
          nodes.push(
            rectPrimitive({
              id: stableId(id, "legend-swatch", scaleId, value),
              role: "table-cell",
              frame: area,
              style: box(fill),
            }),
          );
          const label = measure(String(value), area.width, true, m.textSize);
          putText(
            stableId(id, "legend-value", scaleId, value),
            "table-cell-text",
            { ...area, y: y + (area.height - label.height) / 2 },
            label,
            textStyle(true, foreground(fill), "center", m.textSize),
          );
        }
        y += v("icon.medium") + m.gap;
      } else if (scale.type === "bars") {
        entries.forEach(
          ({ index: i, label, x: offsetX, y: offsetY, swatch }) => {
            const x = frame.x + offsetX,
              rowY = y + offsetY;
            nodes.push(
              rectPrimitive({
                id: stableId(id, "legend-swatch", scaleId, i),
                role: "table-legend-swatch",
                frame: {
                  x,
                  y: rowY + (v("icon.medium") - swatch) / 2,
                  width: swatch,
                  height: swatch,
                },
                style: box(barColor(scale, i)),
              }),
            );
            putText(
              stableId(id, "legend-series", scaleId, i),
              "table-legend",
              { x: x + swatch + m.gap, y: rowY, width: label.width + 1 },
              label,
              textStyle(false, ink, "left", m.textSize),
            );
          },
        );
      }
      y = legendTop + legendHeight;
    },
  );
}
