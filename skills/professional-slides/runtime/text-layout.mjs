import { activeDesignTokens } from "./design-context.mjs";
import { fontContext } from "./font-metrics.mjs";

const measurements=new Map();
const MAX_MEASUREMENTS=4096;
function cachedMeasurement(key,fn){if(measurements.has(key)){const value=measurements.get(key);measurements.delete(key);measurements.set(key,value);return structuredClone(value);}const value=fn();measurements.set(key,structuredClone(value));if(measurements.size>MAX_MEASUREMENTS)measurements.delete(measurements.keys().next().value);return value;}
// The bundled tables sum each character's advance with no kerning, so a string's width is the sum of its words' and
// spaces' widths, exactly, in integer font units. Words are measured once per font (Pretext's prepare) and lines are
// set by adding their units (its layout): no string is measured twice and no cache entry is copied.
const UNITS = new Map();
function unitsFor(ctx) {
  let entry = UNITS.get(ctx.font);
  if (!entry) {
    const { face, scale } = ctx.faceOf();
    const words = new Map();
    const of = (text) => { let u = words.get(text); if (u === undefined) { u = 0; for (const char of text) { const cp = char.codePointAt(0); u += face.advances[cp] ?? (cp === 0x20 ? face.space : face.default); } if (words.size > 200000) words.clear(); words.set(text, u); } return u; };
    entry = { of, scale };
    UNITS.set(ctx.font, entry);
  }
  return entry;
}
function measureWidth(ctx,text){if(ctx.backend==="table"){const {of,scale}=unitsFor(ctx);return {width:of(String(text))*scale};}return cachedMeasurement(JSON.stringify([ctx.font,text]),()=>({width:ctx.measureText(text).width}));}

// Line boxes sit on a 4px baseline grid: Arial's natural box is 1.117em, so every
// size rounds up to the next multiple of 4px (12pt → 20px, 14pt → 24px, 24pt → 36px).
export const BASELINE = 4;
export function lineBox(fontSizePt) {
  return Math.ceil((fontSizePt * 96 / 72 * 1.12) / BASELINE) * BASELINE;
}

// The share of its box a line may fill when the text keeps a reserve for the
// font engine: PowerPoint can set a line a little wider than it is measured
// here. Headings and chart labels keep it; a component measuring against the
// frame it draws in (the default, draw.mjs measureAt) does not.
export const ENGINE_RESERVE = 0.97;

// A word that is a figure: a number with what is set against it - a sign, a currency, a unit or scale ("150",
// "10.9%", "-1.1", "£885m", "4.5bn"). A bare year is a date, and a figure with punctuation after it ends a clause.
const FIGURE_WORD = /^\(?[~≈<>]?[+\-−–]?(?:[A-Z]{0,3}[$£€¥₹])?\d[\d,]*(?:\.\d+)?(?:%|pp|bps|x|×|bn|tn|mn|[kmb])?$/;
const YEAR_WORD = /^(?:1[89]|2[01])\d\d$/;
// A sign or a currency set apart from its number ("+ 4", "£ 12"), which it belongs to.
const LONE_MARK = /^[+\-−–$£€¥₹~≈]$/;
const figureWord = (word) => FIGURE_WORD.test(word) && !YEAR_WORD.test(word);
// A unit set apart from its figure ("12 pts", "5 bn", "10.9 %"): never set on a line of its own.
const UNIT_WORD = /^(?:%|‰|pp|pts?|bps|bn|tn|mn|m|k|x|×|million|billion|thousand|trillion)[.,;:)]?$/i;
/** Whether a line set before `next` may end on `word`: not on a figure, nor on a mark that belongs to the number after it. */
const holdsNext = (word, next) => next !== undefined && (LONE_MARK.test(word) || figureWord(word));
/**
 * A paragraph's words grouped where a line must not break, as `[first, last]` index ranges, each group one `fits`
 * allows on a line: a figure and the word after it, a lone sign or currency and its number. "with up to 150" over
 * "737 units" read as one figure, 150,737; and a unit or a "%" alone at the head of a line is a number broken from
 * what it measures. A group too wide for a line stays as words.
 */
function figureGroups(words, fits) {
  const groups = [];
  for (let i = 0; i < words.length; i++) {
    let j = i;
    while (j + 1 < words.length && holdsNext(words[j], words[j + 1]) && fits(i, j + 1)) j += 1;
    groups.push([i, j]);
    i = j;
  }
  return groups;
}
/** Whether a greedy setting broke a line after a figure, or put a unit at the head of a line: what `figureGroups` mends. */
const brokeFigure = (lines) => lines.some((line, i) => i < lines.length - 1 && (holdsNext(line.split(" ").at(-1), lines[i + 1].split(" ")[0]) || UNIT_WORD.test(lines[i + 1].split(" ")[0])));
/**
 * A paragraph set greedily, word by word, and set again with its figures kept whole (figureGroups) where the first
 * broke one - kept only where it costs no line: a figure keeps the word after it where it can, never at the price of a
 * longer paragraph. `set(groups)` sets the paragraph from `[first, last]` word ranges and returns `{ lines, ... }`.
 */
function settingFiguresWhole(words, fits, set) {
  const plain = set(words.map((_, i) => [i, i]));
  if (!brokeFigure(plain.lines)) return plain;
  const grouped = figureGroups(words, fits);
  if (grouped.length === words.length) return plain;
  const whole = set(grouped);
  return whole.lines.length <= plain.lines.length ? whole : plain;
}

// Wrap once, using the resolved font. The box is sized here; PowerPoint owns the final wrap.
export function measureText(text, width, { fontFamily = activeDesignTokens()?.["font.body"].value ?? "Arial", fontSize = 16, bold = false, wrapWidthRatio = 1 } = {}) {
  if (!(width > 0)) throw new Error("Text width must be positive");
  if (!(wrapWidthRatio > 0 && wrapWidthRatio <= 1)) throw new Error("Text wrap width ratio must be greater than zero and at most one");
  const ctx = fontContext();
  if (!ctx.hasFont(fontFamily)) throw new Error(`Required font is not installed: ${fontFamily}`);
  ctx.font = `${bold ? "bold" : "normal"} ${fontSize * 96 / 72}px "${fontFamily}"`;
  if (ctx.backend === "table") return measureTextPrepared(ctx, text, width, wrapWidthRatio, fontSize);
  const lines = [];
  const setWords = (words) => (groups) => {
    const out = [];
    let line = "";
    for (const word of groups.map(([i, j]) => words.slice(i, j + 1).join(" "))) {
      const candidate = line ? `${line} ${word}` : word;
      // Ordinary headings reserve font-engine tolerance; titles may use their full
      // measured width rather than create a spurious final-word wrap.
      if (line && measureWidth(ctx,candidate).width > width * wrapWidthRatio) {
        out.push(line);
        line = word;
      } else line = candidate;
      if (measureWidth(ctx,line).width > width + 0.01) throw new Error(`Unbreakable text exceeds its width: ${line} (${Math.ceil(measureWidth(ctx,line).width)}px in ${Math.floor(width)}px); widen its box, or shorten or hyphenate the word`);
    }
    out.push(line);
    return { lines: out };
  };
  for (const paragraph of String(text ?? "").split("\n")) {
    const words = paragraph.split(/\s+/);
    lines.push(...settingFiguresWhole(words, (i, j) => measureWidth(ctx, words.slice(i, j + 1).join(" ")).width <= width * wrapWidthRatio, setWords(words)).lines);
  }
  const lineHeight = lineBox(fontSize);
  return { source: String(text ?? ""), text: lines.join("\n"), lines, width: Math.max(...lines.map((line) => measureWidth(ctx,line).width)), lineHeight, height: lines.length * lineHeight };
}

// The same wrap set by adding word units: a candidate line's width is its line's units, a space's and the word's.
function measureTextPrepared(ctx, text, width, wrapWidthRatio, fontSize) {
  const { of, scale } = unitsFor(ctx);
  const space = of(" ");
  const lines = [], units = [];
  const setWords = (words) => (groups) => {
    const out = [], outUnits = [];
    let line = "", lineUnits = 0;
    for (const word of groups.map(([i, j]) => words.slice(i, j + 1).join(" "))) {
      const wordUnits = of(word);
      const candidate = line ? `${line} ${word}` : word, candidateUnits = line ? lineUnits + space + wordUnits : wordUnits;
      if (line && candidateUnits * scale > width * wrapWidthRatio) {
        out.push(line); outUnits.push(lineUnits);
        line = word; lineUnits = wordUnits;
      } else { line = candidate; lineUnits = candidateUnits; }
      if (lineUnits * scale > width + 0.01) throw new Error(`Unbreakable text exceeds its width: ${line} (${Math.ceil(lineUnits * scale)}px in ${Math.floor(width)}px); widen its box, or shorten or hyphenate the word`);
    }
    out.push(line); outUnits.push(lineUnits);
    return { lines: out, units: outUnits };
  };
  for (const paragraph of String(text ?? "").split("\n")) {
    // A group's units are its words' and the spaces between them, as `of` adds them for any string.
    const words = paragraph.split(/\s+/);
    const set = settingFiguresWhole(words, (i, j) => of(words.slice(i, j + 1).join(" ")) * scale <= width * wrapWidthRatio, setWords(words));
    lines.push(...set.lines); units.push(...set.units);
  }
  const lineHeight = lineBox(fontSize);
  return { source: String(text ?? ""), text: lines.join("\n"), lines, width: Math.max(...units.map((u) => u * scale)), lineHeight, height: lines.length * lineHeight };
}

// Styled runs share a single font family, point size and line box. Only emphasis
// varies; neither the author nor an adapter may independently reflow a run.
// What a run may vary beside its weight: `accent`, a phrase in the accent colour; `muted`, words in the secondary
// text colour beside the run before them (a chart heading's inline unit, set in the heading's own text box so the
// pair flows as one line in any font a viewer substitutes).
export const RUN_FLAGS = ['accent', 'muted'];
const runFlags = (run) => Object.fromEntries(RUN_FLAGS.filter((flag) => run[flag]).map((flag) => [flag, true]));
export function measureTextRuns(runs, width, { fontFamily = activeDesignTokens()?.["font.body"].value ?? "Arial", fontSize = 16, wrapWidthRatio = 1 } = {}) {
  if (!Array.isArray(runs) || !runs.length || runs.some(run => !run || typeof run.text !== 'string' || typeof run.bold !== 'boolean' || RUN_FLAGS.some(flag => run[flag] !== undefined && typeof run[flag] !== 'boolean') || Object.keys(run).some(key => !['text', 'bold', ...RUN_FLAGS].includes(key)))) throw new Error('Text runs require text and boolean bold (and optional boolean accent or muted) only');
  if (!(width > 0) || !(wrapWidthRatio > 0 && wrapWidthRatio <= 1)) throw new Error('Text runs require a positive width and valid wrap ratio');
  const ctx = fontContext();
  if (!ctx.hasFont(fontFamily)) throw new Error(`Required font is not installed: ${fontFamily}`);
  const source = runs.map(run => run.text).join('');
  let offset = 0;
  const ranges = runs.map(run => { const start = offset; offset += run.text.length; return { ...run, start, end: offset }; });
  const merge = parts => parts.reduce((result, part) => {
    if (!part.text) return result;
    if (result.at(-1)?.bold === part.bold && RUN_FLAGS.every(flag => Boolean(result.at(-1)?.[flag]) === Boolean(part[flag]))) result.at(-1).text += part.text;
    else result.push({ text: part.text, bold: part.bold, ...runFlags(part) });
    return result;
  }, []);
  const runWidth = parts => merge(parts).reduce((total, part) => {
    ctx.font = `${part.bold ? 'bold' : 'normal'} ${fontSize * 96 / 72}px "${fontFamily}"`;
    return total + measureWidth(ctx,part.text).width;
  }, 0);
  const wordRuns = (start, end) => ranges.filter(run => run.end > start && run.start < end).map(run => ({ text: source.slice(Math.max(start, run.start), Math.min(end, run.end)), bold: run.bold, ...runFlags(run) }));
  const lineRuns = [];
  offset = 0;
  for (const paragraph of source.split('\n')) {
    const at = offset;
    // Each word as its place in the source, so a group of words (figureGroups) is the span from its first to its last.
    const spans = [...paragraph.matchAll(/\S+/g)].map((match) => ({ text: match[0], start: at + match.index, end: at + match.index + match[0].length }));
    const setSpans = (groups) => {
      const out = [];
      let line = [];
      for (const [i, j] of groups) {
        const word = wordRuns(spans[i].start, spans[j].end);
        const candidate = merge([...line, ...(line.length ? [{ text: ' ', bold: line.at(-1).bold, ...runFlags(line.at(-1)) }] : []), ...word]);
        if (line.length && runWidth(candidate) > width * wrapWidthRatio) { out.push(line); line = merge(word); }
        else line = candidate;
        if (runWidth(line) > width + 0.01) throw new Error(`Unbreakable text exceeds its width: ${source.slice(spans[i].start, spans[j].end)} (${Math.ceil(runWidth(line))}px in ${Math.floor(width)}px); widen its box, or shorten or hyphenate the word`);
      }
      out.push(line);
      return { lines: out.map((parts) => parts.map((part) => part.text).join('')), runs: out };
    };
    const set = settingFiguresWhole(spans.map((span) => span.text), (i, j) => runWidth(merge(wordRuns(spans[i].start, spans[j].end))) <= width * wrapWidthRatio, setSpans);
    lineRuns.push(...set.runs);
    offset += paragraph.length + 1;
  }
  const lines = lineRuns.map(parts => parts.map(part => part.text).join(''));
  const measuredRuns = merge(lineRuns.flatMap((parts, index) => [...(index ? [{ text: '\n', bold: false }] : []), ...parts]));
  const lineHeight = lineBox(fontSize);
  return { source, sourceRuns: merge(runs), text: lines.join('\n'), lines, runs: measuredRuns.length ? measuredRuns : [{text:'',bold:false}], width: Math.max(...lineRuns.map(runWidth)), lineHeight, height: lines.length * lineHeight };
}

/**
 * Balanced wrapping, as CSS `text-wrap: balance` does it: the narrowest width
 * that still sets the text in as many lines as `width` does. Greedy wrapping
 * fills the first line and leaves the rest to the last, so nine two-line
 * titles in ten ended on one to three words ("...from 66% to / 54%") - a
 * widow the eye reads as a mistake. Greedy line count only falls as the width
 * grows, so a bisection finds the edge. `measure(width)` is the caller's own
 * measurement (plain text or runs); a width too narrow for its longest word
 * throws, and counts as too narrow. Returns `{ width, layout }`.
 */
export function balancedWrap(measure, width) {
  const full = measure(width);
  const count = full.lines.length;
  if (count < 2) return { width, layout: full };
  let lo = 0, hi = width;
  while (hi - lo > 1) {
    const mid = (lo + hi) / 2;
    let lines = Infinity;
    try { lines = measure(mid).lines.length; } catch { /* narrower than a word */ }
    if (lines <= count) hi = mid; else lo = mid;
  }
  const balanced = Math.min(width, Math.ceil(hi));
  return { width: balanced, layout: measure(balanced) };
}

// A letter or a digit: what a highlighted phrase must not run into.
const WORD_CHAR = /[\p{L}\p{N}]/u;

/**
 * Where `phrase` occurs in `text` as whole words, from `from`, or -1. An end
 * of the phrase that is a letter or a digit must meet a character that is
 * neither: "22" is not in "FY22", "29" is not in "2029" and "26 m" is not in
 * "26 months". Substring matching lit exactly those - half a year, half a
 * word - in the house colour. An end that is punctuation ("£38", "90%") is
 * matched as written. One rule for every place a highlight is matched: the
 * runs it becomes (accentRuns), the page's phrase pushed down to its points
 * (compose) and the compile check that the phrase is in a point (page-types).
 */
export function phraseAt(text, phrase, from = 0, { ignoreCase = false } = {}) {
  const source = ignoreCase ? String(text ?? "").toLowerCase() : String(text ?? "");
  const wanted = ignoreCase ? String(phrase ?? "").toLowerCase() : String(phrase ?? "");
  if (!wanted) return -1;
  const opens = WORD_CHAR.test(wanted[0]), closes = WORD_CHAR.test(wanted.at(-1));
  // A number carries its decimal point and thousands separator inside it:
  // "3" is not in "3.7", nor "800" in "9,800".
  const digit = (c) => /\d/.test(c ?? "");
  const separator = (c) => c === "." || c === ",";
  for (let at = source.indexOf(wanted, from); at >= 0; at = source.indexOf(wanted, at + 1)) {
    if (opens && at > 0 && WORD_CHAR.test(source[at - 1])) continue;
    if (digit(wanted[0]) && separator(source[at - 1]) && digit(source[at - 2])) continue;
    const end = at + wanted.length;
    if (closes && end < source.length && WORD_CHAR.test(source[end])) continue;
    if (digit(wanted.at(-1)) && separator(source[end]) && digit(source[end + 1])) continue;
    return at;
  }
  return -1;
}

/** Whether `phrase` occurs in `text` as whole words (phraseAt). */
export const hasPhrase = (text, phrase, options) => phraseAt(text, phrase, 0, options) >= 0;

/**
 * Split a sentence into runs at the phrases the page wants to carry in the
 * accent. This is the commonest emphasis in a well-made deck: the figure or the
 * finding is set in the house colour inside a sentence that otherwise reads as
 * ink ("Improved quality of care for patients"), rather than bolded whole or
 * split onto its own line. `phrases` is one string or several; each is matched
 * as whole words (phraseAt) wherever it appears. Unmatched phrases throw: a
 * highlight that does not occur in the text is a typo, and silently dropping
 * it hides the typo.
 *
 * Matched regardless of case, as the compile check matches it (page-types),
 * and cut from the text as written. Matched exactly, "Only one of five"
 * offered to "the only one of five" would pass compile and be drawn plain, and
 * every caller that took the page's phrase would have to find it again in the
 * text's own case before it could ask for the runs.
 */
export function accentRuns(text, phrases, { bold = true, accent = true, strict = true } = {}) {
  const list = (Array.isArray(phrases) ? phrases : phrases === undefined || phrases === null ? [] : [phrases])
    .map((phrase) => String(phrase ?? "").trim()).filter(Boolean);
  const source = String(text ?? "");
  if (!list.length) return null;
  const found = (phrase, from = 0) => phraseAt(source, phrase, from, { ignoreCase: true });
  // `strict: false` is for a block that is one of several (the items of a table
  // cell): the phrase belongs to one of them, and the caller checks that it
  // matched somewhere rather than in every block.
  if (!strict && !list.some((phrase) => found(phrase) >= 0)) return null;
  for (const phrase of list) {
    if (strict && found(phrase) < 0) {
      throw new Error(source.toLowerCase().includes(phrase.toLowerCase())
        ? `highlight "${phrase}" occurs in "${source}" only inside a longer word or number; highlight the whole word`
        : `highlight "${phrase}" does not occur in "${source}"`);
    }
  }
  // Matched on the whole source, so the boundary test sees the character
  // before each phrase; the runs are cut from the positions found.
  const runs = [];
  let from = 0;
  while (from < source.length) {
    const hits = list.map((phrase) => ({ phrase, at: found(phrase, from) })).filter((hit) => hit.at >= 0).sort((a, b) => a.at - b.at);
    if (!hits.length) { runs.push({ text: source.slice(from), bold: false }); break; }
    const { phrase, at } = hits[0];
    const [start, end] = wholeFigureSpan(source, at, at + phrase.length, from);
    if (start > from) runs.push({ text: source.slice(from, start), bold: false });
    runs.push({ text: source.slice(start, end), bold, ...(accent ? { accent: true } : {}) });
    from = end;
  }
  return runs.filter((run) => run.text.length);
}

// ---- Whole-figure emphasis (accentRuns) -------------------------------------
// A figure as a reader takes it in: an optional minus (not a hyphen inside a word), an optional currency sign, the
// number with its decimal point and thousands separators, and the sign or unit set tight after it ("%", "bn", "m");
// a range is one figure, its ends joined by a tight dash ("€1.2-1.5bn", "12–15%", "2029-31").
const FIGURE_ONE = String.raw`[€$£¥]?\d+(?:[.,]\d+)*(?:[%‰]|\p{L}+)?`;
const FIGURE = new RegExp(String.raw`(?:(?<![\p{L}\p{N}])[-−])?${FIGURE_ONE}(?:[-–—]${FIGURE_ONE})*`, "gu");

/**
 * The span `[start, end)` of an emphasised phrase in `source`, carried out to the ends of any figure either end falls
 * inside, never back before `floor` (where the previous run ended). phraseAt keeps a phrase from ending inside a
 * word or a number, but a range or the sign that opens or closes a figure is not a word: "€1.2" offered to
 * "€1.2-1.5bn" lit the range's low end and left "-1.5bn" plain, and "15" in "15%" left its sign behind. An emphasis
 * run is the whole figure or none of it.
 */
function wholeFigureSpan(source, start, end, floor = 0) {
  let from = start, to = end;
  for (const match of String(source).matchAll(FIGURE)) {
    const first = match.index, last = match.index + match[0].length;
    if (first >= to) break;
    if (first < from && from < last) from = Math.max(floor, first);
    if (first < to && to < last) to = last;
  }
  return [from, to];
}
// ---- end whole-figure emphasis ----------------------------------------------
