// Charts that draw a line across their categories: line and area
// (`lineChart`, which hands a long sparse series to `sparseLineChart`) and the
// combo chart, columns with a line over them.
import { ellipsePrimitive, linePrimitive, stableId, textPrimitive, token, tokenValue, shapePrimitive, rectPrimitive, isTokenReference } from "./core.mjs";
import { formatValue } from "./value-format.mjs";
import { contrastRatio, channels } from "./color.mjs";
import { ENGINE_RESERVE, measureText } from "./text-layout.mjs";
import { timePositions, spacedLabelIndices, monthlyLabelStep, irregularRun } from "./time-axis.mjs";
import { categoryBreakNodes, datedRun, slotBreaks, unjoined } from "./axis-breaks.mjs";
import { assertComparison } from "./chart-sense.mjs";
import { placeLabels, spreadApart } from "./label-placement.mjs";
import { FONT, INK, SECONDARY, CHART_LABEL, AXIS_LABEL, SERIES, SUBJECT, CONTEXT_LINE, VALUE_HEADROOM, MIN_PLOT_HEIGHT, chartFrame, labelBold, textStyle, lineStyle, fillStyle, topLegend,
  assertGridlineOption, numericBounds, axisLabelWidth, axes, labelBand, markWeight, tableSpan, resolveValueAxis, normalizedCategoricalData,
  periodsNamed } from "./chart-axes.mjs";
import { withReferenceValues, withDecorations, periodBandHeight, measureDataLabel, growthColumns, seriesState, stateLabel, statesSeries, markerGutter } from "./chart-decorations.mjs";
import { normalizeIntervals, intervalValues, intervalLabelWidth, intervalNodes } from "./chart-bands.mjs";

// An area's values that move under this share of their height above zero draw flat from a zero baseline: a line instead.
const AREA_FLAT_SHARE = 0.25;

// Two lines a reader must tell apart where they cross, drawn in colours closer than this distance in CIE L*a*b* (CIE76),
// cannot be: every context line took the one context grey, and two of a palette's greys a few levels apart drew two
// series as one. The later line then takes the palette's colour nearest its own that stands this far from every line
// drawn before it - the subject's first - so a context line stays a grey, a step lighter or darker. A colour, not a dash:
// a dashed line says the series is assumed (chart-decorations.mjs SERIES_STATES). Every colour is one of the palette's
// tokens (core.mjs assertStyleProvenance), so the steps are the palette's own: its rules, its greys and its series.
const LINE_APART = 12;
const SHADES = Object.freeze(["color.rule", "color.chartComparator", "color.chartPeer", "color.chartSeries1", "color.chartSeries2", "color.chartSeries3",
  "color.chartSeries4", "color.chartSeries5", "color.chartSeries6", "color.textSecondary"]);
const HEX = /^#[0-9A-Fa-f]{6}$/;
const hexOf = (color) => (isTokenReference(color) ? tokenValue(color) : color);
function lab(hex) {
  const [r, g, b] = channels(hex).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const colorDistance = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** The palette's colour tokens in `ids` that pass `keep`, nearest `hex` first. */
const nearestTokens = (ids, hex, keep) => ids.map((id) => token(id)).filter((t) => HEX.test(String(tokenValue(t))) && keep(tokenValue(t)))
  .sort((a, b) => colorDistance(tokenValue(a), hex) - colorDistance(tokenValue(b), hex));

/** The colour each line is drawn in: its palette colour, or the nearest of the palette's that stands apart from the lines drawn before it. */
function distinctLineColors(colors, subject = -1) {
  const hexes = colors.map(hexOf);
  if (!hexes.every((hex) => HEX.test(String(hex)))) return colors;
  const order = [...new Set([...(subject >= 0 ? [subject] : []), ...colors.keys()])];
  const drawn = [], out = [...colors];
  for (const index of order) {
    const apart = (hex) => drawn.every((other) => colorDistance(hex, other) >= LINE_APART);
    const shade = apart(hexes[index]) ? null : nearestTokens(SHADES, hexes[index], apart)[0];
    if (shade) out[index] = shade;
    drawn.push(shade ? tokenValue(shade) : hexes[index]);
  }
  return out;
}

// Explicit sparse observations use numeric positions; no category slot or invented value.
function sparseLineChart({ id, frame, props }) {
  const fail = message => { throw new Error(`Sparse line: ${message}`); };
  const textRequired = value => typeof value === "string" && value.trim();
  let assumptionNode = null;
  if (props.assumption !== undefined) {
    if (!textRequired(props.assumption)) fail("assumption must contain substantive text");
    const measured = measureText(props.assumption, frame.width, { fontFamily: tokenValue(FONT), fontSize: tokenValue(AXIS_LABEL), wrapWidthRatio: ENGINE_RESERVE });
    const height = measured.height + tokenValue(token("space.3"));
    assumptionNode = textPrimitive({ id: stableId(id, "assumption"), role: "chart-assumption", frame: { x: frame.x, y: frame.y, width: frame.width, height: measured.height }, text: measured.text, style: { ...textStyle(AXIS_LABEL, SECONDARY), align: "left", valign: "top", lineHeight: measured.lineHeight, wrap: false }, data: { textLayout: measured } });
    frame = { ...frame, y: frame.y + height, height: frame.height - height };
  }
  const axis = props.xAxis;
  if (!axis || !textRequired(axis.unit) || !Number.isFinite(axis.min) || !Number.isFinite(axis.max) || axis.max <= axis.min) fail("xAxis requires a unit and finite increasing min/max");
  if (props.categories !== undefined || props.values !== undefined || props.xMin !== undefined || props.xMax !== undefined) fail("numeric xAxis cannot be mixed with categorical data or alternate domains");
  if (!textRequired(props.unit)) fail("a shared quantitative unit is required");
  if (!["connect-observations", "explicit-breaks"].includes(props.gapPolicy)) fail("declare connect-observations or explicit-breaks; no implicit interpolation or filling");
  if (!Array.isArray(axis.ticks) || axis.ticks.length < 2 || axis.ticks.length > 12) fail("supply two to twelve explicit numeric axis ticks");
  const ticks = axis.ticks;
  if (ticks.some((tick, i) => !tick || !Number.isFinite(tick.value) || tick.value < axis.min || tick.value > axis.max || !textRequired(tick.label) || (i && tick.value <= ticks[i - 1].value))) fail("ticks must have unique increasing in-domain values and labels");
  const series = props.series;
  if (!Array.isArray(series) || !series.length || series.length > 6) fail("one to six named sparse series required");
  const names = new Set(), boundary = props.statusBoundary;
  if (props.statusBoundary !== undefined && !boundary) fail("statusBoundary cannot be null");
  if (props.directLabels !== undefined) fail("sparse lines use a legend and explicit point label flags, not categorical endpoint labels");
  if (boundary && (!Number.isFinite(boundary.x) || boundary.x <= axis.min || boundary.x >= axis.max || !textRequired(boundary.beforeLabel) || !textRequired(boundary.afterLabel))) fail("statusBoundary requires an interior x and both status labels");
  for (const item of series) {
    if (!textRequired(item?.name) || names.has(item.name)) fail("series names must be unique");
    names.add(item.name);
    if (item.values !== undefined || item.unit !== undefined && item.unit !== props.unit || item.xUnit !== undefined && item.xUnit !== axis.unit) fail("do not mix value arrays or incompatible units with keyed observations");
    if (!Array.isArray(item.points) || !item.points.length) fail("each series needs explicit keyed points");
    if (boundary && !["before", "after"].includes(item.status)) fail("every series must declare before/after status when a boundary is supplied");
    if (!boundary && item.status !== undefined) fail("series status requires a status boundary");
    const keys = new Set();
    for (const [i, point] of item.points.entries()) {
      if (!point || !textRequired(point.key) || keys.has(point.key) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) fail("points require unique exact keys and finite x/y; null is never a value or gap");
      keys.add(point.key);
      if (point.x < axis.min || point.x > axis.max || i && point.x <= item.points[i - 1].x) fail("series x positions must increase within the shared domain");
      if (point.xUnit !== undefined && point.xUnit !== axis.unit || point.unit !== undefined && point.unit !== props.unit) fail("point units must match the shared axes");
      if (point.breakBefore !== undefined && (typeof point.breakBefore !== "boolean" || props.gapPolicy !== "explicit-breaks" || i === 0)) fail("breakBefore requires explicit-breaks and a preceding observation");
      if (point.label !== undefined && typeof point.label !== "boolean") fail("point label must be boolean");
      if (boundary && (item.status === "before" ? point.x > boundary.x : point.x < boundary.x)) fail("historical and modelled coverage cannot cross the declared boundary");
    }
  }
  if (props.annotationRail || props.changeAnnotations?.length || props.highlights?.length || props.pointHighlights?.length) fail("sparse lines require exact keyed point labels or evidence annotations; categorical decorations are unsupported");
  assertGridlineOption(props);
  const values = series.flatMap(item => item.points.map(point => point.y));
  const bounds = numericBounds(withReferenceValues(values, props), { min: props.yMin, max: props.yMax, axis: "y" });
  const showLegend = props.legend !== false && series.length > 1;
  const showValueAxis = props.showValueAxis !== false;
  const labelWidth = axisLabelWidth(bounds);
  const plot = chartFrame(frame, { topInset: props.plotTopInset, topLegend: showLegend, leftInset: showValueAxis ? Math.max(labelWidth + 8, 54) : 54, annotations: props.annotations });
  const statusHeight = boundary ? Math.max(...[boundary.beforeLabel, boundary.afterLabel].map(label => measureText(label, plot.width / 2 - 16, { fontFamily: tokenValue(FONT), fontSize: tokenValue(AXIS_LABEL), wrapWidthRatio: ENGINE_RESERVE }).height)) + tokenValue(token("space.3")) : 0;
  plot.y += statusHeight; plot.height -= statusHeight;
  if (plot.height < 100) fail("status labels leave insufficient plot height");
  const xScale = value => plot.x + (value - axis.min) / (axis.max - axis.min) * plot.width;
  const yScale = value => plot.y + plot.height - (value - bounds.min) / bounds.span * plot.height;
  const nodes = [...(showLegend ? topLegend({ id, frame, items: series.map((item, index) => ({ label: item.name, colorIndex: props.colorIndices?.[index] ?? index })) }) : []), ...axes(id, plot, bounds.min, bounds.max, 4, { gridlines: props.gridlines === true, showValueAxis, labelWidth })];
  const tickFrames = [];
  for (const tick of ticks) {
    const measured = measureText(tick.label, 200, { fontFamily: tokenValue(FONT), fontSize: tokenValue(AXIS_LABEL), wrapWidthRatio: ENGINE_RESERVE });
    const width = measured.width, x = Math.max(plot.x, Math.min(xScale(tick.value) - width / 2, plot.x + plot.width - width));
    const tickFrame = { x, y: plot.y + plot.height + 12, width, height: measured.height };
    if (tickFrames.some(other => other.x + other.width + 8 > x)) fail("numeric axis labels overlap; choose fewer explicit ticks");
    tickFrames.push(tickFrame);
    nodes.push(textPrimitive({ id: stableId(id, "x-tick", tick.value), role: "category-label", frame: tickFrame, text: measured.text, style: { ...textStyle(AXIS_LABEL, SECONDARY), align: "left", valign: "top", lineHeight: measured.lineHeight, wrap: false }, data: { xValue: tick.value, xUnit: axis.unit, textLayout: measured } }));
  }
  if (boundary) {
    const x = xScale(boundary.x), boundaryId = stableId(id, "status-boundary");
    nodes.push(linePrimitive({ id: boundaryId, role: "chart-status-boundary", x1: x, y1: plot.y, x2: x, y2: plot.y + plot.height, style: { ...lineStyle(SECONDARY, token("line.hairline")), dash: "dash" }, data: { xValue: boundary.x, xUnit: axis.unit, beforeLabel: boundary.beforeLabel, afterLabel: boundary.afterLabel } }));
    for (const [side, label, left, width] of [["before", boundary.beforeLabel, plot.x, x - plot.x - 8], ["after", boundary.afterLabel, x + 8, plot.x + plot.width - x - 8]]) {
      const measured = measureText(label, width, { fontFamily: tokenValue(FONT), fontSize: tokenValue(AXIS_LABEL), wrapWidthRatio: ENGINE_RESERVE });
      if (width <= 0 || measured.height > statusHeight) fail("status label does not fit its true time span");
      nodes.push(textPrimitive({ id: stableId(boundaryId, side), role: "chart-status-label", frame: { x: left, y: plot.y - statusHeight, width, height: measured.height }, text: measured.text, style: { ...textStyle(AXIS_LABEL, SECONDARY), align: "center", valign: "top", lineHeight: measured.lineHeight, wrap: false }, data: { status: side, textLayout: measured, dependencies: [boundaryId] } }));
    }
  }
  const pointMap = new Map(), categoryMap = new Map(), labelFrames = [];
  for (const [seriesIndex, item] of series.entries()) {
    const color = SERIES[props.colorIndices?.[seriesIndex] ?? seriesIndex % SERIES.length];
    const points = item.points.map(point => ({ ...point, px: xScale(point.x), py: yScale(point.y), nodeId: stableId(id, "point", item.name, point.key) }));
    points.forEach((point, index) => {
      const data = { series: item.name, category: point.key, pointKey: point.key, xValue: point.x, value: point.y, xUnit: axis.unit, unit: props.unit, gapPolicy: props.gapPolicy, ...(item.status ? { status: item.status } : {}) };
      if (index && !point.breakBefore) {
        const from = points[index - 1];
        nodes.push(linePrimitive({ id: stableId(id, "segment", item.name, from.key, point.key), role: "chart-line", x1: from.px, y1: from.py, x2: point.px, y2: point.py, style: lineStyle(color, token("line.standard")), data: { ...data, from: from.nodeId, to: point.nodeId, dependencies: [from.nodeId, point.nodeId], connection: "explicit-observation-join" } }));
      }
      nodes.push(ellipsePrimitive({ id: point.nodeId, role: "chart-marker", frame: { x: point.px - 3, y: point.py - 3, width: 6, height: 6 }, style: fillStyle(color), data }));
      pointMap.set(`${item.name}:${point.key}`, { x: point.px, y: point.py, value: point.y, category: point.key, nodeId: point.nodeId });
      if (series.length === 1) pointMap.set(`value:${point.key}`, pointMap.get(`${item.name}:${point.key}`));
      if (props.dataLabels === true || point.label) {
        const label = formatValue(point.y, props, item.name), measured = measureText(label, 200, { fontFamily: tokenValue(FONT), fontSize: tokenValue(CHART_LABEL), bold: true, wrapWidthRatio: ENGINE_RESERVE });
        const labelFrame = { x: Math.max(plot.x, Math.min(point.px - measured.width / 2, plot.x + plot.width - measured.width)), y: point.py - measured.height - 8, width: measured.width, height: measured.height };
        if (labelFrame.y < plot.y - 1 || labelFrames.some(other => other.x < labelFrame.x + labelFrame.width + 4 && other.x + other.width + 4 > labelFrame.x && other.y < labelFrame.y + labelFrame.height + 4 && other.y + other.height + 4 > labelFrame.y)) fail("selected point labels overlap or exceed plot; allocate height or label fewer anchors");
        labelFrames.push(labelFrame);
        nodes.push(textPrimitive({ id: stableId(point.nodeId, "label"), role: "data-label", frame: labelFrame, text: measured.text, style: { ...textStyle(CHART_LABEL, INK, labelBold()), valign: "top", lineHeight: measured.lineHeight, wrap: false }, data: { ...data, textLayout: measured, dependencies: [point.nodeId] } }));
      }
    });
  }
  if (assumptionNode) {
    assumptionNode.data.dependencies = nodes.filter(node => node.role === "chart-marker").map(node => node.id);
    nodes.unshift(assumptionNode);
  }
  if (new Set(nodes.map(node => node.id)).size !== nodes.length) fail("keys produce colliding native IDs; use distinct stable keys");
  const rendered = withDecorations(nodes, { id, plot, props, pointMap, categoryMap, yScale, allowAnnotationRail: false });
  for (const node of rendered) if (node.data?.targetCategory) {
    const target = pointMap.get(`${node.data.targetSeries || "value"}:${node.data.targetCategory}`);
    if (target) node.data.dependencies = [...new Set([...(node.data.dependencies || []), target.nodeId])];
  }
  return rendered;
}

// Where each point's label goes: a peak's above, a trough's below, a point on a
// rise or fall on the side of its gentler segment, and an end point whose one
// segment climbs over it beside the point, outward. Every label above its
// marker set a trough's value on the two segments meeting under it.
// emit_pptx.py line_label_sides applies the same rule to the native chart.
export function lineLabelSides(values) {
  return values.map((v, j) => {
    const prev = j > 0 ? values[j - 1] : null, next = j + 1 < values.length ? values[j + 1] : null;
    if (prev === null && next === null) return "above";
    if (prev === null) return next <= v ? "above" : "left";
    if (next === null) return prev <= v ? "above" : "right";
    if (v >= prev && v >= next) return "above";
    if (v <= prev && v <= next) return "below";
    if (prev < v) return next - v < v - prev ? "above" : "below";
    return prev - v < v - next ? "above" : "below";
  });
}

/**
 * A line or area chart over categories (a series of dated observations goes
 * to sparseLineChart). The steps share one record, `chart`, as
 * categoricalChart's do: the options and value scale, the plot, the axes and
 * period labels, the lines with their markers and labels, the end labels,
 * and the point highlights.
 */
export function lineChart({ id, frame, props, area = false }) {
  if (props.xAxis !== undefined || props.series?.some(item => item.points !== undefined)) {
    if (area) throw new Error("Sparse observations are supported by chart.line only; areas require complete categorical observations");
    return sparseLineChart({ id, frame, props });
  }
  const chart = { id, frame, props, area };
  Object.assign(chart, lineOptions(chart));
  Object.assign(chart, linePlot(chart));
  assertReadablePlot(chart);
  Object.assign(chart, lineAxes(chart));
  drawIntervals(chart);
  Object.assign(chart, drawLines(chart));
  // A value label with no clear place is left out, and the chart is then read off its value axis: drawn again with one.
  if (chart.droppedLabels && !chart.showValueAxis && props.showValueAxis === undefined) return lineChart({ id, frame, props: { ...props, showValueAxis: true }, area });
  placeEndLabels(chart);
  drawPointHighlights(chart);
  chart.nodes.push(...(chart.intervalLabels || []));
  const { plot, nodes, pointMap, categoryMap, yScale } = chart;
  // A line read off its value axis takes its change as the diagonal arrow only (LINE_AXIS_CHANGE_STYLE): no bracket fallback.
  // An average marker sits past the last value label (chart-decorations.mjs).
  return withDecorations(nodes, { id, plot, props, pointMap, categoryMap, yScale, arrowOnly: chart.showValueAxis === true, allowMarkers: !chart.endLabels && !chart.seriesGrowth, markerOffset: chart.showDataLabels ? 68 : 0 });
}

/** The data checked, and what the props decide: the line colours, end labels or a legend, data labels, the value axis and its scale. */
function lineOptions(chart) {
  const { id, frame, props, area } = chart;
  assertGridlineOption(props);
  // A line breaks at a gap in its record (null); an area fills every period, so it has none.
  const { categories, series } = normalizedCategoricalData(props, { gaps: !area });
  // `focusSeries`: one line in the subject's colour, the others the context grey, so the subject reads first among its peers
  // (chart-axes.mjs SUBJECT, CONTEXT_LINE); the legend keys each line in the colour it is drawn in.
  if (props.focusSeries !== undefined && !series.some((item) => item.name === props.focusSeries)) throw new Error("focusSeries must name an exact chart series");
  const paletteColor = (seriesIndex) => props.focusSeries !== undefined
    ? (series[seriesIndex].name === props.focusSeries ? SUBJECT : CONTEXT_LINE)
    : SERIES[props.colorIndices?.[seriesIndex] ?? seriesIndex % SERIES.length];
  // Lines that would draw in colours too close to tell apart take shades of their own colour (distinctLineColors).
  const colors = distinctLineColors(series.map((_, index) => paletteColor(index)), series.findIndex((item) => item.name === props.focusSeries));
  const lineColor = (seriesIndex) => colors[seriesIndex];
  // A line joins periods: with one there is nothing to join (chart-sense.mjs NO_COMPARISON).
  assertComparison({ id, categories, series, span: 1, props, dated: false, line: true });
  // A rank is a place, 1 the top (measures.mjs isRankMeasure): its line runs on an axis with 1 at the top, so a climb from
  // 8th to 4th draws as a rise, and an area - whose fill would make the worst place the largest - is refused it. Drawn
  // the other way up, one rank line drew a climb to 4th as a fall and another's fall to 23rd as a filled climb.
  const ranks = series.filter((item) => item.rank === true);
  if (ranks.length && area) throw new Error(`RANK_FILLED: ${ranks.map((item) => item.name).join(", ")} is a rank, a place with 1 at the top, and an area's fill draws the worst place as the largest - draw it as chart.line, which sets 1 at the top of the axis`);
  if (ranks.length && ranks.length !== series.length) throw new Error(`${ranks.map((item) => item.name).join(", ")} is a rank and ${series.filter((item) => item.rank !== true).map((item) => item.name).join(", ")} a quantity: they cannot share one axis - draw the rank in a panel of its own`);
  const rank = ranks.length > 0;
  // An area encodes each value as the area from its baseline, so its scale starts at zero: filled down to a floor near a
  // series' low, a doubling draws as a five-fold rise (a fuel price and a market share both did). Where zero would leave
  // the values a sliver at the top of the plot, the area is refused for a line, which reads the change off its own scale.
  if (area) {
    const lo = Math.min(...series.flatMap((item) => item.values)), hi = Math.max(...series.flatMap((item) => item.values));
    if (Number.isFinite(props.yMin) && props.yMin > 0) throw new Error(`AREA_BASELINE: an area fills from its baseline, so its scale starts at zero, not at yMin ${props.yMin} - drop yMin, or draw the series as chart.line`);
    if (lo > 0 && (hi - lo) / hi < AREA_FLAT_SHARE) throw new Error(`AREA_BASELINE: an area fills from zero, and these values (${formatValue(lo, props)} to ${formatValue(hi, props)}) move under ${Math.round(AREA_FLAT_SHARE * 100)}% of their height above it, so the fill would draw them flat - draw the series as chart.line, which reads the change off its own scale`);
  }
  const endLabels = props.directLabels === "end" || props.endLabels === true;
  // Each line's name and latest value, set past its last point: measured before the plot is laid out, which gives up width for them.
  const endTexts = endLabels ? series.map((item) => `${stateLabel(item, categories)} ${formatValue(item.values.filter(Number.isFinite).at(-1), props, item.name)}`) : [];
  const showLegend = !endLabels && props.legend !== false && series.length > 1;
  const values = series.flatMap((item) => item.values).filter(Number.isFinite);
  // `seriesGrowth: { from, to, label? }`: each line's growth in a column beside
  // its end label (a "CAGR 2020–30" column at the right
  // of a forecast). It rides on the end labels, which name the rows.
  if (props.seriesGrowth && !endLabels) throw new Error("seriesGrowth sits beside the end labels; set directLabels: \"end\"");
  const seriesGrowth = props.seriesGrowth ? growthColumns(props.seriesGrowth, categories, series, "seriesGrowth") : null;
  // Dated observations at uneven gaps (Jan, Mar, Jun, Aug) sit where they fall
  // in time: one slot apart, a run-rate line steepens where the observations
  // bunch rather than where the growth does (time-axis.mjs). Two a month apart
  // on a year-and-a-half axis sit closer than a value label is wide - the label
  // of the second lands on the segment climbing into it, and thinned labels
  // leave the first one on the value axis - so such a line is read off its
  // value axis, with the latest value labelled at its end.
  // A run with a cadence is uniform: each observation takes one slot and the axis breaks with a "//" after each skip
  // (axis-breaks.mjs), as columns over uneven dates do (chart-categorical.mjs rowLabelling). Set where the dates fell, a
  // leverage line ran 2019 three steps from 2022 and H1 2026 half a step from 2025, which crowded 2025's label off the
  // axis and read as a broken chart; a line across a missing period is not drawn either way (unjoined). An
  // irregular run (time-axis.mjs irregularRun) keeps its dates' places, and `timeSpaced` says outright which it is. A
  // data table's columns are even, so over one the periods always take a slot each.
  if (props.timeSpaced !== undefined && typeof props.timeSpaced !== "boolean") throw new Error("timeSpaced is true or false: whether a line over uneven dates stands where the dates fall");
  const spaced = !props.categoryColumns && (props.timeSpaced ?? irregularRun(categories));
  const spacing = spaced ? timePositions(categories) : null;
  const crowded = Boolean(spacing) && spacing.slice(1).some((v, i) => (v - spacing[i]) * (frame.width - 120) < 64);
  const labelAt = (index) => !crowded || index === categories.length - 1;
  const showDataLabels = props.dataLabels === true || (props.dataLabels !== false && !endLabels && values.length <= 8);
  const showValueAxis = resolveValueAxis(props, { valueCount: values.length, dataLabelsVisible: showDataLabels && !crowded });
  if (showValueAxis && (props.changeAnnotations || []).some(annotation => annotation.style !== "arrow")) throw new Error("LINE_AXIS_CHANGE_STYLE: a visible value axis requires the diagonal arrow with its circular growth badge; omit the value axis for bracket annotations");
  const tight = !showValueAxis && props.gridlines !== true;
  // A line's intervals (chart-bands.mjs) are drawn on its scale, so they are in its domain: a fan wider than the record sets the axis.
  const intervals = normalizeIntervals(props, categories);
  if (endLabels && intervals.some((interval) => interval.label)) throw new Error("a labelled interval is named at the line's end, where end labels name the series; name the series in a legend (drop directLabels: \"end\") or drop the interval's label");
  const reach = [...values, ...intervalValues(props)];
  // An area's axis runs from zero. A rank's takes the ladder its places span, turned over (linePlot), so its ticks stay whole steps.
  const floor = area ? Math.min(0, ...reach) : undefined;
  const bounds = numericBounds(withReferenceValues(reach, props, { base: props.yMin ?? floor ?? Math.min(...reach), padded: tight }), { min: props.yMin ?? floor, max: props.yMax, axis: "y", tight, includeZero: area });
  assertComparison({ id, categories, series, span: bounds.span, props, dated: datedRun(categories) });
  const labelWidth = axisLabelWidth(bounds);
  const labelHeightAt = (slot) => Math.max(...categories.map((c) => { try { return measureText(String(c), slot, { fontFamily: tokenValue(FONT), fontSize: tokenValue(AXIS_LABEL), wrapWidthRatio: ENGINE_RESERVE }).height; } catch { return 28; } }));
  // A period the run leaves out breaks every line there (axis-breaks.mjs unjoined).
  const breaks = unjoined(categories);
  return { categories, series, lineColor, endLabels, endTexts, showLegend, seriesGrowth, spacing, labelAt, showDataLabels, showValueAxis, bounds,
    labelWidth, labelHeightAt, intervals, rank, breaks };
}

// A line's change is read off its slope, and a plot many times wider than it is tall draws every change flat: a full-width
// line under a band of text was set in a strip 110px tall and 900px wide, where a 70% rise climbed 40px. A plot under
// MIN_PLOT_HEIGHT (chart-axes.mjs), or flatter than this many times its height across, is refused: where the page's
// arrangement was the engine's choice it is ruled out and the page drawn the next best way (core.mjs
// compileSlideAsWritten), and where it was the author's the message says what to give the chart.
const LINE_FLATTEST = 6;
function assertReadablePlot({ id, frame, plot }) {
  const least = Math.max(MIN_PLOT_HEIGHT, Math.ceil(plot.width / LINE_FLATTEST));
  if (plot.height >= least - 0.5) return;
  throw new Error(`LINE_PLOT_FLAT: ${id} has insufficient plot height for a line - its plot is ${Math.round(plot.width)}px wide and ${Math.max(0, Math.round(plot.height))}px tall, under the ${least}px a line needs to show its change (${MIN_PLOT_HEIGHT}px at least, and no flatter than ${LINE_FLATTEST}:1); give the chart ${Math.ceil(least - plot.height)}px more height, or a narrower frame (${Math.round(frame.width)}px now)`);
}

/** How far a line's first period stands in from a drawn value axis: clear of its rule by a marker and a little air. */
const AXIS_EDGE_INSET = 16;

/** The plot inside the frame, the period labels' slot and height at its width, and the two scales. */
function linePlot(chart) {
  const { frame, props, categories, endLabels, showLegend, seriesGrowth, spacing, showDataLabels, showValueAxis, bounds, labelWidth,
    labelHeightAt, intervals, rank } = chart;
  // The period labels sit 16px under the plot, clear of the markers on its
  // floor; the band keeps their measured height and no more, estimated at the
  // narrowest slot a label gets and settled once the plot is laid out.
  const labelSlotAt = (width) => Math.min(120, Math.max(76, width / Math.max(1, categories.length) * 0.82));
  // The end labels' gutter: past the last marker and its gap, the longest name's width, up to END_LABEL_SHARE of the frame.
  const endOffset = markWeight().marker / 2 + END_LABEL_GAP;
  const endWidth = endLabels ? Math.min(Math.max(END_LABEL_WIDTH, frame.width * END_LABEL_SHARE), Math.max(...chart.endTexts.map(endLabelWidth))) : 0;
  const endGutter = endLabels ? Math.max(186, Math.ceil(endOffset + endWidth + 1)) : 0;
  const plot = chartFrame(frame, {
    topInset: props.plotTopInset,
    leftInset: showValueAxis ? Math.max(labelWidth + 8, showDataLabels ? 68 : 0) : showDataLabels ? 68 : 54,
    // An interval's label sits past the last value label, at the line's right end.
    valueLabelInset: seriesGrowth ? endGutter + 96 + (seriesGrowth.length - 1) * 80 : Math.max(endGutter, (showDataLabels ? 68 : 0) + (intervals.some((interval) => interval.label) ? intervalLabelWidth(props) + (showDataLabels ? 4 : 10) : 0) + markerGutter(props)),
    topLegend: showLegend,
    annotations: props.annotations,
    changeAnnotations: props.changeAnnotations,
    annotationRail: props.annotationRail,
    periodBand: periodBandHeight(props, categories),
    endLabels,
    bottomInset: labelBand(16, labelHeightAt(76)),
    labels: { gap: 16, height: (width) => labelHeightAt(labelSlotAt(width)) },
    span: tableSpan(props, frame, categories.length, { points: true })
  });
  const labelSlot = labelSlotAt(plot.width);
  const labelHeight = labelHeightAt(labelSlot);
  const yScale = (value) => (rank ? plot.y + (value - bounds.min) / bounds.span * plot.height : plot.y + plot.height - (value - bounds.min) / bounds.span * plot.height);
  // A line read off a drawn value axis starts a step in from it: set on the axis, the first period's markers sat on its
  // rule, half hidden (a leverage chart's 2019 dots). An area fills from the axis and keeps it.
  const edge = chart.showValueAxis && !chart.area && categories.length > 1 ? AXIS_EDGE_INSET : 0;
  const span = plot.width - edge;
  const xScale = (index) => plot.x + (categories.length === 1 ? plot.width / 2 : edge + (spacing ? span * spacing[index] : span * index / (categories.length - 1)));
  return { plot, labelSlot, labelHeight, yScale, xScale, endOffset, endWidth };
}

/** The legend, the axes and the period labels - every nth when they are dense, the ones clear of their neighbours on a time axis. */
function lineAxes(chart) {
  const { id, frame, props, categories, series, showLegend, spacing, showValueAxis, bounds, labelWidth, plot, labelSlot, labelHeight, xScale, rank } = chart;
  const nodes = [
    // Where a series says it is assumed or a reference, the key is a line - solid for a record, dashed for the rest - and says which.
    ...(showLegend ? topLegend({ id, frame, variant: statesSeries(props) ? "line" : "swatch", items: series.map((item, index) => ({ label: stateLabel(item, categories), colorIndex: props.colorIndices?.[index] ?? index, color: chart.lineColor(index),
      ...(seriesState(item, categories).state !== "recorded" ? { state: "forecast" } : {}) })) }) : []),
    ...axes(id, plot, bounds.min, bounds.max, 4, { gridlines: props.gridlines === true, showValueAxis, labelWidth, inverted: rank }),
    // Periods one slot apart (over a data table) say where they skip (axis-breaks.mjs).
    ...(spacing ? [] : categoryBreakNodes(id, plot, slotBreaks(categories, props.categoryBreaks).map((after) => {
      const at = categories.map(String).indexOf(after);
      return { after, at: (xScale(at) + xScale(at + 1)) / 2 };
    })))
  ];
  const pointMap = new Map();
  const categoryMap = new Map();
  const categorySlot = labelSlot;
  const slotX = (index) => Math.max(frame.x, Math.min(frame.x + frame.width - categorySlot, xScale(index) - categorySlot / 2));
  // On a time-spaced axis the labels are the ones whose ink clears their
  // neighbours' (time-axis.mjs spacedLabelIndices), each pair by its own
  // widths. Held to a whole label slot (76px or more), a leverage line at
  // half width named 2019, 2022 and H1 2026 and left 2023 to 2025 bare, where
  // each "2024" needs 30px of the 50 between years. Each pair needs half of each
  // label's ink between their centres, and a gap.
  const inks = categories.map((category) => Math.min(categorySlot, Math.ceil(measureText(String(category), 400, { fontFamily: tokenValue(token("font.body")), fontSize: tokenValue(AXIS_LABEL) }).width) + 4));
  const spacedLabels = spacing ? spacedLabelIndices(categories.map((_, index) => xScale(index)), (a, b) => (inks[a] + inks[b]) / 2 + 8) : null;
  // Dense periods (more categories than the plot has label slots) name every nth point, and the first and last (periodsNamed).
  const named = periodsNamed(categories, categories.length > 1 ? xScale(1) - xScale(0) : plot.width, { atLeast: monthlyLabelStep(categories) });
  categories.forEach((category, index) => {
    // Every label is centred on its point; the first and last may reach into
    // the chart's own insets so the spacing stays even.
    const categoryX = slotX(index);
    categoryMap.set(category, { x: categoryX, y: plot.y, width: categorySlot, height: plot.height });
    const shown = spacedLabels ? spacedLabels.includes(index) : named(index);
    // The label is held inside the frame by its own width, not its slot's: a last point at the plot's edge, its slot clamped
    // in by half a slot, pushed "Q3-2026" into "Q3-2025" where its own ink needed a few pixels.
    const ink = inks[index];
    const labelX = Math.max(frame.x, Math.min(frame.x + frame.width - ink, xScale(index) - ink / 2));
    if (shown) nodes.push(textPrimitive({ id: stableId(id, "category", category), role: "category-label", frame: { x: labelX, y: plot.y + plot.height + 16, width: ink, height: Math.min(40, Math.ceil(labelHeight) + 4) }, text: category, style: textStyle(AXIS_LABEL, INK, false, "center") }));
  });
  return { nodes, pointMap, categoryMap };
}

/** `intervals`: each envelope under the lines, in the subject's colour, the widest palest, and its label at the right end. */
function drawIntervals(chart) {
  const { id, props, categories, series, lineColor, intervals, showDataLabels, plot, yScale, xScale, nodes } = chart;
  if (!intervals.length) return;
  const subject = Math.max(0, series.findIndex((item) => item.name === props.focusSeries));
  const { under, labels } = intervalNodes({ id, plot, props, categories, xAt: xScale, yAt: yScale, color: lineColor(subject), offset: showDataLabels ? 72 : 10 });
  nodes.push(...under);
  chart.intervalLabels = labels;
}

/** Each series: its area or lone fill, segments, markers and value labels; returns the end labels still to place. */
function drawLines(chart) {
  const { id, frame, props, area, categories, series, lineColor, endLabels, labelAt, showDataLabels, bounds, plot, yScale, xScale, nodes, pointMap, rank, breaks } = chart;
  const pendingEndLabels = [], pointLabels = [];
  const weight = markWeight();
  // A line alone on its plot takes a light fill beneath it (markWeight); two
  // or more lines keep bare strokes, where fills would stack into mud.
  // The fill is the weight of a record: a line that is an assumption, in whole or from part-way, stays a bare stroke; so does
  // a line in its own interval, whose envelope is the shading.
  // The fill is an area from zero, so a line whose scale does not reach zero, or a rank's, keeps a bare stroke: filled down
  // to a floor near its low, a fuel price drew a doubling as a five-fold rise.
  // A line broken at a missing period keeps a bare stroke too: filled run by run, a market share drew two
  // slabs that read as columns.
  const lone = !area && !rank && !breaks.size && series[0].values.every(Number.isFinite) && bounds.min <= 0 && bounds.max >= 0 && series.length === 1 && weight.loneArea > 0 && props.area !== false && categories.length > 1 && seriesState(series[0], categories).state === "recorded" && !chart.intervals.length;
  // The runs of periods a line joins: a break (lineOptions) ends one run and starts the next.
  const runs = categories.reduce((all, _, index) => (index && !breaks.has(index - 1) ? all.at(-1).push(index) : all.push([index]), all), []);
  series.forEach((item, seriesIndex) => {
    // A gap in the record (null) is no point: no marker, no label, and no segment into or out of it.
    const points = item.values.map((value, index) => ({ x: xScale(index), y: Number.isFinite(value) ? yScale(value) : NaN, value, category: categories[index], gap: !Number.isFinite(value) }));
    if (area || lone) {
      const baselineValue = 0;
      const baselineY = yScale(baselineValue);
      const at = (x, y) => [Number(((x - plot.x) / plot.width).toFixed(6)), Number(((y - plot.y) / plot.height).toFixed(6))];
      // Each run fills on its own; a period alone between two gaps has no width to fill and is its marker.
      const paths = runs.filter((run) => run.length > 1).map((run) => [...run.map((index) => at(points[index].x, points[index].y)), at(points[run.at(-1)].x, baselineY), at(points[run[0]].x, baselineY)]);
      if (paths.length) nodes.push(shapePrimitive({
        id: stableId(id, "area", item.name),
        role: "chart-area",
        geometry: "customPolygon",
        frame: { x: plot.x, y: plot.y, width: plot.width, height: plot.height },
        style: { fill: lineColor(seriesIndex), stroke: "none", lineWidth: token("line.hairline"), opacity: area ? 0.18 : weight.loneArea },
        data: { paths, series: item.name, baselineValue, ...(lone ? { lone: true } : {}) }
      }));
    }
    // What the series is decides its stroke (chart-decorations.mjs SERIES_STATES): a record is solid with filled markers; an
    // assumed run - the whole series, or from `assumedFrom` on - dashed and lighter, its markers open; a reference kept
    // among the series a thin dashed rule with no markers at all.
    const { state, from: assumedAt } = seriesState(item, categories);
    const reference = state === "reference", assumed = (index) => state === "assumed" && index >= assumedAt;
    points.slice(1).forEach((point, index) => !breaks.has(index) && !point.gap && !points[index].gap && nodes.push(linePrimitive({
      id: stableId(id, "segment", item.name, index),
      role: "chart-line",
      x1: points[index].x,
      y1: points[index].y,
      x2: point.x,
      y2: point.y,
      style: reference || assumed(index + 1) ? lineStyle(lineColor(seriesIndex), token("line.standard"), "dash") : lineStyle(lineColor(seriesIndex), weight.line),
      data: reference || assumed(index + 1) ? { series: item.name, state } : { series: item.name }
    })));
    const labelSides = lineLabelSides(points.map(point => (point.gap ? null : rank ? -point.value : point.value)));
    const radius = weight.marker / 2;
    points.forEach((point, pointIndex) => {
      if (point.gap) return;
      if (!reference) nodes.push(ellipsePrimitive({
        id: stableId(id, "point", item.name, point.category),
        role: "chart-marker",
        frame: { x: point.x - radius, y: point.y - radius, width: weight.marker, height: weight.marker },
        style: assumed(pointIndex) ? fillStyle(token("color.canvas"), lineColor(seriesIndex), token("line.standard")) : fillStyle(lineColor(seriesIndex)),
        ...(assumed(pointIndex) ? { data: { series: item.name, state } } : {})
      }));
      const mappedPoint = { ...point, changeX: point.x, changeY: point.y - (showDataLabels ? 30 : 16) };
      pointMap.set(`${item.name}:${point.category}`, mappedPoint);
      if (series.length === 1) pointMap.set(`value:${point.category}`, mappedPoint);
      const categoryPoint = pointMap.get(`category:${point.category}`);
      if (!categoryPoint || mappedPoint.y < categoryPoint.y) pointMap.set(`category:${point.category}`, mappedPoint);
      if (showDataLabels && !reference && labelAt(points.indexOf(point)) && !(endLabels && point.category === categories.at(-1))) {
        const first = point.category === categories[0];
        const last = point.category === categories.at(-1);
        const above = { frame: { x: point.x - 30, y: point.y - 22 - radius, width: 60, height: 24 }, align: "center" };
        const below = { frame: { x: point.x - 30, y: point.y + radius, width: 60, height: 24 }, align: "center" };
        // Beside an end point, clear of its marker by the gap an end label keeps (END_LABEL_GAP): set 8px from the point's
        // centre, a value touched its 12px marker.
        // The slot keeps its outer edge 68px from the point, where the plot's gutter for it ends.
        const beside = radius + END_LABEL_GAP;
        const side = first ? [{ frame: { x: point.x - 68, y: point.y - 12, width: 68 - beside, height: 24 }, align: "right" }]
          : last ? [{ frame: { x: point.x + beside, y: point.y - 12, width: 68 - beside, height: 24 }, align: "left" }] : [];
        // Each label offers its frames in order - beside an end point, else the side its line leaves open - and the chart's
        // labels are placed together (label-placement.mjs), the subject's first.
        pointLabels.push({ text: formatValue(point.value, props, item.name), subject: props.focusSeries === item.name,
          frames: [...side, ...(labelSides[points.indexOf(point)] === "below" ? [below, above] : [above, below])],
          id: stableId(id, "value-label", item.name, point.category), data: { series: item.name, category: point.category, value: point.value, labelKind: "point" } });
      }
    });
    if (endLabels) {
      const point = points.filter((p) => !p.gap).at(-1);
      // The label starts clear of its marker by END_LABEL_GAP, not on it.
      pendingEndLabels.push({ id: stableId(id, "end-label", item.name), x: point.x + chart.endOffset, end: point.y, text: chart.endTexts[seriesIndex], data: { series: item.name, category: point.category, value: point.value, labelKind: "series-end" }, color: endLabelColor(lineColor(seriesIndex), series.map((_, other) => lineColor(other)).filter((_, other) => other !== seriesIndex)) });
    }
  });
  // The value labels, placed together clear of each other, the markers and every line, above the period labels.
  const { placed, dropped } = placeLabels([...pointLabels.filter((label) => label.subject), ...pointLabels.filter((label) => !label.subject)], {
    style: (align) => textStyle(CHART_LABEL, INK, labelBold(), align),
    keepOut: nodes.filter((node) => node.role === "chart-marker").map((node) => node.frame),
    lines: nodes.filter((node) => node.role === "chart-line" && node.type === "line").map((node) => node.data ?? node),
    within: { x: frame.x, y: plot.y - 30, width: frame.width, height: plot.height + 30 }
  });
  for (const label of placed) nodes.push(textPrimitive({ id: label.id, role: "data-label", frame: label.frame, text: label.text, data: label.data,
    style: textStyle(CHART_LABEL, INK, labelBold(), label.align) }));
  return { pendingEndLabels, droppedLabels: dropped };
}

// An end label is set in its line's colour, so it reads as that line's name, where that colour reads as type on the
// page (gates/scene_gates.py GROUND_CONTRAST holds type at 2.5:1). A pale line names itself in the palette's colour
// nearest its own that reads at END_LABEL_SHADE and is no other line's - a pale context grey in a darker grey: set in
// the ink, a context line's label read as the name of whichever dot sat at its end, the subject's drawn over it where
// the two lines ended together. The ink is left for a line no colour of the palette can name.
const END_LABEL_CONTRAST = 2.5, END_LABEL_SHADE = 3;
const endLabelColor = (color, others = []) => {
  const hex = hexOf(color), ground = tokenValue(token("color.surface"));
  if (![hex, ground].every((value) => HEX.test(String(value))) || contrastRatio(hex, ground) >= END_LABEL_CONTRAST) return color;
  const theirs = others.map(hexOf).filter((other) => HEX.test(String(other)) && colorDistance(other, hex) >= 1);
  return nearestTokens(["color.chartUnit", ...SHADES], hex, (shade) => contrastRatio(shade, ground) >= END_LABEL_SHADE
    && theirs.every((other) => colorDistance(shade, other) >= LINE_APART))[0] ?? INK;
};

// An end label starts this far past its marker's edge: at the 9px a 10px marker once left, a 12px marker's label touched it.
const END_LABEL_GAP = 6;
// End labels take the width their longest name needs beside the plot, up to this share of the chart's frame (and never
// under the 176px they always had); a name longer than that wraps. Held to a fixed 176px, a long series name ran past
// the chart's frame to the page's edge.
const END_LABEL_SHARE = 0.3, END_LABEL_WIDTH = 176;
const endLabelFont = () => ({ fontFamily: tokenValue(FONT), fontSize: tokenValue(CHART_LABEL), bold: true, wrapWidthRatio: ENGINE_RESERVE });
/** The width an end label's text takes on one line, with the font engine's clearance (chart-decorations.mjs measureDataLabel). */
const endLabelWidth = (text) => measureDataLabel(text).width;

/** The series' end labels, pushed apart, and the growth column beside them. */
function placeEndLabels(chart) {
  const { id, frame, seriesGrowth, plot, nodes, pendingEndLabels, endWidth } = chart;
  if (!pendingEndLabels.length) return;
  // Each label set in the gutter the plot gave up (linePlot): on one line where it fits, wrapped where its name is longer
  // than the gutter, and never past the chart's frame.
  const room = Math.max(1, Math.min(endWidth, frame.x + frame.width - pendingEndLabels[0].x));
  for (const label of pendingEndLabels) {
    const one = endLabelWidth(label.text);
    const measured = one <= room ? null : measureText(label.text, room, endLabelFont());
    label.layout = measured;
    label.width = measured ? room : Math.min(one, room);
    label.height = measured ? Math.max(24, Math.ceil(measured.height) + 8) : 24;
    label.y = label.end - label.height / 2;
  }
  // End labels of lines that finish close together move apart (22px between one-line labels) inside the plot, about the
  // middle of their ends, so each stays nearer its own line's end than another's (label-placement.mjs spreadApart).
  const tops = spreadApart(pendingEndLabels.map((label) => label.y), pendingEndLabels.map((label) => label.height - 2), plot.y - 24, plot.y + plot.height - 2);
  pendingEndLabels.forEach((label, k) => { label.y = tops[k]; });
  for (const label of pendingEndLabels) nodes.push(textPrimitive({ id: label.id, role: "data-label", frame: { x: label.x, y: label.y, width: label.layout ? room : Math.max(label.width, Math.min(END_LABEL_WIDTH, room)), height: label.height },
    text: label.layout ? label.layout.text : label.text, data: { ...label.data, ...(label.layout ? { textLayout: label.layout } : {}) },
    style: { ...textStyle(CHART_LABEL, label.color, true, "left"), ...(label.layout ? { lineHeight: label.layout.lineHeight, wrap: false } : {}) } }));
  // The columns start a gap after the longest end label, so the rates read
  // as that label's next words rather than a column across the page; a column a period.
  const longest = Math.max(...pendingEndLabels.map((label) => label.width));
  for (const [k, growth] of (seriesGrowth || []).entries()) {
    const x = plot.x + plot.width + chart.endOffset + longest + 16 + k * 80, width = 76;
    const key = (...parts) => (k ? stableId(id, ...parts, k) : stableId(id, ...parts));
    nodes.push(textPrimitive({ id: key("growth-heading"), role: "chart-delta-label", frame: { x, y: Math.min(...pendingEndLabels.map((label) => label.y)) - 22, width, height: 20 }, text: growth.label, style: textStyle(token("type.compact"), SECONDARY, false, "left"), data: { growthHeading: true } }));
    for (const label of pendingEndLabels) {
      const row = growth.rows.find((entry) => entry.name === label.data.series);
      nodes.push(textPrimitive({ id: key("growth", row.name), role: "chart-delta-label", frame: { x, y: label.y + (label.height - 24) / 2, width, height: 24 }, text: row.text, style: textStyle(CHART_LABEL, INK, true, "left"), data: { series: row.name, growth: row.text } }));
    }
  }
}

/** `pointHighlights`: a numbered disc over each named point. */
function drawPointHighlights(chart) {
  const { id, props, series, nodes, pointMap } = chart;
  for (const [index, highlight] of (props.pointHighlights || []).entries()) {
    const target = pointMap.get(`${highlight.series || series[0].name}:${highlight.category}`)
      || pointMap.get(`value:${highlight.category}`);
    if (!target) throw new Error(`${id} point highlight references unknown category ${highlight.category}`);
    const size = highlight.size || 48;
    nodes.push(ellipsePrimitive({
      id: stableId(id, "point-highlight", index),
      role: "chart-point-highlight",
      frame: { x: target.x - size / 2, y: target.y - size / 2, width: size, height: size },
      style: fillStyle(INK, INK)
    }));
    nodes.push(textPrimitive({
      id: stableId(id, "point-highlight-label", index),
      role: "chart-point-highlight-label",
      frame: { x: target.x - size / 2, y: target.y - size / 2, width: size, height: size },
      text: highlight.label || String(index + 1),
      style: textStyle(token("type.heading"), token("color.onPrimary"), false, "center")
    }));
  }
}

// A combo's line on its own scale drawn under this many pixels of rise: its
// change is refused, and the two measures sent to two panels.
const LINE_RISE_MIN = 48;
export function comboChart({ id, frame, props }) {
  assertGridlineOption(props);
  const { categories, series } = normalizedCategoricalData(props, { seriesCount: 2 });
  // The line's value sits over the bar's, as much as 52px over the top of the plot: the plot leaves that room under the
  // legend, where the sample's 85 sat on the legend's own row and a callout's leader crossed both.
  const labelled = props.dataLabels !== false;
  const showValueAxis = resolveValueAxis(props, { valueCount: categories.length * 2, dataLabelsVisible: labelled });
  // The value axis's gutter holds its widest tick ("1,000,000"), read off the scale the values will take.
  const tickWidth = axisLabelWidth(numericBounds([0, ...series.flatMap((item) => item.values)], { axis: "y" }));
  const plot = chartFrame(frame, {
    topInset: props.plotTopInset,
    ...(showValueAxis ? { leftInset: Math.max(54, tickWidth + 8) } : {}),
    periodBand: periodBandHeight(props, categories),
    topLegend: true,
    headroom: labelled ? 56 : VALUE_HEADROOM,
    annotations: props.annotations,
    changeAnnotations: props.changeAnnotations,
    annotationRail: props.annotationRail,
    span: tableSpan(props, frame, categories.length)
  });
  // Labelled marks need no value axis; the bars take a zero-anchored domain and,
  // with `secondaryAxis`, the line takes its own padded domain (a margin over a revenue).
  const showDataLabels = labelled;
  const barSeries = series[0];
  const lineSeries = series[1];
  const lineRange = Math.max(...lineSeries.values) - Math.min(...lineSeries.values);
  const secondary = props.secondaryAxis === true;
  // A rank (measures.mjs isRankMeasure) is a place, not an amount: never a column, and as the line, on a scale of its own
  // with 1 at the top - drawn the other way up, a climb from 8th to 4th read as a fall.
  if (barSeries.rank === true) throw new Error(`RANK_FILLED: ${barSeries.name} is a rank, and a column's height would draw the worst place as the largest - draw it as the combo's line, or in a line panel of its own`);
  if (lineSeries.rank === true && !secondary) throw new Error(`${lineSeries.name} is a rank and ${barSeries.name} a quantity: the rank's line takes a scale of its own (secondaryAxis: true), with 1 at the top`);
  // Independent units get separate vertical fields on the same categories.
  // Reserve their label clearance before scaling, including when the primary
  // value axis is visible; padding its domain alone lets the line cross labels.
  // The line's band is a third of the plot, and half when a third leaves its
  // change under LINE_RISE_MIN: under two callout bands a fleet age that
  // doubles (5.2 to 10.8 years) can rise 14px, a flat line over the bars.
  const lineBounds = secondary ? numericBounds(lineSeries.values, { min: props.y2Min, max: props.y2Max, axis: "y", tight: true }) : null;
  // A line that does not move is drawn flat because it is flat - a margin
  // held level while revenue grew is the finding - so only a line that changes
  // is held to the rise its change needs.
  const riseAt = (share) => lineRange / lineBounds.span * Math.max(0, plot.height * share - 30);
  const flat = lineRange === 0;
  const lineShare = !secondary || flat || riseAt(0.35) >= LINE_RISE_MIN ? 0.35 : 0.5;
  if (secondary && !flat && riseAt(lineShare) < LINE_RISE_MIN)
    throw new Error(`The combo's line (${lineSeries.name}) rises ${Math.round(riseAt(lineShare))}px in the band a second scale leaves it above the bars - under the ${LINE_RISE_MIN}px its change needs to read, so it draws flat. Two measures in different units read as two panels, each on its own scale: type "panels", form "row", a column panel for ${barSeries.name} and a line panel for ${lineSeries.name}${(props.annotations || []).length ? " (or drop a callout, whose band takes the plot's height)" : ""}`);
  const barPlot = secondary ? { ...plot, y: plot.y + plot.height * lineShare + 40, height: plot.height * (1 - lineShare) - 40 } : plot;
  if (barPlot.height < 40) throw new Error("Combo chart needs more height for separate scales and labels; give it more height or drop secondaryAxis");
  const bounds = numericBounds(withReferenceValues(secondary ? barSeries.values : series.flatMap(item => item.values), props), { min: props.yMin, max: props.yMax, axis: "y", includeZero: true, tight: !showValueAxis && props.gridlines !== true });
  assertComparison({ id, categories, series: [barSeries, lineSeries], span: [bounds.span, secondary ? lineBounds.span : bounds.span], props, dated: datedRun(categories), line: true });
  const yScale = (value) => barPlot.y + barPlot.height - (value - bounds.min) / bounds.span * barPlot.height;
  const lineBand = { top: plot.y + 30, height: Math.max(0, plot.height * lineShare - 30) };
  const y2Scale = (value) => (lineSeries.rank === true ? lineBand.top + (value - lineBounds.min) / lineBounds.span * lineBand.height : lineBand.top + lineBand.height - (value - lineBounds.min) / lineBounds.span * lineBand.height);
  const lineScale = secondary ? y2Scale : yScale;
  const categorySpan = plot.width / categories.length;
  const barWidth = categorySpan * 0.58;
  // Only periods thin, as on columns (chart-categorical.mjs columnLabelPlan): a named member wraps in its slot, and a reader
  // cannot count to one left out.
  const named = categories.every((category) => /\d/.test(String(category))) ? periodsNamed(categories, categorySpan) : () => true;
  const nodes = [
    ...topLegend({ id, frame, items: series.map((item, index) => ({ label: stateLabel(item, categories), colorIndex: index, ...(item === lineSeries ? { mark: "line" } : {}) })) }),
    ...axes(id, barPlot, bounds.min, bounds.max, 4, { gridlines: props.gridlines === true, showValueAxis, labelWidth: Math.max(48, axisLabelWidth(bounds)) })
  ];
  const pointMap = new Map();
  const categoryMap = new Map();
  const linePoints = [];
  const barLabels = [], lineLabels = [];
  // A currency leads its figure: suffixed, "$m" prints "888$m" on a deck that
  // writes "$878m" on every other page. The unit decides which end it goes on.
  const secondaryCurrency = String(props.secondaryUnit ?? "").trim().match(/^([$£€¥₹])\s*(.*)$/);
  const secondaryFormat = props.secondaryValueFormat ?? props.valueFormat ?? {};
  // A word unit ("listings", "msf") is set off by a space; a symbol or a scale ("%", "x", "m", "bn") is not.
  const spaced = (unit) => (/^[A-Za-z]{3,}/.test(unit) ? ` ${unit}` : unit);
  const unitFormat = secondaryCurrency
    ? { prefix: secondaryCurrency[1], suffix: spaced(secondaryCurrency[2]) }
    : props.secondaryUnit ? { prefix: "", suffix: spaced(String(props.secondaryUnit).trim()) } : {};
  const lineFormat = secondary
    ? { ...props, valueFormat: { ...secondaryFormat, ...unitFormat,
        ...props.secondaryValueFormat, grouping: secondaryFormat.grouping ?? true } }
    : props;
  categories.forEach((category, index) => {
    const x = plot.x + categorySpan * index + categorySpan / 2;
    const barValueY = yScale(barSeries.values[index]);
    const zeroY = yScale(0);
    const bar = {
      x: x - barWidth / 2,
      y: Math.min(barValueY, zeroY),
      width: barWidth,
      height: Math.max(1, Math.abs(zeroY - barValueY))
    };
    nodes.push(rectPrimitive({
      id: stableId(id, "bar", category),
      role: "chart-mark",
      frame: bar,
      style: fillStyle(SERIES[0])
    }));
    if (named(index)) nodes.push(textPrimitive({
      id: stableId(id, "category", category),
      role: "category-label",
      frame: { x: x - categorySpan / 2, y: plot.y + plot.height + 16, width: categorySpan, height: 40 },
      text: category,
      style: textStyle(AXIS_LABEL)
    }));
    const barPoint = { x, y: barValueY, changeX: x, changeY: barValueY + (barSeries.values[index] >= 0 ? -16 : 16) };
    const lineY = lineScale(lineSeries.values[index]);
    const linePoint = { x, y: lineY, changeX: x, changeY: lineY - 16 };
    if (showDataLabels) {
      // The bar's value inside its top in white where the bar is tall enough, else over it; the line's over its point, else
      // under it. Both are placed together once the line is drawn (label-placement.mjs), clear of each other, the bars, the
      // markers and the line: a run of 24 printed the line's values across its own segments.
      // A value wider than its slot has no place, and one set inside its bar must fit the bar.
      const barText = formatValue(barSeries.values[index], props), wide = measureDataLabel(barText).width;
      const slot = (y) => ({ x: x - categorySpan / 2, y, width: categorySpan, height: 24 });
      const over = { frame: slot(bar.y - 26), style: textStyle(CHART_LABEL, INK, true, "center") };
      const inside = { frame: slot(bar.y + 6), style: textStyle(CHART_LABEL, token("color.onPrimary"), true, "center") };
      barLabels.push({ id: stableId(id, "value-label", barSeries.name, category), text: barText, own: bar, data: { category, series: barSeries.name },
        frames: wide > categorySpan - 2 ? [] : [...(!secondary && bar.height >= 40 && wide <= bar.width - 4 ? [inside] : []), over] });
      // A callout keyed to this category takes the space by its mark, so the label stays over it there.
      const called = (props.annotations || []).some((note) => String(note?.category) === String(category));
      const lineText = formatValue(lineSeries.values[index], lineFormat);
      lineLabels.push({ id: stableId(id, "value-label", lineSeries.name, category), text: lineText, data: { category, series: lineSeries.name },
        frames: measureDataLabel(lineText).width > categorySpan - 2 ? [] : [slot(lineY - 30), ...(called ? [] : [slot(lineY + 8)]), slot(lineY - 52)] });
    }
    categoryMap.set(category, { x: x - categorySpan / 2, y: plot.y, width: categorySpan, height: plot.height });
    pointMap.set(`${barSeries.name}:${category}`, barPoint);
    pointMap.set(`${lineSeries.name}:${category}`, linePoint);
    pointMap.set(`category:${category}`, barPoint.y < linePoint.y ? barPoint : linePoint);
    linePoints.push({ ...linePoint, category });
  });
  // A combo's slots stand one apart whatever the dates, so a run that skips periods breaks its axis after each long gap, and
  // its line across a period the run leaves out (axis-breaks.mjs): a capacity page drew its line straight from 2019
  // to 2023, across the three missing years, one slot apart.
  const positionOf = (category) => categories.map(String).indexOf(String(category));
  nodes.push(...categoryBreakNodes(id, barPlot, slotBreaks(categories, props.categoryBreaks).map((after) => ({ after, at: plot.x + categorySpan * (positionOf(after) + 1) }))));
  const missing = unjoined(categories);
  linePoints.slice(1).forEach((point, index) => missing.has(index) || nodes.push(linePrimitive({
    id: stableId(id, "segment", lineSeries.name, index),
    role: "chart-line",
    x1: linePoints[index].x,
    y1: linePoints[index].y,
    x2: point.x,
    y2: point.y,
    style: lineStyle(SERIES[1], token("line.standard"), seriesState(lineSeries, categories).state === "recorded" || index + 1 < seriesState(lineSeries, categories).from ? "solid" : "dash")
  })));
  linePoints.forEach((point) => nodes.push(ellipsePrimitive({
    id: stableId(id, "point", lineSeries.name, point.category),
    role: "chart-marker",
    frame: { x: point.x - 5, y: point.y - 5, width: 10, height: 10 },
    style: fillStyle(SERIES[1])
  })));
  const { placed, dropped } = placeLabels([...barLabels, ...lineLabels], {
    style: () => textStyle(CHART_LABEL, SERIES[1], true, "center"),
    keepOut: nodes.filter((node) => node.role === "chart-mark" || node.role === "chart-marker").map((node) => node.frame),
    lines: nodes.filter((node) => node.role === "chart-line").map((node) => node.data ?? node),
    within: frame
  });
  // A value with no clear place is left out and the chart read off its value axis, as a line's is (lineChart).
  if (dropped && !showValueAxis && props.showValueAxis === undefined) return comboChart({ id, frame, props: { ...props, showValueAxis: true } });
  for (const label of placed) nodes.push(textPrimitive({ id: label.id, role: "data-label", frame: label.frame, text: label.text, style: label.style, data: label.data }));
  return withDecorations(nodes, { id, plot, props, pointMap, categoryMap, yScale });
}
