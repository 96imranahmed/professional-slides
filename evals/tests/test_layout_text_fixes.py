"""Page layout and text setting: what a ninety-nine page deck showed.

An emphasised phrase that ended inside a figure lit half of it: the phrase
"adds EUR 1.2" offered to "adds EUR 1.2-1.5bn" set the low end of the range in
the accent and left "-1.5bn" plain, and "15" in "a 15% margin" left its sign
behind. An emphasis run is the whole figure or none of it: where it stops
inside a number, a range or the sign that closes it, it is carried to the
figure's ends.

The body ran to within 10px of the footer: its foot was measured 16px
(`space.4`) above the footer's datum before the footer was lifted off the page
edge, so a page with a note or a wrapped source set its last line of content
10px over the note. The body now keeps that clearance from the footer as drawn.

A column of points beside a chart or a table was centred on the exhibit's
height, so its heading started 40 to 140px under the chart's heading or the
table's header and the page carried an empty band under the title. Columns
beside each other share one top line; the height left goes to the foot. A
column beside a photograph, which has no top line of its own to read from,
still centres on it.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


class WholeFigureEmphasisTests(unittest.TestCase):
    def test_a_phrase_that_stops_inside_a_figure_takes_the_whole_figure(self):
        result = run_node(r"""
import { accentRuns } from './skills/professional-slides/runtime/text-layout.mjs';
const lit = (text, phrase) => accentRuns(text, phrase).filter((run) => run.accent).map((run) => run.text);
console.log(JSON.stringify({
  rangeEnd: lit("Less than the guidance's €1.2-1.5bn fuel step-up", "Less than the guidance's €1.2"),
  rangeStart: lit("It adds €1.2-1.5bn to the bill", "1.5bn to the bill"),
  dashRange: lit('Margins of 12–15% held', 'Margins of 12'),
  percent: lit('Northwind earns a 15% margin', 'a 15'),
  currency: lit('Southgate holds £38m in cash', '38m in cash'),
  negative: lit('Margin fell to -40.1% in the downturn', '40.1% in the downturn'),
  whole: lit('Northwind earns a 15% margin', 'a 15% margin'),
  words: lit('The lead holds in every year', 'every year'),
  years: lit('Capex peaks in 2029-31 for the group', 'peaks in 2029'),
}));
""")
        self.assertEqual(result["rangeEnd"], ["Less than the guidance's €1.2-1.5bn"], "a range is lit whole, its unit with it")
        self.assertEqual(result["rangeStart"], ["€1.2-1.5bn to the bill"], "a phrase that starts inside a range takes its low end and currency")
        self.assertEqual(result["dashRange"], ["Margins of 12–15%"])
        self.assertEqual(result["percent"], ["a 15%"], "the sign that closes a figure is part of it")
        self.assertEqual(result["currency"], ["£38m in cash"], "the currency that opens a figure is part of it")
        self.assertEqual(result["negative"], ["-40.1% in the downturn"], "a minus is part of the figure it signs")
        self.assertEqual(result["whole"], ["a 15% margin"], "a phrase already whole is unchanged")
        self.assertEqual(result["words"], ["every year"])
        self.assertEqual(result["years"], ["peaks in 2029-31"], "a span of years is one figure")


class FooterClearanceTests(unittest.TestCase):
    def test_the_body_keeps_its_clearance_from_the_footer_as_drawn(self):
        result = run_node(r"""
import { toDeckPlan } from './evals/support/compose.mjs';
import { planDeck } from './skills/professional-slides/runtime/planner.mjs';
import { token, tokenValue } from './skills/professional-slides/runtime/core.mjs';
const FOOT = new Set(['source-text', 'footnote-text', 'footer-left', 'footer-right', 'page-number', 'footer-rule']);
const slide = (extra) => ({ id: 's', title: 'Northwind earns more on each seat than any rival in the group', source: 'Northwind annual report 2025', ...extra,
  exhibit: { type: 'chart.column', heading: 'Margin, %', unit: '%', categories: ['A', 'B', 'C', 'D'], series: [{ name: 'Margin', values: [12, 9, 7, 4] }] },
  points: ['The lead holds in every year of the decade.', 'The gap widened after the fleet renewal.'],
  soWhat: 'Bank the lead, and test the plan on a dear-fuel year before committing the capital.' });
const out = { clearance: tokenValue(token('space.4')) };
for (const [name, extra] of [['source', {}], ['note', { note: 'Margins are before exceptional items.' }]]) {
  const { deck } = planDeck(toDeckPlan({ schema: 'professional-slides.deck/v3', id: 'gap', slides: [slide(extra)] }));
  const page = deck.slides[0];
  const drawn = page.nodes.filter((n) => n.frame && Number.isFinite(n.frame.height));
  const foot = Math.min(...drawn.filter((n) => FOOT.has(n.role)).map((n) => n.frame.y));
  const body = Math.max(...drawn.filter((n) => !FOOT.has(n.role) && n.frame.y >= page.contentFrame.y).map((n) => n.frame.y + n.frame.height));
  out[name] = { foot, body, frameBottom: page.contentFrame.y + page.contentFrame.height };
}
console.log(JSON.stringify(out));
""")
        clearance = result["clearance"]
        for name in ("source", "note"):
            page = result[name]
            with self.subTest(footer=name):
                self.assertGreaterEqual(page["foot"] - page["frameBottom"], clearance - 1.01, "the body's frame stops the clearance above the footer as drawn, to a pixel of rounding")
                self.assertGreaterEqual(page["foot"] - page["body"], clearance - 1.01, "and so does what is drawn in it")


class BesideTopLineTests(unittest.TestCase):
    def test_a_column_beside_a_chart_or_a_table_starts_on_its_top_line(self):
        result = run_node(r"""
import { toDeckPlan } from './evals/support/compose.mjs';
import { planDeck } from './skills/professional-slides/runtime/planner.mjs';
import { MEDIA_SAMPLE } from './skills/professional-slides/runtime/media.mjs';
const points = [{ lead: 'The lead holds', text: 'Northwind out-earned its rivals in every year but one.' }, { lead: 'The gap is widening', text: 'Its margin rose twice as fast as the group average.' }];
const chart = { type: 'chart.column', heading: 'Operating margin, 2016-2025, %', unit: '%', categories: ['2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'],
  series: [{ name: 'Northwind', values: [13, 15, 16, 14, 9, 10, 5, 14, 17, 18] }, { name: 'Southgate', values: [7, 11, 10, 6, 4, 3, 7, 13, 9, 10] }] };
const table = { type: 'table', columns: ['Question', 'Answer'], rows: [['Is it winning?', 'Yes, on margin'], ['Is it durable?', 'Yes, to 2035'], ['Can it fund it?', 'Yes, on free cash']] };
const top = (slide) => {
  const { deck } = planDeck(toDeckPlan({ schema: 'professional-slides.deck/v3', id: 'beside', slides: [{ id: 's', title: 'Northwind out-earns every rival in the group on margin', points, ...slide }] }));
  const at = (id) => deck.slides[0].componentInstances.find((i) => i.id === id)?.frame ?? null;
  const side = at('s-side'), exhibit = at('s-exhibit') ?? at('s-picture') ?? at('s-photo');
  return { side: side?.y ?? null, exhibit: exhibit?.y ?? null };
};
console.log(JSON.stringify({ chart: top({ layout: 'exhibit-left', exhibit: chart }), table: top({ layout: 'exhibit-right', exhibit: table }),
  photo: top({ layout: 'picture-hero', photo: { ...MEDIA_SAMPLE } }) }));
""")
        for name in ("chart", "table"):
            with self.subTest(exhibit=name):
                self.assertIsNotNone(result[name]["side"])
                self.assertAlmostEqual(result[name]["side"], result[name]["exhibit"], delta=1, msg="the column starts level with the exhibit beside it")
        self.assertGreater(result["photo"]["side"], result["photo"]["exhibit"] + 32, "beside a photograph the column still stands in the middle")


if __name__ == "__main__":
    unittest.main()


class TakeawayStubTests(unittest.TestCase):
    def test_a_takeaway_does_not_end_on_a_stub(self):
        # A takeaway set at the band's full width ended "... passing it on in" / "cheap fuel.": two words alone on the
        # last line of a band read as an afterthought. Its lines even out; the band keeps its width.
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const text = 'Fuel fell by a third over the year and the group kept most of the saving as margin rather than passing it on in cheap fuel.';
const nodes = REGISTRY.get('insight').render({ id: 'i', frame: { x: 0, y: 0, width: 900, height: 120 }, props: { text } }).nodes;
const body = nodes.find((n) => n.role === 'insight-body'), band = nodes.find((n) => n.role === 'insight-surface');
console.log(JSON.stringify({ lines: body.data.textLayout.lines, balanced: body.data.balanced, band: band?.frame.width }));
""")
        self.assertEqual(len(result['lines']), 2)
        self.assertTrue(result['balanced'])
        self.assertGreater(len(result['lines'][1]), len(result['lines'][0]) / 2)
        self.assertEqual(result['band'], 900)
