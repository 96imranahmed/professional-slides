// Four diagram families the reference galleries use for people, partners and
// journeys: a continuous-improvement cycle, a milestone staircase, a row of
// profile cards and a logo wall. Each shares the deck's marker vocabulary, its
// body and display type, one primary colour and hairline rules; every text node
// is measured once here and carries its layout with it.
import { token, tokenValue, stableId, ellipsePrimitive, linePrimitive, shapePrimitive, houseStyle, readableOn } from "./core.mjs";
import { MARK_TOKENS, numberMarker, iconMarker, markerSize } from "./marks.mjs";
import { mediaNode, markDrawable, logoFrame } from "./media.mjs";
import { fillRect } from "./draw.mjs";
import { setText, drawText, TEXT_ROLE_TOKENS } from "./text-roles.mjs";

const PRIMARY = token("color.componentPrimary"), ACCENT = token("color.accent"), INK = token("color.ink"), WHITE = token("color.onPrimary"), SECONDARY = token("color.textSecondary");
const SURFACE = token("color.surface"), RULE = token("color.rule");
const PRIMARY_TINT = token("color.componentPrimaryTint"), ACCENT_TINT = token("color.accentTint");
const FONT = token("font.body"), DISPLAY = token("font.display");
const v = (id) => tokenValue(token(id));

export const EXTRA_TOKENS = Object.freeze([...new Set([...MARK_TOKENS, "color.accent", "color.textSecondary", "color.rule", "font.display", "type.heading", "type.body", "type.compact", "type.label", "space.1", "space.2", "space.3", "space.4", "space.5", "line.hairline", "line.standard", "line.medium", "color.surfaceTint", "color.componentPrimaryTint", "color.accentTint", "radius.none", "radius.small", "radius.round", ...TEXT_ROLE_TOKENS])]);

const rect = (id, role, frame, fill, stroke = "none", radius = "radius.none") => fillRect(id, role, frame, fill, { stroke, radius });
// Every text here is set in its role (text-roles.mjs) and drawn as it was measured: a step's or a person's words are the
// page's content, at body size or larger and at their reading measure; a member's name in a logo cell stands in for its
// mark (a lead, in the display face); initials in a portrait are a mark. `set` measures, `put` draws.
const set = (role, value, width, options) => setText(role, String(value), Math.max(1, width), options);
const put = (id, nodeRole, at, layout, color, align = "left") => drawText(id, nodeRole, at, layout, { color, align });
const clean = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** An open or closed polyline in absolute coordinates, packed into an iconPath shape. */
function polylineShape(id, role, points, style, closed = false) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const width = Math.max(Math.max(...xs) - minX, 1), height = Math.max(Math.max(...ys) - minY, 1);
  return shapePrimitive({ id, role, geometry: "iconPath", frame: { x: minX, y: minY, width, height }, style, data: { paths: [{ points: points.map(([x, y]) => [(x - minX) / width, (y - minY) / height]), closed }] } });
}

/** A portrait clipped to a circle: mediaNode's fit, then the circular flag portraitPrimitive uses. */
function circularMedia(id, role, frame, image) {
  const node = mediaNode({ id, role, frame, props: image });
  return { ...node, data: { ...node.data, circular: true } };
}

const intersects = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/* ------------------------------------------------------------------- cycle */

function normalizeCycle(props) {
  if (!Array.isArray(props.items) || props.items.length < 3 || props.items.length > 6) throw new Error("Cycle takes three to six steps");
  return props.items.map((item, index) => {
    if (!item || !clean(item.label)) throw new Error(`Cycle step ${index + 1} requires a label`);
    return { label: clean(item.label), text: clean(item.text), icon: item.icon ?? null, number: item.number ?? index + 1 };
  });
}

const DISC = 44, ARROW = 10;
const markerDiameter = () => markerSize();

/**
 * Nodes sit on a ring at radius R, the first at twelve o'clock, running
 * clockwise. Each label block is anchored just outside its node along the same
 * angle (left-aligned on the right side, right-aligned on the left, centred at
 * the top and bottom). R is the largest radius that keeps the whole figure
 * inside `limit` (width, and height when known), so the ring fills its frame.
 */
export function cycleLayout(frame, props, { strict = true } = {}) {
  const items = normalizeCycle(props);
  const n = items.length, gap = v("space.3"), textGap = v("space.1");
  const minRadius = Math.max(70, (DISC + 3 * ARROW) / (2 * Math.sin(Math.PI / n)));
  // Labels take about 26 characters a line: a fifth of the frame, between 120 and 220 px.
  const labelWidth = Math.min(Math.max(120, Math.round(frame.width * 0.18)), 220, Math.floor((frame.width - 2 * (minRadius + DISC / 2 + gap)) / 2));
  if (labelWidth < 100) throw new Error(`Cycle needs at least ${Math.ceil(2 * (minRadius + DISC / 2 + gap) + 200)}px of width for its labels`);
  const measured = items.map((item) => {
    const title = set("lead", item.label, labelWidth);
    const body = item.text ? set("body", item.text, labelWidth) : null;
    return { item, title, body, width: labelWidth, height: title.height + (body ? textGap + body.height : 0) };
  });
  const center = clean(props.center);
  const place = (radius) => {
    const nodes = measured.map((m, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n, cos = Math.cos(angle), sin = Math.sin(angle);
      const reach = radius + DISC / 2 + gap;
      const box = { x: reach * cos - m.width / 2 + (cos * m.width) / 2, y: reach * sin - m.height / 2 + (sin * m.height) / 2, width: m.width, height: m.height };
      // A diagonal label anchors by its corner and would hang over the ring; push
      // it out along its angle until its nearest point clears the disc and gap.
      for (let pass = 0; pass < 6; pass += 1) {
        const nx = Math.max(box.x, Math.min(0, box.x + box.width)), ny = Math.max(box.y, Math.min(0, box.y + box.height));
        const distance = Math.hypot(nx, ny);
        if (distance >= reach - 0.01) break;
        box.x += (reach - distance) * cos; box.y += (reach - distance) * sin;
      }
      return { ...m, angle, cx: radius * cos, cy: radius * sin, box, align: cos > 0.3 ? "left" : cos < -0.3 ? "right" : "center" };
    });
    const boxes = [...nodes.map((p) => p.box), ...nodes.map((p) => ({ x: p.cx - DISC / 2, y: p.cy - DISC / 2, width: DISC, height: DISC }))];
    const minX = Math.min(...boxes.map((b) => b.x)), maxX = Math.max(...boxes.map((b) => b.x + b.width));
    const minY = Math.min(...boxes.map((b) => b.y)), maxY = Math.max(...boxes.map((b) => b.y + b.height));
    const clash = nodes.some((a, i) => nodes.some((b, j) => j > i && intersects(a.box, b.box)) || nodes.some((b, j) => j !== i && intersects(a.box, { x: b.cx - DISC / 2, y: b.cy - DISC / 2, width: DISC, height: DISC })));
    const centerWidth = Math.floor(2 * radius * 0.72);
    let centerLayout = null;
    if (center && centerWidth > 40) { try { centerLayout = set("lead", center, centerWidth); } catch { centerLayout = null; } }
    const centerFits = !center || (centerLayout && centerLayout.height <= 2 * radius * 0.5);
    return { radius, nodes, centerLayout, centerWidth, clash, centerFits, bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY } };
  };
  const maxRadius = 200;
  let chosen = null;
  for (let radius = maxRadius; radius >= minRadius; radius -= 2) {
    const candidate = place(radius);
    if (candidate.bounds.width <= frame.width + 0.01 && (frame.height === undefined || candidate.bounds.height <= frame.height + 0.01)) { chosen = candidate; break; }
  }
  if (!chosen) throw new Error(`Cycle labels cannot fit a ${frame.width}x${frame.height ?? "auto"}px frame; shorten the step labels or give the cycle more room`);
  // Measurement reports the height the ring would need; rendering refuses a colliding figure.
  if (strict && chosen.clash) throw new Error("Cycle labels collide; shorten the step labels or use fewer steps");
  if (strict && !chosen.centerFits) throw new Error("Cycle centre label does not fit inside the ring; shorten it");
  return { ...chosen, items: measured, gap, textGap, height: chosen.bounds.height };
}

export function cycleNodes({ id, frame, props }) {
  const L = cycleLayout(frame, props);
  const cx = frame.x + (frame.width - L.bounds.width) / 2 - L.bounds.x, cy = frame.y + (frame.height - L.bounds.height) / 2 - L.bounds.y;
  const nodes = [];
  const n = L.nodes.length, R = L.radius;
  // Mark weight (core.mjs `style.marks`): a thin grey ring round an empty
  // middle read as a diagram outline. Under the reference weight the ring is
  // drawn at the series weight and the loop's name sits on a filled hub, so
  // the figure has a centre as well as a circumference.
  const heavy = houseStyle("style.marks") !== "light";
  const stroke = { fill: "none", stroke: RULE, lineWidth: token(heavy ? "line.medium" : "line.standard"), lineCap: "round" };
  const hubFill = token("color.surfaceTint"), hub = heavy && L.centerLayout ? Math.min(R - DISC / 2 - v("space.3"), Math.max(Math.hypot(L.centerLayout.width, L.centerLayout.height) / 2 + v("space.3"), R * 0.55)) : 0;
  if (hub > 0) nodes.push(ellipsePrimitive({ id: stableId(id, "hub"), role: "cycle-hub", frame: { x: cx - hub, y: cy - hub, width: 2 * hub, height: 2 * hub }, style: { fill: hubFill, stroke: "none", lineWidth: token("line.hairline"), radius: token("radius.round") } }));
  // Arrow arcs first (painted under the discs), then discs, then labels.
  const clearance = Math.asin((DISC / 2 + v("space.2")) / R);
  L.nodes.forEach((p, i) => {
    const next = L.nodes[(i + 1) % n];
    const from = p.angle + clearance, to = next.angle + (i + 1 === n ? 2 * Math.PI : 0) - clearance - ARROW / R;
    if (to <= from) return;
    const steps = 12, points = [];
    for (let k = 0; k <= steps; k += 1) { const a = from + ((to - from) * k) / steps; points.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
    nodes.push(polylineShape(stableId(id, "arc", i), "cycle-arc", points, stroke));
    const tip = to + ARROW / R, tx = cx + R * Math.cos(tip), ty = cy + R * Math.sin(tip);
    const dx = -Math.sin(tip), dy = Math.cos(tip); // clockwise tangent
    const bx = tx - dx * ARROW, by = ty - dy * ARROW, nx = -dy * ARROW * 0.55, ny = dx * ARROW * 0.55;
    nodes.push(polylineShape(stableId(id, "arrow", i), "cycle-arrow", [[tx, ty], [bx + nx, by + ny], [bx - nx, by - ny]], { fill: RULE, stroke: "none", lineWidth: token("line.hairline") }, true));
  });
  L.nodes.forEach((p, i) => {
    const x = cx + p.cx - DISC / 2, y = cy + p.cy - DISC / 2, nid = stableId(id, "step", i);
    if (p.item.icon) nodes.push(...iconMarker({ id: stableId(nid, "icon"), role: "cycle-node", x, y, size: DISC, icon: p.item.icon, tone: "filled" }));
    else nodes.push(...numberMarker({ id: stableId(nid, "number"), role: "cycle-node", x, y, size: DISC, number: p.item.number }));
    const bx = cx + p.box.x, by = cy + p.box.y;
    nodes.push(put(stableId(nid, "label"), "cycle-label", { x: bx, y: by, width: p.width }, p.title, INK, p.align));
    if (p.body) nodes.push(put(stableId(nid, "text"), "cycle-text", { x: bx, y: by + p.title.height + L.textGap, width: p.width }, p.body, INK, p.align));
  });
  if (L.centerLayout) nodes.push(put(stableId(id, "center"), "cycle-center", { x: cx - L.centerWidth / 2, y: cy - L.centerLayout.height / 2, width: L.centerWidth }, L.centerLayout, hub > 0 ? readableOn(PRIMARY, hubFill, 3) : PRIMARY, "center"));
  return nodes;
}

/* ------------------------------------------------------------------- steps */

function normalizeSteps(props) {
  if (!Array.isArray(props.items) || props.items.length < 3 || props.items.length > 6) throw new Error("Steps take three to six milestones");
  return props.items.map((item, index) => {
    if (!item || !clean(item.label)) throw new Error(`Step ${index + 1} requires a label`);
    return { label: clean(item.label), text: clean(item.text), icon: item.icon ?? null };
  });
}

/**
 * A staircase: one step per milestone, each a solid column rising from the
 * baseline with its tread on top - the number and the label on the house
 * colour - and its description inside the column under the tread.
 *
 * Solid, each step is the height it has climbed, and the text sits in the
 * shape it describes; treads floating over hairline risers, the descriptions
 * above them, would ink a sixth of the area the figure is given.
 */
export function stepsLayout(frame, props) {
  const items = normalizeSteps(props);
  const gap = v("space.2"), pad = v("space.3"), tread = 44, disc = markerDiameter();
  const width = (frame.width - gap * (items.length - 1)) / items.length, inner = width - 2 * pad - disc - v("space.2");
  if (inner < 60) throw new Error("Steps are too narrow for their labels; use fewer steps");
  const measured = items.map((item) => ({ item, title: set("body", item.label, inner, { bold: true }), body: item.text ? set("body", item.text, width - 2 * pad) : null }));
  if (measured.some((m) => m.title.lines.length > 3)) throw new Error("Step labels must fit three lines on the tread; shorten them or use fewer steps");
  // A tread grows to carry a two-line label at a narrow width.
  const treadHeight = Math.max(tread, Math.max(...measured.map((m) => m.title.height)) + 2 * v("space.2"));
  const bodyHeight = Math.max(0, ...measured.map((m) => (m.body ? m.body.height : 0)));
  // The first step is the tread and its description; every step above it
  // climbs by the rise.
  const base = treadHeight + (bodyHeight ? pad + bodyHeight + pad : v("space.4"));
  const rise = treadHeight + v("space.4");
  return { items: measured, gap, pad, width, inner, tread: treadHeight, disc, rise, base, bodyHeight, height: base + rise * (items.length - 1) };
}

/**
 * The rise a staircase takes in `frame`. On its own the rise is capped and the
 * figure centred: three steps given a whole body rise by a hundred and eighty
 * pixels a step and read as three columns, not a stair. With `reserve` - the
 * box at the frame's top left the page's commentary is set in, over the lower
 * steps - the stair stands on the frame's foot and climbs as far as the box
 * lets it, so the figure and its commentary fill the frame between them.
 */
function stepsRise(frame, L, reserve) {
  const n = L.items.length;
  if (n < 2) return { rise: L.rise, baseline: frame.y + frame.height };
  if (!reserve) {
    const stretched = (frame.height - L.base) / (n - 1);
    const rise = Math.max(L.rise, Math.min(stretched, L.rise * STEP_RISE_STRETCH));
    const figure = L.base + rise * (n - 1);
    return { rise, baseline: frame.y + frame.height - Math.max(0, (frame.height - figure) / 2) };
  }
  // The steps under the box: every one whose column starts inside its width.
  const under = L.items.filter((_, i) => i * (L.width + L.gap) < reserve.width).length;
  const clear = frame.height - reserve.height;
  if (clear < L.base) throw new Error(`The commentary over the steps takes ${Math.ceil(reserve.height)}px and leaves the first step ${Math.floor(clear)}px of the ${Math.ceil(L.base)}px it needs; set the commentary under the steps`);
  const rise = Math.min((frame.height - L.base) / (n - 1), under > 1 ? (clear - L.base) / (under - 1) : Infinity);
  if (rise < L.tread / 2) throw new Error("The commentary over the steps leaves them too flat to read as a stair; set the commentary under the steps");
  return { rise, baseline: frame.y + frame.height };
}

export function stepsNodes({ id, frame, props }) {
  const L = stepsLayout(frame, props);
  const reserve = props.reserve && Number.isFinite(props.reserve.width) && Number.isFinite(props.reserve.height) ? props.reserve : null;
  if (!reserve && L.height > frame.height + 0.01) throw new Error(`Steps need ${Math.ceil(L.height)}px but have ${frame.height}px; shorten the descriptions or use fewer steps`);
  const n = L.items.length;
  const { rise, baseline } = stepsRise(frame, L, reserve);
  const nodes = [];
  L.items.forEach((m, i) => {
    const x = frame.x + i * (L.width + L.gap), top = baseline - L.base - rise * i, sid = stableId(id, "step", i);
    const last = i === n - 1;
    // The step's body, from its tread down to the baseline, in the tint of
    // its tread's colour: the height the stair has climbed.
    nodes.push(rect(stableId(sid, "column"), "step-column", { x, y: top, width: L.width, height: baseline - top }, last ? ACCENT_TINT : PRIMARY_TINT));
    nodes.push(rect(stableId(sid, "tread"), "step-block", { x, y: top, width: L.width, height: L.tread }, last ? ACCENT : PRIMARY));
    // The tread's marker: the icon the author named, else the step's number.
    // A staircase already carries its order in its shape, so an icon loses
    // nothing and says what the step is about.
    nodes.push(...(m.item.icon
      ? iconMarker({ id: stableId(sid, "icon"), role: "step-marker", x: x + L.pad, y: top + (L.tread - L.disc) / 2, size: L.disc, icon: m.item.icon, tone: "inverse" })
      : numberMarker({ id: stableId(sid, "number"), role: "step-marker", x: x + L.pad, y: top + (L.tread - L.disc) / 2, size: L.disc, number: i + 1, reverse: true })));
    nodes.push(put(stableId(sid, "label"), "step-label", { x: x + L.pad + L.disc + v("space.2"), y: top + (L.tread - m.title.height) / 2, width: L.inner }, m.title, WHITE));
    if (m.body) nodes.push(put(stableId(sid, "text"), "step-text", { x: x + L.pad, y: top + L.tread + L.pad, width: L.width - 2 * L.pad }, m.body, INK));
  });
  nodes.push(linePrimitive({ id: stableId(id, "baseline"), role: "step-baseline", x1: frame.x, y1: baseline, x2: frame.x + frame.width, y2: baseline, style: { stroke: RULE, lineWidth: token("line.hairline") } }));
  return nodes;
}

// How much a staircase on its own may stretch past the rise its treads need.
// Past this the steps stop reading as a stair and start reading as a row of
// columns of unrelated heights.
const STEP_RISE_STRETCH = 1.45;

/* ------------------------------------------------------------------ people */

const PORTRAIT = 72;

function normalizePeople(props) {
  if (!Array.isArray(props.items) || props.items.length < 2 || props.items.length > 5) throw new Error("People take two to five profiles");
  return props.items.map((item, index) => {
    if (!item || !clean(item.name)) throw new Error(`Profile ${index + 1} requires a name`);
    const points = (Array.isArray(item.points) ? item.points : []).map((p) => clean(typeof p === "string" ? p : p?.text)).filter(Boolean);
    if (points.length > 3) throw new Error(`Profile ${index + 1} takes at most three points`);
    return { name: clean(item.name), role: clean(item.role), points, image: item.image ?? null };
  });
}

const initials = (name) => name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "?";

export function peopleLayout(frame, props, rhythm = 0) {
  const items = normalizePeople(props);
  const gap = v("space.4"), pad = v("space.4") + rhythm;
  const width = (frame.width - gap * (items.length - 1)) / items.length, inner = width - 2 * pad;
  if (inner < PORTRAIT + 16) throw new Error("Profile cards are too narrow; use fewer people");
  const nameGap = v("space.3"), roleGap = v("space.1"), pointsGap = v("space.3"), pointGap = v("space.1");
  const measured = items.map((item) => {
    const name = set("body", item.name, inner, { bold: true });
    const role = item.role ? set("note", item.role, inner) : null;
    const points = item.points.map((p) => set("body", p, inner));
    const head = PORTRAIT + nameGap + name.height + (role ? roleGap + role.height : 0);
    const body = points.length ? pointsGap + points.reduce((sum, p) => sum + p.height, 0) + pointGap * (points.length - 1) : 0;
    return { item, name, role, points, head, height: pad + head + body + pad };
  });
  const headHeight = Math.max(...measured.map((m) => m.head));
  return { items: measured, gap, pad, width, inner, nameGap, roleGap, pointsGap, pointGap, headHeight, height: Math.max(...measured.map((m) => m.height - m.head + headHeight)) };
}

/**
 * The profile cards as the frame lets them be drawn: as tall as their copy,
 * with the padding the frame allows (a step or two more, never the frame's
 * whole height). A card drawn to a taller frame than its copy is a box a third
 * empty under the last point; drawn to its copy, the commentary under the row
 * sits against it. `peopleNodes` draws this and the ceiling reports it.
 */
function grownPeople(frame, props) {
  const natural = peopleLayout(frame, props);
  if (!Number.isFinite(frame.height)) return natural;
  for (const rhythm of [v("space.3"), v("space.2"), v("space.1")]) {
    const grown = peopleLayout(frame, props, rhythm);
    if (grown.height <= frame.height + 0.01) return grown;
  }
  return natural;
}

export function peopleNodes({ id, frame, props }) {
  const natural = peopleLayout(frame, props);
  if (natural.height > frame.height + 0.01) throw new Error(`Profile cards need ${Math.ceil(natural.height)}px but have ${frame.height}px; shorten the points or use fewer people`);
  const L = grownPeople(frame, props);
  const nodes = [];
  L.items.forEach((m, i) => {
    const x = frame.x + i * (L.width + L.gap), pid = stableId(id, "person", i), cx = x + L.pad;
    nodes.push(rect(stableId(pid, "surface"), "person-surface", { x, y: frame.y, width: L.width, height: L.height }, SURFACE, RULE, "radius.small"));
    let y = frame.y + L.pad;
    const px = x + (L.width - PORTRAIT) / 2, portrait = { x: px, y, width: PORTRAIT, height: PORTRAIT };
    if (m.item.image) {
      nodes.push(circularMedia(stableId(pid, "portrait"), "person-portrait", portrait, m.item.image));
    } else {
      const mono = set("mark", initials(m.item.name), PORTRAIT, { size: "type.heading" });
      nodes.push(ellipsePrimitive({ id: stableId(pid, "ring"), role: "person-portrait", frame: portrait, style: { fill: SURFACE, stroke: PRIMARY, lineWidth: token("line.standard"), radius: token("radius.round") } }));
      nodes.push(put(stableId(pid, "initials"), "person-initials", { x: px, y: y + (PORTRAIT - mono.height) / 2, width: PORTRAIT }, mono, PRIMARY, "center"));
    }
    y += PORTRAIT + L.nameGap;
    nodes.push(put(stableId(pid, "name"), "person-name", { x: cx, y, width: L.inner }, m.name, INK, "center"));
    y += m.name.height;
    if (m.role) { y += L.roleGap; nodes.push(put(stableId(pid, "role"), "person-role", { x: cx, y, width: L.inner }, m.role, SECONDARY, "center")); }
    // Points start level across the row, below the tallest header.
    y = frame.y + L.pad + L.headHeight;
    if (m.points.length) {
      const ruleY = y + L.pointsGap / 2, ruleWidth = v("space.5");
      nodes.push(linePrimitive({ id: stableId(pid, "rule"), role: "person-rule", x1: x + (L.width - ruleWidth) / 2, y1: ruleY, x2: x + (L.width + ruleWidth) / 2, y2: ruleY, style: { stroke: RULE, lineWidth: token("line.hairline") } }));
      y += L.pointsGap;
    }
    m.points.forEach((p, k) => {
      if (k) y += L.pointGap;
      nodes.push(put(stableId(pid, "point", k), "person-point", { x: cx, y, width: L.inner }, p, INK, "center"));
      y += p.height;
    });
  });
  return nodes;
}

/* ------------------------------------------------------------------- logos */

function normalizeLogos(props) {
  if (!Array.isArray(props.items) || props.items.length < 2 || props.items.length > 12) throw new Error("Logo wall takes two to twelve logos");
  return props.items.map((item, index) => {
    if (!item || !clean(item.name)) throw new Error(`Logo ${index + 1} requires a name`);
    // A member's mark - a logo, a place's outline, a photograph (players.mjs) - is drawn once it can be; a logo or a
    // photograph planned and not yet fetched leaves the member's name in its cell, as a logo cell keeps its player's name.
    return { name: clean(item.name), caption: clean(item.caption), image: item.image && typeof item.image === "object" && (markDrawable(item.image) || item.image.path) ? item.image : null };
  });
}

/** Two to four columns: as many as there are logos up to four, fewer when the frame is tall. */
export function logoColumns(count, frame) {
  let columns = count <= 4 ? count : count <= 6 ? 3 : 4;
  if ((frame.height !== undefined && frame.width / frame.height < 1.2) || frame.width < 520) columns = Math.min(columns, 2);
  return Math.max(2, columns);
}

// A logo wall sets its marks bare on the page, as an analyst's slide does: a box round each one would draw eight
// frames for the eye to read before a single name. Every mark gets one visual area (`logoFrame`, as a table's logo
// column and a chart's category logos do), so a wide wordmark runs long and low and a square mark stands as tall as
// the slot, and none is fitted to fill its column: a mark is recognised at a wordmark's cap height, and at a cell's
// width it outshouts the claim. The slot is the tallest any mark stands; captions sit on one line under it.
const LOGO_WALL_SLOT = 56;
const LOGO_WALL_AREA = LOGO_WALL_SLOT * LOGO_WALL_SLOT * 2;

export function logosLayout(frame, props) {
  const items = normalizeLogos(props);
  const gap = v("space.3"), rowGap = v("space.5"), captionGap = v("space.2");
  const columns = logoColumns(items.length, frame), rows = Math.ceil(items.length / columns);
  const width = (frame.width - gap * (columns - 1)) / columns, inner = width;
  if (inner < 60) throw new Error("Logo cells are too narrow; use fewer logos");
  const measured = items.map((item) => {
    const name = item.image ? null : set("lead", item.name, inner, { face: "font.display" });
    const caption = item.caption ? set("note", item.caption, inner) : null;
    return { item, name, caption };
  });
  const slot = Math.max(LOGO_WALL_SLOT, ...measured.map((m) => (m.name ? m.name.height : 0)));
  const captionHeight = Math.max(0, ...measured.map((m) => (m.caption ? captionGap + m.caption.height : 0)));
  const cell = slot + captionHeight;
  return { items: measured, columns, rows, gap, rowGap, captionGap, width, inner, slot, cell, content: cell, height: rows * cell + rowGap * (rows - 1) };
}

export function logosNodes({ id, frame, props }) {
  const L = logosLayout(frame, props);
  if (frame.height + 0.01 < L.height) throw new Error(`The logo wall needs ${Math.ceil(L.height)}px of height but has ${Math.floor(frame.height)}px; shorten the captions or use fewer logos`);
  // A taller frame (up to the ceiling, a slot of air above, between and below the rows) spreads the rows evenly in it:
  // set tight at the top, two rows of marks crowded the commentary under them over an empty lower page.
  const air = (frame.height - L.height) / (L.rows + 1), rowGap = L.rowGap + air, nodes = [];
  const top = frame.y + air;
  L.items.forEach((m, i) => {
    const row = Math.floor(i / L.columns), inRow = Math.min(L.columns, L.items.length - row * L.columns);
    // A short last row is centred under the full ones.
    const x = frame.x + (L.columns - inRow) * (L.width + L.gap) / 2 + (i % L.columns) * (L.width + L.gap);
    const y = top + row * (L.cell + rowGap), lid = stableId(id, "logo", i);
    const slot = { x, y, width: L.width, height: L.slot };
    if (m.item.image) {
      const image = m.item.image, box = image.dataUri && image.width > 0 ? logoFrame(slot, image.width, image.height, { area: LOGO_WALL_AREA }) : slot;
      nodes.push(mediaNode({ id: stableId(lid, "image"), role: "logo-image", frame: box, props: image }));
    } else {
      nodes.push(put(stableId(lid, "name"), "logo-name", { x, y: y + (L.slot - m.name.height) / 2, width: L.width }, m.name, INK, "center"));
    }
    if (m.caption) nodes.push(put(stableId(lid, "caption"), "logo-caption", { x, y: y + L.slot + L.captionGap, width: L.width }, m.caption, SECONDARY, "center"));
  });
  return nodes;
}

/* ---------------------------------------------------------------- register */

export function registerExtras(registry) {
  const define = (id, category, preferredSize, sample, render, measureContent, guidance, measureCeiling) => registry.set(id, { id, version: "1.0.0", category, role: id, tokens: [...EXTRA_TOKENS], preferredSize, sample, render, measureContent, guidance, ...(measureCeiling ? { measureCeiling } : {}) });
  define("cycle", "diagram", { width: 1160, height: 460 },
    { items: [1, 2, 3, 4, 5].map((i) => ({ label: `(Insert step ${i})`, text: "(Insert one-line description)" })), center: "(Insert loop name)" },
    (input) => ({ nodes: cycleNodes(input) }),
    ({ frame, props }) => cycleLayout(frame, props, { strict: false }),
    { useWhen: "three to six steps that repeat in order (a plan-do-check-act loop, an operating rhythm, a feedback cycle)", why: "the ring says the last step feeds the first; a row of chevrons would say the work ends", actionTitle: "state what the loop improves each time round" });
  define("steps", "diagram", { width: 1160, height: 360 },
    { items: [1, 2, 3, 4].map((i) => ({ label: `(Insert milestone ${i})`, text: "(Insert what is true at this step)" })) },
    (input) => ({ nodes: stepsNodes(input) }),
    ({ frame, props }) => stepsLayout(frame, props),
    { useWhen: "three to six milestones that build on one another towards an end state", why: "rising blocks carry the accumulation; the accent on the last block names the destination", actionTitle: "state the end state and what it takes to reach it" });
  define("people", "section", { width: 1160, height: 300 },
    { items: [1, 2, 3, 4].map((i) => ({ name: `(Insert name ${i})`, role: "(Insert role)", points: ["(Insert relevant experience)", "(Insert responsibility)"] })) },
    (input) => ({ nodes: peopleNodes(input) }),
    ({ frame, props }) => peopleLayout(frame, props),
    { useWhen: "introducing two to five people (a team, a steering group, interviewees) with a role and a line or two each", why: "equal cards with a portrait make the group read as a unit; centred content keeps the cards calm", actionTitle: "state why this group is the right one for the work" },
    ({ frame, props }) => grownPeople(frame, props).height);
  define("logos", "media", { width: 1160, height: 300 },
    { items: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ name: `(Insert logo ${i})`, caption: i % 2 ? "(Insert segment)" : null })) },
    (input) => ({ nodes: logosNodes(input) }),
    ({ frame, props }) => logosLayout(frame, props),
    { useWhen: "showing the membership of a customer, partner or peer set by name", why: "bare marks at one visual area give every member the same weight and make the count legible without a frame round each", actionTitle: "state what the membership proves" },
    ({ frame, props }) => { const L = logosLayout(frame, props); return L.height + (L.rows + 1) * L.slot; });
  return registry;
}
