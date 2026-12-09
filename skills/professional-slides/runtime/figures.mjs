// The figure families that well-made decks use and the skill could not
// otherwise draw (RENDER, at the foot, lists them).
//
// These are diagram and statistic styles no other component draws: a column of large statistics, a
// flowchart, spectrum sliders, a layer stack, items placed into category
// columns, a rank table across periods, a two-sided flow, an icon array, rows
// carried by arrows, rows led by an icon tile and a row of capsule pillars. Each is drawn from the
// primitives every other component uses, so the PowerPoint emitter and the
// HTML renderer need nothing new, and each measures itself and refuses content
// it cannot set rather than overflowing.
import { token, tokenValue, stableId, ellipsePrimitive, linePrimitive, shapePrimitive, readableOn, emphasisRuns, cardMuted, reversedFill, reversedType, onFill } from "./core.mjs";
import { MARK_TOKENS, numberMarker, iconMarker } from "./marks.mjs";
import { measureAt, fillRect, measuredLabel } from "./draw.mjs";
import { mediaNode } from "./media.mjs";
import { setText, drawText, settingOfAll, TEXT_ROLE_TOKENS } from "./text-roles.mjs";
import { quoted } from "./text-contract.mjs";
import { ENGINE_RESERVE } from "./text-layout.mjs";
import { inSmallerScale } from "./value-format.mjs";

const PRIMARY = token("color.componentPrimary"), ACCENT = token("color.accent"), INK = token("color.ink"), MID = token("color.chartSeries1");
const WHITE = token("color.onPrimary"), SECONDARY = token("color.textSecondary"), RULE = token("color.rule");
const MUTED = token("color.surfaceMuted"), TINT = token("color.accentTint");
const FONT = token("font.body"), DISPLAY = token("font.display");
// Figures are set in the body face, bold: a display serif sets its digits as
// old-style figures of uneven height, and a column of "25.8%", "45%" and
// "14pp" reads as three sizes of number. Titles keep the display face.
const FIGURES = FONT;
const v = (id) => tokenValue(token(id));

export const FIGURE_TOKENS = Object.freeze([...new Set([...MARK_TOKENS,
  "color.componentPrimary", "color.accent", "color.accentTint", "color.ink", "color.onPrimary", "color.textSecondary", "color.chartSeries1",
  "color.rule", "color.surface", "color.surfaceMuted", "color.surfaceTint", "color.band", "font.body", "font.display", "type.metric", "type.heading", "type.body",
  "type.compact", "type.label", "space.1", "space.2", "space.3", "space.4", "space.5", "space.6", "space.8", "space.loose", "icon.medium",
  "line.hairline", "line.standard", "radius.none", "radius.small", "radius.round", ...TEXT_ROLE_TOKENS])]);

const style = (size, color = INK, bold = false, align = "left", font = FONT, valign = "top") =>
  ({ fontFamily: font, fontSize: token(size), color, bold, align, valign, wrap: false });
const measure = (value, width, size, bold = false, font = FONT) => measureAt(value, Math.max(1, width), { size, bold, font });
const label = measuredLabel;
// Every text a figure draws is set in its role (text-roles.mjs) and drawn as it was measured: the figure's own words -
// a step's name, a layer's text, a statistic's sentence - as the page's content at body size or larger, at their reading
// measure; the words read off a chart-like figure (a rank's entity, a sankey's node, a zone's name, an arrow's label) as
// its furniture; its numbers as figures and the numerals in its markers as marks. `set` measures, `put` draws.
const set = (role, value, width, options) => setText(role, String(value), Math.max(1, width), options);
const put = (id, nodeRole, at, layout, color, align = "left") => drawText(id, nodeRole, at, layout, { color, align });
const clean = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);
const between = (items, lo, hi, what) => {
  if (!Array.isArray(items) || items.length < lo || items.length > hi) throw new Error(`${what} takes ${lo} to ${hi} entries`);
  return items;
};
const line = (id, role, x1, y1, x2, y2, stroke = RULE, width = "line.hairline", data = {}) =>
  linePrimitive({ id, role, x1, y1, x2, y2, style: { stroke, lineWidth: token(width) }, data });

// A list of rows uses spare height to open its gaps evenly, as far as the page's loosest gap (`space.loose`), and is drawn
// from the top of its frame. It does not centre itself in a frame taller than that: centred there, the rows floated in
// the middle of their panel while the panel's heading stayed at the top, a band of air between the two. The list says
// how much height it uses instead (`listCeiling`, its `measureCeiling`), and the engine sizes the frame to it and sets
// the list in the free height as one group with whatever heads it (core.mjs `ceilingOf`).
const openedGap = (gap, room, rows) => (rows > 1 ? gap + Math.max(0, Math.min(room / (rows - 1), v("space.loose") - gap)) : 0);
const listCeiling = (layout, rowsOf = (L) => L.rows.length) => (frame, props) => {
  const L = layout(frame, props);
  return L.height + Math.max(0, rowsOf(L) - 1) * Math.max(0, v("space.loose") - L.gap);
};

/* --------------------------------------------------------------- stat-list */

// A column of large statistics, each with the line that says what it counts.
// A strong deck sets these down a dark side panel or in a two-column grid; the
// number is the figure, so it is set in the metric type and the sentence beside
// it at body size. Rows share the height they are given, capped so a short list
// does not turn into four islands.
//
// Each figure and its sentence are one group, and the rows are the groups: the figures are set right-aligned in a
// column as wide as the widest of them, so every figure ends the same small step (`space.4`) before its sentence and
// the step inside a row stays under the gap between rows (`space.5` at least). Left-aligned in a column sized to the
// widest, a short figure floated: a sales deck's "30+" and "22" stood 88px and 116px off their sentences while
// "4,000+" stood 24px off its own, and on a page with a picture to the left the short figures read as belonging to
// the picture (FIGURE_ADRIFT, gates/scene_gates.py).
function normalizeStats(props) {
  return between(props.items, 2, 6, "A stat list").map((item, i) => {
    if (!clean(item?.value)) throw new Error(`Stat ${i + 1} needs a value`);
    if (!clean(item?.text)) throw new Error(`Stat ${i + 1} needs the line that says what it counts`);
    if (String(item.value).length > 9) throw new Error(`Stat ${i + 1}: "${item.value}" is a sentence, not a statistic; keep the value to nine characters`);
    // A figure under one of its scale is set in the scale below (value-format.mjs inSmallerScale): "40k", not "0.04m".
    return { value: inSmallerScale(clean(item.value)), text: clean(item.text), icon: item.icon ?? null };
  });
}

export function statListLayout(frame, props) {
  const items = normalizeStats(props);
  const columns = props.variant === "grid" ? 2 : 1;
  const gap = v("space.5"), colGap = v("space.6");
  // A dark list is set inside its panel's padding, and measured there: measured at the panel's width, its sentences ran
  // 12px past the panel's right edge (the Manhattan deck's m43).
  const inset = props.tone === "dark" ? v("space.3") : 0;
  const colWidth = (frame.width - 2 * inset - colGap * (columns - 1)) / columns;
  const values = items.map((item) => set("figure", item.value, colWidth, { size: "type.metric" }));
  // The figures' column keeps the font engine's reserve (text-layout.mjs ENGINE_RESERVE): boxed exactly as wide as
  // "10.9%" measured, the figure was set a hair wider by the renderer, which broke the "%" onto a line of its own. A
  // number and its unit or sign are one word, and its box holds the word whole.
  const valueWidth = Math.min(colWidth * 0.42, Math.max(...values.map((m) => m.width)) / ENGINE_RESERVE);
  const textWidth = colWidth - valueWidth - v("space.4");
  if (textWidth < 120) throw new Error("A stat list is too narrow for its sentences; widen it or shorten the values");
  const texts = items.map((item) => set("body", item.text, textWidth));
  if (texts.some((m) => m.lines.length > 4)) throw new Error("Each statistic takes a sentence of four lines at most; move the rest into the note");
  const rows = items.map((item, i) => ({ item, value: values[i], text: texts[i], height: Math.max(values[i].height, texts[i].height) }));
  const perColumn = Math.ceil(rows.length / columns);
  const columnHeights = Array.from({ length: columns }, (_, c) => rows.slice(c * perColumn, (c + 1) * perColumn)
    .reduce((sum, r, i) => sum + r.height + (i ? gap : 0), 0));
  return { rows, columns, perColumn, colWidth, colGap, valueWidth, textWidth, gap, inset, height: Math.max(...columnHeights) + 2 * v("space.3") };
}

export function statListNodes({ id, frame, props }) {
  const L = statListLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The stat list needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; drop a statistic or shorten its sentence`);
  const dark = props.tone === "dark";
  const nodes = [];
  if (dark) nodes.push(fillRect(stableId(id, "panel"), "stat-panel", frame, PRIMARY));
  const pad = v("space.3");
  for (let c = 0; c < L.columns; c++) {
    const rows = L.rows.slice(c * L.perColumn, (c + 1) * L.perColumn);
    const natural = rows.reduce((sum, r) => sum + r.height, 0);
    const gap = openedGap(L.gap, frame.height - 2 * pad - natural - L.gap * (rows.length - 1), rows.length);
    let y = frame.y + pad;
    const x = frame.x + L.inset + c * (L.colWidth + L.colGap);
    rows.forEach((r, i) => {
      const rid = stableId(id, "stat", c * L.perColumn + i);
      nodes.push(put(stableId(rid, "value"), "stat-value", { x, y, width: L.valueWidth }, r.value, dark ? WHITE : ACCENT, "right"));
      nodes.push(put(stableId(rid, "text"), "stat-text", { x: x + L.valueWidth + v("space.4"), y: y + Math.max(0, (r.value.height - r.text.height) / 2), width: L.textWidth }, r.text, dark ? WHITE : INK));
      y += r.height;
      if (i < rows.length - 1) {
        nodes.push(line(stableId(rid, "rule"), "stat-rule", x, y + gap / 2, x + L.colWidth, y + gap / 2, dark ? WHITE : RULE));
        y += gap;
      }
    });
  }
  return nodes;
}

/* -------------------------------------------------------------------- flow */

// A flowchart: named steps and the arrows between them, laid out in columns by
// how many steps precede each one. A loop is a cycle, which has its own
// component; a flow that loops back is refused rather than drawn as a tangle.
function normalizeFlow(props) {
  const nodes = between(props.nodes, 3, 14, "A flow").map((node, i) => {
    if (!clean(node?.id) || !clean(node?.label)) throw new Error(`Flow step ${i + 1} needs an id and a label`);
    return { id: clean(node.id), label: clean(node.label), text: clean(node.text), tone: node.tone ?? null };
  });
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length) throw new Error("Flow step ids must be unique");
  const edges = (props.edges || []).map((edge, i) => {
    if (!ids.has(edge?.from) || !ids.has(edge?.to)) throw new Error(`Flow arrow ${i + 1} names a step that is not on the page`);
    if (edge.from === edge.to) throw new Error(`Flow arrow ${i + 1} points a step at itself`);
    return { from: edge.from, to: edge.to, label: clean(edge.label) };
  });
  if (!edges.length) throw new Error("A flow needs arrows; steps with no arrows between them are a list");
  // Layer by longest path from a source; a cycle never settles.
  const layer = new Map(nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass <= nodes.length; pass++) {
    let changed = false;
    for (const e of edges) if (layer.get(e.to) < layer.get(e.from) + 1) { layer.set(e.to, layer.get(e.from) + 1); changed = true; }
    if (!changed) break;
    if (pass === nodes.length) throw new Error("A flow cannot loop back on itself; draw a repeating sequence with the cycle component");
  }
  return { nodes, edges, layer };
}

// A labelled arrow's gutter: wide enough for its label on one or two lines,
// between the plain gutter and a limit that still leaves the steps their width.
const FLOW_GAP = 56, FLOW_LABEL_GAP_MAX = 150;
// How far a step grows past its measured height, and the gap between steps
// past the plain one, when the frame has the room: the flow is the exhibit,
// and a two-row flow drawn at its natural size in a 470px frame is a strip
// with 150px of air above it and below it.
const FLOW_STEP_GROWTH = 2.2, FLOW_GAP_GROWTH = 4;

export function flowLayout(frame, props) {
  const { nodes, edges, layer } = normalizeFlow(props);
  const layers = Math.max(...layer.values()) + 1;
  if (layers < 2) throw new Error("A flow needs at least two stages");
  const rowGap = v("space.4");
  // A label sits in the gutter it names, clear of both steps' frames, so the
  // gutter is measured on the widest label (up to two lines of it).
  const labelled = edges.filter((e) => e.label).map((e) => Math.ceil(set("tag", e.label, 1000).width) + 2 * v("space.2"));
  const wanted = labelled.length ? Math.min(FLOW_LABEL_GAP_MAX, Math.max(FLOW_GAP, Math.max(...labelled) / (Math.max(...labelled) > FLOW_LABEL_GAP_MAX ? 2 : 1))) : FLOW_GAP;
  const widthAt = (gap) => (frame.width - gap * (layers - 1)) / layers;
  const colGap = widthAt(wanted) >= 120 ? wanted : FLOW_GAP;
  const colWidth = widthAt(colGap);
  if (colWidth < 120) throw new Error("A flow this deep is too narrow to label; split it or use fewer stages");
  const inner = colWidth - 2 * v("space.3");
  const columns = Array.from({ length: layers }, () => []);
  // Order each column by where its predecessors sit, so arrows cross less.
  const order = new Map();
  for (const n of nodes) {
    const col = columns[layer.get(n.id)];
    const preds = edges.filter((e) => e.to === n.id).map((e) => order.get(e.from)).filter((o) => o !== undefined);
    const key = preds.length ? preds.reduce((a, b) => a + b, 0) / preds.length : col.length;
    col.push({ node: n, key });
    col.sort((a, b) => a.key - b.key);
    col.forEach((entry, i) => order.set(entry.node.id, i));
  }
  const boxes = new Map();
  let tallest = 0;
  columns.forEach((col, c) => {
    const measured = col.map(({ node }) => {
      const title = set("body", node.label, inner, { bold: true });
      const body = node.text ? set("body", node.text, inner) : null;
      if (title.lines.length > 3) throw new Error(`Flow step "${node.label}" is too long to label; shorten it`);
      const content = title.height + (body ? v("space.1") + body.height : 0) + 2 * v("space.3");
      return { node, title, body, content, height: content };
    });
    columns[c] = measured;
  });
  // Steps are peers, one box each: every step takes the tallest step's height, so a step whose copy runs a line longer
  // does not stand taller than the rest. Where the deepest column cannot hold that many full-height steps, each keeps
  // its own height.
  const step = Math.max(...columns.flat().map((m) => m.content));
  const even = Math.max(...columns.map((col) => col.length * step + rowGap * (col.length - 1)));
  if (!Number.isFinite(frame.height) || even <= frame.height) columns.flat().forEach((m) => { m.height = step; });
  columns.forEach((col, c) => {
    tallest = Math.max(tallest, col.reduce((s, m) => s + m.height, 0) + rowGap * (col.length - 1));
    col.forEach((m) => boxes.set(m.node.id, { ...m, column: c }));
  });
  // The steps and the gaps between them grow together to fill the frame's
  // height, up to FLOW_STEP_GROWTH and FLOW_GAP_GROWTH: the deepest column
  // sets the scale and every step takes it, so boxes stay one family.
  const deepest = columns.reduce((a, b) => (b.length > a.length ? b : a));
  const natural = deepest.reduce((s, m) => s + m.height, 0);
  const gaps = deepest.length - 1;
  const room = Number.isFinite(frame.height) ? frame.height : tallest;
  const scale = Math.max(1, Math.min(FLOW_STEP_GROWTH, (room - rowGap * gaps) / Math.max(1, natural)));
  const gap = gaps ? Math.max(rowGap, Math.min(rowGap * FLOW_GAP_GROWTH, (room - natural * scale) / gaps)) : rowGap;
  const grown = columns.map((col) => col.map((m) => m.height * scale));
  const height = Math.max(tallest, ...grown.map((hs) => hs.reduce((s, h) => s + h, 0) + gap * (hs.length - 1)));
  return { nodes, edges, columns, boxes, colWidth, colGap, rowGap, gap, scale, inner, natural: tallest, height: Math.min(height, Math.max(tallest, room)) };
}

// How tall a flow grows legibly: its deepest column at the full step and gap growth. Offered more, the flow stops
// there and the frame's spare height is the page's to place, not a band of air under the steps.
function flowCeiling(frame, props) {
  const L = flowLayout({ ...frame, height: Infinity }, props);
  return Math.max(L.natural, ...L.columns.map((col) => col.reduce((s, m) => s + m.height * FLOW_STEP_GROWTH, 0) + L.rowGap * FLOW_GAP_GROWTH * (col.length - 1)));
}

/**
 * Where an arrow's label goes: beside the arrow, pushed off the line along its
 * normal by half the label's extent, nearer the source than the head, and
 * clamped into the gutter so it never meets a step's frame. Of the two sides
 * it takes the first whose box no arrow crosses and no placed label touches:
 * a label centred on the line is struck through by it, a label set just
 * above a diagonal sits on its arrowhead, and two labels inside the wedge of a
 * branch sit on each other.
 */
function arrowLabelFrame(arrow, layout, gutter, arrows, taken) {
  const { x1, y1, x2, y2 } = arrow;
  const w = Math.min(gutter.width, Math.ceil(layout.width) + 2), h = layout.height;
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy) || 1;
  let nx = dy / length, ny = -dx / length;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const reach = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + 4;
  const crosses = (box, seg) => {
    const steps = Math.max(2, Math.ceil(Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) / 2));
    for (let i = 0; i <= steps; i++) {
      const px = seg.x1 + (seg.x2 - seg.x1) * i / steps, py = seg.y1 + (seg.y2 - seg.y1) * i / steps;
      if (px > box.x - 2 && px < box.x + box.width + 2 && py > box.y - 2 && py < box.y + box.height + 2) return true;
    }
    return false;
  };
  const touches = (box, other) => box.x < other.x + other.width + 2 && other.x < box.x + box.width + 2 && box.y < other.y + other.height + 2 && other.y < box.y + box.height + 2;
  const at = (t, side) => {
    const cx = x1 + dx * t + side * nx * reach, cy = y1 + dy * t + side * ny * reach;
    return { x: Math.max(gutter.x, Math.min(gutter.x + gutter.width - w, cx - w / 2)), y: cy - h / 2, width: w, height: h };
  };
  // Centred in the gutter, clear of the line over the label's whole width:
  // above it or below it. The side away from the arrows that share this
  // one's source or head comes first, so a branch's labels sit outside its
  // wedge rather than on each other inside it.
  const yAt = (o, px) => o.y1 + (o.y2 - o.y1) * (px - o.x1) / ((o.x2 - o.x1) || 1);
  const left = gutter.x + (gutter.width - w) / 2, ends = [yAt(arrow, left - 4), yAt(arrow, left + w + 4)];
  const above = { x: left, y: Math.min(...ends) - h - 5, width: w, height: h };
  const below = { x: left, y: Math.max(...ends) + 5, width: w, height: h };
  const mid = (x1 + x2) / 2;
  const siblings = arrows.filter((o) => o !== arrow && ((o.x1 === x1 && o.y1 === y1) || (o.x2 === x2 && o.y2 === y2)));
  const siblingsBelow = siblings.length && siblings.reduce((sum, o) => sum + yAt(o, mid), 0) / siblings.length > yAt(arrow, mid);
  const candidates = [...(siblings.length && !siblingsBelow ? [below, above] : [above, below]), ...[0.4, 0.3, 0.5, 0.2, 0.6].flatMap((t) => [at(t, 1), at(t, -1)])];
  const free = candidates.find((box) => arrows.every((seg) => !crosses(box, seg)) && taken.every((other) => !touches(box, other)));
  return free ?? candidates[0];
}

export function flowNodes({ id, frame, props }) {
  const L = flowLayout(frame, props);
  if (L.natural > frame.height + 0.01) throw new Error(`The flow needs ${Math.ceil(L.natural)}px and has ${Math.floor(frame.height)}px; drop the step descriptions or split the flow`);
  const out = [], placed = new Map();
  // The flow starts at the top of its frame. A column with fewer steps than
  // the deepest centres on the deepest column's span, so a merge sits level
  // with the pair that feeds it; the whole flow never floats in its frame.
  const span = Math.min(L.height, frame.height);
  L.columns.forEach((col, c) => {
    const x = frame.x + c * (L.colWidth + L.colGap);
    const used = col.reduce((s, m) => s + m.height * L.scale, 0) + L.gap * (col.length - 1);
    let y = frame.y + Math.max(0, (span - used) / 2);
    for (const m of col) {
      const h = m.height * L.scale;
      const box = { x, y, width: L.colWidth, height: h };
      placed.set(m.node.id, box);
      const tone = m.node.tone === "accent" ? ACCENT : m.node.tone === "muted" ? MUTED : PRIMARY;
      const ink = m.node.tone === "muted" ? INK : WHITE;
      out.push(fillRect(stableId(id, "step", m.node.id), "flow-step", box, tone, { radius: "radius.small" }));
      // The copy centres in a step that grew.
      const top = y + v("space.3") + (h - m.content) / 2;
      out.push(put(stableId(id, "label", m.node.id), "flow-step-label", { x: x + v("space.3"), y: top, width: L.inner }, m.title, ink, "center"));
      if (m.body) out.push(put(stableId(id, "text", m.node.id), "flow-step-text", { x: x + v("space.3"), y: top + m.title.height + v("space.1"), width: L.inner }, m.body, ink, "center"));
      y += h + L.gap;
    }
  });
  const arrows = L.edges.map((e) => {
    const a = placed.get(e.from), b = placed.get(e.to);
    return { a, b, x1: a.x + a.width, y1: a.y + a.height / 2, x2: b.x - 2, y2: b.y + b.height / 2 };
  });
  const taken = [];
  L.edges.forEach((e, i) => {
    const arrow = arrows[i], { a, b, x1, y1, x2, y2 } = arrow;
    out.push(line(stableId(id, "arrow", i), "flow-arrow", x1, y1, x2, y2, SECONDARY, "line.standard", { endArrow: true }));
    if (e.label) {
      const gutter = { x: a.x + a.width + 4, width: Math.max(1, b.x - a.x - a.width - 8) };
      const m = set("tag", e.label, gutter.width);
      const box = arrowLabelFrame(arrow, m, gutter, arrows, taken);
      taken.push(box);
      out.push(put(stableId(id, "arrow-label", i), "flow-arrow-label", box, m, SECONDARY, "center"));
    }
  });
  return out;
}

/* ---------------------------------------------------------------- spectrum */

// Sliders between two poles, one per dimension, with a marker where the subject
// sits. They suit mindsets and positioning: "fixed" to "growth",
// "reactive" to "creative". The pole names carry the scale, so there are no ticks.
//
// `segments: 3–7` turns each track into a row of discrete steps with the one the
// subject sits on filled: the familiar assessment scale ("impact on
// industry: very low … very high", "time to mainstream: 0–2 … 10+ years"). A
// judged grade is not a point on a continuum, and a slider drawn at 0.62 claims
// a precision the judgement does not have. `scale` names the steps once, above
// the first row; a row then needs only its own name, `left`.
function normalizeSpectrum(props) {
  const segments = props.segments === undefined ? null : Number(props.segments);
  if (segments !== null && !(Number.isInteger(segments) && segments >= 3 && segments <= 7)) throw new Error("A segmented spectrum takes 3 to 7 segments");
  if (props.scale !== undefined && (segments === null || !Array.isArray(props.scale) || props.scale.length !== segments || props.scale.some((step) => !clean(step)))) throw new Error("A spectrum's scale names every segment, in order, and needs `segments`");
  // `markers`: two or three things placed on every row - options, players, now
  // and target - each named once in a key over the track, the first the subject.
  const markers = props.markers === undefined ? null : between(props.markers, 2, 3, "A spectrum's markers").map((marker, i) => {
    if (!clean(marker?.id) || !clean(marker?.label)) throw new Error(`Spectrum marker ${i + 1} needs an \`id\` and a \`label\` for the key`);
    return { id: clean(marker.id), label: clean(marker.label) };
  });
  if (markers && segments !== null) throw new Error("Markers sit on the continuous spectrum; a segmented scale marks one level a row");
  return between(props.items, 2, 6, "A spectrum").map((item, i) => ({ ...spectrumRow(item, i, { markers, segments }), quotes: poleQuotes(item, i) }));
}

// `quotes: { left, right }`: what someone at each pole says - "There are many
// factors beyond my control" against "I can learn new things" - set under the
// row, the left quote under the left pole and the right under the right, each
// in quotation marks. A pole's voice is a sentence or two; past three lines in
// its half of the row it is a passage. A row carries its note or its quotes,
// not both: two kinds of text under one track read as one.
const QUOTE_LINES = 3;
function poleQuotes(item, i) {
  if (item?.quotes === undefined) return null;
  const quotes = item.quotes;
  if (!quotes || typeof quotes !== "object" || Array.isArray(quotes) || Object.keys(quotes).some((key) => !["left", "right"].includes(key)) || (!clean(quotes.left) && !clean(quotes.right)))
    throw new Error(`Spectrum row ${i + 1}'s \`quotes\` is { left, right }: what someone at each pole says, one of them at least`);
  if (clean(item.text)) throw new Error(`Spectrum row ${i + 1} carries a note (\`text\`) and its poles' quotes; one line of text under a track reads as one voice - keep the quotes, or the note`);
  if (clean(quotes.right) && !clean(item.right)) throw new Error(`Spectrum row ${i + 1} quotes its right pole, which it does not name; give the row its \`right\``);
  return { left: clean(quotes.left) ? quoted(quotes.left) : null, right: clean(quotes.right) ? quoted(quotes.right) : null };
}

/** One row's poles and where the subject sits: a value, a level of a segmented scale, or each marker's place. */
function spectrumRow(item, i, { markers, segments }) {
  if (markers) {
    if (!clean(item?.left) || !clean(item?.right)) throw new Error(`Spectrum row ${i + 1} needs both poles named`);
    const values = markers.map((marker) => Number(item.values?.[marker.id]));
    if (values.some((value) => !(value >= 0 && value <= 1))) throw new Error(`Spectrum row ${i + 1} places every marker - ${markers.map((marker) => marker.id).join(", ")} - at a fraction from 0 to 1 in \`values\``);
    return { left: clean(item.left), right: clean(item.right), values, text: clean(item.text) };
  }
  if (segments !== null) {
    if (!clean(item?.left)) throw new Error(`Spectrum row ${i + 1} needs its name in \`left\``);
    const level = Number(item.level);
    if (!(Number.isInteger(level) && level >= 1 && level <= segments)) throw new Error(`Spectrum row ${i + 1} sits on a segment from 1 to ${segments}; give its \`level\``);
    return { left: clean(item.left), right: clean(item.right), level, value: (level - 0.5) / segments, text: clean(item.text) };
  }
  if (!clean(item?.left) || !clean(item?.right)) throw new Error(`Spectrum row ${i + 1} needs both poles named`);
  const value = Number(item.value);
  if (!(value >= 0 && value <= 1)) throw new Error(`Spectrum row ${i + 1} places its marker at a fraction from 0 to 1`);
  return { left: clean(item.left), right: clean(item.right), value, text: clean(item.text) };
}

export function spectrumLayout(frame, props) {
  const items = normalizeSpectrum(props);
  const segments = props.segments === undefined ? null : Number(props.segments);
  const poleWidth = Math.min(200, frame.width * 0.2);
  // A segmented scale whose rows name no right-hand pole gives the track that column.
  const rightPole = segments === null || items.some((item) => item.right);
  const trackWidth = frame.width - (rightPole ? 2 : 1) * poleWidth - (rightPole ? 2 : 1) * v("space.4");
  if (trackWidth < 200) throw new Error("A spectrum is too narrow to show position; widen it");
  // The poles' quotes share the row under it, half each, a gutter between.
  const quoteWidth = (frame.width - v("space.5")) / 2;
  const rows = items.map((item, i) => {
    const left = set("body", item.left, poleWidth, { bold: true }), right = item.right ? set("body", item.right, poleWidth, { bold: true }) : null;
    const text = item.text ? set("note", item.text, trackWidth) : null;
    // A pole's voice is a quotation, the page's content: body text at its measure, never caption type.
    const quotes = item.quotes && Object.fromEntries(["left", "right"].map((side) => [side, item.quotes[side] ? set("body", item.quotes[side], quoteWidth) : null]));
    for (const side of ["left", "right"]) if (quotes?.[side] && quotes[side].lines.length > QUOTE_LINES)
      throw new Error(`Spectrum row ${i + 1}'s ${side} quote runs to ${quotes[side].lines.length} lines in its half of the row; a pole's voice is ${QUOTE_LINES} lines at most - cut it to the words that make the pole`);
    const said = quotes ? Math.max(quotes.left?.height ?? 0, quotes.right?.height ?? 0) : 0;
    const head = Math.max(left.height, right?.height ?? 0, 24);
    return { item, left, right, text, quotes, head, height: head + (text ? v("space.2") + text.height : 0) + (said ? v("space.2") + said : 0) };
  });
  const gap = v("space.5");
  const segGap = 4, segWidth = segments ? (trackWidth - segGap * (segments - 1)) / segments : 0;
  const scale = segments && props.scale ? props.scale.map((step) => set("axis", step, segWidth)) : null;
  const key = props.markers ? props.markers.map((marker) => set("legend", marker.label, trackWidth, { bold: true })) : null;
  const header = scale ? Math.max(...scale.map((m) => m.height)) + v("space.2") : key ? Math.max(...key.map((m) => m.height)) + v("space.4") : 0;
  return { rows, segments, segGap, segWidth, scale, key, header, rightPole, poleWidth, trackWidth, quoteWidth, gap, height: header + rows.reduce((s, r) => s + r.height, 0) + gap * (rows.length - 1) };
}

export function spectrumNodes({ id, frame, props }) {
  const L = spectrumLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The spectrum needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; drop a row or its note`);
  const out = [];
  const gap = openedGap(L.gap, frame.height - L.height, L.rows.length);
  let y = frame.y;
  const trackX = frame.x + L.poleWidth + v("space.4");
  const segX = (k) => trackX + k * (L.segWidth + L.segGap);
  if (L.scale) L.scale.forEach((m, k) => out.push(put(stableId(id, "scale", k), "spectrum-scale", { x: segX(k), y: y + L.header - v("space.2") - m.height, width: L.segWidth }, m, SECONDARY, "center")));
  // The key: each marker's dot and name, in a row centred over the track.
  const MARKER_FILLS = [ACCENT, PRIMARY, SECONDARY], keyDot = 10;
  if (L.key) {
    const widths = L.key.map((m) => keyDot + v("space.2") + m.width), total = widths.reduce((a, b) => a + b, 0) + v("space.5") * (widths.length - 1);
    let kx = trackX + (L.trackWidth - total) / 2;
    L.key.forEach((m, k) => {
      const ky = y + L.header - v("space.4") - m.height;
      out.push(ellipsePrimitive({ id: stableId(id, "key-dot", k), role: "spectrum-key-dot", frame: { x: kx, y: ky + (m.height - keyDot) / 2, width: keyDot, height: keyDot }, style: { fill: MARKER_FILLS[k], stroke: MARKER_FILLS[k], lineWidth: token("line.hairline") }, data: { marker: props.markers[k].id } }));
      out.push(put(stableId(id, "key-label", k), "spectrum-key-label", { x: kx + keyDot + v("space.2"), y: ky, width: m.width + 2 }, m, INK));
      kx += widths[k] + v("space.5");
    });
  }
  y += L.header;
  L.rows.forEach((r, i) => {
    const rid = stableId(id, "row", i), mid = y + r.head / 2, dot = 16;
    out.push(put(stableId(rid, "left"), "spectrum-pole", { x: frame.x, y: mid - r.left.height / 2, width: L.poleWidth }, r.left, INK, "right"));
    if (r.right) out.push(put(stableId(rid, "right"), "spectrum-pole", { x: trackX + L.trackWidth + v("space.4"), y: mid - r.right.height / 2, width: L.poleWidth }, r.right, ACCENT));
    // Each pole's voice under its own end of the row: the left quote set from the left edge, the right one to the right edge.
    if (r.quotes) {
      const qy = y + r.head + v("space.2");
      if (r.quotes.left) out.push(put(stableId(rid, "quote-left"), "spectrum-quote", { x: frame.x, y: qy, width: L.quoteWidth }, r.quotes.left, INK));
      if (r.quotes.right) out.push(put(stableId(rid, "quote-right"), "spectrum-quote", { x: frame.x + frame.width - L.quoteWidth, y: qy, width: L.quoteWidth }, r.quotes.right, INK, "right"));
    }
    if (L.segments) {
      for (let k = 0; k < L.segments; k++) out.push(fillRect(stableId(rid, "segment", k), k === r.item.level - 1 ? "spectrum-level" : "spectrum-segment", { x: segX(k), y: mid - 7, width: L.segWidth, height: 14 }, k === r.item.level - 1 ? ACCENT : MUTED, { data: { level: k + 1, selected: k === r.item.level - 1 } }));
      if (r.text) out.push(put(stableId(rid, "text"), "spectrum-text", { x: trackX, y: y + r.head + v("space.2"), width: L.trackWidth }, r.text, SECONDARY));
      y += r.height + gap;
      return;
    }
    if (r.item.values) {
      // Every marker on the bare track, the subject drawn last so it sits on top of a tie.
      out.push(fillRect(stableId(rid, "track"), "spectrum-track", { x: trackX, y: mid - 3, width: L.trackWidth, height: 6 }, MUTED, { radius: "radius.round" }));
      [...r.item.values.keys()].reverse().forEach((k) => {
        const value = r.item.values[k];
        out.push(ellipsePrimitive({ id: stableId(rid, "marker", props.markers[k].id), role: "spectrum-marker", frame: { x: trackX + L.trackWidth * value - dot / 2, y: mid - dot / 2, width: dot, height: dot }, style: { fill: MARKER_FILLS[k], stroke: WHITE, lineWidth: token("line.standard") }, data: { value, marker: props.markers[k].id } }));
      });
      if (r.text) out.push(put(stableId(rid, "text"), "spectrum-text", { x: trackX, y: y + r.head + v("space.2"), width: L.trackWidth }, r.text, SECONDARY, "center"));
      y += r.height + gap;
      return;
    }
    out.push(fillRect(stableId(rid, "track"), "spectrum-track", { x: trackX, y: mid - 3, width: L.trackWidth, height: 6 }, MUTED, { radius: "radius.round" }));
    out.push(fillRect(stableId(rid, "fill"), "spectrum-fill", { x: trackX, y: mid - 3, width: L.trackWidth * r.item.value, height: 6 }, TINT, { radius: "radius.round" }));
    out.push(ellipsePrimitive({ id: stableId(rid, "marker"), role: "spectrum-marker", frame: { x: trackX + L.trackWidth * r.item.value - dot / 2, y: mid - dot / 2, width: dot, height: dot }, style: { fill: ACCENT, stroke: WHITE, lineWidth: token("line.standard") }, data: { value: r.item.value } }));
    if (r.text) out.push(put(stableId(rid, "text"), "spectrum-text", { x: trackX, y: y + r.head + v("space.2"), width: L.trackWidth }, r.text, SECONDARY, "center"));
    y += r.height + gap;
  });
  return out;
}

/* ------------------------------------------------------------------ layers */

// A layer stack: bands one above another, each resting on the one below. A
// well-made deck draws architectures, capability stacks and hierarchies of need this
// way. The top band takes the accent; the rest step down in tone.
function normalizeLayers(props) {
  return between(props.layers, 2, 7, "A layer stack").map((layer, i) => {
    if (!clean(layer?.label)) throw new Error(`Layer ${i + 1} needs a label`);
    return { label: clean(layer.label), text: clean(layer.text) };
  });
}

// Each band is inset a little more than the one below it, so the stack reads as resting on its base rather than as a
// table of rows.
const LAYER_STEP = 10;

export function layersLayout(frame, props) {
  const layers = normalizeLayers(props);
  const labelWidth = Math.min(260, frame.width * 0.28), pad = v("space.4");
  // A layer's text is wrapped to the width its OWN band leaves beside the label. It was wrapped once, to the base
  // band's width, and drawn in every band: in the narrower bands above the base the ends of the lines ran past the
  // band's edge, white type on the white page, and read as cut off ("...the sky stays stub").
  const rows = layers.map((layer, i) => {
    const inset = (layers.length - 1 - i) * LAYER_STEP;
    const textWidth = frame.width - 2 * inset - labelWidth - 3 * pad;
    const title = set("body", layer.label, labelWidth, { bold: true });
    let text = null;
    if (layer.text) {
      try { text = set("body", layer.text, textWidth); } catch (error) {
        throw new Error(`The layer "${layer.label}" leaves ${Math.max(0, Math.floor(textWidth))}px for its text beside a ${Math.floor(labelWidth)}px label, and the text does not set in it: ${error.message}. Give the stack more width (commentary below it, not beside), or shorten that layer's text`);
      }
    }
    return { layer, title, text, inset, textWidth, height: Math.max(title.height, text ? text.height : 0) + 2 * v("space.3") };
  });
  const gap = v("space.1");
  return { rows, labelWidth, pad, gap, height: rows.reduce((s, r) => s + r.height, 0) + gap * (rows.length - 1) };
}

export function layersNodes({ id, frame, props }) {
  const L = layersLayout(frame, props);
  if (L.height > frame.height + 0.01) {
    // Name the layer to cut: the one whose text runs to the most lines in the width its band leaves.
    const longest = L.rows.reduce((a, r) => ((r.text?.lines.length ?? 0) > (a.text?.lines.length ?? 0) ? r : a));
    throw new Error(`The layer stack needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px, ${Math.ceil(L.height - frame.height)}px too many${longest.text ? `: "${longest.layer.label}" runs to ${longest.text.lines.length} lines in the ${Math.floor(longest.textWidth)}px its layer leaves for text` : ""}; shorten the descriptions, or give the stack more width`);
  }
  const stretch = Math.min(1.5, frame.height / L.height);
  const out = [];
  let y = frame.y + (frame.height - L.height * stretch) / 2;
  const tones = [ACCENT, PRIMARY];
  L.rows.forEach((r, i) => {
    const h = r.height * stretch, rid = stableId(id, "layer", i);
    const band = { x: frame.x + r.inset, y, width: frame.width - 2 * r.inset, height: h };
    const fill = i === 0 ? tones[0] : tones[1];
    out.push(fillRect(stableId(rid, "band"), "layer-band", band, fill, { radius: "radius.small" }));
    out.push(put(stableId(rid, "label"), "layer-label", { x: band.x + L.pad, y: y + (h - r.title.height) / 2, width: L.labelWidth }, r.title, WHITE));
    if (r.text) out.push(put(stableId(rid, "text"), "layer-text", { x: band.x + L.pad * 2 + L.labelWidth, y: y + (h - r.text.height) / 2, width: r.textWidth }, r.text, WHITE));
    y += h + L.gap;
  });
  return out;
}

/* --------------------------------------------------------------- placement */

// Items placed into the category that fits them: sectors sorted into "setback",
// "continued growth" and "accelerated", initiatives into horizons. The columns
// are the judgement; each item appears once, in one column.
function normalizePlacement(props) {
  const columns = between(props.columns, 2, 5, "A placement grid").map((col, i) => {
    if (!clean(col?.label)) throw new Error(`Placement column ${i + 1} needs a label`);
    return { label: clean(col.label), text: clean(col.text), icon: col.icon ?? null };
  });
  const items = between(props.items, 2, 30, "A placement grid's items").map((item, i) => {
    const column = Number.isInteger(item?.column) ? item.column : columns.findIndex((c) => c.label === item?.column);
    if (!clean(item?.label)) throw new Error(`Placed item ${i + 1} needs a label`);
    if (!(column >= 0 && column < columns.length)) throw new Error(`Placed item "${item.label}" names a column that is not on the page`);
    return { label: clean(item.label), column, highlight: Boolean(item.highlight) };
  });
  return { columns, items };
}

export function placementLayout(frame, props) {
  const { columns, items } = normalizePlacement(props);
  const gap = v("space.4"), width = (frame.width - gap * (columns.length - 1)) / columns.length;
  const inner = width - 2 * v("space.3");
  const heads = columns.map((c) => ({ title: set("body", c.label, inner - (c.icon ? 32 : 0), { bold: true }), text: c.text ? set("body", c.text, inner) : null }));
  const headHeight = Math.max(...heads.map((h) => h.title.height + (h.text ? v("space.1") + h.text.height : 0))) + 2 * v("space.3");
  // The items placed are what the page sorts - its content - set as body text in their tiles, bold where highlighted.
  const pills = items.map((item) => ({ item, m: set("body", item.label, inner, { bold: item.highlight }) }));
  const pillGap = v("space.2");
  const stacks = columns.map((_, c) => pills.filter((p) => p.item.column === c));
  const stackHeight = Math.max(...stacks.map((s) => s.reduce((sum, p) => sum + p.m.height + 2 * v("space.2"), 0) + pillGap * Math.max(0, s.length - 1)));
  return { columns, heads, stacks, width, inner, gap, headHeight, pillGap, height: headHeight + v("space.3") + stackHeight };
}

const PLACEMENT_TILE_GROW = 2.5;
export function placementNodes({ id, frame, props }) {
  const L = placementLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The placement grid needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; place fewer items`);
  // One tile height across the grid, the tallest label's, grown so the
  // longest column fills its well: tiles pinned to the top of tall wells left
  // a grey band across the foot of the page. Past two and a half times its
  // label a tile reads as a box with a word in it, and the rest stays well.
  const natural = Math.max(...L.stacks.flat().map((p) => p.m.height + 2 * v("space.2")));
  const most = Math.max(...L.stacks.map((stack) => stack.length));
  const room = frame.height - L.headHeight - 2 * v("space.3") - L.pillGap * (most - 1);
  // Where the tallest label repeated down the longest column would not fit, each tile keeps its own label's height.
  const uniform = natural <= room / most;
  const tileOf = (p) => (uniform ? Math.min(room / most, natural * PLACEMENT_TILE_GROW) : p.m.height + 2 * v("space.2"));
  const out = [];
  L.columns.forEach((col, c) => {
    const x = frame.x + c * (L.width + L.gap), cid = stableId(id, "column", c), head = L.heads[c];
    out.push(fillRect(stableId(cid, "head"), "placement-head", { x, y: frame.y, width: L.width, height: L.headHeight }, PRIMARY));
    let hx = x + v("space.3");
    if (col.icon) { out.push(...iconMarker({ id: stableId(cid, "icon"), role: "placement-icon", x: hx, y: frame.y + v("space.3"), size: 24, icon: col.icon, tone: "inverse" })); hx += 32; }
    out.push(put(stableId(cid, "label"), "placement-label", { x: hx, y: frame.y + v("space.3"), width: L.inner - (col.icon ? 32 : 0) }, head.title, WHITE));
    if (head.text) out.push(put(stableId(cid, "text"), "placement-text", { x: x + v("space.3"), y: frame.y + v("space.3") + head.title.height + v("space.1"), width: L.inner }, head.text, WHITE));
    out.push(fillRect(stableId(cid, "well"), "placement-well", { x, y: frame.y + L.headHeight, width: L.width, height: frame.height - L.headHeight }, MUTED));
    let y = frame.y + L.headHeight + v("space.3");
    L.stacks[c].forEach((p, i) => {
      const pid = stableId(cid, "item", i), tile = tileOf(p);
      out.push(fillRect(stableId(pid, "pill"), "placement-item", { x: x + v("space.2"), y, width: L.width - 2 * v("space.2"), height: tile }, p.item.highlight ? ACCENT : WHITE, { stroke: p.item.highlight ? "none" : RULE, radius: "radius.small" }));
      out.push(put(stableId(pid, "label"), "placement-item-label", { x: x + v("space.3"), y: y + (tile - p.m.height) / 2, width: L.inner }, p.m, p.item.highlight ? WHITE : INK, "center"));
      y += tile + L.pillGap;
    });
  });
  return out;
}


/* ---------------------------------------------------------- nested circles */

// A market sized as the share of it that can be served and the share that can
// be won (TAM, SAM, SOM), or any whole with the part of it inside the part:
// circles one inside the next, each sized by area, resting on one point, each
// figure named beside its circle on a leader. Each circle holds the next, so
// each value is at most the one before.
function normalizeNested(props) {
  const items = between(props.items, 2, 4, "Nested circles").map((item, i) => {
    if (!clean(item?.label)) throw new Error(`Circle ${i + 1} needs a label`);
    const value = Number(item.value);
    if (!(value > 0)) throw new Error(`Circle "${item.label}" needs a positive \`value\` to be sized by`);
    return { label: clean(item.label), value, display: clean(item.display) ?? String(item.value), text: clean(item.text) };
  });
  items.forEach((item, i) => { if (i && item.value > items[i - 1].value) throw new Error(`"${item.label}" sits inside "${items[i - 1].label}", so its value is at most ${items[i - 1].value}`); });
  return items;
}

export function nestedLayout(frame, props) {
  const items = normalizeNested(props);
  const labelWidth = Math.min(320, frame.width * 0.42), gap = v("space.6");
  const diameter = Math.min(frame.width - labelWidth - gap, Number.isFinite(frame.height) ? frame.height : Infinity, 420);
  if (diameter < 160) throw new Error("Nested circles need more room; widen the frame");
  const largest = items[0].value;
  const circles = items.map((item) => ({ item, d: diameter * Math.sqrt(item.value / largest),
    figure: set("figure", item.display, labelWidth), name: set("body", item.label, labelWidth, { bold: true }), text: item.text ? set("note", item.text, labelWidth) : null }));
  return { items, circles, diameter, labelWidth, gap, height: diameter };
}

export function nestedNodes({ id, frame, props }) {
  const L = nestedLayout(frame, props);
  const out = [], fills = [MUTED, TINT, PRIMARY, ACCENT];
  const width = L.diameter + L.gap + L.labelWidth, x0 = frame.x + (frame.width - width) / 2, bottom = frame.y + (frame.height + L.diameter) / 2, cx = x0 + L.diameter / 2;
  L.circles.forEach((c, i) => out.push(ellipsePrimitive({ id: stableId(id, "circle", i), role: "nested-circle", frame: { x: cx - c.d / 2, y: bottom - c.d, width: c.d, height: c.d },
    style: { fill: fills[i], stroke: i ? "none" : RULE, lineWidth: token("line.hairline") }, data: { label: c.item.label, value: c.item.value } })));
  // Each circle named at the height of its top, on a leader from the top to the column at the right; the labels keep
  // their order down the column and never overlap, so a leader may bend down to its label.
  const lx = x0 + L.diameter + L.gap;
  let floor = frame.y;
  L.circles.forEach((c, i) => {
    const top = bottom - c.d, block = c.figure.height + c.name.height + (c.text ? v("space.1") + c.text.height : 0);
    const y = Math.max(floor, top - c.figure.height / 2);
    out.push(line(stableId(id, "leader", i), "nested-leader", cx, top, lx - v("space.2"), y + c.figure.height / 2, SECONDARY));
    out.push(put(stableId(id, "figure", i), "nested-figure", { x: lx, y, width: L.labelWidth }, c.figure, i === L.circles.length - 1 ? ACCENT : INK));
    out.push(put(stableId(id, "name", i), "nested-label", { x: lx, y: y + c.figure.height, width: L.labelWidth }, c.name, INK));
    if (c.text) out.push(put(stableId(id, "text", i), "nested-text", { x: lx, y: y + c.figure.height + c.name.height + v("space.1"), width: L.labelWidth }, c.text, SECONDARY));
    floor = y + block + v("space.3");
  });
  if (floor > frame.y + frame.height + 0.01) throw new Error(`The circles' labels need ${Math.ceil(floor - frame.y)}px and have ${Math.floor(frame.height)}px; shorten their lines`);
  return out;
}

/* -------------------------------------------------------------------- venn */

// Two or three sets and what they share, drawn schematically - equal circles,
// their overlaps where the sets meet - with each set named in its own part and
// each overlap named in its lens. The areas say nothing about size: a Venn
// sized to its counts is a different, area-true figure.
function normalizeVenn(props) {
  const sets = between(props.sets, 2, 3, "A Venn diagram's sets").map((set, i) => {
    if (!clean(set?.id) || !clean(set?.label)) throw new Error(`Set ${i + 1} needs an \`id\` and a \`label\``);
    return { id: clean(set.id), label: clean(set.label), text: clean(set.text) };
  });
  const ids = new Set(sets.map((set) => set.id));
  const overlaps = (props.overlaps || []).map((o, i) => {
    const members = Array.isArray(o?.sets) ? o.sets.map(String) : [];
    if (members.length < 2 || members.some((m) => !ids.has(m)) || new Set(members).size !== members.length) throw new Error(`Overlap ${i + 1} names two or more of the sets by id (${[...ids].join(", ")})`);
    if (!clean(o.label)) throw new Error(`Overlap ${i + 1} needs a label`);
    return { sets: members.sort(), label: clean(o.label) };
  });
  return { sets, overlaps };
}

export function vennLayout(frame, props) {
  const { sets, overlaps } = normalizeVenn(props);
  const three = sets.length === 3;
  const height = Number.isFinite(frame.height) ? frame.height : Infinity;
  const d = three ? Math.min(height / 1.5, frame.width / 2.2, 300) : Math.min(height * 0.9, frame.width / 1.8, 340);
  if (d < 150) throw new Error("A Venn diagram needs more room; widen the frame");
  return { sets, overlaps, d, three, height: three ? d * 1.5 : d };
}

export function vennNodes({ id, frame, props }) {
  const L = vennLayout(frame, props);
  const r = L.d / 2, fills = [PRIMARY, ACCENT, SECONDARY];
  const cx = frame.x + frame.width / 2, cy = frame.y + frame.height / 2;
  // Two sets their centres 1.1 radii apart either side of the middle; three on
  // an equilateral triangle of side 1.15 radii, its centroid the middle, which
  // leaves each pair a lens and all three a middle wide enough to name.
  const side = r * 1.15, rise = (side * Math.sqrt(3)) / 6;
  const centres = L.three
    ? [[cx - side / 2, cy - rise], [cx + side / 2, cy - rise], [cx, cy + 2 * rise]]
    : [[cx - r * 0.55, cy], [cx + r * 0.55, cy]];
  const out = [];
  L.sets.forEach((set, i) => out.push(ellipsePrimitive({ id: stableId(id, "set", set.id), role: "venn-set", frame: { x: centres[i][0] - r, y: centres[i][1] - r, width: L.d, height: L.d },
    style: { fill: fills[i], stroke: fills[i], lineWidth: token("line.standard"), opacity: 0.22 }, data: { set: set.id } })));
  // Each set's name in the part of its circle furthest from the others' centre.
  const middle = [centres.reduce((s, c) => s + c[0], 0) / centres.length, centres.reduce((s, c) => s + c[1], 0) / centres.length];
  const width = r * 0.95;
  L.sets.forEach((set, i) => {
    const [x, y] = centres[i], dx = x - middle[0], dy = y - middle[1], len = Math.hypot(dx, dy) || 1;
    const px = x + (dx / len) * r * 0.45, py = y + (dy / len) * r * 0.45;
    const name = setText("lead", set.label, width), text = set.text ? setText("note", set.text, width) : null;
    const block = name.height + (text ? v("space.1") + text.height : 0);
    out.push(put(stableId(id, "set-label", set.id), "venn-label", { x: px - width / 2, y: py - block / 2, width }, name, INK, "center"));
    if (text) out.push(put(stableId(id, "set-text", set.id), "venn-text", { x: px - width / 2, y: py - block / 2 + name.height + v("space.1"), width }, text, SECONDARY, "center"));
  });
  // Each overlap's name at the middle of the sets it joins - a pair's of three
  // pushed out of the third circle, into the part only the pair shares.
  for (const [k, o] of L.overlaps.entries()) {
    const members = o.sets.map((setId) => centres[L.sets.findIndex((set) => set.id === setId)]);
    let ox = members.reduce((s, c) => s + c[0], 0) / members.length, oy = members.reduce((s, c) => s + c[1], 0) / members.length;
    if (L.three && members.length === 2) {
      const other = centres.find((c) => !members.includes(c)), dx = ox - other[0], dy = oy - other[1], len = Math.hypot(dx, dy) || 1;
      ox += (dx / len) * r * 0.32; oy += (dy / len) * r * 0.32;
    }
    const lensWidth = o.sets.length === 3 ? r * 0.6 : r * 0.7;
    // What the sets share is the point of the figure: content, in bold body text in its lens.
    const m = set("body", o.label, lensWidth, { bold: true });
    out.push(put(stableId(id, "overlap", k), "venn-overlap", { x: ox - lensWidth / 2, y: oy - m.height / 2, width: lensWidth }, m, INK, "center"));
  }
  return out;
}

/* --------------------------------------------------------------- rank-flow */

// A rank table across periods: each column a period, each row a rank, and a
// line joining one entity's positions so its rise or fall reads at a glance.
// Named entities take the accent; the rest stay grey, which is the point.
function normalizeRanks(props) {
  const periods = between(props.periods, 2, 6, "A rank flow's periods").map((p) => String(p));
  const entities = between(props.entities, 3, 15, "A rank flow").map((e, i) => {
    if (!clean(e?.name)) throw new Error(`Ranked entity ${i + 1} needs a name`);
    if (!Array.isArray(e.ranks) || e.ranks.length !== periods.length) throw new Error(`"${e.name}" needs one rank per period`);
    return { name: clean(e.name), ranks: e.ranks.map(Number) };
  });
  const depth = entities.length;
  periods.forEach((_, p) => {
    const seen = entities.map((e) => e.ranks[p]);
    if (seen.some((r) => !Number.isInteger(r) || r < 1 || r > depth) || new Set(seen).size !== seen.length) throw new Error(`Period "${periods[p]}" must rank every entity once, from 1 to ${depth}`);
  });
  const focus = new Set((props.highlight || []).map(String));
  for (const name of focus) if (!entities.some((e) => e.name === name)) throw new Error(`Highlighted "${name}" is not ranked`);
  return { periods, entities, focus, depth };
}

export function rankFlowLayout(frame, props) {
  const R = normalizeRanks(props);
  // A row is as tall as its longest name needs at this width, so a narrow frame
  // wraps "United Kingdom" to two lines and the table grows rather than
  // clipping. Placed in a taller frame, rows may open up a little to fill it.
  const labelWidth = Math.min((frame.width - 28) / R.periods.length * 0.62, 180);
  // A rank flow is a chart: its periods, ranks and entities are read off it as axis and data labels are (furniture).
  const tallest = Math.max(...R.entities.map((e) => set("tag", e.name, labelWidth - 12, { bold: true }).height));
  const natural = Math.max(24, tallest + 8);
  const header = 28, row = Number.isFinite(frame.height) ? Math.max(natural, Math.min(natural * 1.6, (frame.height - header) / R.depth)) : natural;
  return { ...R, header, row, labelWidth, height: header + row * R.depth };
}

export function rankFlowNodes({ id, frame, props }) {
  const L = rankFlowLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The rank flow needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; rank fewer entities`);
  const out = [], n = L.periods.length;
  const rankWidth = 28, cellWidth = (frame.width - rankWidth) / n, labelWidth = L.labelWidth;
  const x0 = frame.x + rankWidth, rowY = (rank) => frame.y + L.header + (rank - 1) * L.row;
  L.periods.forEach((p, i) => {
    const m = set("axis", p, labelWidth, { bold: true });
    out.push(put(stableId(id, "period", i), "rank-period", { x: x0 + i * cellWidth, y: frame.y, width: labelWidth }, m, INK));
  });
  for (let r = 1; r <= L.depth; r++) {
    const m = set("tag", r, rankWidth - 6);
    out.push(put(stableId(id, "rank", r), "rank-number", { x: frame.x, y: rowY(r) + (L.row - m.height) / 2, width: rankWidth - 6 }, m, SECONDARY, "right"));
  }
  // Grey entities first, highlighted last, so the lines that matter sit on top.
  const ordered = [...L.entities].sort((a, b) => Number(L.focus.has(a.name)) - Number(L.focus.has(b.name)));
  for (const e of ordered) {
    const on = L.focus.has(e.name), eid = stableId(id, "entity", e.name);
    for (let i = 0; i < n - 1; i++) {
      const y1 = rowY(e.ranks[i]) + L.row / 2, y2 = rowY(e.ranks[i + 1]) + L.row / 2;
      out.push(line(stableId(eid, "link", i), "rank-link", x0 + i * cellWidth + labelWidth + 4, y1, x0 + (i + 1) * cellWidth - 4, y2, on ? ACCENT : RULE, on ? "line.standard" : "line.hairline"));
    }
    e.ranks.forEach((r, i) => {
      const cell = { x: x0 + i * cellWidth, y: rowY(r) + 2, width: labelWidth, height: L.row - 4 };
      out.push(fillRect(stableId(eid, "cell", i), "rank-cell", cell, on ? ACCENT : MUTED, { radius: "radius.small" }));
      const m = set("tag", e.name, labelWidth - 12, { bold: on });
      out.push(put(stableId(eid, "name", i), "rank-name", { x: cell.x + 6, y: cell.y + (cell.height - m.height) / 2, width: labelWidth - 12 }, m, on ? WHITE : INK));
    });
  }
  return out;
}

/* ------------------------------------------------------------------ sankey */

// Two sets and the quantities moving between them: roles today to roles
// tomorrow, spend by source to spend by use. Node height is its total; each
// band's thickness is its value, so the widths add up on both sides.
function normalizeSankey(props) {
  const side = (list, what) => between(list, 2, 10, `A sankey's ${what}`).map((n, i) => {
    if (!clean(n?.id) || !clean(n?.label)) throw new Error(`Sankey ${what} ${i + 1} needs an id and a label`);
    return { id: clean(n.id), label: clean(n.label) };
  });
  const left = side(props.left, "left side"), right = side(props.right, "right side");
  const flows = between(props.flows, 2, 40, "A sankey's flows").map((f, i) => {
    const value = Number(f?.value);
    if (!left.some((n) => n.id === f?.from) || !right.some((n) => n.id === f?.to)) throw new Error(`Sankey flow ${i + 1} must run from a left node to a right node`);
    if (!(value > 0)) throw new Error(`Sankey flow ${i + 1} needs a positive value`);
    return { from: f.from, to: f.to, value };
  });
  for (const n of [...left, ...right]) if (!flows.some((f) => f.from === n.id || f.to === n.id)) throw new Error(`Sankey node "${n.label}" has no flow`);
  return { left, right, flows, focus: new Set(props.highlight || []) };
}

export function sankeyLayout(frame, props) {
  const S = normalizeSankey(props);
  const labelWidth = Math.min(200, frame.width * 0.2);
  // Each node needs room for its label at this width; a narrow sankey wraps its
  // labels and grows rather than letting them overlap the next node.
  // A sankey is a chart: its nodes' labels are read off it as a chart's data labels are (furniture).
  const tallest = Math.max(...[...S.left, ...S.right].map((n) => set("datum", n.label, labelWidth, { bold: true }).height));
  const perNode = Math.max(36, tallest + v("space.2"));
  return { ...S, labelWidth, height: Math.max(S.left.length, S.right.length) * perNode };
}

export function sankeyNodes({ id, frame, props }) {
  const L = sankeyLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The sankey needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; drop a node or give the sankey more height`);
  const out = [], bar = 14, gap = v("space.2");
  const total = L.flows.reduce((s, f) => s + f.value, 0);
  const place = (nodes, key) => {
    const room = frame.height - gap * (nodes.length - 1);
    let y = frame.y; const at = new Map();
    for (const n of nodes) {
      const sum = L.flows.filter((f) => f[key] === n.id).reduce((s, f) => s + f.value, 0);
      const h = Math.max(4, room * sum / total); at.set(n.id, { y, h, cursor: y }); y += h + gap;
    }
    return at;
  };
  const leftAt = place(L.left, "from"), rightAt = place(L.right, "to");
  const xl = frame.x + L.labelWidth + v("space.2"), xr = frame.x + frame.width - L.labelWidth - v("space.2") - bar;
  const room = frame.height - gap * (Math.max(L.left.length, L.right.length) - 1);
  L.flows.forEach((f, i) => {
    const a = leftAt.get(f.from), b = rightAt.get(f.to), h = room * f.value / total;
    const on = L.focus.has(f.from) || L.focus.has(f.to);
    const pts = [[xl + bar, a.cursor], [xr, b.cursor], [xr, b.cursor + h], [xl + bar, a.cursor + h]];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(1, Math.max(...xs) - Math.min(...xs)), height: Math.max(1, Math.max(...ys) - Math.min(...ys)) };
    out.push(shapePrimitive({ id: stableId(id, "band", i), role: "sankey-band", geometry: "iconPath", frame: box,
      style: { fill: on ? TINT : MUTED, stroke: "none" },
      data: { value: f.value, paths: [{ points: pts.map(([x, y]) => [(x - box.x) / box.width, (y - box.y) / box.height]), closed: true }] } }));
    a.cursor += h; b.cursor += h;
  });
  const side = (nodes, at, x, align) => nodes.forEach((n) => {
    const p = at.get(n.id), on = L.focus.has(n.id);
    out.push(fillRect(stableId(id, "node", n.id), "sankey-node", { x, y: p.y, width: bar, height: p.h }, on ? ACCENT : PRIMARY));
    const m = set("datum", n.label, L.labelWidth, { bold: on });
    const lx = align === "right" ? frame.x : x + bar + v("space.2");
    out.push(put(stableId(id, "label", n.id), "sankey-label", { x: lx, y: p.y + (p.h - m.height) / 2, width: L.labelWidth }, m, INK, align));
  });
  side(L.left, leftAt, xl, "right");
  side(L.right, rightAt, xr, "left");
  return out;
}

/* --------------------------------------------------------------- pictogram */

// An icon array: ten or twenty figures per row with the share filled in the
// accent. "Six in ten" reads faster as six filled people than as a bar at 60%,
// and it suits exactly that kind of population share.
function normalizePictogram(props) {
  const of = props.of ?? 10;
  if (![10, 20].includes(of)) throw new Error("A pictogram row counts out of 10 or 20");
  const rows = between(props.rows, 1, 5, "A pictogram").map((row, i) => {
    const value = Number(row?.value);
    if (!clean(row?.label)) throw new Error(`Pictogram row ${i + 1} needs a label`);
    if (!(value >= 0 && value <= of)) throw new Error(`Pictogram row ${i + 1} fills 0 to ${of} figures`);
    return { label: clean(row.label), value, text: clean(row.text) };
  });
  return { of, rows, icon: props.icon ?? "person" };
}

export function pictogramLayout(frame, props) {
  const P = normalizePictogram(props);
  const labelWidth = Math.min(300, frame.width * 0.32), iconArea = frame.width - labelWidth - v("space.5");
  const size = Math.min(48, (iconArea - (P.of - 1) * 6) / P.of);
  if (size < 12) throw new Error("A pictogram is too narrow for its figures; widen it");
  const rows = P.rows.map((row) => {
    const title = set("body", row.label, labelWidth, { bold: true }), text = row.text ? set("note", row.text, labelWidth) : null;
    return { row, title, text, height: Math.max(size, title.height + (text ? v("space.1") + text.height : 0)) };
  });
  const gap = v("space.5");
  return { ...P, rows, size, labelWidth, iconArea, gap, height: rows.reduce((s, r) => s + r.height, 0) + gap * (rows.length - 1) };
}

export function pictogramNodes({ id, frame, props }) {
  const L = pictogramLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The pictogram needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; drop a row or give it more height`);
  const out = [], gap = openedGap(L.gap, frame.height - L.height, L.rows.length);
  let y = frame.y;
  L.rows.forEach((r, i) => {
    const rid = stableId(id, "row", i);
    out.push(put(stableId(rid, "label"), "pictogram-label", { x: frame.x, y, width: L.labelWidth }, r.title, INK));
    if (r.text) out.push(put(stableId(rid, "text"), "pictogram-text", { x: frame.x, y: y + r.title.height + v("space.1"), width: L.labelWidth }, r.text, SECONDARY));
    const x0 = frame.x + L.labelWidth + v("space.5"), iy = y + (r.height - L.size) / 2;
    for (let k = 0; k < L.of; k++) {
      const filled = k < Math.round(r.row.value);
      out.push(...iconMarker({ id: stableId(rid, "figure", k), role: "pictogram-figure", x: x0 + k * (L.size + 6), y: iy, size: L.size, icon: L.icon, tone: filled ? "accent" : "faint" }));
    }
    y += r.height + gap;
  });
  return out;
}

/* -------------------------------------------------------------- arrow-rows */

// Rows each carried by a block arrow: the scenario or lever in the arrow, what
// follows from it beside. The arrow says the row leads somewhere, which a table
// row does not.
function normalizeArrowRows(props) {
  return between(props.items, 2, 6, "Arrow rows").map((item, i) => {
    if (!clean(item?.label)) throw new Error(`Arrow row ${i + 1} needs a label`);
    return { label: clean(item.label), text: clean(item.text), icon: item.icon ?? null };
  });
}

export function arrowRowsLayout(frame, props) {
  const items = normalizeArrowRows(props);
  const arrowWidth = Math.min(340, frame.width * 0.36), inner = arrowWidth - 2 * v("space.4") - 24;
  const textWidth = frame.width - arrowWidth - v("space.5");
  const rows = items.map((item) => {
    // The label is the row's lead at body size in bold, in the arrow; what follows from it is body text beside, at its measure.
    const title = setText("body", item.label, inner - (item.icon ? 32 : 0), { bold: true }), text = item.text ? setText("body", item.text, textWidth) : null;
    return { item, title, text, height: Math.max(title.height + 2 * v("space.3"), text ? text.height : 0, 52) };
  });
  const gap = v("space.4");
  return { rows, arrowWidth, inner, textWidth, gap, height: rows.reduce((s, r) => s + r.height, 0) + gap * (rows.length - 1),
    inkWidth: arrowWidth + v("space.5") + Math.max(0, ...rows.map((r) => r.text?.width ?? 0)), texts: rows.flatMap((r) => [r.title, r.text]) };
}

export function arrowRowsNodes({ id, frame, props }) {
  const L = arrowRowsLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The arrow rows need ${Math.ceil(L.height)}px and have ${Math.floor(frame.height)}px; drop a row or shorten the labels`);
  const out = [], gap = openedGap(L.gap, frame.height - L.height, L.rows.length);
  let y = frame.y;
  L.rows.forEach((r, i) => {
    const rid = stableId(id, "row", i), last = i === L.rows.length - 1;
    // The block is drawn as its own outline (a bar the row's full height, pointed at what follows from it), not as an
    // office preset: a preset arrow's shaft is half its height in PowerPoint, and the label spilled out of it there.
    const point = 20 / L.arrowWidth;
    out.push(shapePrimitive({ id: stableId(rid, "arrow"), role: "arrow-row-shape", geometry: "customPolygon", data: { paths: [[[0, 0], [1 - point, 0], [1, 0.5], [1 - point, 1], [0, 1]]] },
      frame: { x: frame.x, y, width: L.arrowWidth, height: r.height }, style: { fill: last ? ACCENT : PRIMARY, stroke: "none" } }));
    let tx = frame.x + v("space.4");
    if (r.item.icon) { out.push(...iconMarker({ id: stableId(rid, "icon"), role: "arrow-row-icon", x: tx, y: y + (r.height - 24) / 2, size: 24, icon: r.item.icon, tone: "inverse" })); tx += 32; }
    out.push(drawText(stableId(rid, "label"), "arrow-row-label", { x: tx, y: y + (r.height - r.title.height) / 2, width: L.inner - (r.item.icon ? 32 : 0) }, r.title, { color: WHITE }));
    if (r.text) out.push(drawText(stableId(rid, "text"), "arrow-row-text", { x: frame.x + L.arrowWidth + v("space.5"), y: y + (r.height - r.text.height) / 2, width: L.textWidth }, r.text));
    y += r.height + gap;
  });
  return out;
}

/* --------------------------------------------------------------- icon-rows */

// Parallel reasons, features or benefits down a column: a tinted square tile with the item's icon in the accent, the
// lead in bold heading type beside it and the description under the lead at body size in the secondary colour. Nothing
// points anywhere, because nothing follows from a row: where each row leads to a consequence, that is arrow rows. A row
// is as tall as its copy (or its tile); the tile stands at the row's top, level with the lead, so the tiles and the
// leads each keep one left edge down the list. An item without an icon carries its number in the tile.
const ICON_ROWS_LIMITS = Object.freeze({ min: 2, max: 6 });

function normalizeIconRows(props) {
  const { min, max } = ICON_ROWS_LIMITS, given = Array.isArray(props.items) ? props.items.length : 0;
  if (given < min || given > max) throw new Error(`Icon rows take ${min} to ${max} items, a row each; this list has ${given}${given > max ? " - group the items, or set them as cards" : ""}`);
  return props.items.map((item, i) => {
    if (!clean(item?.label)) throw new Error(`Icon row ${i + 1} needs a \`label\`: the few bold words the row leads with`);
    return { label: clean(item.label), text: clean(item.text), icon: item.icon ?? null, number: String(i + 1) };
  });
}

export function iconRowsLayout(frame, props) {
  const items = normalizeIconRows(props);
  const tile = v("space.8"), textX = tile + v("space.4"), textWidth = frame.width - textX, between = v("space.1");
  if (textWidth < 160) throw new Error("Icon rows are too narrow for their text; give the list more width");
  const rows = items.map((item) => {
    // The lead and the description each stop at their reading measure (text-roles.mjs): in a column wider than that the
    // rows keep their left edge and the rest of the column is air, which the engine can give to what stands beside them.
    const title = setText("lead", item.label, textWidth), text = item.text ? setText("note", item.text, textWidth) : null;
    const copy = title.height + (text ? between + text.height : 0);
    return { item, title, text, copy, height: Math.max(tile, copy) };
  });
  const gap = v("space.5");
  return { rows, tile, textX, textWidth, between, gap, height: rows.reduce((s, r) => s + r.height, 0) + gap * (rows.length - 1),
    inkWidth: textX + Math.max(...rows.map((r) => Math.max(r.title.width, r.text?.width ?? 0))), texts: rows.flatMap((r) => [r.title, r.text]) };
}

export function iconRowsNodes({ id, frame, props }) {
  const L = iconRowsLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The icon rows need ${Math.ceil(L.height)}px and have ${Math.floor(frame.height)}px; drop a row or shorten the descriptions`);
  const out = [], gap = openedGap(L.gap, frame.height - L.height, L.rows.length), glyph = v("icon.medium");
  let y = frame.y;
  L.rows.forEach((r, i) => {
    const rid = stableId(id, "row", i);
    out.push(fillRect(stableId(rid, "tile"), "icon-row-tile", { x: frame.x, y, width: L.tile, height: L.tile }, TINT, { radius: "radius.small", data: { index: i } }));
    if (r.item.icon) out.push(...iconMarker({ id: stableId(rid, "icon"), role: "icon-row-icon", x: frame.x + (L.tile - glyph) / 2, y: y + (L.tile - glyph) / 2, size: glyph, icon: r.item.icon, tone: "accent" }));
    else {
      const numeral = set("mark", r.item.number, L.tile, { size: "type.heading" });
      out.push(put(stableId(rid, "number"), "icon-row-number", { x: frame.x, y: y + (L.tile - numeral.height) / 2, width: L.tile }, numeral, readableOn(ACCENT, TINT, 3), "center"));
    }
    // Copy shorter than the tile (a lead alone) is centred on it; taller copy starts at the tile's top.
    const ty = y + Math.max(0, (L.tile - r.copy) / 2);
    out.push(drawText(stableId(rid, "label"), "icon-row-label", { x: frame.x + L.textX, y: ty, width: L.textWidth }, r.title));
    if (r.text) out.push(drawText(stableId(rid, "text"), "icon-row-text", { x: frame.x + L.textX, y: ty + r.title.height + L.between, width: L.textWidth }, r.text));
    y += r.height + gap;
  });
  return out;
}

/* ------------------------------------------------------------- agenda-rows */

// The agenda a meeting follows: one row a topic, the rows of one height down
// the frame and a hairline under each, so the page reads as a list the room
// works through. Each row opens on a numbered tile, sets the topic in bold
// heading type and, at a fixed column, what the topic covers in the secondary
// colour. The contents page (panels.mjs `agenda`) lists a deck's sections and
// is the runtime's own furniture; this is an author's page, for an agenda that
// is the meeting's and not the deck's.
//
// A row is as tall as the frame gives it, between what its copy needs and
// AGENDA_ROW_MAX: past that a two-item agenda is two bands of air, so the
// component says how far it grows (`agendaRowsCeiling`) and the page's flow
// places the group. The tile is a share of the row, capped so the numerals do
// not outweigh the topics they number.
const AGENDA_ROWS_LIMITS = Object.freeze({ min: 2, max: 8 });
const AGENDA_ROW_MIN = 48, AGENDA_ROW_MAX = 120, AGENDA_TILE_SHARE = 0.7, AGENDA_TILE_MAX = 72, AGENDA_TEXT_AT = 0.55;

function normalizeAgendaRows(props) {
  const { min, max } = AGENDA_ROWS_LIMITS, given = Array.isArray(props.items) ? props.items.length : 0;
  if (given < min || given > max) throw new Error(`An agenda takes ${min} to ${max} items, a row each; this one has ${given}${given > max ? " - group the topics, or split the agenda over two pages" : ""}`);
  const items = props.items.map((item, i) => {
    if (!clean(item?.topic)) throw new Error(`Agenda item ${i + 1} needs a \`topic\``);
    const number = item.number === undefined || item.number === null ? String(i + 1) : String(item.number).trim();
    if (!number || number.length > 2) throw new Error(`Agenda item ${i + 1}: \`number\` is what its tile prints, one or two characters (got ${JSON.stringify(item.number)})`);
    return { topic: clean(item.topic), text: clean(item.text), number };
  });
  const active = props.active ?? null;
  if (active !== null && !(Number.isInteger(active) && active >= 0 && active < items.length)) throw new Error(`An agenda's \`active\` is the place of the item the meeting has reached, 0 to ${items.length - 1} (got ${JSON.stringify(props.active)})`);
  return { items, active };
}

export function agendaRowsLayout(frame, props) {
  const { items, active } = normalizeAgendaRows(props);
  const pad = v("space.3"), gap = v("space.5"), described = items.some((item) => item.text);
  // The tile is sized from the row and the row from the copy, so the topic is measured in the width the largest tile
  // leaves it; drawn beside a smaller one it starts one gap from the tile and keeps that measure.
  const textX = described ? Math.round(frame.width * AGENDA_TEXT_AT) : frame.width;
  const topicWidth = textX - AGENDA_TILE_MAX - gap - (described ? gap : 0), textWidth = frame.width - textX;
  if (topicWidth < 160) throw new Error("An agenda is too narrow for its topics; give it the page's width");
  const rows = items.map((item, i) => ({ item, active: i === active, topic: setText("lead", item.topic, topicWidth), text: item.text ? setText("note", item.text, textWidth) : null }));
  const wrapped = rows.findIndex((r) => r.topic.lines.length > 2 || (r.text?.lines.length ?? 0) > 2);
  if (wrapped >= 0) throw new Error(`Agenda item ${wrapped + 1} runs past two lines; a topic is a few words and its description one line`);
  const rowHeight = Math.max(AGENDA_ROW_MIN, ...rows.map((r) => Math.max(r.topic.height, r.text?.height ?? 0) + 2 * pad));
  return { rows, gap, topicWidth, textX, textWidth, rowHeight, height: rowHeight * rows.length, texts: rows.flatMap((r) => [r.topic, r.text]) };
}

/** The most height the rows use: each at AGENDA_ROW_MAX, or at what its copy needs where that is more. */
export function agendaRowsCeiling(frame, props) {
  const L = agendaRowsLayout(frame, props);
  return Math.max(L.rowHeight, AGENDA_ROW_MAX) * L.rows.length;
}

export function agendaRowsNodes({ id, frame, props }) {
  const L = agendaRowsLayout(frame, props), n = L.rows.length;
  if (L.height > frame.height + 0.01) throw new Error(`The agenda needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; drop an item or shorten the descriptions`);
  const rowHeight = Math.min(frame.height / n, Math.max(L.rowHeight, AGENDA_ROW_MAX));
  const tile = Math.min(AGENDA_TILE_MAX, Math.round(rowHeight * AGENDA_TILE_SHARE));
  // The numeral is the largest figure size whose line the tile holds, with a margin at its sides: the rows of a long
  // agenda in a short frame are too low for the metric size, and every tile takes one size so the column reads as one.
  const numeralSize = ["type.metric", "type.heading", "type.body"].find((size) => L.rows.every((r) => { const m = measure(r.item.number, tile, size); return m.height <= tile && m.width <= tile - 2 * v("space.2"); })) ?? "type.body";
  const out = [];
  L.rows.forEach((r, i) => {
    const rid = stableId(id, "row", i), y = frame.y + i * rowHeight, cy = y + rowHeight / 2;
    const fill = r.active ? ACCENT : PRIMARY, numeral = set("mark", r.item.number, tile, { size: numeralSize, bold: false });
    out.push(fillRect(stableId(rid, "tile"), "agenda-row-tile", { x: frame.x, y: cy - tile / 2, width: tile, height: tile }, fill, { radius: "radius.small", data: { index: i, active: r.active } }));
    out.push(put(stableId(rid, "number"), "agenda-row-number", { x: frame.x, y: cy - numeral.height / 2, width: tile }, numeral, onFill(fill), "center"));
    out.push(drawText(stableId(rid, "topic"), "agenda-row-topic", { x: frame.x + tile + L.gap, y: cy - r.topic.height / 2, width: L.topicWidth }, r.topic, { color: r.active ? readableOn(ACCENT, token("color.surface"), 3) : undefined }));
    if (r.text) out.push(drawText(stableId(rid, "text"), "agenda-row-text", { x: frame.x + L.textX, y: cy - r.text.height / 2, width: L.textWidth }, r.text));
    out.push(line(stableId(rid, "rule"), "agenda-row-rule", frame.x, y + rowHeight, frame.x + frame.width, y + rowHeight));
  });
  return out;
}

/* ---------------------------------------------------------------- capsules */

// Tall rounded pillars side by side, each numbered at the top with its icon at
// the foot: the three or four priorities of a plan, set as columns a reader
// takes one at a time.
function normalizeCapsules(props) {
  return between(props.items, 2, 5, "Capsules").map((item, i) => {
    if (!clean(item?.title)) throw new Error(`Capsule ${i + 1} needs a title`);
    return { title: clean(item.title), text: clean(item.text), icon: item.icon ?? null };
  });
}

export function capsulesLayout(frame, props) {
  const items = normalizeCapsules(props);
  // A fifth of the frame per pillar: narrow enough to stand as a column, and it
  // scales with the page so a narrow frame wraps the titles rather than
  // pretending every width sets them the same.
  const gap = v("space.6"), width = Math.min(frame.width * 0.2, (frame.width - gap * (items.length - 1)) / items.length);
  const inner = width - 2 * v("space.4");
  const measured = items.map((item) => ({ item, title: set("body", item.title, inner, { bold: true }), text: item.text ? set("body", item.text, inner) : null }));
  const content = Math.max(...measured.map((m) => m.title.height + (m.text ? v("space.2") + m.text.height : 0)));
  const disc = 56, icon = 32;
  return { measured, gap, width, inner, disc, icon, content, height: v("space.5") + disc + v("space.4") + content + v("space.4") + icon + v("space.5") };
}

export function capsulesNodes({ id, frame, props }) {
  const L = capsulesLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The capsules need ${Math.ceil(L.height)}px and have ${Math.floor(frame.height)}px; shorten the text`);
  const out = [], n = L.measured.length;
  const total = n * L.width + (n - 1) * L.gap, x0 = frame.x + (frame.width - total) / 2;
  // A capsule is a pillar: it takes most of the height it is given, so it reads
  // as tall and narrow rather than as a lozenge around its text.
  const h = Math.max(L.height, frame.height * 0.92), y0 = frame.y + (frame.height - h) / 2;
  L.measured.forEach((m, i) => {
    // Pillars in the palette's mid colour, every one alike - they are parallel - with type in whichever of white and the ink
    // reads on it: alternating the primary and the accent set four near-black pillars on two decks.
    const x = x0 + i * (L.width + L.gap), cid = stableId(id, "capsule", i), fill = MID, type = onFill(MID);
    out.push(fillRect(stableId(cid, "body"), "capsule-body", { x, y: y0, width: L.width, height: h }, fill, { radius: "radius.round" }));
    out.push(...numberMarker({ id: stableId(cid, "number"), role: "capsule-number", x: x + (L.width - L.disc) / 2, y: y0 + v("space.5"), size: L.disc, number: i + 1, reverse: false }));
    // The words sit midway between the number and the icon, at one height across the row: set under the number, they left
    // the foot of each pillar an empty dark slab.
    const top = y0 + v("space.5") + L.disc + v("space.4"), room = h - (v("space.5") + L.disc + v("space.4")) - (v("space.4") + L.icon + v("space.5"));
    let y = top + Math.max(0, (room - L.content) / 2);
    out.push(put(stableId(cid, "title"), "capsule-title", { x: x + v("space.4"), y, width: L.inner }, m.title, type, "center"));
    y += m.title.height + v("space.2");
    if (m.text) out.push(put(stableId(cid, "text"), "capsule-text", { x: x + v("space.4"), y, width: L.inner }, m.text, type, "center"));
    if (m.item.icon) out.push(...iconMarker({ id: stableId(cid, "icon"), role: "capsule-icon", x: x + (L.width - L.icon) / 2, y: y0 + h - v("space.5") - L.icon, size: L.icon, icon: m.item.icon, tone: "inverse" }));
  });
  return out;
}


/* ---------------------------------------------------------------- fact-grid */

// The infographic panel: a grid of facts, each a large figure with its label,
// an optional icon and an optional gauge - the dense "by the numbers" page a
// strong report runs. Every tile is one fact; a tile with two numbers in it
// is two tiles.
// A figure that is itself a share or a score: the whole value a percentage (47%, ~60%), or a part over a whole no
// larger than it (4.8/5, 9 out of 10, 3 in 4). A signed change (+12%), a date (3/4/2025), a schedule (24/7) or a
// count that carries a percentage somewhere in its words is not one.
const SHARE_FIGURE = /^[~≈<>]?\s*\d+(?:[.,]\d+)?\s*%$/;
const PART_OF_WHOLE = /^(\d+(?:\.\d+)?)\s*(?:\/|\bout of\b|\bof\b|\bin\b)\s*(\d+(?:\.\d+)?)$/i;
const statesShare = (value) => {
  const said = String(value).trim();
  if (SHARE_FIGURE.test(said)) return true;
  const part = PART_OF_WHOLE.exec(said);
  return Boolean(part) && Number(part[1]) <= Number(part[2]) && Number(part[2]) > 0;
};
function normalizeFacts(props) {
  return between(props.items, 3, 9, "A fact grid").map((item, i) => {
    if (!clean(item?.value) || !clean(item?.label)) throw new Error(`Fact ${i + 1} needs a value and a label`);
    if (String(item.value).length > 10) throw new Error(`Fact ${i + 1}: "${item.value}" is too long for a figure; keep it to ten characters`);
    const gauge = item.gauge === undefined ? null : Number(item.gauge);
    if (gauge !== null && !(gauge >= 0 && gauge <= 1)) throw new Error(`Fact ${i + 1}: a gauge is a fraction from 0 to 1`);
    // A gauge draws a share the figure does not state - 32.5m passengers in a terminal built for 45m. Under a figure
    // that is itself the share or the score (47%, 4.8/5, 9 out of 10) it draws the same number twice, as a bar.
    if (gauge !== null && statesShare(item.value)) throw new Error(`Fact ${i + 1}: "${item.value}" already states its share, so a gauge under it draws the figure again - drop \`gauge\`, or keep it where the figure is a count and the gauge its share of a capacity`);
    return { value: inSmallerScale(clean(item.value)), label: clean(item.label), text: clean(item.text), icon: item.icon ?? null, gauge };
  });
}

// How far a single row of fact tiles grows past its natural height.
const FACT_ROW_GROWTH = 1.35;
// The widest a tile is set against its widest line of copy.
const FACT_TILE_SPAN = 4;
// The widest frame a single column of tiles reads as a column rather than as
// bands across the page.
const FACT_COLUMN_MAX = 600;

/** The most height a fact grid uses: a single row stops at FACT_ROW_GROWTH; two rows or more take the frame. */
export function factGridCeiling(frame, props) {
  const L = factGridLayout(frame, props);
  return L.columns === 1 && frame.width > FACT_COLUMN_MAX ? L.height : L.rows > 1 ? null : L.height * FACT_ROW_GROWTH;
}

export function factGridLayout(frame, props) {
  const items = normalizeFacts(props);
  const gap = v("space.4"), pad = v("space.4");
  const innerAt = (n) => (frame.width - gap * (n - 1)) / n - 2 * pad;
  if (props.columns !== undefined && !(Number.isInteger(props.columns) && props.columns >= 1 && props.columns <= Math.min(4, items.length)))
    throw new Error(`A fact grid's \`columns\` is how many tiles run across: a whole number from 1 to 4, and no more than its ${items.length} facts`);
  // One tile across the page is a grey band holding a figure and a label at
  // its left end: three of them stacked made a page that measured a quarter
  // full. A single column across a wide frame earns its width only when each
  // tile carries its sentence (`text`); otherwise the facts run across. The
  // compiler refuses the choice (page-types NUMBER_CARDS); a deck compiled
  // before that draws them across rather than failing. In a column of the
  // page (FACT_COLUMN_MAX wide or less) one tile a row is a stat column.
  if (props.columns === 1 && frame.width > FACT_COLUMN_MAX && items.some((item) => !item.text)) props = { ...props, columns: undefined };
  // Four tiles in a row fit the page's width but not a column beside
  // commentary; there the grid wraps to two rows rather than failing a page
  // whose choice of placement was sound.
  let columns = props.columns ?? (items.length <= 4 ? items.length : items.length <= 6 ? 3 : Math.min(4, Math.ceil(items.length / 2)));
  if (props.columns === undefined) while (columns > 1 && innerAt(columns) < 110) columns = columns === 4 && items.length === 4 ? 2 : columns - 1;
  const at = (n) => {
    const rows = Math.ceil(items.length / n);
    const width = (frame.width - gap * (n - 1)) / n, inner = width - 2 * pad;
    const tiles = items.map((item) => {
      const value = set("figure", item.value, inner, { size: "type.metric" });
      const label = set("body", item.label, inner, { bold: true });
      const text = item.text ? set("body", item.text, inner) : null;
      const top = item.icon ? 28 + v("space.2") : 0;
      return { item, value, label, text, height: 2 * pad + top + value.height + v("space.1") + label.height + (text ? v("space.1") + text.height : 0) + (item.gauge !== null ? v("space.2") + 6 : 0) };
    });
    const rowHeights = Array.from({ length: rows }, (_, r) => Math.max(...tiles.slice(r * n, (r + 1) * n).map((t) => t.height)));
    return { tiles, columns: n, rows, width, inner, gap, pad, rowHeights, height: rowHeights.reduce((a, b) => a + b, 0) + gap * (rows - 1) };
  };
  let layout = at(columns);
  // A single row of four or more that would leave more than a fifth of a
  // given frame empty, even grown, wraps to two rows, which take the frame:
  // four tiles in one row across a 500px body are a strip at the top with the
  // rest of the page under it. An author's `columns` is kept.
  if (props.columns === undefined && layout.rows === 1 && items.length >= 4 && Number.isFinite(frame.height) && layout.height * FACT_ROW_GROWTH < frame.height * 0.8) {
    const wrapped = at(Math.ceil(items.length / 2));
    if (wrapped.height <= frame.height) layout = wrapped;
  }
  if (layout.inner < 110) throw new Error("A fact grid this wide is too narrow per tile; use fewer columns");
  // A tile is as wide as its copy wants, give or take: past FACT_TILE_SPAN
  // times its widest line (the figure, or the label on one line) it is a box
  // of air around a number. The author's columns are refused there; the
  // chosen ones step up to the most the width allows.
  const content = Math.max(...layout.tiles.map((t) => Math.max(t.value.width, measure(t.item.label, 10000, "type.body", true).width)));
  const spanOf = (L) => L.inner / Math.max(1, content);
  if (!layout.tiles.some((t) => t.text) && spanOf(layout) > FACT_TILE_SPAN) {
    if (props.columns !== undefined) throw new Error(`A fact grid's tiles would be ${Math.round(layout.width)}px wide for copy ${Math.round(content)}px wide; set more \`columns\` so each tile fits its fact`);
    for (let n = layout.columns + 1; n <= Math.min(4, items.length) && spanOf(layout) > FACT_TILE_SPAN; n++) {
      const wider = at(n);
      if (wider.inner >= 110 && (!Number.isFinite(frame.height) || wider.height <= frame.height)) layout = wider;
    }
  }
  return layout;
}

export function factGridNodes({ id, frame, props }) {
  const L = factGridLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The fact grid needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; drop a fact or its line`);
  const dark = props.tone === "dark", out = [];
  // A tile is a card, drawn on the house's card surface (core.mjs
  // cardMuted): on the muted grey a two-by-two grid of facts measured as an
  // empty page - four tiles, each a number and two lines of copy - where the
  // same grid on the card tint reads as the four filled boxes it is.
  const surface = dark ? PRIMARY : cardMuted();
  const valueColor = dark ? WHITE : readableOn(ACCENT, surface, 3), textColor = dark ? WHITE : readableOn(SECONDARY, surface);
  // A grid of two rows or more takes the height its frame gives it: the tiles
  // are the exhibit, and four tiles two by two beside the commentary, grown by
  // a third and centred, leave a band of air above and below the grid.
  // A single row still grows by a third at most - a row of tiles as tall as
  // the page is a row of empty boxes - and stops there (measureCeiling): the
  // column it sits in places it with whatever height is left. Copy in a tile that grew is
  // centred in it - a tile holds one fact, where a card's copy starts at its
  // top to line up with its neighbours' - and a gauge stays on the tile's foot.
  // A single column across the page never stretches: its rows are bands, and
  // grown they are bands of air. In a column of the page it is a stat column
  // and takes its height like any grid of rows.
  const fit = (frame.height - L.gap * (L.rows - 1)) / (L.height - L.gap * (L.rows - 1));
  const stretch = L.columns === 1 && frame.width > FACT_COLUMN_MAX ? 1 : L.rows > 1 ? Math.max(1, fit) : Math.min(FACT_ROW_GROWTH, fit);
  let y = frame.y;
  for (let r = 0; r < L.rows; r++) {
    const h = L.rowHeights[r] * stretch;
    const row = L.tiles.slice(r * L.columns, (r + 1) * L.columns);
    // The tiles of a row are peers read across: their copy centres as one block, on the row's tallest, so every figure
    // in the row sits on one line rather than a figure with a two-line label riding higher than its neighbour's.
    const block = Math.max(...row.map((t) => t.height));
    row.forEach((t, c) => {
      const x = frame.x + c * (L.width + L.gap), tid = stableId(id, "fact", r * L.columns + c);
      out.push(fillRect(stableId(tid, "tile"), "fact-tile", { x, y, width: L.width, height: h }, surface, { radius: "radius.small" }));
      // `block` counts the gauges' band, which stays on the foot, so the
      // copy centres in what is above it by the same half of the growth.
      let ty = y + L.pad + Math.max(0, h - block) / 2;
      if (t.item.icon) { out.push(...iconMarker({ id: stableId(tid, "icon"), role: "fact-icon", x: x + L.pad, y: ty, size: 28, icon: t.item.icon, tone: dark ? "inverse" : "accent" })); ty += 28 + v("space.2"); }
      out.push(put(stableId(tid, "value"), "fact-value", { x: x + L.pad, y: ty, width: L.inner }, t.value, valueColor));
      ty += t.value.height + v("space.1");
      out.push(put(stableId(tid, "label"), "fact-label", { x: x + L.pad, y: ty, width: L.inner }, t.label, dark ? WHITE : INK));
      ty += t.label.height;
      if (t.text) { out.push(put(stableId(tid, "text"), "fact-text", { x: x + L.pad, y: ty + v("space.1"), width: L.inner }, t.text, textColor)); ty += v("space.1") + t.text.height; }
      if (t.item.gauge !== null) {
        const gy = y + h - L.pad - 6;
        out.push(fillRect(stableId(tid, "gauge-track"), "fact-gauge-track", { x: x + L.pad, y: gy, width: L.inner, height: 6 }, dark ? SECONDARY : RULE, { radius: "radius.round" }));
        out.push(fillRect(stableId(tid, "gauge"), "fact-gauge", { x: x + L.pad, y: gy, width: Math.max(2, L.inner * t.item.gauge), height: 6 }, ACCENT, { radius: "radius.round" }));
      }
    });
    y += h + L.gap;
  }
  return out;
}

/* ------------------------------------------------------------- zone-matrix */

// A matrix of graded zones with items plotted on it: likelihood against impact,
// effort against value. The zones are graded in the accent's own tint, never
// red, amber and green - the deck reserves status colour for verdicts, and a
// background that says "danger" makes a claim the items have not earned.
function normalizeZones(props) {
  const axis = (a, name) => {
    if (!clean(a?.label)) throw new Error(`A zone matrix needs a ${name} axis label`);
    return { label: clean(a.label), low: clean(a.low) ?? "Low", high: clean(a.high) ?? "High" };
  };
  const size = props.size ?? 3;
  if (![2, 3, 4].includes(size)) throw new Error("A zone matrix is 2, 3 or 4 zones a side");
  const points = between(props.points, 1, 15, "A zone matrix's items").map((pt, i) => {
    const x = Number(pt?.x), y = Number(pt?.y);
    if (!clean(pt?.label)) throw new Error(`Plotted item ${i + 1} needs a label`);
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error(`"${pt.label}" is placed at a fraction from 0 to 1 on each axis`);
    return { label: clean(pt.label), x, y, highlight: Boolean(pt.highlight) };
  });
  return { x: axis(props.xAxis, "horizontal"), y: axis(props.yAxis, "vertical"), size, points, zoneLabels: props.zoneLabels ?? null };
}

export function zoneMatrixLayout(frame, props) {
  const Z = normalizeZones(props);
  const axisWidth = 56, axisHeight = 44;
  const side = Math.min(frame.width * 0.62 - axisWidth, (Number.isFinite(frame.height) ? frame.height : 460) - axisHeight);
  return { ...Z, axisWidth, axisHeight, side, height: Math.max(260, side + axisHeight) };
}

export function zoneMatrixNodes({ id, frame, props }) {
  const L = zoneMatrixLayout(frame, props);
  const side = Math.min(L.side, frame.height - L.axisHeight);
  if (side < 200) throw new Error("A zone matrix needs at least 200px a side");
  const out = [], x0 = frame.x + L.axisWidth, y0 = frame.y, cell = side / L.size;
  const tones = [MUTED, TINT, ACCENT];
  for (let i = 0; i < L.size; i++) for (let j = 0; j < L.size; j++) {
    const level = (i + (L.size - 1 - j)) / (2 * (L.size - 1));
    const tone = tones[Math.min(2, Math.floor(level * 2.999))];
    out.push(fillRect(stableId(id, "zone", i, j), "zone-cell", { x: x0 + i * cell, y: y0 + j * cell, width: cell - 2, height: cell - 2 }, tone, { data: { level } }));
  }
  if (L.zoneLabels) for (const [key, at] of [["low", [0, L.size - 1]], ["high", [L.size - 1, 0]]]) {
    const text = clean(L.zoneLabels[key]); if (!text) continue;
    const m = set("tag", text, cell - 12, { bold: true });
    const [i, j] = at, dark = key === "high";
    out.push(put(stableId(id, "zone-label", key), "zone-label", { x: x0 + i * cell + 6, y: y0 + j * cell + 6, width: cell - 12 }, m, dark ? WHITE : SECONDARY));
  }
  // Ids by position, not by text: both axes default their ends to "Low" and
  // "High", and two labels named for their words collide.
  const ax = (key, text, frameBox, align) => { const m = set("axis", text, frameBox.width, { bold: true }); out.push(put(stableId(id, "axis", key), "zone-axis", frameBox, m, INK, align)); };
  ax("x-label", L.x.label, { x: x0, y: y0 + side + 20, width: side }, "center");
  ax("x-low", L.x.low, { x: x0, y: y0 + side + 4, width: side / 2 }, "left");
  ax("x-high", L.x.high, { x: x0 + side / 2, y: y0 + side + 4, width: side / 2 }, "right");
  ax("y-high", L.y.high, { x: frame.x, y: y0, width: L.axisWidth - 6 }, "right");
  ax("y-low", L.y.low, { x: frame.x, y: y0 + side - 18, width: L.axisWidth - 6 }, "right");
  const yl = set("axis", L.y.label, L.axisWidth - 6, { bold: true });
  out.push(put(stableId(id, "axis-y"), "zone-axis", { x: frame.x, y: y0 + side / 2 - yl.height / 2, width: L.axisWidth - 6 }, yl, INK, "right"));
  const listX = x0 + side + v("space.5"), listW = frame.x + frame.width - listX;
  L.points.forEach((pt, k) => {
    const cx = x0 + pt.x * side, cy = y0 + (1 - pt.y) * side, r = 13;
    // A highlighted item is drawn white on its zone, ringed in ink: an accent
    // disc on the accent zone vanished into it.
    out.push(ellipsePrimitive({ id: stableId(id, "item", k), role: "zone-item", frame: { x: cx - r, y: cy - r, width: 2 * r, height: 2 * r }, style: { fill: pt.highlight ? WHITE : PRIMARY, stroke: pt.highlight ? INK : WHITE, lineWidth: token("line.standard") } }));
    const n = set("mark", k + 1, 2 * r);
    out.push(put(stableId(id, "item-number", k), "zone-item-number", { x: cx - r, y: cy - n.height / 2, width: 2 * r }, n, pt.highlight ? INK : WHITE, "center"));
    if (listW > 120) {
      const m = set("legend", `${k + 1}  ${pt.label}`, listW, { bold: pt.highlight });
      out.push(put(stableId(id, "legend", k), "zone-legend", { x: listX, y: y0 + k * Math.max(22, m.height + 6), width: listW }, m, INK));
    }
  });
  return out;
}

/* ------------------------------------------------------------ device-frame */

// A screenshot shown in the device it runs on: a laptop or a phone. The frame
// says "this is the product as a customer sees it", which a bare screenshot on
// a slide does not.
export function deviceFrameLayout(frame, props) {
  const device = props.device ?? "laptop";
  if (!["laptop", "phone"].includes(device)) throw new Error("A device frame is a laptop or a phone");
  if (!props.image || (!props.image.dataUri && !clean(props.image.alt))) throw new Error("A device frame needs an image, or `{ alt }` naming the screenshot to come");
  const w = frame.width, h = Number.isFinite(frame.height) ? frame.height : w * 0.62;
  return { device, height: Math.min(h, device === "laptop" ? w * 0.62 : 520) };
}

/** A rectangle w by h with corners of radius r, as fractions of its frame for a customPolygon, each corner in eight steps. */
function roundedOutline(w, h, r, steps = 8) {
  const corner = (cx, cy, from) => Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + (Math.PI / 2) * (i / steps);
    return [Number(((cx + r * Math.cos(a)) / w).toFixed(6)), Number(((cy + r * Math.sin(a)) / h).toFixed(6))];
  });
  return [...corner(w - r, r, -Math.PI / 2), ...corner(w - r, h - r, 0), ...corner(r, h - r, Math.PI / 2), ...corner(r, r, Math.PI)];
}

export function deviceFrameNodes({ id, frame, props }) {
  const L = deviceFrameLayout(frame, props);
  const out = [];
  let screen;
  if (L.device === "laptop") {
    const bodyH = frame.height * 0.9, bodyW = Math.min(frame.width, bodyH * 1.55), x = frame.x + (frame.width - bodyW) / 2, y = frame.y;
    out.push(fillRect(stableId(id, "lid"), "device-body", { x, y, width: bodyW, height: bodyH }, INK, { radius: "radius.small" }));
    screen = { x: x + 12, y: y + 12, width: bodyW - 24, height: bodyH - 24 };
    out.push(shapePrimitive({ id: stableId(id, "base"), role: "device-base", geometry: "trapezoid", frame: { x: x - bodyW * 0.06, y: y + bodyH, width: bodyW * 1.12, height: frame.height * 0.06 }, style: { fill: SECONDARY, stroke: "none" } }));
  } else {
    // A phone: a body with corners a seventh of its width round - the round
    // token made it a pill - drawn as a polygon so the fill keeps its token, a
    // speaker slot in the top bezel, and the screen set inside the corners.
    const h = frame.height, w = Math.min(frame.width, h * 0.5), x = frame.x + (frame.width - w) / 2, r = w * 0.14;
    out.push(shapePrimitive({ id: stableId(id, "body"), role: "device-body", geometry: "customPolygon", frame: { x, y: frame.y, width: w, height: h },
      style: { fill: INK, stroke: "none", lineWidth: token("line.hairline") }, data: { paths: [roundedOutline(w, h, r)] } }));
    const side = w * 0.05, top = r + w * 0.02;
    out.push(fillRect(stableId(id, "speaker"), "device-speaker", { x: x + w * 0.38, y: frame.y + top / 2 - 2, width: w * 0.24, height: 4 }, SECONDARY, { radius: "radius.round" }));
    screen = { x: x + side, y: frame.y + top, width: w - 2 * side, height: h - 2 * top };
  }
  if (props.image.dataUri) out.push(mediaNode({ id: stableId(id, "screen"), role: "image", frame: screen, props: props.image, fit: "cover" }));
  else {
    out.push(fillRect(stableId(id, "screen"), "image-frame", screen, MUTED, { data: { alt: props.image.alt } }));
    // The screen's description stands in for the screenshot until it is supplied: a note in the screen's middle.
    const m = set("note", props.image.alt, screen.width - 24);
    out.push(put(stableId(id, "alt"), "device-alt", { x: screen.x + 12, y: screen.y + (screen.height - m.height) / 2, width: screen.width - 24 }, m, SECONDARY, "center"));
  }
  return out;
}

/* --------------------------------------------------------------- worksheet */

// A worksheet: labelled boxes with the prompt for what goes in each, left for
// the reader to fill. Workshop and training decks use it to hand the method
// over; the prompts are the content.
function normalizeWorksheet(props) {
  return between(props.fields, 2, 9, "A worksheet").map((f, i) => {
    if (!clean(f?.label) || !clean(f?.prompt)) throw new Error(`Worksheet field ${i + 1} needs a label and a prompt`);
    const span = f.span ?? 1;
    if (![1, 2, 3].includes(span)) throw new Error(`Worksheet field ${i + 1}: span is 1, 2 or 3`);
    return { label: clean(f.label), prompt: clean(f.prompt), span };
  });
}

export function worksheetLayout(frame, props) {
  const fields = normalizeWorksheet(props), columns = props.columns ?? 3, gap = v("space.4");
  const unit = (frame.width - gap * (columns - 1)) / columns;
  const rows = []; let row = [], used = 0;
  for (const f of fields) { const span = Math.min(f.span, columns); if (used + span > columns) { rows.push(row); row = []; used = 0; } row.push({ ...f, span }); used += span; }
  if (row.length) rows.push(row);
  const measured = rows.map((r) => r.map((f) => {
    const w = unit * f.span + gap * (f.span - 1) - 2 * v("space.3");
    return { ...f, width: w, title: set("body", f.label, w, { bold: true }), text: set("note", f.prompt, w) };
  }));
  const min = measured.map((r) => Math.max(...r.map((f) => f.title.height + v("space.1") + f.text.height)) + 2 * v("space.3") + 40);
  return { rows: measured, columns, gap, unit, min, height: min.reduce((a, b) => a + b, 0) + gap * (rows.length - 1) };
}

export function worksheetNodes({ id, frame, props }) {
  const L = worksheetLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The worksheet needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; drop a field`);
  const out = [], spare = (frame.height - L.height) / L.rows.length;
  let y = frame.y;
  L.rows.forEach((row, r) => {
    const h = L.min[r] + spare; let x = frame.x;
    row.forEach((f, c) => {
      const w = L.unit * f.span + L.gap * (f.span - 1), fid = stableId(id, "field", r, c);
      out.push(fillRect(stableId(fid, "box"), "worksheet-box", { x, y, width: w, height: h }, "none", { stroke: RULE, radius: "radius.small" }));
      out.push(put(stableId(fid, "label"), "worksheet-label", { x: x + v("space.3"), y: y + v("space.3"), width: f.width }, f.title, INK));
      out.push(put(stableId(fid, "prompt"), "worksheet-prompt", { x: x + v("space.3"), y: y + v("space.3") + f.title.height + v("space.1"), width: f.width }, f.text, SECONDARY));
      x += w + L.gap;
    });
    y += h + L.gap;
  });
  return out;
}

/* ------------------------------------------------------------------ speech */

// People and what they said, in speech bubbles above them: the interview page
// where the speaker matters as much as the line. Two to four speakers.
function normalizeSpeech(props) {
  return between(props.items, 2, 4, "A speech page").map((item, i) => {
    if (!clean(item?.speaker) || !clean(item?.quote)) throw new Error(`Speaker ${i + 1} needs a name and a quote`);
    return { speaker: clean(item.speaker), role: clean(item.role), quote: clean(item.quote), icon: item.icon ?? null };
  });
}

export function speechLayout(frame, props) {
  const items = normalizeSpeech(props), gap = v("space.5");
  const width = (frame.width - gap * (items.length - 1)) / items.length, inner = width - 2 * v("space.4");
  // What each said is the page's content (body text at its measure); who said it is the bubble's byline and their role
  // a tag under it.
  const measured = items.map((item) => ({ item, quote: set("body", `“${item.quote}”`, inner),
    name: set("byline", item.speaker, width, { size: "type.compact" }), role: item.role ? set("tag", item.role, width) : null }));
  if (measured.some((m) => m.quote.lines.length > 8)) throw new Error("A quote in a speech bubble runs to eight lines at most; cut it to the line that matters");
  const bubble = Math.max(...measured.map((m) => m.quote.height)) + 2 * v("space.4");
  const avatar = 52, foot = avatar + v("space.2") + Math.max(...measured.map((m) => m.name.height + (m.role ? m.role.height : 0)));
  return { measured, gap, width, inner, bubble, avatar, foot, height: bubble / 0.84 + v("space.3") + foot };
}

export function speechNodes({ id, frame, props }) {
  const L = speechLayout(frame, props);
  if (L.height > frame.height + 0.01) throw new Error(`The speech page needs ${Math.ceil(L.height)}px and has ${Math.floor(frame.height)}px; shorten the quotes`);
  const out = [], top = frame.y + (frame.height - L.height) / 2, bubbleH = L.bubble / 0.84;
  L.measured.forEach((m, i) => {
    const x = frame.x + i * (L.width + L.gap), sid = stableId(id, "speaker", i);
    out.push(shapePrimitive({ id: stableId(sid, "bubble"), role: "speech-bubble", geometry: "quoteCallout", frame: { x, y: top, width: L.width, height: bubbleH },
      style: { fill: i % 2 ? MUTED : TINT, stroke: "none" }, data: { bodyRatio: 0.84, caretCenterRatio: 0.5, caretWidthRatio: 0.12 } }));
    out.push(put(stableId(sid, "quote"), "speech-quote", { x: x + v("space.4"), y: top + v("space.4"), width: L.inner }, m.quote, INK));
    const ay = top + bubbleH + v("space.3"), ax = x + (L.width - L.avatar) / 2;
    if (m.item.icon) out.push(...iconMarker({ id: stableId(sid, "avatar"), role: "speech-avatar", x: ax, y: ay, size: L.avatar, icon: m.item.icon, tone: "filled" }));
    else {
      out.push(ellipsePrimitive({ id: stableId(sid, "avatar"), role: "speech-avatar", frame: { x: ax, y: ay, width: L.avatar, height: L.avatar }, style: { fill: PRIMARY, stroke: "none" } }));
      const initials = m.item.speaker.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
      const im = set("mark", initials, L.avatar, { size: "type.body" });
      out.push(put(stableId(sid, "initials"), "speech-initials", { x: ax, y: ay + (L.avatar - im.height) / 2, width: L.avatar }, im, WHITE, "center"));
    }
    let ny = ay + L.avatar + v("space.2");
    out.push(put(stableId(sid, "name"), "speech-name", { x, y: ny, width: L.width }, m.name, INK, "center"));
    if (m.role) out.push(put(stableId(sid, "role"), "speech-role", { x, y: ny + m.name.height, width: L.width }, m.role, SECONDARY, "center"));
  });
  return out;
}


/* ---------------------------------------------------------- side-statement */

// The panel of a sidebar page: the statement set large in a filled column, with its icon above it where it has one and
// nothing else - a short accent bar over every label made a page of labelled rows a stack of ornaments. A question, a
// claim or the page's single figure; the evidence sits beside it.
//
// The statement keeps a heading's measure, about 45 characters, however wide
// the panel: beside a short memo the panel takes the width the prose leaves,
// and a 700px statement runs as two long lines across it.
const STATEMENT_MEASURE = 440, SIDE_ICON = 28;
const sideFill = (tone) => (tone === "primary" ? reversedFill(PRIMARY) : tone === "muted" ? MUTED : tone === "tint" ? TINT : reversedFill(INK));
// `highlight`: the page's phrase inside the statement, so the one claim the
// page sets large is emphasised as the points beside it are. The accent where
// it reads on the panel at large-type contrast (3:1), else by weight
// (emphasisRuns).
const statementRuns = (props) => emphasisRuns(props.text.trim(), [props.highlight ?? []].flat().filter((p) => typeof p === "string"), sideFill(props.tone ?? "dark"), 3);
export function sideStatementLayout(frame, props) {
  if (!clean(props.text)) throw new Error("A side statement needs its text");
  const inner = Math.min(frame.width - 2 * v("space.5"), STATEMENT_MEASURE);
  const emphasis = statementRuns(props);
  // The statement is the page's one idea, set as a statement in the display face; the label over it is a kicker.
  const text = setText("statement", props.text, inner, { face: "font.display", ...(emphasis ? { runs: emphasis.runs, bold: emphasis.accent } : {}) });
  if (text.lines.length > 8) throw new Error("A side statement runs to eight lines at most; it is the page's reading, not its argument");
  const kicker = clean(props.kicker) ? set("kicker", props.kicker, inner) : null;
  const icon = props.icon ? SIDE_ICON : 0;
  return { inner, text, kicker, emphasis, icon, height: text.height + (kicker ? kicker.height + v("space.3") : 0) + (icon ? icon + v("space.3") : 0) + 2 * v("space.5") };
}

export function sideStatementNodes({ id, frame, props }) {
  const L = sideStatementLayout(frame, props);
  const tone = props.tone ?? "dark", light = tone === "muted" || tone === "tint";
  const fill = sideFill(tone);
  const ink = light ? INK : reversedType(), out = [fillRect(stableId(id, "panel"), "side-panel", frame, fill)];
  let y = frame.y + Math.max(v("space.5"), (frame.height - L.height) / 2 + v("space.5"));
  const x = frame.x + v("space.5");
  if (L.icon) { out.push(...iconMarker({ id: stableId(id, "icon"), role: "side-panel-icon", x, y, size: L.icon, icon: props.icon, tone: light ? "plain" : "inverse" })); y += L.icon + v("space.3"); }
  if (L.kicker) { out.push(put(stableId(id, "kicker"), "side-panel-kicker", { x, y, width: L.inner }, L.kicker, light ? SECONDARY : reversedType())); y += L.kicker.height + v("space.3"); }
  // The statement ends inside its panel. A labelled-rows page gives each label a fifth of the body, and a three-line label
  // ran past its 96px block into the white gap and under the next one, clipped, with no check reading it.
  const room = frame.y + frame.height - v("space.2") - y;
  if (L.text.height > room + 0.5) {
    const holds = Math.max(0, Math.floor((room + 0.5) / L.text.lineHeight));
    throw new Error(`The statement "${clean(props.text)}" sets on ${L.text.lines.length} lines and its ${Math.round(frame.height)}px panel holds ${holds}; shorten it to ${holds} line${holds === 1 ? "" : "s"}${L.icon ? ", or drop its icon" : ""}`);
  }
  out.push(drawText(stableId(id, "text"), "side-panel-text", { x, y, width: L.inner }, L.text, { color: ink, runs: L.emphasis ? L.text.runs : null }));
  return out;
}

/* ------------------------------------------------------------- radial-bars */

// Concentric arcs, one per item, each swept in proportion to its value: the
// familiar radial bar (three survey shares as rings, a nested set of
// half-circles). Each arc runs clockwise from twelve o'clock over at most three
// quarters of a turn, so the empty quarter holds every ring's figure and label
// on the ring's own line. The rings are shares of different wholes read side by
// side; a split of one whole belongs in a pie.
const RADIAL_SWEEP = 270;
function normalizeRadial(props) {
  const max = props.max ?? 100;
  if (!(Number.isFinite(max) && max > 0)) throw new Error("A radial bar's max must be a positive number");
  const unit = props.unit ?? (max === 100 ? "%" : "");
  const items = between(props.items, 2, 6, "A radial bar");
  // The rings' figures are read together, so they share one precision: 40.0%
  // beside 32.5%, not 40% - a decimal for all when any ring needs one.
  const decimals = items.some((item) => Number(Number(item?.value).toFixed(1)) % 1 !== 0) ? 1 : 0;
  return items.map((item, i) => {
    if (!clean(item?.label)) throw new Error(`Radial ring ${i + 1} needs a label`);
    const value = Number(item.value);
    if (!(value >= 0 && value <= max)) throw new Error(`Radial ring ${i + 1}: value must be between 0 and ${max}`);
    return { label: clean(item.label), value, display: clean(item.display) ?? `${value.toFixed(decimals)}${unit}`, highlight: item.highlight === true };
  });
}

export function radialBarsLayout(frame, props) {
  const items = normalizeRadial(props), max = props.max ?? 100;
  // The rings are a chart read like a bar chart's: each ring's figure a data label set at body size in bold, its label a
  // category label (furniture, `axis`).
  const valueWidth = Math.max(...items.map((item) => set("datum", item.display, 400, { size: "type.body", bold: true }).width)) + 2;
  // Measured for its height, the figure asks for a 420px circle; placed, it takes
  // the height it is given. In a narrow frame the circle gives up radius until
  // every label sits on its own ring's line: a smaller figure that reads beats
  // a larger one whose labels run into the ring below.
  const widest = Math.floor(Math.min(Number.isFinite(frame.height) ? frame.height : 420, frame.width * 0.62) / 2);
  let failure = null;
  for (let R = widest; R >= 60; R -= 8) {
    const hole = R * 0.26, band = (R - hole) / items.length, thickness = band * 0.72;
    if (thickness < 10) { failure ??= "The radial bar is too small for its rings; enlarge it or drop a ring"; break; }
    const labelMax = frame.width - R - valueWidth - v("space.3") - v("space.2");
    if (labelMax < 90) { failure = "A radial bar needs room left of its centre for the ring labels; widen it"; continue; }
    const rows = items.map((item) => ({ item, text: set("axis", item.label, labelMax), sweep: RADIAL_SWEEP * item.value / max }));
    const tall = rows.find((row) => row.text.height > band + 0.01);
    if (tall) { failure = `Radial ring label "${tall.item.label}" needs ${Math.ceil(tall.text.height)}px and its ring has ${Math.floor(band)}px; shorten it`; continue; }
    const labelWidth = Math.max(...rows.map((row) => row.text.width)) + 2;
    const left = Math.max(R, labelWidth + valueWidth + v("space.3") + v("space.2"));
    return { rows, R, hole, band, thickness, valueWidth, labelWidth, left, width: left + R, height: 2 * R };
  }
  throw new Error(failure ?? "The radial bar is too small for its rings; enlarge it or drop a ring");
}

// An annular sector as a polygon in the fractions of its square frame.
function annulus(size, outer, inner, from, to) {
  const c = size / 2, steps = Math.max(2, Math.ceil(Math.abs(to - from) / 3));
  const at = (r, deg) => { const t = (deg - 90) * Math.PI / 180; return [Number(((c + r * Math.cos(t)) / size).toFixed(5)), Number(((c + r * Math.sin(t)) / size).toFixed(5))]; };
  const outerArc = Array.from({ length: steps + 1 }, (_, i) => at(outer, from + (to - from) * i / steps));
  const innerArc = Array.from({ length: steps + 1 }, (_, i) => at(inner, to - (to - from) * i / steps));
  return [[...outerArc, ...innerArc]];
}

export function radialBarsNodes({ id, frame, props }) {
  const L = radialBarsLayout(frame, props);
  if (L.height > frame.height + 0.01 || L.width > frame.width + 0.01) throw new Error("The radial bar does not fit its frame; give it a squarer, larger frame or drop a ring");
  const cx = frame.x + (frame.width - L.width) / 2 + L.left, cy = frame.y + (frame.height - L.height) / 2 + L.R;
  const square = { x: cx - L.R, y: cy - L.R, width: 2 * L.R, height: 2 * L.R };
  const size = 2 * L.R, out = [];
  L.rows.forEach((row, i) => {
    const rid = stableId(id, "ring", i), outer = L.R - i * L.band, inner = outer - L.thickness;
    const fill = row.item.highlight ? ACCENT : PRIMARY;
    if (row.sweep > 0.01) out.push(shapePrimitive({ id: stableId(rid, "arc"), role: "radial-arc", geometry: "customPolygon", frame: square, style: { fill, stroke: "none", lineWidth: token("line.hairline") }, data: { paths: annulus(size, outer, inner, 0, row.sweep), value: row.item.value, label: row.item.label } }));
    if (row.sweep < RADIAL_SWEEP - 0.01) out.push(shapePrimitive({ id: stableId(rid, "track"), role: "radial-track", geometry: "customPolygon", frame: square, style: { fill: MUTED, stroke: "none", lineWidth: token("line.hairline") }, data: { paths: annulus(size, outer, inner, row.sweep, RADIAL_SWEEP) } }));
    // The figure sits against the vertical through the centre, the label to its
    // left, both centred on the ring's own band.
    const mid = cy - outer + L.thickness / 2;
    const value = set("datum", row.item.display, L.valueWidth, { size: "type.body", bold: true });
    out.push(put(stableId(rid, "value"), "radial-value", { x: cx - v("space.2") - L.valueWidth, y: mid - value.height / 2, width: L.valueWidth }, value, row.item.highlight ? ACCENT : INK, "right"));
    out.push(put(stableId(rid, "label"), "radial-label", { x: cx - v("space.2") - L.valueWidth - v("space.3") - L.labelWidth, y: mid - row.text.height / 2, width: L.labelWidth }, row.text, SECONDARY, "right"));
  });
  return out;
}

/* ----------------------------------------------------------- registration */

const SAMPLES = {
  "nested-circles": { items: [{ label: "(Insert the whole)", value: 100, display: "(Insert figure)" }, { label: "(Insert the part that can be served)", value: 40, display: "(Insert figure)" }, { label: "(Insert the part that can be won)", value: 8, display: "(Insert figure)" }] },
  venn: { sets: [{ id: "a", label: "(Insert set A)" }, { id: "b", label: "(Insert set B)" }], overlaps: [{ sets: ["a", "b"], label: "(Insert what both share)" }] },
  "stat-list": { items: [{ value: "87%", text: "(Insert what the first statistic counts)" }, { value: "70%", text: "(Insert what the second statistic counts)" }, { value: "1 in 4", text: "(Insert what the third statistic counts)" }] },
  flow: { nodes: [{ id: "a", label: "(Insert step 1)" }, { id: "b", label: "(Insert branch A)" }, { id: "c", label: "(Insert branch B)" }, { id: "d", label: "(Insert outcome)" }],
    edges: [{ from: "a", to: "b" }, { from: "a", to: "c" }, { from: "b", to: "d" }, { from: "c", to: "d" }] },
  spectrum: { items: [{ left: "(Insert pole A)", right: "(Insert pole B)", value: 0.7 }, { left: "(Insert pole A)", right: "(Insert pole B)", value: 0.4 }, { left: "(Insert pole A)", right: "(Insert pole B)", value: 0.85 }] },
  layers: { layers: [{ label: "(Insert top layer)", text: "(Insert what it does)" }, { label: "(Insert middle layer)", text: "(Insert what it does)" }, { label: "(Insert base layer)", text: "(Insert what it does)" }] },
  placement: { columns: [{ label: "(Insert category 1)" }, { label: "(Insert category 2)" }, { label: "(Insert category 3)" }],
    items: [{ label: "(Insert item)", column: 0 }, { label: "(Insert item)", column: 1 }, { label: "(Insert item)", column: 1 }, { label: "(Insert item)", column: 2 }] },
  "rank-flow": { periods: ["(Period 1)", "(Period 2)", "(Period 3)"], entities: [{ name: "(Entity A)", ranks: [1, 2, 3] }, { name: "(Entity B)", ranks: [2, 1, 1] }, { name: "(Entity C)", ranks: [3, 3, 2] }], highlight: ["(Entity B)"] },
  sankey: { left: [{ id: "a", label: "(Insert source 1)" }, { id: "b", label: "(Insert source 2)" }], right: [{ id: "x", label: "(Insert use 1)" }, { id: "y", label: "(Insert use 2)" }],
    flows: [{ from: "a", to: "x", value: 3 }, { from: "a", to: "y", value: 1 }, { from: "b", to: "y", value: 2 }] },
  pictogram: { rows: [{ label: "(Insert population)", value: 6 }, { label: "(Insert comparison)", value: 3 }] },
  "icon-rows": { items: [{ label: "(Insert reason 1)", text: "(Insert what it means)", icon: "target" }, { label: "(Insert reason 2)", text: "(Insert what it means)", icon: "bolt" }, { label: "(Insert reason 3)", text: "(Insert what it means)", icon: "star" }] },
  "arrow-rows": { items: [{ label: "(Insert scenario 1)", text: "(Insert what follows)" }, { label: "(Insert scenario 2)", text: "(Insert what follows)" }] },
  "agenda-rows": { items: [{ topic: "(Insert topic 1)", text: "(Insert what it covers)" }, { topic: "(Insert topic 2)", text: "(Insert what it covers)" }, { topic: "(Insert topic 3)", text: "(Insert what it covers)" }] },
  capsules: { items: [{ title: "(Insert priority 1)", text: "(Insert what it means)" }, { title: "(Insert priority 2)", text: "(Insert what it means)" }, { title: "(Insert priority 3)", text: "(Insert what it means)" }] },
  "fact-grid": { items: [{ value: "63m", label: "(Insert what it counts)" }, { value: "1,200+", label: "(Insert what it counts)" }, { value: "38m", label: "(Insert what it counts, against its capacity)", gauge: 0.73 }], columns: 3 },
  "zone-matrix": { xAxis: { label: "(Insert axis)" }, yAxis: { label: "(Insert axis)" }, points: [{ label: "(Insert item)", x: 0.3, y: 0.7 }, { label: "(Insert item)", x: 0.8, y: 0.8 }] },
  "device-frame": { device: "laptop", image: { alt: "(Insert what the screenshot shows)" } },
  worksheet: { fields: [{ label: "(Insert field)", prompt: "(Insert the question it answers)", span: 3 }, { label: "(Insert field)", prompt: "(Insert the question)" }, { label: "(Insert field)", prompt: "(Insert the question)" }] },
  speech: { items: [{ speaker: "(Insert name)", quote: "(Insert what they said)" }, { speaker: "(Insert name)", quote: "(Insert what they said)" }] },
  "side-statement": { text: "(Insert the statement the page makes)", kicker: "(Insert a label)" },
  "radial-bars": { items: [{ label: "(Insert what the first share counts)", value: 93 }, { label: "(Insert what the second share counts)", value: 91 }, { label: "(Insert what the third share counts)", value: 77, highlight: true }] },
};

const GUIDANCE = {
  "nested-circles": { useWhen: "a whole and the part of it inside the part - a market, the share that can be served, the share that can be won", why: "circles sized by area, one inside the next, show how far each step narrows the whole, which three figures in a row do not", actionTitle: "state the part the plan can win and what it is worth" },
  venn: { useWhen: "two or three sets and what they share, where the overlap is the point", why: "circles that overlap say which members belong to both, which two lists side by side leave the reader to find", actionTitle: "state what the overlap holds and why it matters" },
  "stat-list": { useWhen: "two to six headline statistics, each with the sentence that says what it counts", why: "large numbers down a column read before anything else on the page, and the sentence beside each stops the number being read out of context", actionTitle: "state what the statistics together show" },
  flow: { useWhen: "a process with branches or merges, where the arrows between steps carry the argument", why: "columns by stage keep the reading left to right and the arrows show which steps depend on which", actionTitle: "state where the flow breaks or what decides the branch" },
  spectrum: { useWhen: "positions on two to six dimensions, each between two named poles", why: "a marker on a track shows where the subject sits and how far it has to move, without inventing a numeric scale", actionTitle: "state which dimension is furthest from where it needs to be" },
  layers: { useWhen: "two to seven layers that rest on one another, such as a technology stack or a hierarchy of needs", why: "stacked bands say each layer depends on the one beneath it, which a list does not", actionTitle: "state which layer the argument turns on" },
  placement: { useWhen: "sorting named items into two to five categories, such as sectors by outlook or initiatives by horizon", why: "each item appears once in the column that fits it, so the reader sees both the category and its membership", actionTitle: "state which category matters and what is in it" },
  "rank-flow": { useWhen: "the rank of three to fifteen entities across two to six periods, where movement is the finding", why: "lines joining an entity's positions show rises and falls that a table of ranks hides", actionTitle: "state who moved and by how far" },
  sankey: { useWhen: "quantities moving from one set of categories to another, such as roles today to roles tomorrow", why: "band widths add up on both sides, so the reader sees where each source goes and what each use is made of", actionTitle: "state the flow that decides the answer" },
  pictogram: { useWhen: "one to five population shares best read as 'six in ten'", why: "filled figures make a share countable, which a bar at 60% does not", actionTitle: "state the share and who it describes" },
  "icon-rows": { useWhen: "two to six parallel reasons, features or benefits, each a few bold words with a sentence under them; the form to reach for first when a list answers 'why' or 'what you get'", why: "an icon in a tinted tile marks where each item starts and the bold lead is read down the column; nothing points anywhere, because no row leads to another thing", actionTitle: "state what the reasons together establish" },
  "arrow-rows": { useWhen: "only where each of two to six rows leads to the consequence written beside it - a scenario and what follows, a lever and its effect; parallel reasons, features or benefits are icon rows", why: "the arrow says the row leads somewhere; the consequence sits where the arrow points", actionTitle: "state the scenario that matters and what follows from it" },
  "agenda-rows": { useWhen: "the two to eight topics a meeting works through, in order, each with a line on what it covers", why: "rows of one height under numbered tiles read as a running order; the description column says what each topic is for without a second page", actionTitle: "'Agenda'; the topics carry the content" },
  capsules: { useWhen: "two to five priorities or principles set as equal columns", why: "tall pillars side by side read as parallel commitments, each taken on its own", actionTitle: "state the priority the rest depend on" },
  "fact-grid": { useWhen: "three to nine separate facts, each a figure with its label, on a 'by the numbers' page", why: "a grid of equal tiles lets each figure read on its own and the set read as a profile", actionTitle: "state what the facts together say" },
  "zone-matrix": { useWhen: "items plotted on two judged axes whose combination grades them, such as likelihood against impact", why: "graded zones show where attention belongs without asserting a verdict colour", actionTitle: "state which items sit in the highest zone" },
  "device-frame": { useWhen: "a product or document screenshot, shown as a customer sees it", why: "the device frame says the image is the working product, not an illustration", actionTitle: "state what the screen shows the customer can do" },
  worksheet: { useWhen: "handing a method over: the fields to complete and the question each answers", why: "labelled empty boxes make the method usable in the room", actionTitle: "state what completing the worksheet produces" },
  speech: { useWhen: "two to four people and what they said, when who said it matters", why: "bubbles above named speakers keep each line attached to its source", actionTitle: "state what the voices agree on or disagree about" },
  "radial-bars": { useWhen: "two to six shares of different wholes, such as the percentage agreeing with each survey statement, on a page that wants a visual rather than a bar list", why: "rings of one length scale keep the shares comparable while reading as one figure; the figure and label sit on each ring's line", actionTitle: "state which share leads and by how much" },
  "side-statement": { useWhen: "the panel of a sidebar page: a question, claim or figure the content beside it supports", why: "a filled column in heading type reads first and holds the page's one idea", actionTitle: "let the panel carry the question and the title the answer" },
};

const RENDER = {
  "stat-list": [statListNodes, statListLayout, { width: 520, height: 440 }],
  flow: [flowNodes, flowLayout, { width: 1160, height: 440 }],
  spectrum: [spectrumNodes, spectrumLayout, { width: 1160, height: 380 }],
  layers: [layersNodes, layersLayout, { width: 1160, height: 420 }],
  placement: [placementNodes, placementLayout, { width: 1160, height: 460 }],
  "rank-flow": [rankFlowNodes, rankFlowLayout, { width: 1160, height: 460 }],
  sankey: [sankeyNodes, sankeyLayout, { width: 1160, height: 440 }],
  pictogram: [pictogramNodes, pictogramLayout, { width: 1160, height: 320 }],
  "icon-rows": [iconRowsNodes, iconRowsLayout, { width: 760, height: 360 }],
  "arrow-rows": [arrowRowsNodes, arrowRowsLayout, { width: 1160, height: 400 }],
  "agenda-rows": [agendaRowsNodes, agendaRowsLayout, { width: 1160, height: 480 }],
  capsules: [capsulesNodes, capsulesLayout, { width: 1160, height: 460 }],
  "fact-grid": [factGridNodes, factGridLayout, { width: 1160, height: 440 }],
  "zone-matrix": [zoneMatrixNodes, zoneMatrixLayout, { width: 1160, height: 460 }],
  "device-frame": [deviceFrameNodes, deviceFrameLayout, { width: 720, height: 440 }],
  worksheet: [worksheetNodes, worksheetLayout, { width: 1160, height: 440 }],
  speech: [speechNodes, speechLayout, { width: 1160, height: 400 }],
  "side-statement": [sideStatementNodes, sideStatementLayout, { width: 380, height: 508 }],
  "radial-bars": [radialBarsNodes, radialBarsLayout, { width: 760, height: 420 }],
  "nested-circles": [nestedNodes, nestedLayout, { width: 760, height: 420 }],
  venn: [vennNodes, vennLayout, { width: 760, height: 440 }],
};

// The figures that say how far they grow in a frame taller than their content (core.mjs ceilingOf).
const CEILING = { flow: flowCeiling, "fact-grid": factGridCeiling, "agenda-rows": agendaRowsCeiling, "icon-rows": listCeiling(iconRowsLayout), "arrow-rows": listCeiling(arrowRowsLayout), pictogram: listCeiling(pictogramLayout),
  spectrum: listCeiling(spectrumLayout), "stat-list": listCeiling(statListLayout, (L) => L.perColumn) };

// The figures whose layouts set their words by role (text-roles.mjs) and so report the texts they set.
const SETS_TEXT = new Set(["icon-rows", "arrow-rows", "agenda-rows"]);

export function registerFigures(registry) {
  for (const [id, [nodes, layout, preferredSize]] of Object.entries(RENDER)) {
    registry.set(id, { id, version: "1.0.0", category: "diagram", role: id, tokens: [...FIGURE_TOKENS], preferredSize,
      sample: SAMPLES[id], render: (input) => ({ nodes: nodes(input) }), measureContent: ({ frame, props }) => layout(frame, props),
      ...(CEILING[id] ? { measureCeiling: ({ frame, props }) => CEILING[id](frame, props) } : {}),
      // A figure that sets its words in their roles says how they break at a width (text-roles.mjs settingOf).
      ...(SETS_TEXT.has(id) ? { setting: ({ props, width }) => settingOfAll(layout({ x: 0, y: 0, width, height: Infinity }, props).texts) } : {}),
      guidance: GUIDANCE[id] });
  }
  return registry;
}
