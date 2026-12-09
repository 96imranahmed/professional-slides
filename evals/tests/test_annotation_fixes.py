"""Chart annotations and marks, held to where they stand against the marks they explain.

A callout's dot sits on the mark it explains, not above that mark's value label,
and its leader crosses no other mark or label. An event on a category axis
stands on the boundary between two categories, and no reference or event rule
runs through a data label or a callout box. A dumbbell whose two ends are equal
draws one dot and one label. A donut's slice names sit by their slices, joined
by a leader where they stand off. A scatter pads its domain so no point sits on
an axis, and the scene checks read each of these.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


GEOMETRY = r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { inkBox } from './skills/professional-slides/runtime/validate-overlap.mjs';
const inside = (p, f, pad = 0.5) => p.x >= f.x - pad && p.x <= f.x + f.width + pad && p.y >= f.y - pad && p.y <= f.y + f.height + pad;
// Whether the segment passes through the box, its last `trim` px (under the dot) left out.
const strikes = (l, box, trim = 5) => {
  const length = Math.hypot(l.x2 - l.x1, l.y2 - l.y1), steps = Math.ceil(length);
  for (let i = 0; i <= steps; i += 1) {
    if (length - (length * i) / steps < trim) break;
    const x = l.x1 + ((l.x2 - l.x1) * i) / steps, y = l.y1 + ((l.y2 - l.y1) * i) / steps;
    if (x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height) return true;
  }
  return false;
};
// Every callout of a chart: where its dot sits, the mark it names, and what its leader crosses.
const callouts = (nodes, target) => nodes.filter((n) => n.role === 'annotation-leader').map((leader) => {
  const l = leader.data, key = l.annotationKey;
  const dot = nodes.find((n) => n.role === 'annotation-endpoint' && n.data?.annotationKey === key);
  const end = dot ? { x: dot.frame.x + dot.frame.width / 2, y: dot.frame.y + dot.frame.height / 2 } : { x: l.x2, y: l.y2 };
  const own = target(l);
  const crossed = nodes.filter((n) => n.frame && n !== own && ['chart-mark', 'chart-marker', 'data-label'].includes(n.role))
    .filter((n) => strikes(l, n.type === 'text' ? inkBox(n) : n.frame)).map((n) => n.id);
  return { onMark: Boolean(own) && inside(end, own.frame), length: Math.hypot(l.x2 - l.x1, l.y2 - l.y1), crossed, dot: Boolean(dot) };
});
"""

YEARS = "['2015','2016','2017','2018','2019','2020','2021','2022','2023','2024','2025']"


class CalloutAnchorTests(unittest.TestCase):
    """A callout's dot sits on its mark, and its leader crosses no other mark or label."""

    def test_a_column_callout_dot_sits_on_the_column_not_over_its_value_label(self):
        """A dot set three pixels above a column's value label read as pointing at the label, or at nothing."""
        result = run_node(GEOMETRY + r"""
const props = { categories: """ + YEARS + r""", series: [{ name: 'Profit', values: [1375, 1473, 1754, 1952, 1921, -2349, -1900, 303, 1344, 2048, 2230] }],
  dataLabels: true, legend: false, highlights: [{ category: '2025' }], referenceLines: [],
  annotations: [{ category: '2018', text: 'Pre-shock peak of 1.95bn' }, { category: '2020', text: 'Grounding: a loss of 2.35bn' }] };
const nodes = REGISTRY.get('chart.column').render({ id: 'c', frame: { x: 60, y: 160, width: 1160, height: 420 }, props }).nodes;
const marks = nodes.filter((n) => n.role === 'chart-mark');
console.log(JSON.stringify(callouts(nodes, (l) => marks.find((m) => m.data?.category === l.targetCategory))));
""")
        self.assertEqual(len(result), 2)
        for callout in result:
            self.assertTrue(callout["onMark"], f"the dot sits on its column: {callout}")
            self.assertEqual(callout["crossed"], [], "the leader crosses no other column or label")

    def test_a_grouped_column_callout_in_the_band_keeps_a_visible_leader(self):
        """A dot straddled its box's foot and its column's label: a leader three pixels long, which reads as none."""
        result = run_node(GEOMETRY + r"""
const props = { categories: ['2016','2017','2018','2019','2020','2021','2022','2023','2024','2025'],
  series: [{ name: 'North', values: [13.1, 15.7, 16.6, 14.7, -22.5, -16.4, 4.6, 14.8, 17.3, 18.5] }, { name: 'South', values: [7, 11.9, 10.6, 6.6, -16.7, -7.4, 7.6, 13.1, 9.6, 10.3] }],
  dataLabels: true, focusSeries: 'North', calloutBand: 'band', highlights: [], referenceLines: [],
  annotations: [{ category: '2025', series: 'North', text: 'Lead of 8.2 points, the widest of the decade' }] };
const nodes = REGISTRY.get('chart.column').render({ id: 'c', frame: { x: 380, y: 190, width: 840, height: 440 }, props }).nodes;
const marks = nodes.filter((n) => n.role === 'chart-mark');
console.log(JSON.stringify(callouts(nodes, (l) => marks.find((m) => m.data?.category === l.targetCategory && m.data?.series === l.targetSeries))));
""")
        self.assertEqual(len(result), 1)
        self.assertTrue(result[0]["onMark"], result[0])
        self.assertGreaterEqual(result[0]["length"], 14, "a leader long enough to read as one")
        self.assertEqual(result[0]["crossed"], [])

    def test_a_combo_callout_on_a_bar_ignores_the_line_series_label_above_it(self):
        """A note on a bar of a bar-and-line chart put its dot over the line series' label, on a point it did not describe."""
        result = run_node(GEOMETRY + r"""
const props = { categories: ['2023', '2024', '2025'], series: [{ name: 'Volume', values: [12.8, 13.4, 13.4] }, { name: 'Rate', values: [83, 85, 84] }],
  secondaryAxis: true, secondaryUnit: '%', dataLabels: true, highlights: [], referenceLines: [],
  annotations: [{ category: '2025', series: 'Volume', text: "No growth on the prior year's high" }] };
const nodes = REGISTRY.get('chart.combo').render({ id: 'c', frame: { x: 640, y: 200, width: 580, height: 400 }, props }).nodes;
const bars = nodes.filter((n) => n.role === 'chart-mark' && n.type === 'rect');
console.log(JSON.stringify(callouts(nodes, () => bars.at(-1))));
""")
        self.assertEqual(len(result), 1)
        self.assertTrue(result[0]["onMark"], result[0])
        self.assertEqual(result[0]["crossed"], [])

    def test_a_point_overlapped_by_another_series_marker_is_ringed(self):
        """Two series a few pixels apart at one year: the dot on one marker read as sitting between the two."""
        result = run_node(GEOMETRY + r"""
const props = { categories: ['2023', '2024', '2025', 'H1 2026'], series: [{ name: 'Issued', values: [37, 24, 13, 15] }, { name: 'Profit', values: [17, 14.3, 12, 25] }],
  focusSeries: 'Profit', directLabels: 'end', yMin: 0, highlights: [], referenceLines: [],
  annotations: [{ category: '2025', series: 'Issued', text: 'The post-shock surge in issuance has run its course' }] };
const nodes = REGISTRY.get('chart.line').render({ id: 'c', frame: { x: 60, y: 190, width: 1160, height: 260 }, props }).nodes;
const own = nodes.find((n) => n.role === 'chart-marker' && n.id.endsWith('point:issued:2025')), other = nodes.find((n) => n.role === 'chart-marker' && n.id.endsWith('point:profit:2025'));
const end = nodes.find((n) => n.role === 'annotation-endpoint');
const c = (f) => ({ x: f.x + f.width / 2, y: f.y + f.height / 2 });
console.log(JSON.stringify({ overlap: Math.abs(c(own.frame).y - c(other.frame).y) < own.frame.height,
  ring: end ? { centred: Math.hypot(c(end.frame).x - c(own.frame).x, c(end.frame).y - c(own.frame).y) < 0.5, encloses: end.frame.width > own.frame.width, hollow: end.style.fill === 'none' } : null }));
""")
        self.assertTrue(result["overlap"], "the fixture's two markers overlap")
        self.assertEqual(result["ring"], {"centred": True, "encloses": True, "hollow": True},
                         "the endpoint rings its own marker rather than a dot between the two")


    def test_a_callout_on_a_thin_row_is_placed_past_its_value_label(self):
        """With every dot held to its mark, a callout on a twelve-pixel row of a long ranking had no position and the page failed."""
        result = run_node(RULES + r"""
const cats = Array.from({ length: 18 }, (_, i) => 'Member ' + String.fromCharCode(65 + i));
const values = [81.5, 80.2, 79.4, 76.8, 76.8, 76.5, 75.5, 75, 75, 74.9, 74, 73.8, 73.7, 72.6, 70.1, 69.8, 68.9, 67.4];
const out = {};
for (const [type, at] of [['chart.bar', 3], ['chart.lollipop', 9]]) {
  const props = { categories: cats, series: [{ name: 'Share', values }], highlights: [{ category: cats[at] }], annotations: [{ category: cats[at], text: 'Ahead of every network rival but two' }] };
  const nodes = REGISTRY.get(type).render({ id: 'c', frame: { x: 60, y: 190, width: 1160, height: 400 }, props }).nodes;
  const end = nodes.find((n) => n.role === 'annotation-endpoint'), label = nodes.find((n) => n.role === 'data-label' && n.data?.category === cats[at]);
  const ink = inkBox(label), cy = end.frame.y + end.frame.height / 2;
  out[type] = { anchor: end.data.anchor ?? null, past: end.frame.x >= ink.x + ink.width, level: cy > ink.y && cy < ink.y + ink.height };
}
console.log(JSON.stringify(out));
""")
        for chart in ("chart.bar", "chart.lollipop"):
            self.assertEqual(result[chart], {"anchor": "past-label", "past": True, "level": True}, chart)

RULES = GEOMETRY + r"""
// The vertical rules a chart drew: each run of its reference or event line, as a segment.
const rules = (nodes, role) => nodes.filter((n) => n.role === role).map((n) => n.data);
// How near a rule's runs come to a box, in the plane.
const nearest = (runs, box) => Math.min(...runs.map((r) => Math.hypot(Math.max(0, box.x - r.x1, r.x1 - box.x - box.width),
  Math.max(0, box.y - Math.max(r.y1, r.y2), Math.min(r.y1, r.y2) - box.y - box.height))), 1e9);
// How near the rule's line comes to a box across, gaps or not: a label set in a gap cut for it still reads as struck.
const across = (x, box) => Math.max(0, box.x - x, x - box.x - box.width);
"""


class EventAndReferenceRuleTests(unittest.TestCase):
    """An event stands between categories; no reference or event rule runs through a label or a callout."""

    def test_an_event_on_a_grouped_column_chart_stands_between_two_groups(self):
        """An event rule ran through the middle of a category's group, between its two bars, and touched a negative bar."""
        result = run_node(RULES + r"""
const props = { categories: """ + YEARS + r""", series: [{ name: 'Revenue', values: [22.9, 22.6, 23.0, 24.4, 25.5, 7.9, 8.5, 23.1, 29.5, 32.1, 33.2] },
  { name: 'Profit', values: [2.3, 2.5, 3.0, 3.2, 3.3, -4.4, -3.0, 1.2, 3.5, 4.4, 5.0] }], dataLabels: true, events: [{ at: '2020', label: 'Grounding' }], highlights: [], referenceLines: [] };
const nodes = REGISTRY.get('chart.column').render({ id: 'c', frame: { x: 60, y: 190, width: 1160, height: 380 }, props }).nodes;
const runs = rules(nodes, 'chart-event-line');
const marks = nodes.filter((n) => n.role === 'chart-mark').map((n) => n.frame);
const left = marks.filter((f) => f.x < runs[0].x1), right = marks.filter((f) => f.x > runs[0].x1);
const lastOf2019 = Math.max(...left.map((f) => f.x + f.width)), firstOf2020 = Math.min(...right.map((f) => f.x));
console.log(JSON.stringify({ x: runs[0].x1, lastOf2019, firstOf2020, clear: Math.min(...marks.map((f) => nearest(runs, f))) }));
""")
        self.assertTrue(result["lastOf2019"] < result["x"] < result["firstOf2020"], result)
        self.assertGreaterEqual(result["clear"], 4, "no bar within a few pixels of the rule")

    def test_an_event_on_a_line_chart_stands_between_two_points(self):
        """An event rule ran through the year's markers and their value labels."""
        result = run_node(RULES + r"""
const props = { categories: """ + YEARS + r""", series: [{ name: 'Price', values: [1.5, 1.25, 1.6, 2.03, 1.9, 1.1, 1.9, 3.37, 2.7, 2.3, 2.11] }], dataLabels: true,
  events: [{ at: '2020', label: 'Grounding' }, { at: '2022', label: 'Supply shock' }], highlights: [], referenceLines: [] };
const nodes = REGISTRY.get('chart.line').render({ id: 'c', frame: { x: 60, y: 190, width: 1160, height: 380 }, props }).nodes;
const runs = rules(nodes, 'chart-event-line');
const xs = [...new Set(runs.map((r) => Math.round(r.x1)))];
const markers = nodes.filter((n) => n.role === 'chart-marker').map((n) => n.frame);
const labels = nodes.filter((n) => n.role === 'data-label').map((n) => inkBox(n));
console.log(JSON.stringify({ xs, markers: Math.min(...markers.map((f) => nearest(runs, f))), labels: Math.min(...labels.map((f) => nearest(runs, f))) }));
""")
        self.assertEqual(len(result["xs"]), 2)
        self.assertGreaterEqual(result["markers"], 4, "no marker on or beside an event rule")
        self.assertGreaterEqual(result["labels"], 3, "no value label on or beside an event rule")

    def test_a_reference_rule_on_a_bar_chart_clears_value_labels_and_callouts(self):
        """A reference rule stood in a gap cut for a value label set across it, and ran three pixels from a callout's box."""
        result = run_node(RULES + r"""
const categories = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Mu', 'Nu'];
const props = { categories, series: [{ name: 'Growth', values: [20.2, 14.4, 12.3, 11.1, 10.7, 10.7, 5.8, 4.4, 3.9, 3.2, 2.1, 1.7, -2.0] }],
  highlights: [{ category: 'Mu' }], referenceLines: [{ value: 4.4, label: 'Network, 4.4%' }],
  annotations: [{ category: 'Mu', text: 'Slowest large market; taxation cited' }] };
const nodes = REGISTRY.get('chart.bar').render({ id: 'c', frame: { x: 60, y: 160, width: 690, height: 520 }, props }).nodes;
const runs = rules(nodes, 'chart-reference-line');
const labels = nodes.filter((n) => n.role === 'data-label').map((n) => ({ text: n.text, gap: across(runs[0].x1, inkBox(n)) }));
const boxes = nodes.filter((n) => n.role === 'annotation-surface').map((n) => nearest(runs, n.frame));
console.log(JSON.stringify({ labels: labels.filter((l) => l.gap < 4), boxes }));
""")
        self.assertEqual(result["labels"], [], "every value label at least 4px from the rule's line, not set in a gap cut through it")
        self.assertTrue(all(gap >= 6 for gap in result["boxes"]), f"the rule keeps 6px from a callout box: {result['boxes']}")


class EqualEndsTests(unittest.TestCase):
    """A row whose two states are equal draws one dot and one value, not two dots on each other and the value twice."""

    def test_a_dumbbell_row_with_equal_ends_draws_one_dot_and_one_label(self):
        """Two dots were drawn on each other and the same value printed either side of them."""
        result = run_node(RULES + r"""
const props = { categories: ['First', 'Second', 'Third'], series: [{ name: 'Before', values: [119, 30, 0] }, { name: 'After', values: [286, 30, 0] }] };
const nodes = REGISTRY.get('chart.dumbbell').render({ id: 'c', frame: { x: 60, y: 160, width: 760, height: 400 }, props }).nodes;
const per = (role, c) => nodes.filter((n) => n.role === role && n.data?.category === c).length;
console.log(JSON.stringify(Object.fromEntries(['First', 'Second', 'Third'].map((c) => [c, [per('chart-mark', c), per('data-label', c)]]))));
""")
        self.assertEqual(result["First"], [2, 2])
        self.assertEqual(result["Second"], [1, 1])
        self.assertEqual(result["Third"], [1, 1])


class SliceNameTests(unittest.TestCase):
    """A slice's name set outside the ring stands by its slice, or a leader joins the two."""

    def test_a_donut_slice_name_stands_by_its_slice_or_takes_a_leader(self):
        """Names stood in fixed columns at the frame's sides, a hundred pixels from their slices, with no leaders."""
        result = run_node(RULES + r"""
const props = { labels: ['North', 'East', 'South', 'Rest of world'], values: [16, 36, 19, 29], outsideLabels: true, variant: 'outside-labels' };
const nodes = REGISTRY.get('chart.donut').render({ id: 'c', frame: { x: 500, y: 200, width: 700, height: 460 }, props }).nodes;
const ring = nodes.find((n) => n.role === 'chart-segment').frame, cx = ring.x + ring.width / 2, cy = ring.y + ring.height / 2, R = ring.width / 2;
let start = -90; const total = props.values.reduce((a, b) => a + b, 0);
const out = props.labels.map((label, i) => {
  const mid = (start + 180 * props.values[i] / total) * Math.PI / 180; start += 360 * props.values[i] / total;
  const rim = { x: cx + Math.cos(mid) * R, y: cy + Math.sin(mid) * R };
  const name = nodes.find((n) => n.role === 'category-label' && n.text.startsWith(label)), ink = inkBox(name);
  const near = { x: Math.max(ink.x, Math.min(rim.x, ink.x + ink.width)), y: Math.max(ink.y, Math.min(rim.y, ink.y + ink.height)) };
  const leader = nodes.find((n) => n.role === 'data-label-leader' && n.data?.categoryKey === label);
  const joins = leader && Math.hypot(leader.data.x1 - rim.x, leader.data.y1 - rim.y) <= 8 && Math.hypot(leader.data.x2 - near.x, leader.data.y2 - near.y) <= 10;
  return { label, gap: Math.round(Math.hypot(near.x - rim.x, near.y - rim.y)), joins: Boolean(joins) };
});
console.log(JSON.stringify(out));
""")
        for row in result:
            self.assertTrue(row["gap"] <= 28 or row["joins"], row)


SCATTER_POINTS = "[['A', 3300, 38], ['B', 1700, -6], ['C', 1640, 14], ['D', 1210, -24], ['E', 1150, -11], ['F', 1000, 54], ['G', 970, 1], ['H', 930, -8], ['I', 790, -14], ['J', 720, 3]]"

class PointClearanceTests(unittest.TestCase):
    """A point stands clear of the axes, and two bubbles are not drawn one over the other unseen."""

    def test_a_scatter_point_near_the_domain_floor_stands_clear_of_the_axis(self):
        """A point a value above the axis's floor tick was drawn on the axis line, the domain ending at the tick."""
        result = run_node(RULES + r"""
const points = """ + SCATTER_POINTS + r""".map(([name, x, y]) => ({ name, x, y }));
const nodes = REGISTRY.get('chart.scatter').render({ id: 'c', frame: { x: 60, y: 160, width: 760, height: 480 }, props: { points, xLabel: 'Flights', yLabel: 'Change, %' } }).nodes;
const xAxis = nodes.find((n) => n.role === 'chart-axis' && n.id.endsWith('x-axis')).data, yAxis = nodes.find((n) => n.role === 'chart-axis' && n.id.endsWith('y-axis')).data;
const markers = nodes.filter((n) => n.role === 'chart-marker').map((n) => n.frame);
console.log(JSON.stringify({ floor: Math.min(...markers.map((f) => xAxis.y1 - (f.y + f.height))), left: Math.min(...markers.map((f) => f.x - yAxis.x1)) }));
""")
        self.assertGreaterEqual(result["floor"], 2, "every point's marker ends above the x-axis line")
        self.assertGreaterEqual(result["left"], 2, "every point's marker starts right of the y-axis line")

    def test_overlapping_bubbles_both_stay_visible(self):
        """Two bubbles a little apart were drawn one over the other in the data's order, the later hiding the earlier's edge."""
        result = run_node(RULES + r"""
const points = [{ name: 'Small', x: 5.4, y: 4.9, size: 13.4 }, { name: 'Big', x: 4.9, y: 6.1, size: 13.7 }, { name: 'Far', x: 11.4, y: 15.8, size: 16.9 }, { name: 'Tiny', x: 1.2, y: 5.7, size: 1.7 }];
const nodes = REGISTRY.get('chart.bubble').render({ id: 'c', frame: { x: 60, y: 160, width: 760, height: 480 }, props: { points, xLabel: 'Growth', yLabel: 'Margin' } }).nodes;
const markers = nodes.map((n, order) => ({ n, order })).filter(({ n }) => n.role === 'chart-marker');
const meet = (a, b) => Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < (a.width + b.width) / 2;
const pairs = [];
markers.forEach((a, i) => markers.slice(i + 1).forEach((b) => { if (meet(a.n.frame, b.n.frame)) pairs.push([a, b]); }));
const labels = nodes.map((n, order) => ({ n, order })).filter(({ n }) => n.role === 'data-label');
console.log(JSON.stringify({
  pairs: pairs.length,
  largerFirst: pairs.every(([a, b]) => (a.n.frame.width >= b.n.frame.width) === (a.order < b.order) || a.n.frame.width === b.n.frame.width),
  outlined: pairs.every(([a, b]) => [a, b].every(({ n }) => JSON.stringify(n.style.stroke) !== JSON.stringify(n.style.fill))),
  labelsOver: labels.every((l) => markers.every((m) => m.order < l.order)),
}));
""")
        self.assertGreaterEqual(result["pairs"], 1)
        self.assertTrue(result["largerFirst"], "the larger of two overlapping bubbles is drawn first, the smaller over it")
        self.assertTrue(result["outlined"], "an overlapping bubble is outlined apart from its fill")
        self.assertTrue(result["labelsOver"], "no bubble is drawn over a point's name")


class MarkGeometryCheckTests(unittest.TestCase):
    """The scene checks see a callout's dot astray, a rule through a mark or at a callout, a point on its axis, a hidden point."""

    def test_the_scene_checks_name_each_mark_defect_and_pass_a_clean_chart(self):
        """No check read where a callout's dot stood, nor a rule against a mark or a callout box: such pages built clean."""
        result = run_node(r"""
import { sceneChartFindings, OVERLAP_SEVERITY } from './skills/professional-slides/runtime/validate-overlap.mjs';
const rect = (id, role, frame, data = {}) => ({ id, type: 'rect', role, frame, data: { componentInstance: 'c', ...data } });
const dot = (id, role, frame, style = {}) => ({ id, type: 'ellipse', role, frame, style, data: { componentInstance: 'c' } });
const line = (id, role, x1, y1, x2, y2) => ({ id, type: 'line', role, frame: { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }, data: { componentInstance: 'c', x1, y1, x2, y2 } });
const fill = { fill: { tokenId: 'a' }, stroke: { tokenId: 'a' } };
const bad = [
  rect('col', 'chart-mark', { x: 100, y: 200, width: 40, height: 200 }),
  dot('astray', 'annotation-endpoint', { x: 116, y: 170, width: 8, height: 8 }),
  line('event', 'chart-event-line', 120, 100, 120, 400),
  rect('box', 'annotation-surface', { x: 300, y: 120, width: 120, height: 30 }),
  line('ref', 'chart-reference-line', 60, 152, 600, 152),
  line('x-axis', 'chart-axis', 60, 400, 600, 400),
  dot('low', 'chart-marker', { x: 450, y: 394, width: 12, height: 12 }, fill),
  dot('under', 'chart-marker', { x: 500, y: 300, width: 12, height: 12 }, fill),
  dot('over', 'chart-marker', { x: 503, y: 301, width: 12, height: 12 }, fill),
];
const good = [
  rect('col', 'chart-mark', { x: 100, y: 200, width: 40, height: 200 }),
  dot('on', 'annotation-endpoint', { x: 106, y: 202, width: 8, height: 8 }),
  line('event', 'chart-event-line', 160, 100, 160, 400),
  rect('box', 'annotation-surface', { x: 300, y: 120, width: 120, height: 30 }),
  line('ref', 'chart-reference-line', 60, 170, 600, 170),
  line('x-axis', 'chart-axis', 60, 400, 600, 400),
  dot('low', 'chart-marker', { x: 450, y: 380, width: 12, height: 12 }, fill),
  dot('under', 'chart-marker', { x: 500, y: 300, width: 12, height: 12 }, fill),
  dot('over', 'chart-marker', { x: 503, y: 301, width: 12, height: 12 }, { fill: { tokenId: 'a' }, stroke: { tokenId: 'surface' } }),
];
const codes = (nodes) => sceneChartFindings({ id: 's', nodes }).map((f) => f.code).sort();
console.log(JSON.stringify({ bad: codes(bad), good: codes(good), held: ['ANCHOR_OFF_MARK', 'ANCHOR_PAST_LABEL', 'EVENT_ON_MARK', 'RULE_ON_CALLOUT', 'MARK_ON_AXIS', 'MARK_HIDDEN'].every((c) => OVERLAP_SEVERITY[c]) }));
""")
        self.assertEqual(result["bad"], ["ANCHOR_OFF_MARK", "EVENT_ON_MARK", "MARK_HIDDEN", "MARK_ON_AXIS", "RULE_ON_CALLOUT"])
        self.assertEqual(result["good"], [])
        self.assertTrue(result["held"])



class CalloutStubTests(unittest.TestCase):
    def test_a_callout_does_not_end_on_a_stub(self):
        # Wrapped at the box's cap, a note ended "Lead of 8.2 points, the widest of" over "the decade": a stub on the last
        # line of a box reads as an afterthought. Its lines even out and the box closes on them.
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const props = { categories: ['2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'],
  series: [{ name: 'Return', values: [13.1, 15.7, 16.6, 14.7, -22.5, -16.4, 4.6, 14.8, 17.3, 18.5] }],
  annotations: [{ category: '2025', text: 'Lead of 8.2 points, the widest of the decade' }] };
const nodes = REGISTRY.get('chart.column').render({ id: 'c', frame: { x: 60, y: 160, width: 900, height: 420 }, props }).nodes;
const text = nodes.find((n) => n.role === 'annotation-text');
console.log(JSON.stringify({ lines: text.data.textLayout.lines }));
""")
        lines = result["lines"]
        self.assertEqual(len(lines), 2)
        self.assertGreater(len(lines[-1]), len(lines[0]) / 2, lines)


if __name__ == "__main__":
    unittest.main()
