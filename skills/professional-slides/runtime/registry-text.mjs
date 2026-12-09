// The text blocks: the paragraph, the bullet list, the insight box, the
// callout, the evidence note and the panel, with the measures the composer
// sizes prose and lists by (`proseMeasure`, `measureProse`, `measureCaption`,
// `measureInsight`, `measureList`).
import { tokenValue, token, rectPrimitive, stableId, ellipsePrimitive, shapePrimitive, emphasisRuns, houseStyle, TOKENS, onFill, reversedFill, reversedType } from "./core.mjs";
import { accentRuns, balancedWrap } from "./text-layout.mjs";
import { markerSize, numberMarker, iconMarker, stateMarker, MARK_TOKENS } from "./marks.mjs";
import { setText, drawText, roleMeasure, settingOfAll, TEXT_ROLE_TOKENS, WIDOW } from "./text-roles.mjs";
import { BODY, INK, SURFACE, HAIRLINE, boxStyle, PRIMARY, PRIMARY_TINT, MUTED_SURFACE, RULE, WHITE,
  SMALL_RADIUS, openLine, SECONDARY, component, simpleList, refineVariantAxes } from "./registry-shared.mjs";


/**
 * Prose as a paragraph sets it: the widest line a paragraph runs to (the
 * measure cap), the narrowest a column of prose should be (45 characters),
 * and the height `text` takes at `width`. The composer sizes a column of
 * prose with these rather than handing it a track: a paragraph in a track
 * wider than the cap stops short of the track's right edge, and the rest of
 * the track is a strip of nothing down the page.
 */
export const proseMeasure = () => ({ widest: roleMeasure("body"), narrowest: Math.round(tokenValue(BODY) * 96 / 72 * 0.47 * 45) });
/** A panel caption's height at a width (paragraph variant "caption"). A caption is the panel's finding, the page's content: a note, at its measure. */
export const measureCaption = (text, width) => paragraphLayout({ text, variant: "caption" }, width).height;
export const measureProse = (text, width, heading) => paragraphLayout({ text, heading }, width).height;

/**
 * The runs a paragraph is set in: its own `runs` where it was given them, else
 * its `lead` in bold and its `highlight` - the page's phrase or its point's -
 * in the accent, where the text says them. The composer only says which; the
 * paragraph cuts the runs, so a paragraph built anywhere on a page takes its
 * emphasis the same way. A lead the page also highlights keeps the accent.
 */
function paragraphRuns({ text, runs, lead, highlight }) {
  if (runs) return runs;
  const phrases = [highlight ?? []].flat().filter((phrase) => typeof phrase === "string");
  if (!lead && !phrases.length) return null;
  const lit = (phrase) => phrases.some((p) => p.toLowerCase() === phrase.toLowerCase());
  return accentRuns(text, [...(lead ? [lead] : []), ...phrases], { strict: false })
    ?.map((run, at) => (lead && at === 0 && run.text === lead && !lit(lead) ? { text: run.text, bold: true } : run)) ?? null;
}

function insightLayout(frame, props) {
  // `items`: the closing block as two or three square-bulleted findings on the
  // band rather than one sentence running across it. A strong deck closes
  // a dense table this way - each line carries its own finding, and the reader
  // can take them one at a time.
  const list = Array.isArray(props.items) ? props.items.map((item) => String(item ?? "").trim()).filter(Boolean) : null;
  if (list && !list.length) throw new Error("Insight items need nonempty text");
  if (!list && (typeof props.text !== "string" || !props.text.trim())) throw new Error("Insight requires a nonempty synthesis sentence");
  if (props.align !== undefined && !["left", "center"].includes(props.align)) throw new Error("Insight alignment must be left or center");
  // A takeaway band: 16 px side padding, 12 px above and below one or two lines
  // of semibold body text, left-aligned (the gallery's grey band). The primary
  // variant carries a chevron disc at the left and reserves its width.
  // `plain` is the statement with no box around it: the label that sits above a
  // boxed takeaway. With no surface there is nothing to inset it from, so it
  // sits flush with the column and keeps only the reading gap under it.
  // `rule` (the editorial and journal close) is the statement under a hairline
  // with no box; `statement` (the keynote close) sets it a size larger beside
  // an accent bar. Both are open: nothing to inset the text from.
  const plain = ["plain", "rule", "statement"].includes(props.variant);
  const paddingX = plain ? 0 : tokenValue(token("space.4"));
  const paddingY = props.variant === "rule" ? tokenValue(token("space.3")) : plain ? tokenValue(token("space.2")) : tokenValue(token(!list && props.text.includes("\n\n") ? "space.5" : "space.3"));
  const bar = props.variant === "statement" ? 5 : 0;
  const marker = bar || ((props.variant ?? "tonal") === "primary" || props.marker === "chevron" ? tokenValue(token("icon.medium")) : 0);
  const markerGap = marker ? tokenValue(token("space.3")) : 0;
  // The insight is the page's finding, set in its roles (text-roles.mjs) at their reading measure: its heading a lead,
  // its sentence bold body text - a statement on the keynote close, in the display face on the editorial one - and its
  // findings bold body lines. In a band wider than the measure the sentence keeps the measure, and the band's width past
  // it is the band's.
  // The finding is read once, across the exhibit or column it closes: it spans that width (the `band` role), never stopping
  // at a reading measure with half its ground empty. Its statement variant is display-sized.
  const bodyRole = props.variant === "statement" ? "statement" : "band";
  const width = frame.width - 2 * paddingX - marker - markerGap;
  if (width <= 0) throw new Error("Insight width cannot contain its theme padding; give the insight a wider frame");
  const heading = props.heading ? setText("lead", props.heading, width) : null;
  const gap = heading ? tokenValue(token("space.2")) : 0;
  if (list) {
    const bulletGap = tokenValue(token("space.3"));
    const indent = tokenValue(token("space.4"));
    const rowGap = tokenValue(token("space.2"));
    const lines = list.map((text) => setText("body", text, width - indent, { bold: true }));
    const listHeight = lines.reduce((sum, line) => sum + line.height, 0) + rowGap * (lines.length - 1);
    const contentHeight = listHeight + (heading?.height ?? 0) + gap;
    return { body: null, lines, indent, bulletGap, rowGap, heading, width, paddingX, paddingY, gap, marker, markerGap, contentHeight, height: Math.max(contentHeight, marker) + 2 * paddingY, texts: [heading, ...lines] };
  }
  const setBody = (at) => setText(bodyRole, props.text, at, { bold: true, ...(props.variant === "rule" ? { face: "font.display" } : {}) });
  let body = setBody(width);
  // A sentence whose last line is a stub - a word or two under a third of the line above ("... passing it on in" /
  // "cheap fuel.") - is set at the narrowest width that keeps its line count, so its lines even out; the band keeps its
  // full width. Marked balanced, the export keeps those breaks.
  if (body.lines.length > 1 && body.lastFill < WIDOW) {
    const wrap = balancedWrap(setBody, width);
    if (wrap.width < width) body = { ...wrap.layout, balanced: true };
  }
  const contentHeight = body.height + (heading?.height ?? 0) + gap;
  return { body, bar, lines: null, heading, width, paddingX, paddingY, gap, marker, markerGap, contentHeight, height: (bar ? contentHeight : Math.max(contentHeight, marker)) + 2 * paddingY, texts: [heading, body] };
}

/**
 * The height an insight box needs at a width, in its own face and padding.
 * The composer's row of captioned panels shares one caption height; measured
 * with this rather than an Arial-14 estimate it never under-allocates the box.
 */
export const measureInsight = (frame, props) => insightLayout(frame, props);

/**
 * The height a body points list needs at a width, in its own face, markers and
 * gaps. A side column is narrowed against this rather than an Arial-14
 * estimate, which puts four lines where the page sets three and stops the
 * column narrowing a fifth of the track short.
 */
export const measureList = (frame, props) => bodyListLayout(frame, props.items, props).height;

// A reading note: the cream box a consulting page carries top-right to say how
// to read it, or to flag a caveat. Compact type, hairline caution border.
function calloutLayout(frame, props) {
  if (typeof props.text !== "string" || !props.text.trim()) throw new Error("Callout requires text");
  // `outline`: the insight box of the modern survey deck, an accent outline
  // with semibold accent copy at body size; otherwise a quiet cream note.
  const outline = props.tone === "outline";
  const paddingX = tokenValue(token(outline ? "space.4" : "space.3")), paddingY = tokenValue(token(outline ? "space.4" : "space.2"));
  const width = frame.width - 2 * paddingX;
  if (width <= 0) throw new Error("Callout has no text width; give the callout a wider frame");
  // A callout standing on the page is read as the page's content - how to read it, or its caveat - so it is set as body
  // text (its lead in bold) at the reading measure, not in caption type. A chart's annotation is the chart's furniture
  // and is the chart-callout's (chart-annotations.mjs), not this.
  const lead = props.lead?.trim() ? setText("body", props.lead, width, { bold: true }) : null;
  const body = setText("body", props.text, width, { bold: outline });
  const gap = lead ? tokenValue(token("space.2")) / 2 : 0;
  return { lead, body, paddingX, paddingY, gap, outline, height: (lead?.height ?? 0) + gap + body.height + 2 * paddingY, texts: [lead, body] };
}

function calloutNodes({ id, frame, props }) {
  let layout = calloutLayout(frame, props);
  // As with the insight: a box a few pixels short closes its vertical padding
  // (to a 4px floor) instead of failing.
  if (layout.height > frame.height + 0.01) {
    const paddingY = layout.paddingY - (layout.height - frame.height) / 2;
    if (paddingY < tokenValue(token("space.1")) - 0.01) throw new Error(`Callout overflows its ${frame.height}px box by ${Math.ceil(layout.height - frame.height)}px; give it the space or shorten the note`);
    layout = { ...layout, paddingY, height: frame.height };
  }
  const height = layout.outline && props.fill ? frame.height : layout.height;
  const color = layout.outline ? token("color.accent") : INK;
  const nodes = [rectPrimitive({ id: stableId(id, "surface"), role: "callout-surface", frame: { ...frame, height }, style: layout.outline ? boxStyle(SURFACE, token("color.accent"), HAIRLINE, token("radius.none")) : boxStyle(token("color.calloutTint"), props.tone === "caution" ? token("color.caution") : "none", HAIRLINE, token("radius.none")) })];
  let y = frame.y + layout.paddingY;
  const column = { x: frame.x + layout.paddingX, width: frame.width - 2 * layout.paddingX };
  if (layout.lead) {
    nodes.push(drawText(stableId(id, "lead"), "callout-lead", { ...column, y }, layout.lead, { color }));
    y += layout.lead.height + layout.gap;
  }
  nodes.push(drawText(stableId(id, "text"), "callout-text", { ...column, y }, layout.body, { color }));
  return nodes;
}

function insightNodes({ id, frame, props }) {
  const layout = insightLayout(frame, props), variant = props.variant ?? "tonal";
  // The content is centred in the frame, so a box a few pixels short of the
  // measured height gives the difference up from its padding rather than
  // failing: a caption sized by an estimate (a row of captioned panels shares
  // one height, measured in a different face) overflowed its 80px box by 2px.
  // The padding keeps a 4px floor on each side; only content taller than the
  // box less that floor is a sentence the box cannot hold.
  const floor = tokenValue(token("space.1"));
  const content = layout.bar ? layout.contentHeight : Math.max(layout.contentHeight, layout.marker);
  if (layout.height > frame.height && content + 2 * Math.min(floor, layout.paddingY) > frame.height) throw new Error(`Insight overflows its ${frame.height}px box by ${Math.ceil(layout.height - frame.height)}px even with its padding closed to ${floor}px; give it ${Math.ceil(layout.height - frame.height)}px more height or shorten the sentence`);
  const fill = variant === "primary" ? reversedFill(PRIMARY) : variant === "neutral" ? MUTED_SURFACE : variant === "dotted" ? "none" : PRIMARY_TINT;
  const foreground = variant === "primary" ? reversedType() : INK;
  const nodes = ["plain", "rule", "statement"].includes(variant) ? [] : [rectPrimitive({ id: stableId(id, "surface"), role: "insight-surface", frame, style: boxStyle(fill, "none", HAIRLINE, SMALL_RADIUS) })];
  if (variant === "rule") nodes.push(openLine(stableId(id, "rule"), frame.x, frame.y, frame.x + frame.width, frame.y, "insight-rule", RULE, HAIRLINE));
  if (variant === "statement") nodes.push(rectPrimitive({ id: stableId(id, "bar"), role: "insight-bar", frame: { x: frame.x, y: frame.y + layout.paddingY, width: layout.bar, height: layout.contentHeight }, style: boxStyle(token("color.accent"), "none", HAIRLINE, token("radius.none")) }));
  if (variant === "dotted") {
    // Native renderers collapse hairline dash presets into solid borders.
    // Resolve editable dots once so every adapter receives identical geometry.
    const diameter = tokenValue(HAIRLINE), gap = tokenValue(token("space.2")), seen = new Set();
    for (const [x, y, dx, dy, length] of [[frame.x, frame.y, 1, 0, frame.width], [frame.x, frame.y + frame.height - diameter, 1, 0, frame.width], [frame.x, frame.y, 0, 1, frame.height], [frame.x + frame.width - diameter, frame.y, 0, 1, frame.height]]) {
      const count = Math.max(1, Math.floor((length - diameter) / gap));
      for (let i = 0; i <= count; i++) {
        const dotX = x + dx * i * (length - diameter) / count, dotY = y + dy * i * (length - diameter) / count;
        const key = `${dotX.toFixed(5)}:${dotY.toFixed(5)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        nodes.push(ellipsePrimitive({ id: stableId(id, "border-dot", seen.size), role: "insight-border-dot", frame: { x: dotX, y: dotY, width: diameter, height: diameter }, style: boxStyle(RULE, "none", HAIRLINE, SMALL_RADIUS) }));
      }
    }
  }
  let y = frame.y + (frame.height - layout.contentHeight) / 2;
  const textX = frame.x + layout.paddingX + layout.marker + layout.markerGap;
  if (layout.marker && !layout.bar) {
    // Chevron disc: reversed on the primary band, primary on a tinted band.
    const size = layout.marker, mx = frame.x + layout.paddingX, my = frame.y + (frame.height - size) / 2;
    const discFill = variant === "primary" ? reversedType() : PRIMARY, chevron = variant === "primary" ? fill : WHITE;
    nodes.push(ellipsePrimitive({ id: stableId(id, "marker"), role: "insight-marker", frame: { x: mx, y: my, width: size, height: size }, style: boxStyle(discFill, discFill, HAIRLINE, token("radius.round")) }));
    nodes.push(shapePrimitive({ id: stableId(id, "marker-chevron"), role: "insight-marker-glyph", geometry: "iconPath", frame: { x: mx + size * 0.3, y: my + size * 0.28, width: size * 0.4, height: size * 0.44 }, style: { fill: "none", stroke: chevron, lineWidth: token("line.standard"), lineCap: "round" }, data: { paths: [{ points: [[0.2, 0], [0.8, 0.5], [0.2, 1]], closed: false }] } }));
  }
  if (layout.lines) {
    if (layout.heading) {
      nodes.push(drawText(stableId(id, "heading"), "insight-heading", { x: textX, y, width: layout.width }, layout.heading, { color: foreground, align: props.align ?? "left" }));
      y += layout.heading.height + layout.gap;
    }
    const square = tokenValue(token("space.1"));
    layout.lines.forEach((line, index) => {
      nodes.push(rectPrimitive({ id: stableId(id, "bullet", index), role: "insight-bullet", frame: { x: textX, y: y + line.lineHeight / 2 - square / 2, width: square, height: square }, style: boxStyle(foreground, foreground, HAIRLINE, token("radius.none")) }));
      nodes.push(drawText(stableId(id, "item", index), "insight-text", { x: textX + layout.indent, y, width: layout.width - layout.indent }, line, { color: foreground }));
      y += line.height + layout.rowGap;
    });
    return nodes;
  }
  for (const [part, measured] of [["heading", layout.heading], ["body", layout.body]]) {
    if (!measured) continue;
    // `highlight`: the phrase the reader should see first, set in the accent
    // inside the sentence. Accent only, never bold - an insight body is already
    // semibold, so the emphasis is colour and the measured width is unchanged.
    // On the filled so-what bar the accent often cannot read (a red accent on a
    // red bar); there the sentence drops to the regular weight and the phrase
    // stays bold (emphasisRuns). Narrower than the bold it was measured in, the
    // sentence cannot overflow its lines. A page-level highlight is offered to
    // every piece of the page's prose, and one that does not say it is simply
    // not emphasised.
    const fill = variant === "primary" ? PRIMARY : null;
    const emphasis = part === "body" && props.highlight ? emphasisRuns(measured.text, props.highlight, fill) : null;
    // Those runs are cut from the wrapped text, so they carry its line breaks,
    // and the PowerPoint emitter reads a break inside runs as a new paragraph:
    // a highlight that falls just after a wrap would split the band into two
    // paragraphs on export. The emitter prefers runs over the unwrapped source,
    // so those travel with the layout.
    const sourceRuns = emphasis && measured.source !== undefined ? emphasisRuns(measured.source, props.highlight, fill)?.runs ?? null : null;
    const node = drawText(stableId(id, part), `insight-${part}`, { x: textX, y, width: layout.width }, sourceRuns ? { ...measured, sourceRuns } : measured,
      { color: part === "heading" && variant !== "primary" ? PRIMARY : foreground, bold: !emphasis || emphasis.accent, align: props.align ?? "left", runs: emphasis ? emphasis.runs : undefined,
        data: measured.balanced ? { balanced: true } : {} });
    nodes.push(node);
    y += measured.height + layout.gap;
  }
  return nodes;
}

/**
 * Body list items are strings or { lead?, text?, icon?, state?, number? }. The
 * marker is one of: dot (a small ink square), number (the deck's numbered disc),
 * icon (a line icon in a ring), check (green tick / red cross by `state`).
 * "auto" picks number when any item carries a lead, dot otherwise.
 */
export function normalizeListItems(items) {
  if (!Array.isArray(items) || !items.length) throw new Error("Body bullet list needs nonempty text items");
  return items.map((item, index) => {
    const o = typeof item === "string" ? { text: item } : item && typeof item === "object" ? { ...item } : null;
    if (!o) throw new Error("Body bullet list needs nonempty text items");
    const lead = typeof o.lead === "string" && o.lead.trim() ? o.lead.trim() : null;
    const text = typeof o.text === "string" && o.text.trim() ? o.text.trim() : null;
    if (!lead && !text) throw new Error("Body bullet list needs nonempty text items");
    // `highlight`: the phrase (or phrases) inside the point that reads in the
    // house colour, which is how a well-made page emphasises the finding
    // inside a sentence rather than bolding the whole line.
    const highlight = o.highlight === undefined || o.highlight === null ? null : o.highlight;
    // `points`: sub-points under the item, each a short line set at an indent
    // with a dash - the way a strong executive summary develops a statement
    // into its parts ("the vision includes: - better data - planning ..."). A
    // sub-point is a string, or `{ lead, text }` whose bold lead runs into its
    // text after a colon ("Engines: the XWB-97 is shared with ...").
    const sub = (s) => (typeof s === "string" ? s.trim() : s && typeof s === "object" && !Array.isArray(s)
      ? { lead: typeof s.lead === "string" ? s.lead.trim() : "", text: typeof s.text === "string" ? s.text.trim() : "" } : null);
    if (o.points !== undefined && (!Array.isArray(o.points) || o.points.map(sub).some((s) => s === null || (typeof s === "string" ? !s : !s.lead && !s.text)))) {
      throw new Error("A point's sub-points are nonempty strings or { lead, text }");
    }
    const points = (o.points || []).map(sub);
    return { lead, text, icon: o.icon ?? null, state: o.state ?? null, highlight, number: o.number ?? index + 1, points };
  });
}

/** A lead that runs into its text ends on a stop: its own, or the one given. */
const stopped = (lead, stop) => (/[.:;!?\u2013\u2014-]$/.test(lead) ? lead : `${lead}${stop}`);
/** A sub-point's runs: a `{ lead, text }` sub-point sets its lead in bold before a colon; a string is plain (null). */
const subRuns = (sub) => (typeof sub === "string" ? null
  : [...(sub.lead ? [{ text: `${stopped(sub.lead, ":")}${sub.text ? " " : ""}`, bold: true }] : []), ...(sub.text ? [{ text: sub.text, bold: false }] : [])]);
const measureSub = (sub, width) => { const runs = subRuns(sub); return runs ? setText("body", null, Math.max(1, width), { runs }) : setText("body", sub, Math.max(1, width)); };
/** The runs a text node carries: bold or accented runs, the accent dropped on a dark ground where it would not read. */
const drawnRuns = (layout, inverse) => {
  const runs = layout?.runs;
  if (!runs || !runs.some((run) => run.bold || (run.accent && !inverse))) return {};
  return { runs: inverse ? runs.map(({ accent, ...run }) => run) : runs };
};

export function resolveListMarker(props) {
  const items = normalizeListItems(props.items);
  const marker = props.marker ?? "auto";
  // The plain marker follows the house style: a square dot, or a short dash.
  const house = houseStyle("style.listMarker") === "dash" ? "dash" : "dot";
  if (marker === "auto") return items.some((i) => i.icon) ? "icon" : items.some((i) => i.state !== null) ? "check" : items.some((i) => i.lead) ? "number" : house;
  // `bullet`: the house bullet whatever the items carry - led points too, which `auto` numbers.
  if (marker === "bullet") return house;
  // `none` is the prose column (a bold lead and its paragraph, nothing in the
  // gutter), `rule` sets a hairline over each item, the first too, instead of
  // marking it, and `letter` is A / B / C for options rather than steps - the
  // devices a strong deck uses where we only ever reached for the numbered disc.
  if (!["dot", "dash", "number", "letter", "icon", "icon-ring", "check", "none", "rule"].includes(marker)) throw new Error(`Unknown list marker: ${marker}`);
  return marker;
}

function bodyListLayout(frame, itemsIn, props = {}) {
  const items = normalizeListItems(itemsIn);
  const marker = resolveListMarker({ ...props, items: itemsIn });
  const disc = markerSize();
  // A well-made icon list sets the glyph alone in the house colour, about
  // twice the text line, with the text beside it and room between the rows -
  // not a small icon in a ring. `marker: "icon-ring"` keeps the ringed marker.
  const ringed = marker === "icon-ring";
  const iconSize = Math.round(disc * (ringed ? 1.5 : 1.75));
  const iconList = marker === "icon" || ringed;
  const plain = marker === "dot" || marker === "dash";
  // A prose or ruled column has nothing in its gutter, so the text starts at
  // the frame edge and the space goes to the measure instead of the marker.
  const bare = marker === "none" || marker === "rule";
  const markerWidth = plain || bare ? 0 : iconList ? iconSize : disc;
  const offset = bare ? 0 : plain ? tokenValue(token("space.4")) : markerWidth + tokenValue(token(iconList && !ringed ? "space.4" : "space.3"));
  const gap = tokenValue(token(marker === "rule" ? "space.4" : plain ? "space.2" : iconList && !ringed ? "space.4" : "space.3"));
  const leadGap = tokenValue(token("space.1"));
  const markerSquare = tokenValue(token("space.1"));
  if (frame.width <= offset) throw new Error("Body bullet list has no text width; give the list a wider frame");
  const width = frame.width - offset;
  // Every item is the page's content: body text at its reading measure (text-roles.mjs), its lead in bold, its
  // sub-points body text too - a list in a column wider than the measure keeps the measure and leaves the rest as air.
  const subIndent = tokenValue(token("space.5"));
  // `inlineLead`: the lead runs *into* the sentence in the house accent rather
  // than sitting above it in bold - the way a well-made icon list sets the
  // phrase that carries the finding. The item then measures as one block.
  const inlineLead = props.inlineLead === true;
  // `leadStop` ends a run-in lead (a stop by default, a colon on a bulleted list); `leadAccent: false` sets it in bold
  // ink rather than the house accent, so the reader sees a bold label and then the sentence it introduces.
  const leadStop = typeof props.leadStop === "string" ? props.leadStop : ".";
  const leadAccent = props.leadAccent !== false;
  const measured = items.map((item) => {
    if (inlineLead && item.lead && item.text) {
      // The lead keeps its accent beside a highlight in the text, and ends on a stop where it has none, so it never
      // reads as the first words of the sentence it runs into.
      const lead = stopped(item.lead.trim(), leadStop);
      const joined = `${lead} ${item.text}`;
      const highlights = [lead, ...[item.highlight ?? []].flat().filter((phrase) => phrase && phrase !== item.lead)];
      const runs = leadAccent
        ? accentRuns(joined, highlights, { bold: true, accent: true, strict: false }) || [{ text: joined, bold: false }]
        : [{ text: `${lead} `, bold: true }, ...(accentRuns(item.text, highlights.slice(1), { bold: true, accent: true, strict: false }) || [{ text: item.text, bold: false }])];
      const block = setText("body", null, width, { runs });
      const subs = item.points.map((sub) => measureSub(sub, width - subIndent));
      const subHeight = subs.reduce((sum, sub) => sum + sub.height, 0) + (subs.length ? leadGap * subs.length : 0);
      return { item, lead: null, text: block, subs, textHeight: block.height + subHeight, height: Math.max(block.height + subHeight, markerWidth) };
    }
    // A highlight inside the lead is set in the accent on the lead's own line;
    // inside the text it flows with the sentence.
    // `strict: false`: the page's own highlight is offered to every point, and
    // a point that does not say the phrase simply does not emphasise it.
    const leadRuns = item.lead ? accentRuns(item.lead, item.highlight, { bold: true, strict: false }) : null;
    const textRuns = item.text && !(leadRuns && leadRuns.some((run) => run.accent)) ? accentRuns(item.text, item.highlight, { bold: houseStyle("style.labelWeight") !== "regular", strict: false }) : null;
    const lead = item.lead ? (leadRuns && leadRuns.some((run) => run.accent) ? setText("body", null, width, { runs: leadRuns.map((run) => ({ ...run, bold: true })), bold: true }) : setText("body", item.lead, width, { bold: true })) : null;
    const text = item.text ? (textRuns ? setText("body", null, width, { runs: textRuns }) : setText("body", item.text, width)) : null;
    const subs = item.points.map((sub) => measureSub(sub, width - subIndent));
    const subHeight = subs.reduce((sum, sub) => sum + sub.height, 0) + (subs.length ? leadGap * subs.length : 0);
    const textHeight = (lead?.height ?? 0) + (lead && text ? leadGap : 0) + (text?.height ?? 0) + subHeight;
    return { item, lead, text, subs, textHeight, height: Math.max(textHeight, markerWidth) };
  });
  // A ruled list sets a hairline over each item, its lead close under it: rows read down the column, each opened by its
  // rule, where a rule between items with a full gap either side would box each sentence off.
  const ruleTop = marker === "rule" ? tokenValue(token("space.2")) : 0;
  if (ruleTop) measured.forEach((m) => { m.height += ruleTop; });
  const texts = measured.flatMap((m) => [m.lead, m.text, ...m.subs]);
  return { marker, offset, gap, leadGap, subIndent, ringed, ruleTop, markerSize: plain ? markerSquare : markerWidth, measured, height: measured.reduce((sum, m) => sum + m.height, 0) + gap * (items.length - 1), texts };
}

function bodyListNodes({ id, frame, props }) {
  const layout = bodyListLayout(frame, props.items, props);
  // A list over its height is the author's to cut, so it says by how much, in lines of body text.
  if (layout.height > frame.height + 0.01) {
    const over = Math.ceil(layout.height - frame.height), line = (layout.measured[0]?.text ?? layout.measured[0]?.lead)?.lineHeight ?? 20;
    throw new Error(`${id}: the column holds ${Math.ceil(layout.height)}px of content in ${Math.floor(frame.height)}px - over by ${over}px, about ${Math.ceil(over / line)} line${Math.ceil(over / line) === 1 ? "" : "s"} of body text (${line}px a line); cut that much from its points, or move a point elsewhere`);
  }
  // On a dark or primary panel the list reads in white: white text, white markers,
  // reversed number discs.
  const inverse = props.tone === "inverse";
  if (props.tone !== undefined && !["standard", "inverse"].includes(props.tone)) throw new Error(`Unknown bullet-list tone: ${props.tone}`);
  const INK_ = inverse ? reversedType() : INK;
  let y = frame.y;
  const nodes = [];
  layout.measured.forEach((m, index) => {
    const first = m.lead ?? m.text;
    const lineCentre = y + first.lineHeight / 2;
    const mid = y + m.height / 2;
    if (layout.marker === "dot") {
      nodes.push(rectPrimitive({ id: stableId(id, "marker", index), role: "list-marker", frame: { x: frame.x, y: lineCentre - layout.markerSize / 2, width: layout.markerSize, height: layout.markerSize }, style: boxStyle(INK_, INK_, HAIRLINE, token("radius.none")) }));
    } else if (layout.marker === "dash") {
      nodes.push(rectPrimitive({ id: stableId(id, "marker", index), role: "list-marker", frame: { x: frame.x, y: lineCentre - 0.5, width: tokenValue(token("space.2")), height: 1 }, style: boxStyle(INK_, INK_, HAIRLINE, token("radius.none")) }));
    } else if (layout.marker === "number" || layout.marker === "letter") {
      // `state: "open"` hollows the disc: a well-made ledger runs solid discs
      // for what is done and outlined ones for what is not, on one list.
      const hollow = m.item.state === "open";
      const label = layout.marker === "letter" ? String.fromCharCode(64 + Number(m.item.number || index + 1)) : m.item.number;
      nodes.push(...numberMarker({ id: stableId(id, "marker", index), role: "list-marker", x: frame.x, y: Math.max(y, lineCentre - layout.markerSize / 2), size: layout.markerSize, number: label, reverse: inverse || hollow }));
    } else if (layout.marker === "rule") {
      // A hairline over the item, the width of its column; the lead starts just under it.
      nodes.push(openLine(stableId(id, "rule", index), frame.x, y, frame.x + frame.width, y, "list-rule", inverse ? INK_ : RULE, HAIRLINE));
    } else if (layout.marker === "none") {
      // Nothing in the gutter; the lead carries the item.
    } else if (layout.marker === "check") {
      nodes.push(...stateMarker({ id: stableId(id, "marker", index), role: "list-marker", x: frame.x, y: Math.max(y, lineCentre - layout.markerSize / 2), size: layout.markerSize, state: m.item.state ?? "yes" }));
    } else {
      // A ringed icon centres on the item block, as on a feature row. A plain
      // glyph sits on the first line, the way a well-made icon list reads down
      // a column whose items run to three and four lines.
      const iconY = layout.ringed ? mid - layout.markerSize / 2 : Math.max(y, lineCentre - layout.markerSize / 2);
      // A RINGED marker is a marker, not the finding. Drawn in the house
      // primary it is a column of blue discs down the left of three sentences,
      // louder than the highlighted phrase inside them and saying nothing - so
      // the ring is a hairline and its glyph secondary. A bare glyph with no
      // ring keeps the accent: there it is the only mark the item has - but
      // only where the author named it. An item with no icon of its own falls
      // back to an "i" in a circle, and three of those down a column in the
      // house accent are three blue marks louder than the phrase they sit
      // beside, saying nothing the list did not already say. Unauthored, the
      // fallback is secondary.
      nodes.push(...iconMarker({ id: stableId(id, "marker", index), role: "list-icon", x: frame.x, y: iconY, size: layout.markerSize, icon: m.item.icon || "info", tone: inverse ? "inverse" : layout.ringed || !m.item.icon ? "muted" : "accent" }));
    }
    let ty = (layout.ringed && m.textHeight < m.height ? y + (m.height - m.textHeight) / 2 : y) + layout.ruleTop;
    const column = { x: frame.x + layout.offset, width: frame.width - layout.offset };
    if (m.lead) {
      nodes.push(drawText(stableId(id, "lead", index), "list-lead", { ...column, y: ty }, m.lead, { color: INK_, runs: m.lead.runs && m.lead.runs.some((run) => run.accent) && !inverse ? m.lead.runs : null }));
      ty += m.lead.height + (m.text ? layout.leadGap : 0);
    }
    if (m.text) nodes.push(drawText(stableId(id, "item", index), "list-item", { ...column, y: ty }, m.text, { color: INK_, runs: drawnRuns(m.text, inverse).runs ?? null }));
    if (m.text) ty += m.text.height;
    m.subs.forEach((sub, k) => {
      ty += layout.leadGap;
      const x = frame.x + layout.offset;
      nodes.push(rectPrimitive({ id: stableId(id, "sub-marker", index, k), role: "list-submarker", frame: { x: x + 4, y: ty + sub.lineHeight / 2 - 0.5, width: tokenValue(token("space.2")), height: 1 }, style: boxStyle(INK_, INK_, HAIRLINE, token("radius.none")) }));
      nodes.push(drawText(stableId(id, "sub", index, k), "list-subitem", { x: x + layout.subIndent, y: ty, width: frame.width - layout.offset - layout.subIndent }, sub, { color: INK_, runs: drawnRuns(sub, inverse).runs ?? null }));
      ty += sub.height;
    });
    y += m.height + layout.gap;
  });
  return nodes;
}

/**
 * A paragraph set in a column `width` wide, by its measurement and its drawing alike: its sentence in its role - `body`,
 * or `note` for a caption - at the role's reading measure, and its `heading`, where it has one, as a bold lead line of
 * body text over it. Returns both texts, the gap between them, the height and the width the ink takes.
 */
function paragraphLayout(props, width) {
  const runs = paragraphRuns(props);
  if (runs && runs.map((r) => r.text).join("") !== props.text) throw new Error("Paragraph emphasis must preserve exact text");
  const body = setText(props.variant === "caption" ? "band" : "body", props.text, width, runs ? { runs } : {});
  const head = paragraphHeading(props, width), gap = head ? tokenValue(token("space.1")) : 0;
  return { head, body, gap, height: (head ? head.height + gap : 0) + body.height, inkWidth: Math.max(body.width, head?.width ?? 0), texts: [head, body] };
}

function defineParagraph() {
  return component({ id: "paragraph", category: "text", tokens: ["font.body", "type.body", "type.compact", "color.ink", "color.textSecondary"], preferredSize: { width: 520, height: 180 }, sample: { text: "(Insert supporting statement)" }, render: ({ id, frame, props }) => {
    if (typeof props.text !== "string" || !props.text.trim()) throw new Error(`paragraph ${id} requires a non-empty text string; keep geometry in the component frame`);
    // `variant: "caption"` is the line under a panel: a note, the finding this
    // panel carries. A well-made page captions every panel in a row instead of
    // closing the page with one shared so-what. It is the panel's insight, and
    // its role says so: set at the foot of the body it is still the page's own
    // commentary, not a note in the footer.
    // `heading`: the paragraph's lead as a bold subheading on its own line
    // above it, so a column of prose reads by its leads before its sentences.
    const layout = paragraphLayout(props, frame.width), align = props.align || "left";
    // Content is never set below its size to fit: a paragraph its frame cannot hold is one to cut or move.
    if (layout.height > frame.height + 0.5) throw new Error(`${id} overflows its ${Math.floor(frame.height)}px box by ${Math.ceil(layout.height - frame.height)}px; split the page or cut the copy`);
    const nodes = layout.head ? [drawText(stableId(id, "lead"), "paragraph-lead", { x: frame.x, y: frame.y, width: frame.width }, layout.head, { align })] : [];
    const below = layout.head ? layout.head.height + layout.gap : 0;
    nodes.push(drawText(stableId(id, "text"), props.variant === "caption" ? "insight-caption" : "paragraph", { x: frame.x, y: frame.y + below, width: frame.width }, layout.body, { align, ...(props.variant === "caption" ? { color: token("color.textSecondary") } : {}) }));
    return { nodes };
  } });
}

/** A paragraph's subheading set at its width, a bold line of body text; null for a paragraph without one. */
function paragraphHeading(props, width) {
  const heading = typeof props.heading === "string" ? props.heading.trim() : "";
  if (!heading) return null;
  // A highlight inside the lead is set in the accent on the lead's line, as a point's lead is.
  const runs = accentRuns(heading, [props.highlight ?? []].flat().filter((phrase) => typeof phrase === "string"), { bold: true, strict: false });
  return setText("body", heading, width, runs?.some((run) => run.accent) ? { bold: true, runs: runs.map((run) => ({ ...run, bold: true })) } : { bold: true });
}

function defineBulletList() {
  return component({
    id: "bullet-list",
    takes: { points: [1, 8] },
    category: "text",
    tokens: [
      "font.body", "type.body", "type.label", "color.ink", "color.accent", "color.componentPrimary", "color.onPrimary", "color.rule",
      "space.1", "space.2", "space.3", "space.4", "space.5", "line.hairline", "radius.none", "radius.round"
    ],
    preferredSize: { width: 540, height: 240 },
    sample: { items: ["(Insert supporting point 1)", "(Insert supporting point 2)", "(Insert supporting point 3)"] },
    render: ({ id, frame, props }) => ({ nodes: simpleList({ id, frame, items: props.items, numbered: false, marker: "circle" }) })
  });
}

function defineInsight() {
  return component({
    id: "insight",
    // One point, as a statement: it holds a sentence at the page's width, where a paragraph would run too long a line.
    takes: { points: [1, 1] },
    reads: { minWidth: 280, maxWidth: 1160 },
    category: "section",
    role: "insight",
    tokens: [
      "color.band",
      "color.accent", "font.display", "radius.none", "color.componentPrimaryTint", "color.componentPrimary", "color.surfaceMuted",
      "color.rule", "color.onPrimary", "color.ink", "font.body", "type.heading", "type.body", "space.2", "space.3", "space.4", "space.5",
      "space.6", "line.hairline", "line.standard", "radius.small", "radius.round", "icon.medium"
    ],
    preferredSize: { width: 1160, height: 100 },
    sample: { text: "(Insert decision-relevant synthesis)" },
    render: input => ({ nodes: insightNodes(input) })
  });
}

function defineCallout() {
  return component({
    id: "callout",
    category: "section",
    role: "callout",
    tokens: [
      "color.calloutTint", "color.caution", "color.accent", "color.surface", "color.ink", "font.body", "type.compact", "type.body",
      "space.2", "space.3", "space.4", "line.hairline", "radius.none"
    ],
    preferredSize: { width: 360, height: 72 },
    sample: { text: "(Insert reading note)" },
    render: input => ({ nodes: calloutNodes(input) })
  });
}

function defineEvidenceNote() {
  return component({
    id: "evidence-note",
    category: "section",
    role: "evidence-note",
    tokens: [
      "color.componentPrimaryTint", "color.componentPrimary", "color.surfaceMuted", "color.rule", "color.onPrimary", "color.ink",
      "font.body", "type.heading", "type.body", "space.2", "space.3", "space.4", "space.5", "space.6", "line.hairline", "line.standard",
      "radius.small", "radius.round", "icon.medium"
    ],
    preferredSize: { width: 1160, height: 150 },
    sample: { heading: "Measurement basis", text: "(Insert scope, period or scenario assumptions)" },
    render: input => {
      if (!input.props.heading || !input.props.text) throw new Error("Evidence note requires heading and body");
      return {
        nodes: insightNodes({...input, props:{...input.props, variant:"neutral", align:"left"}}).map(node => ({
          ...node,
          role:node.role.replace("insight-", "evidence-note-")
        }))
      };
    }
  });
}

function definePanel() {
  return component({
    id: "panel", sizing: "fill",
    category: "section",
    role: "panel",
    tokens: [
      "color.band",
      "color.surface",
      "color.surfaceMuted",
      "color.componentPrimary",
      "color.rule",
      "color.ink",
      "color.onPrimary",
      "font.body",
      "type.heading",
      "type.compact",
      "line.hairline",
      "radius.none",
      ...[1, 2, 3, 4, 5, 6].map(index => `color.chartSeries${index}`)
    ],
    preferredSize: { width: 400, height: 240 },
    sample: { heading: "(Insert panel heading)", text: "(Insert panel description)" },
    render: ({ id, frame, props, tokens = TOKENS }) => {
      const tone = props.tone || "open";
      const seriesColorIndex = props.seriesColorIndex;
      if (seriesColorIndex !== undefined && (!Number.isInteger(seriesColorIndex) || seriesColorIndex < 0 || seriesColorIndex > 5))
        throw new Error("Panel seriesColorIndex must be an integer from zero to five");
      const fill = seriesColorIndex !== undefined
        ? token(`color.chartSeries${seriesColorIndex + 1}`)
        : tone === "primary" ? reversedFill(PRIMARY) : tone === "dark" ? reversedFill(INK) : tone === "muted" ? MUTED_SURFACE : SURFACE;
      const foreground = seriesColorIndex !== undefined
        ? onFill(fill)
        : tone === "primary" || tone === "dark" ? reversedType() : INK;
      const data = seriesColorIndex === undefined ? {} : { seriesKey: props.seriesKey ?? props.heading, colorIndex: seriesColorIndex };
      const L = panelLayout(frame, props);
      if (L.height > frame.height + 0.01) throw new Error(`Panel "${props.heading}" needs ${Math.ceil(L.height)}px for its heading and text and has ${Math.floor(frame.height)}px; shorten the text or give the panel more height`);
      const column = { x: frame.x + PANEL_PAD, width: frame.width - 2 * PANEL_PAD };
      return {
        nodes: [
          rectPrimitive({
            id: stableId(id, "surface"),
            role: "panel-surface",
            frame,
            style: boxStyle(fill, tone === "open" && seriesColorIndex === undefined ? RULE : fill, HAIRLINE, token("radius.none")),
            data
          }),
          drawText(stableId(id, "heading"), "panel-heading", { ...column, y: frame.y + PANEL_PAD }, L.heading, { color: foreground, data }),
          ...(L.body ? [drawText(stableId(id, "body"), "panel-body", { ...column, y: frame.y + PANEL_PAD + L.heading.height + L.gap }, L.body, { color: foreground, data })] : [])
        ]
      };
    }
  });
}

// A panel's heading is its lead and its text body copy, each at its reading measure (text-roles.mjs), inside the
// panel's padding: the panel is as tall as they are, and a frame shorter than that is refused rather than its text
// set in caption type to fit.
const PANEL_PAD = 10;
function panelLayout(frame, props) {
  if (typeof props.heading !== "string" || !props.heading.trim()) throw new Error("A panel requires a heading");
  const width = frame.width - 2 * PANEL_PAD;
  const heading = setText("lead", props.heading, width);
  const body = typeof props.text === "string" && props.text.trim() ? setText("body", props.text, width) : null;
  const gap = body ? tokenValue(token("space.1")) : 0;
  return { heading, body, gap, height: 2 * PANEL_PAD + heading.height + gap + (body?.height ?? 0), texts: [heading, body] };
}

/** Text blocks: the paragraph, bullet list, insight, callout, evidence note and panel. */
export function registerTextBlocks(registry) {
  const definitions = [defineParagraph(), defineBulletList(), defineInsight(), defineCallout(), defineEvidenceNote(), definePanel()];
  for (const definition of definitions) {
    refineVariantAxes(definition);
    if (definition.id === "bullet-list") {
      definition.tokens.push("type.body", "space.2", "space.4", ...MARK_TOKENS, "color.positive", "color.negative");
      const render = definition.render;
      definition.render = input => definition.resolveVariant(input.props) === "body" ? { nodes: bodyListNodes(input) } : render(input);
      definition.measureContent = ({ frame, props }) => {
        if (definition.resolveVariant(props) !== "body") throw new Error("Content measurement requires the body bullet-list variant");
        return bodyListLayout(frame, props.items, props);
      };
      definition.measureIntrinsic = input => definition.resolveVariant(input.props) === "body" ? definition.measureContent(input) : null;
    }
    if (definition.id === "paragraph") {
      definition.measureContent = ({ frame, props }) => {
        // Geometry-only layout probes have no copy yet; rendering still requires it.
        if (!Object.hasOwn(props ?? {}, "text")) return null;
        if (typeof props.text !== "string" || !props.text.trim()) throw new Error("paragraph requires a non-empty text string for measurement");
        const { body, height, inkWidth } = paragraphLayout(props, frame.width);
        return { ...body, height, inkWidth };
      };
      // How its lines break at a width (text-roles.mjs settingOf), for the engine weighing where it is set.
      definition.setting = ({ props, width }) => (typeof props?.text === "string" && props.text.trim() ? settingOfAll(paragraphLayout(props, width).texts) : null);
    }
    if (["insight", "evidence-note"].includes(definition.id)) definition.measureContent = ({ frame, props }) => { definition.resolveVariant(props); return insightLayout(frame, props); };
    if (definition.id === "callout") definition.measureContent = ({ frame, props }) => calloutLayout(frame, props);
    // Geometry-only layout probes have no copy yet; rendering still requires it.
    if (definition.id === "panel") definition.measureContent = ({ frame, props }) => (Object.hasOwn(props ?? {}, "heading") ? panelLayout(frame, props) : null);
    definition.tokens = [...new Set([...definition.tokens, ...TEXT_ROLE_TOKENS])];
    registry.set(definition.id, definition);
  }
  return registry;
}
