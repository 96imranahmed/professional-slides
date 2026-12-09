"""What re-making twelve pages of the published BA sample deck met, fixed where it stands.

A bubble chart of one series dropped its size key, and its value axis started at
the lowest point, so a bubble sat on the axis. A treemap of shares took each
share's share again ("34.5 (35%)") and left a small tile named but unvalued. A
time-spaced line axis thinned its labels to a whole label slot, so 2023 to 2025
went bare. A callout set in the open space under a positive column pointed at
its foot on the zero line. A rating column set plain words or levels as text,
dropped a typed cell's own word for the default scale's, and keyed itself
"Rating" beside a column headed "How sure"; the levels were then advised as
untraced numbers. A figure in percentage points traced to a level with the same
digits. A photograph supplied by its own path counted as none supplied, and its
credit was printed nowhere.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


class BubbleChartTests(unittest.TestCase):
    def test_a_single_series_bubble_keeps_its_size_key_and_clears_its_axis(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const points = [{ name: 'A', x: 11.4, y: 15.8, size: 16.9 }, { name: 'B', x: 3.5, y: 15.1, size: 34.5 }, { name: 'C', x: 8.0, y: 2.5, size: 1.0 }, { name: 'D', x: 1.2, y: 5.7, size: 1.7 }];
const props = { points, legend: false, focus: ['B'], sizeLegend: { label: 'Bubble area: share of profit, %' }, annotations: [], highlights: [], referenceLines: [] };
const nodes = REGISTRY.get('chart.bubble').render({ id: 'b', frame: { x: 60, y: 160, width: 1160, height: 300 }, props }).nodes;
const legend = nodes.filter((n) => n.text === 'Bubble area: share of profit, %').length;
const ticks = nodes.filter((n) => n.role === 'axis-label').map((n) => Number(String(n.text).replace(/,/g, ''))).filter(Number.isFinite);
console.log(JSON.stringify({ legend, ticks }));
""")
        self.assertEqual(result["legend"], 1, "legend: false drops the series key, not what a bubble's area stands for")
        self.assertIn(0, result["ticks"], "a never-negative measure is padded down to zero, not to the lowest point")


class TreemapShareTests(unittest.TestCase):
    def test_shares_print_once_and_a_small_tile_gives_its_value_in_the_key(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const items = [['Northwind', 34.5], ['Southgate', 16.9], ['Eastfield', 13.7], ['Westbrook', 13.4], ['Harbourline', 13.2], ['Brightwing', 5.6], ['Coastal', 1.7], ['Skylark', 1.0]].map(([label, value]) => ({ label, value }));
const render = (unit) => REGISTRY.get('chart.treemap').render({ id: 't', frame: { x: 60, y: 160, width: 760, height: 420 }, props: { items, unit, heading: 'Share of profit', highlights: [{ category: 'Northwind' }] } }).nodes;
const texts = (nodes) => nodes.filter((n) => typeof n.text === 'string').map((n) => n.text);
const shares = texts(render('% of total')), amounts = texts(render('EUR bn'));
const key = render('% of total').find((n) => n.role === 'chart-annotation');
console.log(JSON.stringify({ shares, amounts, valued: key?.data?.valuedItems ?? [], keyText: key?.text ?? '' }));
""")
        self.assertIn("34.5%", result["shares"])
        self.assertFalse(any("(35%)" in t for t in result["shares"]), "a share is not taken as a share of the shares")
        self.assertTrue(any("(35%)" in t for t in result["amounts"]), "amounts still show their share of the whole")
        self.assertIn("Skylark 1.0%", result["keyText"], "every tile's value is printed somewhere")


class TimeAxisLabelTests(unittest.TestCase):
    def test_short_years_keep_their_labels_beside_a_long_one(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const categories = ['2019', '2022', '2023', '2024', '2025', 'H1 2026'];
const props = { categories, series: [{ name: 'Northwind', values: [1.4, 3.1, 1.7, 1.1, 0.8, 0.6] }, { name: 'Peer', values: [2.8, 2.3, 1.7, 2.0, 1.8, 2.0] }], directLabels: 'end', focusSeries: 'Northwind', annotations: [], highlights: [], referenceLines: [] };
const nodes = REGISTRY.get('chart.line').render({ id: 'l', frame: { x: 60, y: 160, width: 570, height: 380 }, props }).nodes;
const labels = nodes.filter((n) => n.role === 'category-label');
const overlaps = labels.some((a, i) => labels.some((b, j) => j > i && a.frame.x < b.frame.x + b.frame.width && b.frame.x < a.frame.x + a.frame.width));
const centres = labels.map((n) => n.frame.x + n.frame.width / 2);
const steps = centres.slice(1).map((x, i) => Math.round(x - centres[i]));
const breaks = nodes.filter((n) => /break/i.test(n.id) || /break/i.test(n.role ?? '')).map((n) => n.frame.x);
console.log(JSON.stringify({ shown: labels.map((n) => n.text), overlaps, steps, breaks, between: breaks.filter((x) => x > centres[0] && x < centres[1]).length }));
""")
        self.assertEqual(result["shown"], ["2019", "2022", "2023", "2024", "2025", "H1 2026"], "every observation is labelled")
        self.assertFalse(result["overlaps"])
        inner = result["steps"][1:-1]
        self.assertLessEqual(max(inner) - min(inner), 2, "the years take uniform slots, not elapsed time")
        self.assertGreater(result["between"], 0, "a // marks the skip from 2019 to 2022")

    def test_an_irregular_monthly_run_still_stands_where_its_dates_fall(self):
        from_time_axis = run_node(r"""
import { irregularRun } from './skills/professional-slides/runtime/time-axis.mjs';
console.log(JSON.stringify({ monthly: irregularRun(['Jan 25', 'Mar 25', 'Jun 25', 'Aug 25', 'Oct 25', 'Dec 25']),
  years: irregularRun(['2019', '2022', '2023', '2024', '2025', 'H1 2026']), even: irregularRun(['2021', '2022', '2023', '2024']) }));
""")
        self.assertEqual(from_time_axis, {"monthly": True, "years": False, "even": False})


class ColumnCalloutTests(unittest.TestCase):
    def test_a_callout_on_a_positive_column_points_at_its_value_end(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const categories = ['2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'];
const props = { categories, series: [{ name: 'Profit', values: [1375, 1473, 1754, 1952, 1921, -2349, -1900, 303, 1344, 2048, 2230] }], dataLabels: true, legend: false,
  highlights: [{ category: '2025' }], referenceLines: [], annotations: [{ category: '2018', text: 'Pre-Covid peak of £1.95bn' }, { category: '2020', text: 'Covid grounding: a loss of £2.35bn' }] };
const nodes = REGISTRY.get('chart.column').render({ id: 'c', frame: { x: 60, y: 160, width: 1160, height: 420 }, props }).nodes;
const bar = nodes.find((n) => n.role === 'chart-mark' && n.data?.category === '2018').frame;
const ends = nodes.filter((n) => n.role === 'annotation-endpoint').map((n) => n.frame.y + n.frame.height / 2);
console.log(JSON.stringify({ top: bar.y, foot: bar.y + bar.height, ends }));
""")
        self.assertTrue(any(result["top"] < end <= result["top"] + 8 for end in result["ends"]), "the 2018 note's dot sits on its column, at its top")
        self.assertFalse(any(abs(end - result["foot"]) < 2 for end in result["ends"]), "no leader ends on the positive column's foot")


TABLE = r"""
import { styleTable } from './skills/professional-slides/runtime/compose-tables.mjs';
const rows = %s;
const out = styleTable({ type: 'table', columns: ['Question', 'Lean', { label: 'How sure', type: 'harvey' }, 'What would reverse it'], rows });
const cells = out.rows.map((row) => (Array.isArray(row) ? row : row.cells)[2]);
console.log(JSON.stringify({ scales: out.scales, cells }));
"""


class RatingColumnTests(unittest.TestCase):
    def assertBalls(self, rows, levels, anchors):
        result = run_node(TABLE % rows)
        self.assertEqual([cell["value"] for cell in result["cells"]], levels)
        self.assertTrue(all(cell["type"] == "harvey" and cell["scale"] == "how-sure-rating" for cell in result["cells"]))
        scale = result["scales"]["how-sure-rating"]
        self.assertEqual(scale["label"], "How sure", "the key is named by the column's header")
        for level, word in anchors.items():
            self.assertEqual(scale["anchors"][str(level)], word)

    def test_words_levels_and_typed_cells_all_read_as_balls(self):
        self.assertBalls('[["A", "x", "High", "y"], ["B", "x", "Medium", "y"], ["C", "x", "high", "y"]]', [3, 2, 3], {1: "Low", 2: "Medium", 3: "High", 4: "Very high"})
        self.assertBalls('[["A", "x", 3, "y"], ["B", "x", "2", "y"], ["C", "x", 4, "y"]]', [3, 2, 4], {3: "Strong"})
        self.assertBalls('[["A", "x", {"type": "harvey", "value": 3, "text": "High"}, "y"], ["B", "x", {"type": "harvey", "value": 2, "text": "Medium"}, "y"], ["C", "x", {"type": "harvey", "value": 3, "text": "High"}, "y"]]',
                         [3, 2, 3], {1: "Low", 2: "Medium", 3: "High"})

    def test_a_word_that_is_no_rating_is_refused_in_words(self):
        with self.assertRaises(Exception) as raised:
            run_node(TABLE % '[["A", "x", "Sure", "y"], ["B", "x", "2", "y"], ["C", "x", 4, "y"]]')
        self.assertIn("no rating word", str(raised.exception))


class TracedNumberTests(unittest.TestCase):
    def test_rating_levels_are_not_read_and_points_trace_only_points(self):
        result = run_node(r"""
import { pageTexts } from './skills/professional-slides/runtime/page-numbers.mjs';
import { measurementsIn } from './skills/professional-slides/runtime/printed-numbers.mjs';
const page = { title: 'T', exhibit: { type: 'table', columns: ['Q', { label: 'How sure', type: 'harvey' }, 'Score'], rows: [['A', 3, '4.5'], ['B', { type: 'harvey', value: 2, text: 'Medium' }, '3.5']] } };
const read = pageTexts(page).map((t) => t.text);
const parsed = measurementsIn('widened from 5.7 to 10.2 points, a 12.5% margin', false);
console.log(JSON.stringify({ read, points: parsed.map((n) => [n.shown, Boolean(n.points)]) }));
""")
        self.assertNotIn("3", result["read"], "a rating's level is not a measurement")
        self.assertIn("Medium", result["read"])
        self.assertIn("4.5", result["read"])
        self.assertEqual(result["points"], [["5.7", True], ["10.2", True], ["12.5%", False]])


if __name__ == "__main__":
    unittest.main()


class TrackerTests(unittest.TestCase):
    def test_a_deck_without_a_contents_page_still_gets_dividers_to_track(self):
        result = run_node(r"""
import { drawsDividers } from './skills/professional-slides/runtime/public/storyline.mjs';
const storyline = { sections: [{ role: 'opening', pages: [{ id: 'a' }] }, { name: 'Where we win', pages: [{ id: 'b' }] }, { name: 'What it costs', pages: [{ id: 'c' }] }] };
console.log(JSON.stringify({ noContents: drawsDividers(storyline, { contents: false }), untracked: drawsDividers(storyline, { contents: false, tracker: false }),
  noTabs: drawsDividers(storyline, { contents: false, sectionTabs: false }), plain: drawsDividers(storyline, {}) }));
""")
        self.assertEqual(result, {"noContents": True, "untracked": False, "noTabs": False, "plain": True})


class HarveyWidthTests(unittest.TestCase):
    def test_a_rating_column_keeps_room_for_its_word_beside_the_disc(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { styleTable } from './skills/professional-slides/runtime/compose-tables.mjs';
const props = styleTable({ columns: ['Question', 'Lean', { label: 'How sure', type: 'harvey' }, 'What would reverse it'],
  rows: [['Is the group winning today?', 'Yes: a 15.2% margin, second of twelve big-group airlines', 'High', 'A rival closing the gap'],
         ['Does it win premium customers?', 'On network and loyalty, not yet product', 'Medium', 'Ratings still falling in 2027'],
         ['Can it fund the next phase?', 'Yes: low debt, strong free cash', 'Very high', 'Margins falling as capex peaks']] });
const nodes = REGISTRY.get('table').render({ id: 't', frame: { x: 60, y: 160, width: 676, height: 360 }, props }).nodes;
const words = nodes.filter((n) => ['High', 'Medium', 'Very high'].includes(String(n.text ?? '').replace(/\s+/g, ' '))).map((n) => n.frame.width);
console.log(JSON.stringify({ words: words.length, narrowest: Math.min(...words) }));
""")
        self.assertGreaterEqual(result["words"], 3)
        self.assertGreater(result["narrowest"], 30, "the word beside the disc keeps its width")


class ParallelLeadsGateTests(unittest.TestCase):
    def test_leads_of_one_row_on_different_line_counts_are_refused(self):
        import sys
        from pathlib import Path
        sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'skills/professional-slides/runtime/gates'))
        from scene_gates import gate_parallel_leads

        def head(x, lines):
            return {"type": "text", "role": "section-heading", "frame": {"x": x, "y": 521, "width": 376, "height": 24 * len(lines)},
                    "style": {"fontSize": {"value": 14}}, "text": " ".join(lines),
                    "data": {"textLayout": {"text": "\n".join(lines), "lines": lines, "lineHeight": 24}}}
        slide = {"nodes": [head(60, ["The hub holds half"]), head(452, ["Press premium long-haul, loyalty and", "slots, not volume"]),
                           head(844, ["Close the service gap and defend four", "flanks"])]}
        found = []
        gate_parallel_leads(2, slide, found)
        self.assertEqual([f["code"] for f in found], ["PARALLEL_LEADS_UNEVEN"])
        self.assertIn("1, 2, 2 lines", found[0]["repair"])
        self.assertIn("36 characters", found[0]["repair"])
        even = {"nodes": [head(60, ["One"]), head(452, ["Two"]), head(844, ["Three"])]}
        quiet = []
        gate_parallel_leads(2, even, quiet)
        self.assertEqual(quiet, [])


class ShortChartRepairTests(unittest.TestCase):
    def test_a_chart_squeezed_by_points_below_is_told_to_set_them_beside(self):
        result = run_node(r"""
import { authorDeck } from './skills/professional-slides/runtime/author-deck.mjs';
const long = 'Each group earns a margin set by its network, its costs and its fleet, and the gap between them has held for a decade through every shock the market has met. ';
const points = [1, 2, 3, 4].map((n) => ({ lead: 'Reading ' + n, text: long + long }));
const exhibit = { heading: 'Margin against growth', xLabel: 'Revenue growth, %', yLabel: 'Operating margin, %',
  points: [{ name: 'North', x: 11.4, y: 15.8, size: 16.9 }, { name: 'South', x: 3.5, y: 15.1, size: 34.5 }, { name: 'East', x: 5.4, y: 4.9, size: 13.4 }, { name: 'West', x: 8.6, y: 7, size: 5.6 }],
  sizeLegend: { label: 'Bubble area: share of profit, %' } };
const page = { id: 'b', type: 'relationship', form: 'bubble', title: 'North matches South on margin while growing three times as fast', commentary: 'below', exhibit, points };
const out = await authorDeck({ deck: { id: 'd', schema: 'professional-slides.deck/v3', assets: { fetch: 'none', reason: 't' } }, pages: [page] }, { baseDir: './skills/professional-slides/examples' });
console.log(JSON.stringify(out.blocking.filter((f) => f.code === 'PAGE_DOES_NOT_COMPOSE').map((f) => f.repair)));
""")
        self.assertTrue(result, "the squeezed page is refused")
        self.assertIn('set them beside it (`commentary: "beside"`)', result[0])


class EvenRowGateTests(unittest.TestCase):
    @staticmethod
    def node(role, x, lines, width=376):
        return {"type": "text", "role": role, "frame": {"x": x, "y": 560, "width": width, "height": 20 * len(lines)},
                "style": {"fontSize": {"value": 12}}, "text": " ".join(lines), "data": {"textLayout": {"text": "\n".join(lines), "lines": lines, "lineHeight": 20}}}

    def gates(self, nodes):
        import sys
        from pathlib import Path
        sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'skills/professional-slides/runtime/gates'))
        from scene_gates import gate_parallel_bodies, gate_stray_word
        found = []
        gate_parallel_bodies(1, {"nodes": nodes}, found)
        gate_stray_word(1, {"nodes": nodes}, found)
        return found

    def test_prose_may_end_a_line_apart_but_not_two(self):
        line = "x" * 48
        self.assertEqual(self.gates([self.node("paragraph", 60, [line] * 3), self.node("paragraph", 452, [line] * 3), self.node("paragraph", 844, [line] * 2)]), [])
        found = self.gates([self.node("paragraph", 60, [line] * 4), self.node("paragraph", 452, [line] * 2), self.node("paragraph", 844, [line] * 3)])
        self.assertEqual([f["code"] for f in found], ["PARALLEL_BODIES_UNEVEN"])
        self.assertIn("set each to 3", found[0]["repair"])

    def test_cards_end_on_the_same_line(self):
        line = "x" * 40
        found = self.gates([self.node("card-text", 60, [line] * 2), self.node("card-text", 452, [line] * 2), self.node("card-text", 844, [line])])
        self.assertEqual([f["code"] for f in found], ["PARALLEL_BODIES_UNEVEN"])
        self.assertIn("lengthen", found[0]["repair"])

    def test_a_lead_that_strands_one_word_is_refused_but_a_short_label_is_not(self):
        found = self.gates([self.node("section-heading", 60, ["Close the service gap and defend four", "flanks"])])
        self.assertEqual([f["code"] for f in found], ["STRAY_WORD"])
        self.assertIn('"flanks" alone', found[0]["repair"])
        self.assertEqual(self.gates([self.node("node-label", 60, ["Chief operating", "officer"])]), [])
