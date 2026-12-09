import { measureText, lineBox } from "./text-layout.mjs";

// Scene-level checks for what the rendered-DOM audit (the suite's, in
// evals/support/overlap-audit.mjs) reads as allowed: a label
// a line runs through, a label touching the frame of a box beside it, and a
// display-face numeral whose old-style figure descends onto a rule under it.
// They read the scene's own geometry (a text node's measured layout, a line's
// end points), so they run without a browser, at build time.
// What each scene check says, for the vocabulary every emitted code is held to.
export const OVERLAP_CODES = Object.freeze({
  TEXT_ON_LINE: "a line runs through a label's ink",
  TEXT_ON_EDGE: "a label within 2px of the frame of a box it is not inside",
  DESCENDER_ON_RULE: "a display-face numeral's old-style descender set on a rule under it",
  SCATTER_UNKEYED: "a scatter coloured by series with no key and no named ends",
  TEXT_ON_TEXT: "two labels whose ink overlaps",
  TEXT_OFF_GROUND: "text set in its own component's filled panel, tile or cell that runs past the fill's foot or its side",
  MAP_LABEL_ASTRAY: "a map marker's label set nearer another marker than its own, with no leader to its own",
  ANCHOR_OFF_MARK: "a callout's dot on no mark and no series line",
  ANCHOR_PAST_LABEL: "a callout's dot set past the value label of a mark too thin to reach",
  EVENT_ON_MARK: "an event rule through a bar, column or marker",
  RULE_ON_CALLOUT: "a reference or event rule within 4px of a callout's box",
  MARK_ON_AXIS: "a point's marker across an axis line",
  MARK_HIDDEN: "a marker drawn over another's centre with no outline to part them",
});

const LABEL_ROLES = new Set(["flow-arrow-label", "data-label", "chart-reference-label", "annotation-text", "axis-title", "category-label", "legend-label", "chart-threshold-label", "insight-caption", "exhibit-link-label", "chart-event-label"]);
// An event's dashed rule is a line through the plot like a reference line, and was read as none: an event's rule
// ran through a data label on two pages in a row, and no check saw it.
const LINE_ROLES = new Set(["flow-arrow", "chart-line", "chart-reference-line", "chart-threshold-line", "annotation-leader", "data-label-leader", "exhibit-link-line", "chart-event-line"]);
// A callout's box is filled: a label under it is hidden whether or not the callout's own words meet its ink.
const COVERING_ROLES = new Set(["annotation-surface"]);
const BOX_ROLES = new Set(["flow-step", "chart-mark", "fact-tile"]);
const MARK_ROLE = /^(chart-|map-|table-(bar|bubble|progress|rating|check|trend|implication|status)|metric-ring|gantt-(bar|milestone)|legend-|spectrum-|fact-gauge|matrix-point|step-column)/;
const RULE_ROLES = new Set(["divider-accent", "cover-accent", "section-heading-rule", "takeaways-rule"]);
const OLD_STYLE_DESCENDERS = /[34579]/;
// How far two labels' ink may meet, each way, before they read as one over the other: the ink box's own rounding.
const TEXT_CLEAR = 1.5;

// The body faces' vertical metrics, as a share of the em: the line box holds
// ascent and descent centred in its leading; figures and capitals reach the
// cap height above the baseline, and only a descending glyph goes below it.
const ASCENT = 0.905, DESCENT = 0.212, CAP = 0.716;
// Curly quotation marks hang from the cap line and ink about its upper two fifths (measured on the display face's hero
// mark). Only they do: a straight mark or an apostrophe is the text's own, a low mark („) inks on the baseline and a
// guillemet round the x-height, so a line of those is read to its baseline like any other.
const QUOTES_ONLY = /^\s*[\u2018\u2019\u201C\u201D]+\s*$/, QUOTE_INK = 0.45;
const DESCENDING = /[gjpqyQ,;()[\]{}|/_]/;

/**
 * How far below the top of its line box a line of quotation marks alone stops
 * inking, for marks set at `pt` in a line `line` px tall: the cap line, placed
 * as the face's ascent and descent sit centred in the leading, and the upper
 * share of the cap height the marks ink. inkBox reads a mark's ink by it, and a
 * quote cluster starts its quotation a step under it (quote-cluster.mjs
 * quoteRhythm), so a mark set at another size is cleared by the layout exactly
 * as far as this check asks.
 */
export function quoteMarkInkBottom(pt, line = lineBox(pt)) {
  const px = pt * 96 / 72, gap = (line - (ASCENT + DESCENT) * px) / 2;
  return gap + ASCENT * px - CAP * px + QUOTE_INK * CAP * px;
}

/** The width `text` sets at in the node's face and size, or an estimate where the face cannot be measured. */
function setWidth(text, style, px) {
  try {
    return measureText(text, 1e5, { fontFamily: style?.fontFamily?.value ?? "Arial", fontSize: Number(style?.fontSize?.value), bold: style?.bold === true || style?.fontFamily?.nativeBold === true }).width;
  } catch { return String(text).length * px * 0.55; }
}

/**
 * A text node's ink box: the glyphs as set, not the frame they are set in. A
 * value label's frame is a 60px slot round four figures; read as ink it puts
 * every line chart's own segments through its labels. The lines are measured
 * in the node's face (or taken from its layout), placed by its alignment, and
 * held from the cap height of the first line to the baseline of the last - or
 * the descent, where the last line descends.
 */
export function inkBox(node) {
  const layout = node.data?.textLayout, style = node.style ?? {};
  const pt = Number(style.fontSize?.value);
  const lines = layout?.lines?.length ? layout.lines.map(String) : String(node.text ?? "").split("\n");
  if (!Number.isFinite(pt) || pt <= 0 || !lines.some((line) => line.trim())) {
    if (!layout || !Number.isFinite(layout.width) || !Number.isFinite(layout.height)) return node.frame;
    return placed(node, layout.width, layout.height, 0, layout.height);
  }
  const px = pt * 96 / 72, line = Number.isFinite(layout?.lineHeight) ? layout.lineHeight : lineBox(pt);
  const width = Math.max(...lines.map((text) => setWidth(text, style, px)));
  const gap = (line - (ASCENT + DESCENT) * px) / 2, baseline = gap + ASCENT * px;
  const top = baseline - CAP * px;
  // A line of quotation marks alone inks the top of its cap height and nothing under it: read to the baseline, a hero
  // mark claimed a 70px band and refused the quotation set a step under the glyph (quoteMarkInkBottom).
  const bottom = lines.length === 1 && QUOTES_ONLY.test(lines[0]) ? quoteMarkInkBottom(pt, line) : (lines.length - 1) * line + baseline + (DESCENDING.test(lines.at(-1)) ? DESCENT * px : 0);
  return placed(node, width, lines.length * line, top, bottom);
}

/**
 * The box from `top` to `bottom` of a block `width` by `height`, placed in the
 * node's frame by its alignment - and, for a label turned a quarter (a table's
 * row-group label set on its side, a rail's tab), turned with it about the
 * frame's centre: unturned, its ink lay across the columns beside it.
 */
function placed(node, width, height, top, bottom) {
  const align = node.style?.align ?? "left", valign = node.style?.valign ?? "top";
  const x = align === "center" ? node.frame.x + (node.frame.width - width) / 2 : align === "right" ? node.frame.x + node.frame.width - width : node.frame.x;
  const y = valign === "mid" || valign === "middle" ? node.frame.y + (node.frame.height - height) / 2 : valign === "bottom" ? node.frame.y + node.frame.height - height : node.frame.y;
  const box = { x, y: y + top, width, height: bottom - top };
  const turn = ((Number(node.style?.rotate || 0) % 360) + 360) % 360;
  if (turn !== 90 && turn !== 270) return box;
  const cx = node.frame.x + node.frame.width / 2, cy = node.frame.y + node.frame.height / 2;
  // A quarter turn clockwise takes (dx, dy) from the centre to (-dy, dx); a quarter back, to (dy, -dx).
  const [dx0, dx1, dy0, dy1] = [box.x - cx, box.x + box.width - cx, box.y - cy, box.y + box.height - cy];
  return turn === 90 ? { x: cx - dy1, y: cy + dx0, width: box.height, height: box.width } : { x: cx + dy0, y: cy - dx1, width: box.height, height: box.width };
}

function crosses(box, line, pad = -1) {
  const { x1, y1, x2, y2 } = line.data ?? {};
  if (![x1, y1, x2, y2].every(Number.isFinite)) return false;
  const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
  for (let i = 0; i <= steps; i++) {
    const x = x1 + (x2 - x1) * i / steps, y = y1 + (y2 - y1) * i / steps;
    if (x > box.x - pad && x < box.x + box.width + pad && y > box.y - pad && y < box.y + box.height + pad) return true;
  }
  return false;
}

/**
 * Collisions the scene carries that the paint-order audit does not refuse:
 * TEXT_ON_LINE (a line runs through a label's ink), TEXT_ON_EDGE (a label
 * within 2px of a box it is not inside) and DESCENDER_ON_RULE (a numeral in
 * the display face, whose old-style 3, 4, 5, 7 and 9 descend below the line,
 * set on the bottom of its box with a rule under it). Leaders to their own
 * label are exempt: a leader ends at the text it points from.
 */
export function sceneCollisions(slide) {
  const nodes = slide.nodes || [], findings = [];
  const texts = nodes.filter((n) => n.type === "text" && LABEL_ROLES.has(n.role) && String(n.text ?? "").trim());
  for (const text of texts) {
    const ink = inkBox(text);
    for (const line of nodes.filter((n) => n.type === "line" && LINE_ROLES.has(n.role))) {
      // A leader ends at its own label; a change arrow's shaft is its own label's only - one that runs through another
      // annotation's label is the crossing this refuses.
      const key = line.data?.annotationKey;
      if (["annotation-leader", "data-label-leader"].includes(line.role) && ["annotation-text", "data-label"].includes(text.role) && (key === undefined || key === text.data?.annotationKey)) continue;
      // An event's rule and label cross under their own variant `event`.
      const event = line.role === "chart-event-line" || text.role === "chart-event-label";
      if (crosses(ink, line)) findings.push({ code: "TEXT_ON_LINE", slide: slide.id, text: text.id, line: line.id, roles: [text.role, line.role], ...(event ? { rule: "TEXT_ON_LINE.event" } : {}) });
    }
    for (const box of nodes.filter((n) => n.type === "rect" && BOX_ROLES.has(n.role))) {
      const f = box.frame, inside = ink.x >= f.x && ink.y >= f.y && ink.x + ink.width <= f.x + f.width && ink.y + ink.height <= f.y + f.height;
      const near = ink.x < f.x + f.width + 2 && f.x < ink.x + ink.width + 2 && ink.y < f.y + f.height + 2 && f.y < ink.y + ink.height + 2;
      if (near && !inside) findings.push({ code: "TEXT_ON_EDGE", slide: slide.id, text: text.id, box: box.id, roles: [text.role, box.role] });
    }
  }
  // Two labels set over each other: a value label on a callout, a category name on its neighbour, an end label on a
  // data label. The suite's rendered audit allows no text over text, and until now only the render's own throws and
  // that audit caught it. Read by ink, a pair whose glyphs share more than a pixel each way.
  const inked = nodes.filter((n) => n.type === "text" && String(n.text ?? "").trim() && n.frame).map((n) => [n, inkBox(n)]);
  for (let i = 0; i < inked.length; i++) for (let j = i + 1; j < inked.length; j++) {
    const [[a, p], [b, q]] = [inked[i], inked[j]];
    const across = Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x), down = Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y);
    if (across > TEXT_CLEAR && down > TEXT_CLEAR) findings.push({ code: "TEXT_ON_TEXT", slide: slide.id, text: a.id, other: b.id, roles: [a.role, b.role] });
  }
  // A label under another callout's box: the two inks need not meet for the label to be lost. One callout's box
  // covered the top half of an event label while the callout's words ended a pixel above it, so the ink test above
  // passed it. The box's own words (one annotation key) are what it holds.
  for (const box of nodes.filter((n) => n.type === "rect" && COVERING_ROLES.has(n.role) && n.frame)) {
    const f = box.frame, key = box.data?.annotationKey;
    for (const [text, ink] of inked) {
      if (key !== undefined && text.data?.annotationKey === key) continue;
      const across = Math.min(ink.x + ink.width, f.x + f.width) - Math.max(ink.x, f.x), down = Math.min(ink.y + ink.height, f.y + f.height) - Math.max(ink.y, f.y);
      if (across > TEXT_CLEAR && down > TEXT_CLEAR) findings.push({ code: "TEXT_ON_TEXT", slide: slide.id, text: text.id, other: box.id, roles: [text.role, box.role], rule: "TEXT_ON_TEXT.covered" });
    }
  }
  // Text printed on its own component's fill - a panel, a tile, a header cell - that runs past the fill. A
  // labelled-rows label of seven words set on three lines in a 96px block: its last line fell into the white gap and
  // under the next block. The tests above read chart labels against chart marks, and
  // the render's lost-text test reads text against the page, so white text off its dark panel was read by nothing.
  // The ground is the smallest fill of the same component the text's ink starts on and its frame fits across: text laid
  // out in the fill's width, which can only run past its foot. A label set by the data - a matrix point's name running
  // from one quadrant into the next - is wider than the fill it starts on, and is placed there, not printed on it.
  const filled = (n) => { const fill = n.style?.fill, value = fill && typeof fill === "object" ? fill.value : fill;
    return Boolean(value) && !["none", "transparent"].includes(String(value)) && Number(n.style?.opacity ?? 1) > 0; };
  // A mark is no ground, whatever sits on it (scene_gates.py SCENE_MARK_ROLE): a value label runs past the tint behind
  // its category or the bar it labels by design, and a callout's box is read above.
  const grounds = nodes.filter((n) => n.type === "rect" && n.frame && n.data?.componentInstance !== undefined && filled(n) && !MARK_ROLE.test(String(n.role ?? "")) && !COVERING_ROLES.has(n.role));
  for (const [text, ink] of inked) {
    const instance = text.data?.componentInstance;
    if (instance === undefined) continue;
    const ground = grounds.filter((n) => n.data.componentInstance === instance && text.frame.x >= n.frame.x - TEXT_CLEAR
      && text.frame.x + text.frame.width <= n.frame.x + n.frame.width + TEXT_CLEAR && ink.y >= n.frame.y - TEXT_CLEAR && ink.y < n.frame.y + n.frame.height)
      .sort((a, b) => a.frame.width * a.frame.height - b.frame.width * b.frame.height)[0];
    const over = ground ? ink.y + ink.height - (ground.frame.y + ground.frame.height) : 0;
    if (over > TEXT_CLEAR) findings.push({ code: "TEXT_OFF_GROUND", slide: slide.id, text: text.id, ground: ground.id, roles: [text.role, ground.role], over: Math.round(over) });
    // The same text can run past the fill's SIDE, where its lines were wrapped for a wider box than the frame it is drawn
    // in: a layer stack measured every layer's text at the widest layer's width, and in the narrower layers the ends of
    // the lines ("...the sky stays stub") were white type on the white page beside the band. Nothing read it: the foot
    // test above takes the text to be laid out in the fill's width, and the contrast gates read the type inside its
    // frame (scene_gates.py _text_box holds the ink to the frame), where it is on its band and legible. The frame fits
    // across the ground, so ink past the ground's side is ink past the frame the component gave it.
    const aside = ground ? Math.max(ink.x + ink.width - (ground.frame.x + ground.frame.width), ground.frame.x - ink.x) : 0;
    if (aside > TEXT_CLEAR && over <= TEXT_CLEAR) findings.push({ code: "TEXT_OFF_GROUND", slide: slide.id, text: text.id, ground: ground.id, roles: [text.role, ground.role], aside: Math.round(aside) });
  }
  for (const numeral of nodes.filter((n) => n.type === "text" && n.style?.valign === "bottom" && n.style?.fontFamily?.tokenId === "font.display" && OLD_STYLE_DESCENDERS.test(String(n.text ?? "")))) {
    const size = Number(numeral.style?.fontSize?.value ?? 0) * 96 / 72, bottom = numeral.frame.y + numeral.frame.height;
    for (const rule of nodes.filter((n) => RULE_ROLES.has(n.role))) {
      const f = rule.frame;
      if (f.x < numeral.frame.x + numeral.frame.width && numeral.frame.x < f.x + f.width && f.y >= bottom - 1 && f.y < bottom + size * 0.25)
        findings.push({ code: "DESCENDER_ON_RULE", slide: slide.id, text: numeral.id, rule: rule.id, roles: [numeral.role, rule.role] });
    }
  }
  return findings;
}

/**
 * A scatter whose points carry two or more series and nothing on the page that
 * names them - no key and no series name at a connected line's end
 * (SCATTER_UNKEYED): three colours of dot a reader cannot tell apart.
 */
export function sceneChartFindings(slide) {
  const nodes = slide.nodes || [], findings = [];
  const scatters = [...new Set(nodes.filter((n) => n.role === "chart-marker" && n.data?.series).map((n) => n.data.componentInstance))];
  for (const instance of scatters) {
    const mine = nodes.filter((n) => n.data?.componentInstance === instance);
    const series = new Set(mine.filter((n) => n.role === "chart-marker" && n.data?.series).map((n) => n.data.series));
    const named = mine.some((n) => n.role === "legend-label" || n.data?.labelKind === "series-end");
    const coloured = new Set(mine.filter((n) => n.role === "chart-marker").map((n) => n.style?.fill?.tokenId ?? n.style?.fill)).size > 1;
    if (series.size > 1 && coloured && !named) findings.push({ code: "SCATTER_UNKEYED", slide: slide.id, instance, series: [...series] });
  }
  return [...findings, ...mapLabelsAstray(slide), ...markGeometry(slide)];
}

/**
 * Where a chart's annotations and marks stand against each other, read off the scene, per chart:
 * - ANCHOR_OFF_MARK: a callout's dot on no mark - not inside a bar, column, segment or marker, and not on a series' line.
 *   A dot set above a column's value label, or floating over another series' point, points at nothing. A dot the chart
 *   set past the value label of a mark too thin to reach (ANCHOR_PAST_LABEL) is the engine's last resort, and advisory.
 * - EVENT_ON_MARK: an event rule through a bar or a marker; an event on a category axis stands between categories.
 * - RULE_ON_CALLOUT: a reference or event rule within RULE_CLEAR px of a callout's box, or through it.
 * - MARK_ON_AXIS: a point's marker across an axis line - the domain ended at the point.
 * - MARK_HIDDEN: a marker drawn over another of the same chart's centre, with no outline to part the two.
 */
const RULE_CLEAR = 4;
function markGeometry(slide) {
  const nodes = slide.nodes || [], findings = [];
  const charts = new Map();
  for (const node of nodes) {
    if (!node.frame || !/^(chart-|annotation-)/.test(node.role ?? "")) continue;
    const key = node.data?.componentInstance ?? "";
    if (!charts.has(key)) charts.set(key, []);
    charts.get(key).push(node);
  }
  const inside = (p, f, pad = 0) => p.x >= f.x - pad && p.x <= f.x + f.width + pad && p.y >= f.y - pad && p.y <= f.y + f.height + pad;
  const inEllipse = (p, f, pad = 0) => { const rx = f.width / 2 + pad, ry = f.height / 2 + pad; return rx > 0 && ry > 0 && ((p.x - f.x - f.width / 2) / rx) ** 2 + ((p.y - f.y - f.height / 2) / ry) ** 2 <= 1; };
  const toSegment = (p, d) => { const dx = d.x2 - d.x1, dy = d.y2 - d.y1, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((p.x - d.x1) * dx + (p.y - d.y1) * dy) / l)) : 0; return Math.hypot(p.x - d.x1 - t * dx, p.y - d.y1 - t * dy); };
  const segment = (n) => { const d = n.data ?? {}; return [d.x1, d.y1, d.x2, d.y2].every(Number.isFinite) ? d : null; };
  // How far a segment passes from a box (0 where it enters it), sampled along its length.
  const reach = (d, f) => { let best = Infinity; const steps = Math.max(2, Math.ceil(Math.hypot(d.x2 - d.x1, d.y2 - d.y1) / 2));
    for (let i = 0; i <= steps; i += 1) { const x = d.x1 + (d.x2 - d.x1) * i / steps, y = d.y1 + (d.y2 - d.y1) * i / steps;
      best = Math.min(best, Math.hypot(Math.max(0, f.x - x, x - f.x - f.width), Math.max(0, f.y - y, y - f.y - f.height))); }
    return best; };
  const shrink = (f, by) => ({ x: f.x + by, y: f.y + by, width: Math.max(0, f.width - 2 * by), height: Math.max(0, f.height - 2 * by) });
  for (const chart of charts.values()) {
    const marks = chart.filter((n) => ["chart-mark", "chart-marker", "chart-segment"].includes(n.role));
    const lines = chart.filter((n) => n.role === "chart-line" && segment(n));
    const markers = chart.filter((n) => n.role === "chart-marker" && n.type === "ellipse");
    for (const dot of chart.filter((n) => n.role === "annotation-endpoint")) {
      if (!marks.length && !lines.length) continue;
      const c = { x: dot.frame.x + dot.frame.width / 2, y: dot.frame.y + dot.frame.height / 2 };
      const onMark = marks.some((m) => m.type === "ellipse" ? inEllipse(c, m.frame, 1) : m.role === "chart-segment" ? inside(c, m.frame) : inside(c, m.frame, 1));
      const onLine = lines.some((l) => toSegment(c, segment(l)) <= 3);
      if (!onMark && !onLine) findings.push({ code: dot.data?.anchor === "past-label" ? "ANCHOR_PAST_LABEL" : "ANCHOR_OFF_MARK", slide: slide.id, endpoint: dot.id, at: [Math.round(c.x), Math.round(c.y)] });
    }
    for (const rule of chart.filter((n) => n.role === "chart-event-line" && segment(n))) {
      const hit = marks.find((m) => m.role !== "chart-segment" && reach(segment(rule), shrink(m.frame, 1)) === 0);
      if (hit) findings.push({ code: "EVENT_ON_MARK", slide: slide.id, rule: rule.id, mark: hit.id });
    }
    for (const rule of chart.filter((n) => ["chart-event-line", "chart-reference-line"].includes(n.role) && segment(n))) {
      const box = chart.find((n) => n.role === "annotation-surface" && reach(segment(rule), n.frame) < RULE_CLEAR);
      if (box) findings.push({ code: "RULE_ON_CALLOUT", slide: slide.id, rule: rule.id, box: box.id, gap: Math.round(reach(segment(rule), box.frame) * 10) / 10 });
    }
    for (const axis of chart.filter((n) => n.role === "chart-axis" && segment(n))) {
      const hit = markers.find((m) => toSegment({ x: m.frame.x + m.frame.width / 2, y: m.frame.y + m.frame.height / 2 }, segment(axis)) < m.frame.width / 2);
      if (hit) findings.push({ code: "MARK_ON_AXIS", slide: slide.id, mark: hit.id, axis: axis.id });
    }
    const order = new Map(nodes.map((n, i) => [n, i]));
    markers.forEach((under) => {
      const ru = under.frame.width / 2, cu = { x: under.frame.x + ru, y: under.frame.y + under.frame.height / 2 };
      const over = markers.find((m) => {
        if (m === under || order.get(m) < order.get(under)) return false;
        const rm = m.frame.width / 2, d = Math.hypot(m.frame.x + rm - cu.x, m.frame.y + m.frame.height / 2 - cu.y);
        const parted = m.style?.stroke && JSON.stringify(m.style.stroke) !== JSON.stringify(m.style.fill);
        // Drawn over the other's centre, with nothing to tell the two apart.
        return !parted && d < rm;
      });
      if (over) findings.push({ code: "MARK_HIDDEN", slide: slide.id, mark: under.id, by: over.id });
    });
  }
  return findings;
}

/**
 * A map marker's label nearer another marker's disc than its own, with no
 * leader drawn to its own (MAP_LABEL_ASTRAY): a reader takes a name for the
 * marker it sits beside. A hub map set two hubs' names each beside the
 * other's disc, one +4.4% and one -4.1%, so the page read the hub its title
 * was about as shrinking - the reverse of the title. Read off the
 * scene: each label and disc carries the index of the marker it belongs to
 * (maps.mjs), and distance is from the label's frame to the disc's edge.
 */
function mapLabelsAstray(slide) {
  const nodes = slide.nodes || [], findings = [];
  const discs = nodes.filter((n) => n.role === "map-marker" && Number.isInteger(n.data?.markerIndex) && n.frame);
  const led = new Set(nodes.filter((n) => n.role === "map-label-leader" && Number.isInteger(n.data?.markerIndex)).map((n) => `${n.data?.componentInstance ?? ""}|${n.data.markerIndex}`));
  const reach = (f, disc) => { const r = disc.frame.width / 2, cx = disc.frame.x + r, cy = disc.frame.y + disc.frame.height / 2;
    return Math.max(0, Math.hypot(Math.max(f.x - cx, 0, cx - f.x - f.width), Math.max(f.y - cy, 0, cy - f.y - f.height)) - r); };
  for (const label of nodes.filter((n) => n.role === "map-label" && Number.isInteger(n.data?.markerIndex) && n.frame)) {
    const map = label.data?.componentInstance ?? "", index = label.data.markerIndex;
    if (led.has(`${map}|${index}`)) continue;
    const mine = discs.filter((d) => (d.data?.componentInstance ?? "") === map);
    const own = Math.min(...mine.filter((d) => d.data.markerIndex === index).map((d) => reach(label.frame, d)));
    const nearer = mine.filter((d) => d.data.markerIndex !== index && reach(label.frame, d) + 1 < own).sort((a, b) => reach(label.frame, a) - reach(label.frame, b))[0];
    if (Number.isFinite(own) && nearer) findings.push({ code: "MAP_LABEL_ASTRAY", slide: slide.id, text: label.id, label: String(label.text ?? ""), marker: index, nearer: nearer.data.markerIndex, gap: [Math.round(own), Math.round(reach(label.frame, nearer))] });
  }
  return findings;
}

/**
 * How each scene check is held. A label struck by a line and a numeral sat on
 * its rule are read wrongly, and block. So does a scatter with no key: the
 * composer refuses one, and a scene that still carries one has lost the key a
 * reader needs to tell its colours apart. A label within 2px of a neighbouring
 * box is cramped but legible - a spacing question, read beside the page.
 */
export const OVERLAP_SEVERITY = Object.freeze({ TEXT_ON_LINE: "blocker", DESCENDER_ON_RULE: "blocker", SCATTER_UNKEYED: "blocker", TEXT_ON_TEXT: "blocker", TEXT_OFF_GROUND: "blocker", TEXT_ON_EDGE: "advisory", MAP_LABEL_ASTRAY: "blocker",
  ANCHOR_OFF_MARK: "blocker", ANCHOR_PAST_LABEL: "advisory", EVENT_ON_MARK: "blocker", RULE_ON_CALLOUT: "advisory", MARK_ON_AXIS: "advisory", MARK_HIDDEN: "advisory" });

const OVERLAP_REPAIR = Object.freeze({
  TEXT_ON_LINE: "Move the label off the line: set a reference label at the end of its line clear of the series, a flow label above its arrow, a value label on the side of its point the line leaves open - or shorten it so it fits between the marks.",
  TEXT_ON_EDGE: "Give the label its gap from the box beside it: widen the category slot, set the value inside its own mark, or shorten the label.",
  DESCENDER_ON_RULE: "Set the numeral in lining figures (the body face) or lift it off the rule by its descent.",
  SCATTER_UNKEYED: "Keep the scatter's legend, or connect each series (connect: true) so its name sits at its end.",
  TEXT_ON_TEXT: "Set one label clear of the other: fewer or shorter callouts on that part of the chart, a callout moved to the category its point leaves open, a shorter category name, or a wider slot.",
  TEXT_OFF_GROUND: "Fit the text to the fill it is printed on: shorten it to the lines its panel, tile or cell holds, or give that block more height - fewer rows or items on the page; where its lines run past the fill's side, give the block more width or shorten the text.",
  ANCHOR_OFF_MARK: "Point the callout at the mark it explains (its category and series), or let the chart place it: the dot stands on the mark's value end.",
  ANCHOR_PAST_LABEL: "Give the marks more room - fewer rows, a taller exhibit - so the callout's dot can stand on its mark, or move the note to the commentary.",
  EVENT_ON_MARK: "Set the event on a category boundary or a date between points, or name it in a callout on its mark instead of a rule.",
  RULE_ON_CALLOUT: "Move the callout clear of the rule - another mark, the band above the plot - or set the note in the commentary.",
  MARK_ON_AXIS: "Leave the axis open at that end (no xMin/yMin set at the point's value) so the domain clears the point, or set the bound a step beyond it.",
  MARK_HIDDEN: "Part the two points: outline them, draw the smaller over the larger, or spread the axis so both are seen.",
  MAP_LABEL_ASTRAY: "Set each marker's name beside its own marker: fewer markers in the cluster, a wider `crop` or a region map that spreads them, shorter names - or move the cluster's values into a ranked bar or a callout list beside the map.",
});

/**
 * The scene checks over a composed deck, as gate findings: `slide` the
 * 1-based page, `id` the page's id, `severity` from OVERLAP_SEVERITY. The
 * build reports them with the page gates; authoring reads them on the scene
 * it composes, so the author meets them before the build does.
 */
export function sceneDesignFindings(scene) {
  return (scene?.slides || []).flatMap((slide, i) => [...sceneCollisions(slide), ...sceneChartFindings(slide)].map(({ code, slide: _, rule, ...measured }) => ({
    slide: i + 1, id: slide.sourceSlideId ?? slide.id, code, ...(rule ? { rule } : {}), severity: OVERLAP_SEVERITY[code] ?? "blocker",
    measured, threshold: code === "TEXT_ON_EDGE" ? "2px clear" : code === "TEXT_OFF_GROUND" ? "inside its fill" : "no contact", repair: OVERLAP_REPAIR[code],
  })));
}
